import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, createClient } from './helpers.js';

let app;
before(async () => {
  app = await startApp();
});
after(async () => {
  await app.close();
});

test('Meta-Endpunkt liefert Version und Edition', async () => {
  const c = createClient(app.base);
  const r = await c.api('GET', '/meta');
  assert.equal(r.status, 200);
  assert.equal(r.json.name, 'NEXUS PROXY');
  assert.equal(r.json.version, '1.0.0');
  assert.match(r.json.edition, /Ultimate/);
});

test('Registrierung: Validierung, Passwort-Richtlinie, Eindeutigkeit', async () => {
  const c = createClient(app.base);
  let r = await c.api('POST', '/auth/register', { username: 'ab', password: 'x', acceptTerms: true });
  assert.equal(r.status, 400);
  assert.equal(r.json.error.code, 'VALIDATION');
  assert.equal(r.json.error.details.fields.username, 'too_short');
  assert.equal(r.json.error.details.fields.password, 'too_short');

  r = await c.api('POST', '/auth/register', { username: 'bob', password: 'password123', acceptTerms: true });
  assert.equal(r.json.error.details.fields.password, 'password_common');

  r = await c.api('POST', '/auth/register', { username: 'bob', password: 'kein-bob-hier-ok', acceptTerms: false });
  assert.equal(r.status, 400);

  r = await c.api('POST', '/auth/register', { username: 'bob', password: 'sehr-sicheres-passwort', acceptTerms: true, extra: 1 });
  assert.equal(r.status, 400, 'unbekannte Felder werden abgelehnt');

  r = await c.api('POST', '/auth/register', { username: 'bob', password: 'sehr-sicheres-passwort', acceptTerms: true });
  assert.equal(r.status, 201);
  assert.equal(r.json.user.username, 'bob');
  assert.ok(r.json.csrfToken);
  assert.ok(!('password_hash' in r.json.user));

  const c2 = createClient(app.base);
  r = await c2.api('POST', '/auth/register', { username: 'BOB', password: 'sehr-sicheres-passwort', acceptTerms: true });
  assert.equal(r.status, 409);
  assert.equal(r.json.error.code, 'USERNAME_TAKEN');
});

test('Session-Cookie ist HttpOnly/SameSite und Hash steht in der DB (nicht das Token)', async () => {
  const c = createClient(app.base);
  const res = await c.raw('POST', '/api/auth/register', { body: { username: 'carol', password: 'sehr-sicheres-passwort', acceptTerms: true } });
  const cookie = res.headers.getSetCookie()[0];
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Lax/i);
  const token = cookie.split(';')[0].split('=')[1];
  const rows = app.ctx.db.all('SELECT id FROM sessions');
  assert.ok(rows.every((r) => r.id !== token));
  assert.ok(rows.every((r) => r.id.length === 64));
});

test('Login/Logout, falsche Zugangsdaten, Sperre nach zu vielen Versuchen', async () => {
  const c = createClient(app.base);
  await c.register('dave', 'sehr-sicheres-passwort');
  await c.api('POST', '/auth/logout');
  let me = await c.api('GET', '/auth/me');
  assert.equal(me.json.user, null);

  const bad = createClient(app.base);
  for (let i = 0; i < 10; i++) {
    const r = await bad.login('dave', 'falsch-falsch-falsch');
    assert.equal(r.status, 401, `Versuch ${i + 1}`);
    assert.equal(r.json.error.code, 'INVALID_CREDENTIALS');
  }
  const locked = await bad.login('dave', 'sehr-sicheres-passwort');
  assert.equal(locked.status, 429);
  assert.ok(locked.headers.get('retry-after'));

  const other = createClient(app.base);
  assert.equal((await other.login('niemand', 'egal-egal-egal')).status, 401, 'Unbekannter Benutzer: gleiche Antwort');
});

test('Login gelingt mit korrektem Passwort', async () => {
  const c = createClient(app.base);
  await c.register('erin', 'sehr-sicheres-passwort');
  await c.api('POST', '/auth/logout');
  const r = await c.login('erin', 'sehr-sicheres-passwort');
  assert.equal(r.status, 200);
  assert.equal(r.json.user.username, 'erin');
});

test('CSRF: Schreibzugriffe brauchen Token und gleichen Origin', async () => {
  const c = createClient(app.base);
  await c.register('frank');
  const noToken = await c.raw('POST', '/api/favorites', { body: { url: 'https://example.com/' }, headers: { 'x-csrf-token': 'falsch' } });
  assert.equal(noToken.status, 403);
  assert.equal((await noToken.json()).error.code, 'CSRF_TOKEN');
  const foreign = await c.raw('POST', '/api/favorites', { body: { url: 'https://example.com/' }, headers: { origin: 'https://evil.example' } });
  assert.equal(foreign.status, 403);
  assert.equal((await foreign.json()).error.code, 'CSRF_ORIGIN');
  const crossSite = await c.raw('POST', '/api/favorites', { body: { url: 'https://example.com/' }, headers: { origin: '', 'sec-fetch-site': 'cross-site' } });
  assert.equal(crossSite.status, 403);
  const ok = await c.api('POST', '/favorites', { url: 'https://example.com/' });
  assert.equal(ok.status, 201);
});

test('Geschützte Endpunkte verlangen Anmeldung, Admin-Endpunkte Admin-Rolle', async () => {
  const guest = createClient(app.base);
  for (const p of ['/favorites', '/history', '/stats', '/users/me', '/proxy/ticket', '/saved']) {
    assert.equal((await guest.api('GET', p)).status, 401, p);
  }
  const user = createClient(app.base);
  await user.register('gina');
  assert.equal((await user.api('GET', '/admin/overview')).status, 403);
  assert.equal((await user.api('PUT', '/admin/maintenance', { enabled: true, message: '' })).status, 403);
});

test('Ungültiges JSON, zu große Bodies und unbekannte Routen', async () => {
  const c = createClient(app.base);
  const bad = await c.raw('POST', '/api/auth/login', { rawBody: '{kaputt', headers: { 'content-type': 'application/json' } });
  assert.equal(bad.status, 400);
  assert.equal((await bad.json()).error.code, 'BAD_JSON');
  const big = await c.raw('POST', '/api/auth/login', { body: { username: 'x', password: 'y'.repeat(100_000) } });
  assert.equal(big.status, 413);
  assert.equal((await c.api('GET', '/gibt-es-nicht')).status, 404);
});

test('Favoriten: CRUD, Kategorien, Sortierung, Whitelist-Pflicht', async () => {
  const c = createClient(app.base);
  await c.register('hank');
  let r = await c.api('POST', '/favorites', { url: 'https://de.wikipedia.org/wiki/Berlin', title: 'Berlin' });
  assert.equal(r.status, 201);
  const wiki = r.json.favorite;
  assert.equal(wiki.host, 'de.wikipedia.org');

  r = await c.api('POST', '/favorites', { url: 'https://de.wikipedia.org/wiki/Berlin' });
  assert.equal(r.status, 409);
  assert.equal(r.json.error.details.id, wiki.id);

  r = await c.api('POST', '/favorites', { url: 'https://nicht-freigegeben.example/' });
  assert.equal(r.status, 400);
  assert.equal(r.json.error.code, 'DOMAIN_NOT_ALLOWED');
  r = await c.api('POST', '/favorites', { url: 'javascript:alert(1)' });
  assert.equal(r.status, 400);
  r = await c.api('POST', '/favorites', { url: 'https://user:pw@example.com/' });
  assert.equal(r.status, 400);

  const n = await c.api('POST', '/favorites', { url: 'https://example.com/', title: 'Beispiel' });
  const cat = await c.api('POST', '/favorites/categories', { name: 'Lesen', color: '#aa00ff' });
  assert.equal(cat.status, 201);
  assert.equal((await c.api('POST', '/favorites/categories', { name: 'lesen' })).status, 409, 'Kategoriename eindeutig (ohne Groß/Klein)');

  r = await c.api('PATCH', `/favorites/${wiki.id}`, { title: 'Hauptstadt', categoryId: cat.json.category.id });
  assert.equal(r.json.favorite.title, 'Hauptstadt');
  assert.equal(r.json.favorite.categoryId, cat.json.category.id);

  r = await c.api('POST', '/favorites/reorder', { ids: [n.json.favorite.id, wiki.id] });
  assert.equal(r.status, 200);
  r = await c.api('GET', '/favorites');
  assert.deepEqual(r.json.favorites.map((f) => f.title), ['Beispiel', 'Hauptstadt']);

  r = await c.api('PATCH', `/favorites/categories/${cat.json.category.id}`, { name: 'Wissen', color: '#00ffaa' });
  assert.equal(r.json.category.name, 'Wissen');
  await c.api('DELETE', `/favorites/categories/${cat.json.category.id}`);
  r = await c.api('GET', '/favorites');
  assert.equal(r.json.favorites.find((f) => f.title === 'Hauptstadt').categoryId, null, 'Kategorie gelöscht → Favorit bleibt');

  r = await c.api('DELETE', `/favorites/${wiki.id}`);
  assert.equal(r.status, 200);
  assert.equal((await c.api('DELETE', `/favorites/${wiki.id}`)).status, 404);
});

test('Datentrennung: Nutzer sehen und ändern keine fremden Daten', async () => {
  const a = createClient(app.base);
  const b = createClient(app.base);
  await a.register('iris');
  await b.register('jack');
  const fav = (await a.api('POST', '/favorites', { url: 'https://example.com/' })).json.favorite;
  assert.equal((await b.api('PATCH', `/favorites/${fav.id}`, { title: 'Hack' })).status, 404);
  assert.equal((await b.api('DELETE', `/favorites/${fav.id}`)).status, 404);
  assert.equal((await b.api('GET', '/favorites')).json.favorites.length, 0);
  const cat = (await a.api('POST', '/favorites/categories', { name: 'Privat' })).json.category;
  const mine = (await b.api('POST', '/favorites', { url: 'https://example.com/' })).json.favorite;
  const r = await b.api('PATCH', `/favorites/${mine.id}`, { categoryId: cat.id });
  assert.equal(r.status, 400, 'Fremde Kategorie nicht zuweisbar');
});

test('Gespeicherte Seiten mit Notiz und Suche', async () => {
  const c = createClient(app.base);
  await c.register('kate');
  let r = await c.api('POST', '/saved', { title: 'Artikel', url: 'https://de.wikipedia.org/wiki/Mond#Abschnitt', note: 'später lesen' });
  assert.equal(r.status, 201);
  assert.equal(r.json.saved.url, 'https://de.wikipedia.org/wiki/Mond');
  assert.equal((await c.api('POST', '/saved', { title: 'Artikel', url: 'https://de.wikipedia.org/wiki/Mond' })).status, 409);
  r = await c.api('PATCH', `/saved/${r.json.saved.id}`, { note: 'gelesen' });
  assert.equal(r.json.saved.note, 'gelesen');
  assert.equal((await c.api('GET', '/saved?q=gelesen')).json.saved.length, 1);
  assert.equal((await c.api('GET', '/saved?q=nichtda')).json.saved.length, 0);
  const lookup = await c.api('GET', '/saved/by-url/lookup?url=' + encodeURIComponent('https://de.wikipedia.org/wiki/Mond'));
  assert.ok(lookup.json.saved);
  assert.equal((await c.api('DELETE', `/saved/${r.json.saved.id}`)).status, 200);
});

test('Verlauf & Suchverlauf: speichern, filtern, löschen, Datenschutz-Schalter', async () => {
  const c = createClient(app.base);
  await c.register('liam');
  assert.equal((await c.api('POST', '/history', { url: 'https://example.com/a', title: 'A' })).json.saved, true);
  assert.equal((await c.api('POST', '/history', { url: 'https://example.com/a', title: 'A2' })).json.saved, false, 'Duplikat < 30 s');
  await c.api('POST', '/history', { url: 'https://example.com/b', title: 'B' });
  let r = await c.api('GET', '/history');
  assert.equal(r.json.items.length, 2);
  r = await c.api('GET', '/history?q=B');
  assert.equal(r.json.items.length, 1);
  assert.equal((await c.api('GET', '/history/recent')).json.items.length, 2);
  await c.api('DELETE', `/history/${r.json.items[0].id}`);
  assert.equal((await c.api('GET', '/history')).json.items.length, 1);

  await c.api('POST', '/searches', { query: 'Katzen', engine: 'duckduckgo' });
  await c.api('POST', '/searches', { query: 'katzen', engine: 'bing' });
  await c.api('POST', '/searches', { query: 'Hunde', engine: 'bing' });
  r = await c.api('GET', '/searches');
  assert.equal(r.json.items.length, 2, 'Gleiche Suchen werden zusammengefasst');
  r = await c.api('GET', '/searches?q=kat');
  assert.equal(r.json.items.length, 1);
  assert.equal((await c.api('POST', '/searches', { query: 'x', engine: 'unbekannt' })).status, 400);

  await c.api('PUT', '/users/me/settings', { privacy: { saveHistory: false, saveSearches: false } });
  assert.equal((await c.api('POST', '/history', { url: 'https://example.com/c' })).json.saved, false);
  assert.equal((await c.api('POST', '/searches', { query: 'geheim', engine: 'bing' })).json.saved, false);
  assert.equal((await c.api('DELETE', '/history')).json.deleted, 1);
  assert.equal((await c.api('DELETE', '/searches')).json.deleted, 3);
});

test('Einstellungen: Teil-Updates, Validierung, Persistenz', async () => {
  const c = createClient(app.base);
  const reg = await c.register('mona');
  assert.equal(reg.json.user.settings.theme, 'nexus');
  let r = await c.api('PUT', '/users/me/settings', { theme: 'aurora', language: 'en', privacy: { collectStats: false } });
  assert.equal(r.status, 200);
  assert.equal(r.json.settings.theme, 'aurora');
  assert.equal(r.json.settings.privacy.collectStats, false);
  assert.equal(r.json.settings.privacy.saveHistory, true, 'Rest bleibt erhalten');
  assert.equal((await c.api('PUT', '/users/me/settings', { theme: 'neon-pink' })).status, 400);
  assert.equal((await c.api('PUT', '/users/me/settings', { hacker: true })).status, 400);
  r = await c.api('GET', '/users/me/settings');
  assert.equal(r.json.settings.language, 'en');
});

test('Profil: Anzeigename, Avatar-Upload mit Magic-Byte-Prüfung', async () => {
  const c = createClient(app.base);
  await c.register('nina');
  let r = await c.api('PATCH', '/users/me', { displayName: 'Nina N.' });
  assert.equal(r.json.user.displayName, 'Nina N.');
  assert.equal((await c.api('PATCH', '/users/me', { displayName: '' })).status, 400);

  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
  const bad = await c.raw('PUT', '/api/users/me/avatar', { rawBody: svg, headers: { 'content-type': 'image/png' } });
  assert.equal(bad.status, 400, 'Falsch deklariertes Bild wird abgelehnt');
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);
  const good = await c.raw('PUT', '/api/users/me/avatar', { rawBody: png, headers: { 'content-type': 'image/png' } });
  assert.equal(good.status, 200);
  assert.equal((await good.json()).user.avatarVersion, 1);
  const get = await c.raw('GET', '/api/users/me/avatar');
  assert.equal(get.headers.get('content-type'), 'image/png');
  assert.equal(get.headers.get('x-content-type-options'), 'nosniff');
  const huge = await c.raw('PUT', '/api/users/me/avatar', { rawBody: Buffer.concat([png, Buffer.alloc(400_000)]), headers: { 'content-type': 'image/png' } });
  assert.equal(huge.status, 413);
  r = await c.api('DELETE', '/users/me/avatar');
  assert.equal(r.json.user.avatarVersion, null);
});

test('Passwort ändern beendet andere Sitzungen; Sitzungsliste & Widerruf', async () => {
  const a = createClient(app.base);
  await a.register('olaf', 'sehr-sicheres-passwort');
  const b = createClient(app.base);
  await b.login('olaf', 'sehr-sicheres-passwort');
  let r = await a.api('GET', '/auth/sessions');
  assert.equal(r.json.sessions.length, 2);
  assert.equal(r.json.sessions.filter((s) => s.current).length, 1);
  const other = r.json.sessions.find((s) => !s.current);
  assert.equal((await a.api('DELETE', `/auth/sessions/${other.id}`)).status, 200);
  assert.equal((await b.api('GET', '/auth/me')).json.user, null, 'Widerrufene Sitzung ist ungültig');

  await b.login('olaf', 'sehr-sicheres-passwort');
  r = await a.api('POST', '/auth/password', { current: 'falsch-falsch-falsch', next: 'neues-sehr-sicheres-pw' });
  assert.equal(r.status, 400);
  assert.equal(r.json.error.details.fields.current, 'wrong_password');
  r = await a.api('POST', '/auth/password', { current: 'sehr-sicheres-passwort', next: 'neues-sehr-sicheres-pw' });
  assert.equal(r.status, 200);
  assert.equal((await b.api('GET', '/auth/me')).json.user, null);
  const c = createClient(app.base);
  assert.equal((await c.login('olaf', 'neues-sehr-sicheres-pw')).status, 200);
});

test('Datenexport und Konto löschen (mit Passwort)', async () => {
  const c = createClient(app.base);
  await c.register('paula', 'sehr-sicheres-passwort');
  await c.api('POST', '/favorites', { url: 'https://example.com/' });
  const exp = await c.api('GET', '/users/me/export');
  assert.equal(exp.status, 200);
  assert.equal(exp.json.favorites.length, 1);
  assert.ok(!JSON.stringify(exp.json).includes('password_hash'));
  assert.equal((await c.api('DELETE', '/users/me', { password: 'falsch-falsch-falsch' })).status, 400);
  assert.equal((await c.api('DELETE', '/users/me', { password: 'sehr-sicheres-passwort' })).status, 200);
  assert.equal(app.ctx.db.get("SELECT COUNT(*) AS n FROM users WHERE username = 'paula'").n, 0);
  assert.equal(app.ctx.db.get('SELECT COUNT(*) AS n FROM favorites WHERE user_id NOT IN (SELECT id FROM users)').n, 0, 'Kaskadierendes Löschen');
});

test('Statistik-Endpunkt aggregiert Aufrufe, Ladezeiten und Kategorien', async () => {
  const c = createClient(app.base);
  const reg = await c.register('quentin');
  const uid = reg.json.user.id;
  const now = Date.now();
  const ins = (host, cat, ms, ts) => app.ctx.db.run('INSERT INTO page_views (user_id, host, category, status, load_ms, bytes, ts) VALUES (?,?,?,?,?,?,?)', uid, host, cat, 200, ms, 1000, ts);
  ins('wikipedia.org', 'knowledge', 150, now - 1000);
  ins('wikipedia.org', 'knowledge', 450, now - 2000);
  ins('heise.de', 'tech', 1800, now - 86_400_000 * 2);
  ins('nasa.gov', 'science', 7000, now - 86_400_000 * 40);
  let r = await c.api('GET', '/stats?days=30&tz=0');
  assert.equal(r.status, 200);
  assert.equal(r.json.totals.views, 3);
  assert.equal(r.json.totals.domains, 2);
  assert.equal(r.json.daily.length, 30);
  assert.equal(r.json.daily.reduce((s, d) => s + d.views, 0), 3);
  assert.equal(r.json.topDomains[0].host, 'wikipedia.org');
  assert.equal(r.json.topDomains[0].label, 'Wikipedia');
  assert.deepEqual(r.json.categories.map((x) => x.category).sort(), ['knowledge', 'tech']);
  assert.equal(r.json.loadBuckets.reduce((s, b) => s + b.count, 0), 3);
  assert.equal(r.json.hours.length, 24);
  r = await c.api('GET', '/stats?days=365');
  assert.equal(r.json.totals.views, 4);
  assert.equal((await c.api('GET', '/stats?days=13')).status, 400);
});

test('Kontakt, Feedback, Domain-Anfrage und Admin-Postfach', async () => {
  const guest = createClient(app.base);
  let r = await guest.api('POST', '/contact', { name: 'Gast', email: 'gast@example.com', subject: 'Hallo', message: 'Das ist eine Testnachricht.' });
  assert.equal(r.status, 201);
  assert.equal((await guest.api('POST', '/contact', { name: 'Gast', email: 'keine-mail', subject: 'Hallo', message: 'Das ist eine Testnachricht.' })).status, 400);
  r = await guest.api('POST', '/contact', { name: 'Bot', email: 'bot@example.com', subject: 'Spam', message: 'Kaufe jetzt Pillen!!', website: 'http://spam' });
  assert.equal(r.status, 201, 'Honeypot: scheinbar erfolgreich');
  assert.equal(app.ctx.db.get("SELECT COUNT(*) AS n FROM messages WHERE subject = 'Spam'").n, 0, 'aber verworfen');
  assert.equal((await guest.api('POST', '/domain-request', { domain: 'example.org' })).status, 401);

  const user = createClient(app.base);
  await user.register('ruth');
  assert.equal((await user.api('POST', '/feedback', { category: 'idea', rating: 5, message: 'Sehr schön gemacht!' })).status, 201);
  assert.equal((await user.api('POST', '/feedback', { category: 'idea', rating: 9, message: 'Sehr schön gemacht!' })).status, 400);
  assert.equal((await user.api('POST', '/domain-request', { domain: 'https://www.neuedomain.org/pfad', reason: 'Bitte freigeben' })).status, 201);
  assert.equal(app.ctx.db.get("SELECT subject FROM messages WHERE kind = 'domain_request'").subject, 'www.neuedomain.org');

  app.ctx.db.run("UPDATE users SET role = 'admin' WHERE username = 'ruth'");
  const admin = createClient(app.base);
  await admin.login('ruth', 'correct-horse-battery').catch(() => {});
  // Passwort von register() als Default verwenden
  const a2 = createClient(app.base);
  const l = await a2.login('ruth', 'correct-horse-battery');
  assert.equal(l.status, 200);
  const msgs = await a2.api('GET', '/admin/messages');
  assert.equal(msgs.json.messages.length, 3);
  const unread = (await a2.api('GET', '/admin/overview')).json.unreadMessages;
  assert.equal(unread, 3);
  await a2.api('PATCH', `/admin/messages/${msgs.json.messages[0].id}`, { isRead: true });
  assert.equal((await a2.api('GET', '/admin/overview')).json.unreadMessages, 2);
  assert.equal((await a2.api('DELETE', `/admin/messages/${msgs.json.messages[0].id}`)).status, 200);
});

test('Admin: Whitelist verwalten wirkt sofort; Wartungsmodus sperrt Nicht-Admins', async () => {
  const admin = createClient(app.base);
  await admin.register('sven');
  app.ctx.db.run("UPDATE users SET role = 'admin' WHERE username = 'sven'");
  const user = createClient(app.base);
  await user.register('tina');

  assert.equal((await admin.api('POST', '/admin/domains', { domain: 'Neu-Seite.Example.Org/pfad', label: 'Neu', category: 'news' })).status, 201);
  assert.equal((await admin.api('POST', '/admin/domains', { domain: 'neu-seite.example.org' })).status, 409);
  assert.equal((await admin.api('POST', '/admin/domains', { domain: '127.0.0.1' })).status, 400);
  assert.equal((await admin.api('POST', '/admin/domains', { domain: 'x.example.org', category: 'bogus' })).status, 400);
  let list = (await user.api('GET', '/proxy/allowlist')).json.entries;
  assert.ok(list.find((e) => e.domain === 'neu-seite.example.org'));
  assert.equal((await user.api('POST', '/favorites', { url: 'https://neu-seite.example.org/' })).status, 201, 'sofort wirksam');
  assert.equal((await admin.api('PATCH', '/admin/domains/neu-seite.example.org', { enabled: false })).status, 200);
  assert.equal((await user.api('POST', '/favorites', { url: 'https://neu-seite.example.org/zwei' })).status, 400);
  assert.equal((await admin.api('DELETE', '/admin/domains/neu-seite.example.org')).status, 200);
  list = (await user.api('GET', '/proxy/allowlist')).json.entries;
  assert.ok(!list.find((e) => e.domain === 'neu-seite.example.org'));

  assert.equal((await admin.api('PUT', '/admin/maintenance', { enabled: true, message: 'Wir sind gleich zurück' })).status, 200);
  const blocked = await user.api('GET', '/favorites');
  assert.equal(blocked.status, 503);
  assert.equal(blocked.json.error.code, 'MAINTENANCE');
  assert.equal(blocked.json.error.details.message, 'Wir sind gleich zurück');
  assert.equal((await user.api('GET', '/meta')).json.maintenance.enabled, true);
  assert.equal((await admin.api('GET', '/favorites')).status, 200, 'Admins arbeiten weiter');
  await admin.api('PUT', '/admin/maintenance', { enabled: false, message: '' });
  assert.equal((await user.api('GET', '/favorites')).status, 200);

  const users = await admin.api('GET', '/admin/users');
  const tinaId = users.json.users.find((u) => u.username === 'tina').id;
  assert.equal((await admin.api('PATCH', `/admin/users/${tinaId}`, { status: 'disabled' })).status, 200);
  assert.equal((await user.api('GET', '/favorites')).status, 401, 'Gesperrte Nutzer verlieren die Sitzung');
  assert.ok((await admin.api('GET', '/admin/audit')).json.entries.length >= 3);
});

test('Wartungsmodus per Umgebungsvariable (forced)', async () => {
  const forced = await startApp({ config: { maintenanceEnv: true } });
  try {
    const c = createClient(forced.base);
    const m = await c.api('GET', '/meta');
    assert.equal(m.json.maintenance.enabled, true);
    assert.equal(m.json.maintenance.forced, true);
  } finally {
    await forced.close();
  }
});

test('Registrierung kann geschlossen werden', async () => {
  const closed = await startApp({ config: { registration: 'closed' } });
  try {
    const c = createClient(closed.base);
    const r = await c.register('zoe');
    assert.equal(r.status, 403);
    assert.equal(r.json.error.code, 'REGISTRATION_CLOSED');
  } finally {
    await closed.close();
  }
});

test('Vorschläge: nur für Angemeldete, Eingabe wird validiert', async () => {
  const guest = createClient(app.base);
  assert.equal((await guest.api('GET', '/proxy/suggest?q=abc')).status, 401);
  const c = createClient(app.base);
  await c.register('uwe');
  assert.equal((await c.api('GET', '/proxy/suggest?q=')).status, 400);
  assert.equal((await c.api('GET', '/proxy/suggest?q=abc&engine=evil')).status, 400);
  const r = await c.api('GET', '/proxy/suggest?q=nexus&engine=duckduckgo');
  assert.equal(r.status, 200);
  assert.ok(Array.isArray(r.json.suggestions));
});

test('SPA-Fallback: bekannte Routen 200, unbekannte 404, Assets 404', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const idx = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'public', 'index.html');
  assert.ok(fs.existsSync(idx));
  assert.equal((await fetch(app.base + '/browser')).status, 200);
  assert.equal((await fetch(app.base + '/faq')).status, 200);
  assert.equal((await fetch(app.base + '/gibt/es/nicht')).status, 404);
  assert.equal((await fetch(app.base + '/fehlt.js')).status, 404);
  const res = await fetch(app.base + '/');
  assert.match(res.headers.get('content-security-policy'), /script-src 'self'/);
  assert.equal(res.headers.get('x-frame-options'), 'DENY');
});
