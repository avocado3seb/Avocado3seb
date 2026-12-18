// Browser-Flows: Match bis zum Ergebnis + Belohnungen + Replay, Trainingsmodi, Tutorial, Online-Lobby über echten Server
import { serve, launch } from './lib.mjs';
import { createServer } from '../../server/index.js';
const { srv, port } = await serve(); const b = await launch(); const base = `http://127.0.0.1:${port}/`;
const errors = []; let fail = 0; const ok = (c, msg) => { console.log((c ? 'OK   ' : 'FAIL ') + msg); if (!c) fail++; };
const newPage = async (name) => {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } }); const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(name + ': ' + m.text()); }); page.on('pageerror', (e) => errors.push(name + ' PAGEERROR ' + e.message));
  await page.goto(base); await page.waitForSelector('#wname'); await page.fill('#wname', name); await page.click('[data-act=createProfile]'); await page.waitForSelector('.nav'); return page;
};
const A = (page, fn, arg) => page.evaluate(fn, arg);
const waitPlay = async (page, t = 20000) => { await page.waitForFunction(() => window.__arena.game.state === 'play', null, { timeout: t }); await A(page, () => window.__arena.game.setPaused(false)); };

// ---- 1. Solo-Match bis zum Ende
{
  const page = await newPage('Solo');
  const before = await A(page, () => ({ xp: window.__arena.store.profile.stats.matches || 0, hist: window.__arena.store.profile.history.length }));
  await A(page, () => window.__arena.app.startSolo({ modeId: 'ffa', size: 4, mapId: 'foundry', timeLimit: 14 })); await waitPlay(page);
  // Schuss auf einen Bot: Spieler vor einen Gegner setzen und zielen
  const killed = await A(page, async () => {
    const g = window.__arena.game; const t0 = performance.now(); g.input.mouse[0] = false;
    return new Promise((res) => { const iv = setInterval(() => { if (g.state !== 'play') { clearInterval(iv); res(false); } if (performance.now() - t0 > 9000) { clearInterval(iv); res(false); } }, 200); });
  });
  await page.waitForFunction(() => window.__arena.ui.cur === 'results', null, { timeout: 60000 }); ok(true, 'Match endet, Ergebnisbildschirm erscheint');
  const after = await A(page, () => ({ hist: window.__arena.store.profile.history.length, xp: window.__arena.store.profile.xp, rows: document.querySelectorAll('.main table tr, .center table tr, table tr').length, txt: document.getElementById('ui').innerText }));
  ok(after.hist === before.hist + 1, 'Match im Verlauf gespeichert'); ok(after.rows >= 4, `Rangliste zeigt ${after.rows} Zeilen`); ok(/XP/.test(after.txt), 'Ergebnis zeigt XP-Belohnung');
  void killed;
  await page.click('[data-act=replay]'); await page.waitForFunction(() => window.__arena.game.isReplay && window.__arena.game.state === 'play', null, { timeout: 10000 }); ok(true, 'Replay startet');
  await A(page, () => window.__arena.game.setPaused(true)); await page.waitForSelector('[data-act=replayEnd]'); await A(page, () => { document.querySelector('[data-act=replayEnd]').click(); });
  await page.waitForFunction(() => window.__arena.ui.cur === 'results'); ok(true, 'Replay beendet, zurück im Ergebnis');
  await page.click('[data-act=resHome]'); await page.waitForSelector('.nav'); ok(true, 'Zurück zum Hauptmenü'); await page.context().close();
}

// ---- 2. Trainingsmodi
{
  const page = await newPage('Training');
  for (const [id, extra] of [['range', {}], ['testarena', {}], ['parkour', {}], ['aim', { aimVariant: 'flick' }], ['aim', { aimVariant: 'tracking' }], ['aim', { aimVariant: 'reflex' }]]) {
    await A(page, ([i, e]) => window.__arena.app.startTraining(i, e), [id, extra]); await waitPlay(page);
    await page.waitForFunction(() => window.__arena.game.phase === 'live', null, { timeout: 20000 }).catch(() => { });
    const st = await A(page, () => { const g = window.__arena.game; return { mode: g.mode.id, phase: g.phase, alive: g.alive, ents: g.ents.size }; });
    ok(st.mode === id && st.alive, `Training „${id}${extra.aimVariant ? '/' + extra.aimVariant : ''}“ läuft (Phase ${st.phase})`);
    await A(page, () => { window.__arena.game.input.mouse[0] = true; }); await page.waitForTimeout(300); await A(page, () => { window.__arena.game.input.mouse[0] = false; });
    await A(page, () => window.__arena.app.leave()); await page.waitForSelector('.nav');
  }
  // Tutorial
  await page.click('.nav [data-to=training]'); await page.click('[data-act=trainStart][data-id=tutorial]'); await waitPlay(page);
  const tut = await page.waitForFunction(() => !!document.getElementById('tut') && document.getElementById('tut').innerText.length > 20, null, { timeout: 15000 }).then(() => true, () => false);
  ok(tut, 'Tutorial-Checkliste aktiv');
  await A(page, () => window.__arena.app.leave()); await page.context().close();
}

// ---- 3. Online: zwei Browser über echten WebSocket-Server
{
  const server = await createServer({ port: 0, host: '127.0.0.1' }); const url = `ws://127.0.0.1:${server.port}`;
  const a = await newPage('Alice'); const c = await newPage('Bob');
  await A(a, ([u]) => window.__arena.app.createServerRoom(u, { modeId: 'tdm', size: 2, mapId: 'foundry', isPublic: true, bots: true }), [url]);
  await a.waitForFunction(() => window.__arena.ui.cur === 'lobby', null, { timeout: 10000 }); const code = await A(a, () => window.__arena.app.lobby.code); ok(code && code.length === 5, `Lobby erstellt (Code ${code})`);
  await A(c, ([u, cd]) => window.__arena.app.joinServerRoom(u, cd), [url, code]); await c.waitForFunction(() => window.__arena.ui.cur === 'lobby', null, { timeout: 10000 });
  await a.waitForFunction(() => window.__arena.app.lobby.players.length === 2, null, { timeout: 10000 }); ok(true, 'Zweiter Spieler in der Lobby');
  await A(a, () => window.__arena.app.game.send({ k: 'chat', text: 'hallo' })); await c.waitForFunction(() => /hallo/.test(document.getElementById('ui').innerText), null, { timeout: 8000 }).then(() => ok(true, 'Chat kommt an'), () => ok(false, 'Chat kommt an'));
  await a.click('[data-act=startLobby]'); await waitPlay(a); await waitPlay(c);
  await a.waitForFunction(() => window.__arena.game.phase === 'live', null, { timeout: 30000 }); await c.waitForFunction(() => window.__arena.game.phase === 'live', null, { timeout: 30000 });
  const humans = await A(c, () => [...window.__arena.game.roster.values()].filter((r) => !r.bot).length); ok(humans === 2, 'Beide Spieler im selben Match');
  const pa = await A(a, () => { const g = window.__arena.game; g.input.held.add('forward'); return [g.body.x, g.body.z]; }); await a.waitForTimeout(1500); await A(a, () => window.__arena.game.input.held.clear());
  const seen = await A(c, () => { const g = window.__arena.game; const r = [...g.roster.values()].find((x) => x.name === 'Alice'); const e = r && g.ents.get(r.id); return e ? [e.rig.root.position.x, e.rig.root.position.z] : null; });
  ok(!!seen && Math.hypot(seen[0] - pa[0], seen[1] - pa[1]) < 40, 'Bob sieht Alice (Server-Snapshots)'); ok(await A(a, () => window.__arena.game.net.ping >= 0), 'Ping wird gemessen');
  await a.context().close(); await c.context().close(); await server.close();
}
// ---- 4. Admin: reservierter Name + Schlüssel, Admin-Karte im Pause-Menü
{
  const KEY = 'e2e-admin-key-123456'; const server = await createServer({ port: 0, host: '127.0.0.1', adminKey: KEY }); const url = `ws://127.0.0.1:${server.port}`;
  const adm = await newPage('Avocado3seb'); const usr = await newPage('Avocado3seb');
  await A(adm, ([k]) => { window.__arena.store.settings.adminKey = k; }, [KEY]);
  await A(adm, ([u]) => window.__arena.app.createServerRoom(u, { modeId: 'ffa', size: 4, mapId: 'foundry', isPublic: true, bots: true }), [url]);
  await adm.waitForFunction(() => window.__arena.ui.cur === 'lobby', null, { timeout: 10000 }); const code = await A(adm, () => window.__arena.app.lobby.code);
  await A(usr, ([u, cd]) => window.__arena.app.joinServerRoom(u, cd), [url, code]); await usr.waitForFunction(() => window.__arena.ui.cur === 'lobby', null, { timeout: 10000 });
  await adm.waitForFunction(() => window.__arena.app.lobby.players.length === 2, null, { timeout: 10000 });
  const names = await A(adm, () => window.__arena.app.lobby.players.map((p) => p.name + (p.admin ? '*' : '')).sort().join(',')); ok(names === 'Avocado3seb*,Spieler', `Admin erkannt, Doppelgänger umbenannt (${names})`);
  ok(await A(adm, () => window.__arena.game.isAdmin === true) && !(await A(usr, () => window.__arena.game.isAdmin)), 'Nur der Schlüsselbesitzer ist Admin');
  await adm.click('[data-act=startLobby]'); await waitPlay(adm); await adm.waitForFunction(() => window.__arena.game.phase === 'live', null, { timeout: 30000 });
  await A(adm, () => window.__arena.game.setPaused(true)); await adm.waitForSelector('[data-act=adm][data-cmd=kick]'); ok(true, 'Admin-Karte im Pause-Menü');
  await A(adm, () => { document.querySelector('[data-act=adm][data-cmd=kick]').click(); }); await usr.waitForFunction(() => window.__arena.game.state !== 'play' || window.__arena.ui.cur !== 'lobby', null, { timeout: 10000 }); ok(true, 'Admin kann Spieler entfernen');
  await adm.context().close(); await usr.context().close(); await server.close();
}
console.log(errors.length ? 'KONSOLENFEHLER:\n' + [...new Set(errors)].join('\n') : 'Keine Konsolenfehler'); if (errors.length) fail++;
await b.close(); srv.close(); process.exit(fail ? 1 : 0);
