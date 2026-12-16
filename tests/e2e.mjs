// E2E-Smoketest: baut-Ergebnis (dist) per Vite-Preview ausliefern und im Browser prüfen
import { chromium } from 'playwright';
import { preview } from 'vite';
import { mkdirSync } from 'node:fs';
const PORT = 4173;
mkdirSync('e2e-out', { recursive: true });
const srv = await preview({ preview: { port: PORT, strictPort: true, host: 'localhost' } });
const wait = async () => { for (let i = 0; i < 50; i++) { try { const r = await fetch(`http://localhost:${PORT}/brawl/`); if (r.ok) return; } catch {} await new Promise((r) => setTimeout(r, 300)); } throw new Error('Server startet nicht'); };
let code = 0;
try {
  await wait();
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  // 1) Willkommensbildschirm -> Profil anlegen
  await page.goto(`http://localhost:${PORT}/brawl/`);
  await page.waitForFunction(() => window.__brawlReady === true, null, { timeout: 30000 });
  await page.waitForSelector('.welcome', { timeout: 10000 });
  await page.fill('.welcome input', 'Tester');
  await page.screenshot({ path: 'e2e-out/welcome.png' });
  await page.click('.welcome .btn.green');
  await page.waitForFunction(() => window.__app?.p?.name === 'Tester', null, { timeout: 10000 });
  await page.waitForTimeout(800);
  await page.evaluate(() => document.querySelectorAll('.modal-back').forEach((m) => m.remove()));
  await page.screenshot({ path: 'e2e-out/home.png' });
  // 2) Alle Menüs öffnen
  const screens = [['modes'], ['brawlers'], ['brawlers', { id: 3 }], ['shop'], ['shop', { tab: 'skins' }], ['path', { tab: 'quests' }], ['path', { tab: 'road' }], ['path', { tab: 'pass' }], ['path', { tab: 'challenges' }], ['path', { tab: 'ach' }], ['social', { tab: 'friends' }], ['social', { tab: 'clan' }], ['social', { tab: 'rank' }], ['social', { tab: 'events' }], ['more'], ['settings'], ['settings', { tab: 'data' }], ['profile'], ['campaign'], ['editor'], ['skinEditor'], ['news'], ['help'], ['home']];
  for (const [id, params] of screens) {
    await page.evaluate(([id, params]) => { document.querySelectorAll('.modal-back').forEach((m) => m.remove()); window.__app.go(id, params || {}); }, [id, params]);
    const ok = await page.evaluate(() => window.__app.screenEl.children.length > 0); if (!ok) { errors.push('Leerer Screen: ' + id); }
  }
  await page.screenshot({ path: 'e2e-out/menus.png' });
  // 3) Match starten und beenden
  for (const mode of ['training', 'gemgrab']) {
    await page.evaluate((m) => window.__app.play(m), mode);
    await page.waitForFunction(() => window.__match?.sim?.phase, null, { timeout: 30000 });
    await page.waitForTimeout(4000);
    const ticks = await page.evaluate(() => window.__match.sim.tick); if (!(ticks > 10)) errors.push('Match läuft nicht (' + mode + ')');
    await page.screenshot({ path: `e2e-out/match-${mode}.png` });
    await page.evaluate(() => { const s = window.__match.sim; s.finish(s.players.find((p) => p.isHuman).team); });
    await page.waitForSelector('.results', { timeout: 30000 });
    await page.screenshot({ path: `e2e-out/result-${mode}.png` });
    await page.evaluate(() => document.querySelector('.results .btn.blue').click());
    await page.waitForTimeout(500);
  }
  const st = await page.evaluate(() => window.__app.p.stats.matches); if (st !== 2) errors.push('Matches nicht gezählt: ' + st);
  if (errors.length) { console.log('Konsolenfehler:\n' + errors.join('\n')); code = 1; }
  await browser.close();
} catch (e) { console.error(e); code = 1; }
await new Promise((r) => srv.httpServer.close(r));
process.exit(code);
