import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import dns from 'node:dns';
import { startApp, startUpstream, createClient, allow, proxyPath } from './helpers.js';

let app;
let up;
let client;
let ticket;

before(async () => {
  app = await startApp();
  up = await startUpstream();
  allow(app.ctx, 'localhost');
  client = createClient(app.base);
  const reg = await client.register('proxyuser');
  assert.equal(reg.status, 201);
  const t = await client.api('GET', '/proxy/ticket');
  ticket = t.json.ticket;
});

after(async () => {
  await up.close();
  await app.close();
});

const get = (url, headers = {}) => fetch(app.base + proxyPath(ticket, url), { redirect: 'manual', headers });

test('HTML wird bereinigt und auf den Proxy umgeschrieben', async () => {
  const res = await get(up.url('/page'));
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(res.headers.get('content-security-policy'), /sandbox allow-scripts allow-forms/);
  assert.match(res.headers.get('content-security-policy'), /script-src 'nonce-/);
  assert.equal(res.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.ok(!res.headers.has('set-cookie'), 'Cookies der Zielseite dürfen nicht durchgereicht werden');
  assert.ok(!/evil\.js/.test(html), 'Fremde Skripte entfernt');
  assert.ok(!/document\.cookie/.test(html), 'Inline-Skripte entfernt');
  assert.ok(!/onload=/.test(html), 'Event-Handler entfernt');
  assert.ok(!/javascript:/.test(html), 'javascript:-Links entfernt');
  assert.ok(!/<iframe/i.test(html), 'iframes entfernt');
  assert.ok(!/doubleclick/.test(html), 'Tracker-Pixel entfernt');
  assert.match(html, new RegExp(`href="/p/${ticket.replace(/\./g, '\\.')}/http/localhost:${up.port}/other\\?x=1"`));
  assert.match(html, /\/p\/[^"]+\/https\/elsewhere\.example\.net\/x/);
  assert.match(html, /srcset="\/p\/[^"]+\/img\.png 1x, \/p\/[^"]+\/img2\.png 2x"/);
  assert.match(html, /action="\/p\/[^"]+\/search"/);
  assert.match(html, /url\(&quot;\/p\/[^&]+bg\.png&quot;\)/);
  const nonce = /<script nonce="([^"]+)"/.exec(html)?.[1];
  assert.ok(nonce, 'Eigene Runtime mit Nonce vorhanden');
  assert.equal((html.match(/<script/g) || []).length, 1, 'Genau ein Skript (die Runtime)');
});

test('CSS wird umgeschrieben, gefährliche Konstrukte entfernt', async () => {
  const res = await get(up.url('/style.css'));
  const css = await res.text();
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/css/);
  assert.match(css, /url\("\/p\/[^"]+\/bg\.png"\)/);
  assert.match(css, /@import "\/p\/[^"]+\/more\.css"/);
  assert.ok(!/behavior\s*:/.test(css));
});

test('Bilder werden durchgereicht', async () => {
  const res = await get(up.url('/img.png'));
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'image/png');
  assert.equal((await res.arrayBuffer()).byteLength, 8);
});

test('Weiterleitungen werden nicht serverseitig gefolgt, sondern umgeschrieben', async () => {
  const res = await get(up.url('/redirect'));
  assert.equal(res.status, 302);
  assert.match(res.headers.get('location'), new RegExp(`^/p/[^/]+/http/localhost:${up.port}/other\\?from=redirect$`));
});

test('Weiterleitung auf interne Adresse landet im Proxy erneut bei der Prüfung', async () => {
  const redirect = await get(up.url('/redirect-internal'));
  assert.equal(redirect.status, 302);
  const next = await fetch(app.base + redirect.headers.get('location'), { redirect: 'manual' });
  assert.ok([403, 400].includes(next.status));
  const body = await next.text();
  assert.match(body, /IP_LITERAL|BAD_PORT|NOT_ALLOWED|INTERNAL_HOST/);
});

test('Nicht freigegebene Domains werden mit Fehlerseite abgelehnt', async () => {
  const res = await fetch(app.base + proxyPath(ticket, 'https://nicht-erlaubt.example.org/'), { redirect: 'manual' });
  assert.equal(res.status, 403);
  const html = await res.text();
  assert.match(html, /NOT_ALLOWED/);
  assert.match(html, /nicht-erlaubt\.example\.org/);
  assert.match(html, /data-nexus-action="request-domain"/);
});

test('Subdomain-Match nur an Label-Grenzen', async () => {
  allow(app.ctx, 'example.net');
  const ok = await fetch(app.base + proxyPath(ticket, 'https://sub.example.net/'), { redirect: 'manual' });
  assert.notEqual(ok.status, 403, 'Subdomain einer freigegebenen Domain ist erlaubt');
  const evil = await fetch(app.base + proxyPath(ticket, 'https://evilexample.net/'), { redirect: 'manual' });
  assert.equal(evil.status, 403);
});

test('Blockliste gewinnt auch bei freigegebener Domain', async () => {
  allow(app.ctx, 'doubleclick.net');
  const res = await fetch(app.base + proxyPath(ticket, 'https://ads.doubleclick.net/x'), { redirect: 'manual' });
  assert.equal(res.status, 403);
  assert.match(await res.text(), /BLOCKED/);
});

test('Ungültiges/abgelaufenes Ticket', async () => {
  const bad = await fetch(app.base + proxyPath('abcdefghijkl.mnopqrstuvwx', up.url('/page')), { redirect: 'manual' });
  assert.equal(bad.status, 401);
  assert.match(await bad.text(), /TICKET_INVALID/);
  const expired = app.ctx.tickets.issue({ uid: 1 }, Date.now() - 20 * 3600 * 1000);
  const res = await fetch(app.base + proxyPath(expired, up.url('/page')), { redirect: 'manual' });
  assert.equal(res.status, 401);
  assert.match(await res.text(), /TICKET_EXPIRED/);
});

test('Manipuliertes Ticket wird abgelehnt', async () => {
  const [payload, sig] = ticket.split('.');
  const forged = Buffer.from(JSON.stringify({ u: 999, e: 9999999999, l: 'de' })).toString('base64url') + '.' + sig;
  const res = await fetch(app.base + proxyPath(forged, up.url('/page')), { redirect: 'manual' });
  assert.equal(res.status, 401);
  assert.ok(payload.length > 0);
});

test('Nur GET/HEAD – POST wird mit verständlicher Seite abgelehnt', async () => {
  const res = await fetch(app.base + proxyPath(ticket, up.url('/page')), { method: 'POST', body: 'a=b', headers: { 'content-type': 'application/x-www-form-urlencoded' } });
  assert.equal(res.status, 405);
  assert.match(await res.text(), /METHOD_NOT_ALLOWED/);
});

test('Skripte, Binärdateien und unbekannte Typen werden nicht geladen', async () => {
  for (const p of ['/js', '/bin']) {
    const res = await get(up.url(p));
    assert.equal(res.status, 415, p);
    assert.match(await res.text(), /UNSUPPORTED_TYPE/);
  }
});

test('Sub-Ressourcen-Fehler liefern keinen HTML-Body', async () => {
  const res = await get(up.url('/js'), { 'sec-fetch-dest': 'script' });
  assert.equal(res.status, 415);
  assert.equal((await res.text()).length, 0);
});

test('Größenlimit wird erzwungen', async () => {
  const res = await get(up.url('/big'));
  assert.equal(res.status, 413);
  assert.match(await res.text(), /TOO_LARGE/);
});

test('Dekompressions-Bombe wird gestoppt', async () => {
  const res = await get(up.url('/bomb'));
  assert.equal(res.status, 413);
});

test('Zeitlimit greift', async () => {
  const t0 = Date.now();
  const res = await get(up.url('/slow'));
  assert.equal(res.status, 504);
  assert.ok(Date.now() - t0 < 3900);
  assert.match(await res.text(), /UPSTREAM_TIMEOUT/);
});

test('gzip und Zeichensätze werden korrekt dekodiert', async () => {
  const gz = await (await get(up.url('/gz'))).text();
  assert.match(gz, /komprimiert äöü/);
  const latin = await (await get(up.url('/latin1'))).text();
  assert.match(latin, /Grüße/);
});

test('SVG wird ohne Skript-Rechte ausgeliefert', async () => {
  const res = await get(up.url('/svg'));
  assert.equal(res.status, 200);
  const csp = res.headers.get('content-security-policy');
  assert.match(csp, /^sandbox;/);
  assert.ok(!/allow-scripts/.test(csp));
});

test('Keine Cookies, kein Referer, keine Client-IP zum Upstream', async () => {
  const res = await get(up.url('/echo-headers'), { cookie: 'nexus_sid=geheim', referer: 'https://app.example/', 'x-forwarded-for': '1.2.3.4' });
  const echoed = await res.json();
  assert.ok(!echoed.cookie);
  assert.ok(!echoed.referer);
  assert.ok(!echoed['x-forwarded-for']);
  assert.match(echoed['user-agent'], /NexusProxy/);
});

test('Seitenaufrufe werden mit Ladezeit erfasst (nur Dokument-Navigation)', async () => {
  const before = app.ctx.db.get('SELECT COUNT(*) AS n FROM page_views').n;
  await get(up.url('/other'), { 'sec-fetch-dest': 'iframe' });
  await get(up.url('/img.png'), { 'sec-fetch-dest': 'image' });
  const after = app.ctx.db.get('SELECT COUNT(*) AS n FROM page_views').n;
  assert.equal(after - before, 1);
  const row = app.ctx.db.get('SELECT * FROM page_views ORDER BY id DESC LIMIT 1');
  assert.equal(row.host, 'localhost');
  assert.ok(row.load_ms >= 0 && row.bytes > 0);
});

test('Statistik-Opt-out: keine Erfassung bei deaktivierter Statistik', async () => {
  await client.api('PUT', '/users/me/settings', { privacy: { collectStats: false } });
  const before = app.ctx.db.get('SELECT COUNT(*) AS n FROM page_views').n;
  await get(up.url('/other'), { 'sec-fetch-dest': 'iframe' });
  assert.equal(app.ctx.db.get('SELECT COUNT(*) AS n FROM page_views').n, before);
  await client.api('PUT', '/users/me/settings', { privacy: { collectStats: true } });
});

test('Wartungsmodus sperrt den Proxy', async () => {
  app.ctx.setMaintenance({ enabled: true, message: 'Update' });
  const res = await get(up.url('/page'));
  assert.equal(res.status, 503);
  assert.match(await res.text(), /MAINTENANCE/);
  app.ctx.setMaintenance({ enabled: false, message: '' });
});

test('Gesperrte Benutzer verlieren sofort den Proxy-Zugang', async () => {
  const other = createClient(app.base);
  await other.register('blocked1');
  const t = (await other.api('GET', '/proxy/ticket')).json.ticket;
  const ok = await fetch(app.base + proxyPath(t, up.url('/other')), { redirect: 'manual' });
  assert.equal(ok.status, 200);
  app.ctx.db.run("UPDATE users SET status = 'disabled' WHERE username = 'blocked1'");
  const denied = await fetch(app.base + proxyPath(t, up.url('/other')), { redirect: 'manual' });
  assert.equal(denied.status, 401);
});

test('Strikter Modus: Port-, IP- und interne Hostnamen-Sperren', async () => {
  const strict = await startApp({ strict: true });
  try {
    allow(strict.ctx, 'example.org');
    const c = createClient(strict.base);
    await c.register('strictuser');
    const tk = (await c.api('GET', '/proxy/ticket')).json.ticket;
    const check = async (url, code) => {
      const res = await fetch(strict.base + proxyPath(tk, url), { redirect: 'manual' });
      const body = await res.text();
      assert.ok(res.status >= 400, `${url} -> ${res.status}`);
      assert.match(body, new RegExp(code), `${url} sollte ${code} liefern`);
    };
    await check('https://example.org:8443/', 'BAD_PORT');
    await check('https://127.0.0.1/', 'IP_LITERAL');
    await check('https://169.254.169.254/latest/meta-data/', 'IP_LITERAL');
    await check('https://[::1]/', 'BAD_URL|IP_LITERAL');
    await check('https://localhost/', 'INTERNAL_HOST');
    await check('https://intranet/', 'INTERNAL_HOST');
    await check('https://printer.local/', 'INTERNAL_HOST');
    await check('https://2130706433/', 'IP_LITERAL|BAD_URL');
    await check('https://0x7f.1/', 'IP_LITERAL|BAD_URL');
  } finally {
    await strict.close();
  }
});

test('DNS-Rebinding: Domain, die auf private Adresse auflöst, wird blockiert', async (t) => {
  const strict = await startApp({ strict: true });
  const real = dns.lookup;
  t.mock.method(dns, 'lookup', (host, opts, cb) => {
    if (typeof opts === 'function') {
      cb = opts;
      opts = {};
    }
    if (host === 'rebind.example.org') return cb(null, [{ address: '10.0.0.5', family: 4 }]);
    if (host === 'mixed.example.org') return cb(null, [{ address: '93.184.216.34', family: 4 }, { address: '127.0.0.1', family: 4 }]);
    return real(host, opts, cb);
  });
  try {
    allow(strict.ctx, 'example.org');
    const c = createClient(strict.base);
    await c.register('rebinder');
    const tk = (await c.api('GET', '/proxy/ticket')).json.ticket;
    for (const host of ['rebind.example.org', 'mixed.example.org']) {
      const res = await fetch(strict.base + proxyPath(tk, `https://${host}/`), { redirect: 'manual' });
      assert.equal(res.status, 403, host);
      assert.match(await res.text(), /SSRF_BLOCKED/);
    }
  } finally {
    await strict.close();
  }
});
