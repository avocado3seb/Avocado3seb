// UI-Rauchtest gegen Dev-Server (Port 5199): alle Screens öffnen, Fehler sammeln, Screenshots speichern
import { chromium } from 'playwright';
const URL = process.env.URL || 'http://localhost:5199/brawl/?guest=1';
const out = process.env.OUT || '/tmp/claude-0/s/382002496946/scratchpad/ui';
import fs from 'fs'; fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--ignore-gpu-blocklist'] });
const W = +(process.env.W || 1100), H = +(process.env.H || 620);
const pg = await (await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })).newPage();
const errs = []; pg.on('pageerror', (e) => errs.push('PAGE ' + e.message)); pg.on('console', (m) => { if (m.type() === 'error') errs.push('CON ' + m.text()); });
await pg.goto(URL); await pg.waitForFunction(() => window.__app?.p, null, { timeout: 20000 }); await pg.waitForTimeout(1200);
const shot = async (n) => { await pg.screenshot({ path: `${out}/${n}.png` }); };
await pg.evaluate(() => { document.querySelectorAll('.modal-back').forEach((m) => m.remove()); });
const screens = [['home'], ['modes'], ['brawlers'], ['brawlers', { id: 7 }], ['shop'], ['shop', { tab: 'skins' }], ['shop', { tab: 'emotes' }], ['shop', { tab: 'packs' }], ['path', { tab: 'quests' }], ['path', { tab: 'road' }], ['path', { tab: 'pass' }], ['path', { tab: 'challenges' }], ['path', { tab: 'ach' }], ['path', { tab: 'league' }], ['social', { tab: 'friends' }], ['social', { tab: 'clan' }], ['social', { tab: 'rank' }], ['social', { tab: 'events' }], ['more'], ['settings'], ['settings', { tab: 'ctrl' }], ['settings', { tab: 'data' }], ['profile'], ['profile', { tab: 'look' }], ['replays'], ['campaign'], ['editor'], ['skinEditor'], ['news'], ['help']];
let i = 0;
for (const [id, params] of screens) {
  await pg.evaluate(([id, params]) => { document.querySelectorAll('.modal-back').forEach((m) => m.remove()); window.__app.go(id, params || {}); }, [id, params]);
  await pg.waitForTimeout(500); await shot(String(i++).padStart(2, '0') + '-' + id + (params?.tab ? '-' + params.tab : ''));
}
console.log('Fehler:', errs.length); errs.slice(0, 20).forEach((e) => console.log(e));
await b.close(); process.exit(errs.length ? 1 : 0);
