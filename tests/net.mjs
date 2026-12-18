// Mehrspieler-Test: zwei Browser verbinden sich über den echten Relay, spielen ein Match und müssen denselben Spielstand berechnen
import { chromium } from 'playwright';
import { preview } from 'vite';
import { mkdirSync } from 'node:fs';
const PORT = 4174; mkdirSync('e2e-out', { recursive: true });
const srv = await preview({ preview: { port: PORT, strictPort: true, host: 'localhost' } });
const errors = []; let code = 0;
const ok = (c, m) => { console.log(c ? '✓' : '✗', m); if (!c) { code = 1; } };
try {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const open = async (name) => {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 600 }, ignoreHTTPSErrors: true }); const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(name + ': ' + e)); page.on('console', (m) => { if (m.type() === 'error' && !/favicon|GPU stall|WebGL/.test(m.text())) errors.push(name + ': ' + m.text()); });
    await page.goto(`http://localhost:${PORT}/brawl/?guest=1`); await page.waitForFunction(() => window.__brawlReady === true && window.__app?.p, null, { timeout: 30000 });
    await page.evaluate((n) => { window.__app.p.name = n; document.querySelectorAll('.modal-back').forEach((m) => m.remove()); window.__app.go('modes'); }, name);
    return page;
  };
  const room = 'T' + Math.random().toString(36).slice(2, 6).toUpperCase();
  const A = await open('Alice'); const B = await open('Bob');
  const join = async (page) => {
    await page.waitForTimeout(1500); await page.evaluate(() => document.querySelectorAll('.modal-back').forEach((m) => m.remove()));
    await page.click('.mode-grid .mcard >> nth=0'); await page.waitForSelector('.mode-sheet .code');
    await page.fill('.mode-sheet .code', room); await page.click('.mode-sheet button:has-text("Raum")');
  };
  await join(A); await A.waitForSelector('.lobby .lb-code b', { timeout: 20000 });
  ok((await A.textContent('.lobby .lb-code b')) === room, 'Alice im Raum ' + room);
  await join(B); await B.waitForSelector('.lobby .lb-code b', { timeout: 20000 });
  await A.waitForFunction(() => document.querySelectorAll('.lobby .lb-p').length === 2, null, { timeout: 15000 });
  await B.waitForFunction(() => document.querySelectorAll('.lobby .lb-p').length === 2, null, { timeout: 15000 });
  ok(true, 'beide sehen 2 Spieler in der Lobby');
  await A.screenshot({ path: 'e2e-out/net-lobby.png' });
  ok(!(await B.$('.lobby .btn.green')), 'Gast hat keinen Start-Knopf');
  await A.click('.lobby .btn.green');
  for (const [n, p] of [['Alice', A], ['Bob', B]]) await p.waitForFunction(() => window.__match?.net && window.__match.sim.tick > 30, null, { timeout: 40000 }).catch(() => errors.push(n + ' Match startet nicht'));
  ok(await A.evaluate(() => !!window.__match?.net) && await B.evaluate(() => !!window.__match?.net), 'beide Matches laufen im Netzmodus');
  const names = async (p) => p.evaluate(() => window.__match.sim.players.filter((x) => x.isHuman).map((x) => x.name).sort().join(','));
  ok((await names(A)) === 'Alice,Bob' && (await names(B)) === 'Alice,Bob', 'zwei menschliche Spieler: ' + await names(A));
  // Steuern: A läuft nach rechts, B nach links
  await A.keyboard.down('d'); await B.keyboard.down('a');
  for (const p of [A, B]) await p.waitForFunction(() => window.__match.sim.phase === 'play' && window.__match.sim.tick > 260, null, { timeout: 90000 });
  await A.keyboard.press('Space'); await B.keyboard.press('Space');
  await A.waitForTimeout(5000);
  const snap = (p) => p.evaluate(() => ({ tick: window.__match.sim.tick, hashes: [...window.__match.net.ls.hashes], desync: window.__match.net.ls.desynced, me: window.__match.me.name, pos: window.__match.sim.players.filter((x) => x.isHuman).map((x) => [x.name, +x.x.toFixed(2), +x.y.toFixed(2)]) }));
  const sa = await snap(A), sb = await snap(B);
  console.log('Alice Tick', sa.tick, sa.pos.join(' | ')); console.log('Bob   Tick', sb.tick, sb.pos.join(' | '));
  ok(sa.tick > 300 && sb.tick > 300, 'beide Simulationen laufen (' + sa.tick + ' / ' + sb.tick + ')');
  const hb = new Map(sb.hashes); const common = sa.hashes.filter(([k]) => hb.has(k));
  ok(common.length >= 3 && common.every(([k, v]) => hb.get(k) === v), `Zustands-Hashes identisch (${common.length} Vergleichspunkte)`);
  ok(!sa.desync && !sb.desync, 'keine Desync-Meldung');
  ok(sa.me === 'Alice' && sb.me === 'Bob', 'jeder steuert seinen eigenen Brawler');
  await A.screenshot({ path: 'e2e-out/net-alice.png' }); await B.screenshot({ path: 'e2e-out/net-bob.png' });
  // Bob verlässt das Match → Alice läuft weiter
  const t0 = (await snap(A)).tick;
  await B.evaluate(() => window.__match.quit(true));
  await A.waitForTimeout(3000);
  const t1 = (await snap(A)).tick;
  ok(t1 > t0 + 30, `nach Austritt läuft das Match weiter (${t0} → ${t1})`);
  ok(await B.evaluate(() => !window.__app.match), 'Bob ist zurück im Menü');
  // Ergebnisbildschirm (lokaler Spieler = Alice, kein Trophäenwechsel bei Online-Matches)
  const tr0 = await A.evaluate(() => window.__app.p.brawlers[window.__app.p.selected].trophies);
  await A.evaluate(() => window.__match.sim.finish(0));
  await A.waitForSelector('.results .rs-card', { timeout: 20000 });
  ok((await A.textContent('.results .rs-row.me .nm')).includes('Alice') && !(await A.$('.results button:has-text("Nochmal")')), 'Ergebnis zeigt Alice als eigenen Spieler, kein „Nochmal“');
  ok((await A.evaluate(() => window.__app.p.brawlers[window.__app.p.selected].trophies)) === tr0, 'Online-Matches ändern keine Trophäen');
  await A.screenshot({ path: 'e2e-out/net-results.png' });
  // Schnelles Match: zwei Suchende landen im selben Raum
  const C = await open('Cleo'); const D = await open('Dan');
  const quick = async (page) => { await page.waitForTimeout(1500); await page.evaluate(() => document.querySelectorAll('.modal-back').forEach((m) => m.remove())); await page.click('.mode-grid .mcard >> nth=0'); await page.waitForSelector('.mode-sheet .code'); await page.click('.mode-sheet button:has-text("Schnelles Match")'); await page.waitForSelector('.lobby .lb-code b', { timeout: 20000 }); return page.textContent('.lobby .lb-code b'); };
  const qc = await quick(C); const qd = await quick(D);
  ok(qc === qd && qc.length === 5, 'Schnelles Match: gleicher Raum ' + qc);
  await C.waitForFunction(() => document.querySelectorAll('.lobby .lb-p').length === 2, null, { timeout: 15000 });
  ok(true, 'Schnelles Match: beide in der Lobby');
  await browser.close();
  if (errors.length) { console.log('Fehler:', [...new Set(errors)].slice(0, 8)); code = 1; }
} catch (e) { console.error(e); code = 1; }
await srv.httpServer.close(); process.exit(code);
