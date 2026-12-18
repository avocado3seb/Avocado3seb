// Ablauf-Test: Spiel starten, Match erzwingen zu enden, Ergebnis prüfen, Replay speichern & abspielen
import { chromium } from 'playwright';
import fs from 'fs';
const URL = process.env.URL || 'http://localhost:5199/brawl/?guest=1'; const out = process.env.OUT || '/tmp/claude-0/s/382002496946/scratchpad/flow'; fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--ignore-gpu-blocklist'] });
const pg = await (await b.newContext({ viewport: { width: 1100, height: 620 } })).newPage();
const errs = []; pg.on('pageerror', (e) => errs.push('PAGE ' + e.message)); pg.on('console', (m) => { if (m.type() === 'error') errs.push('CON ' + m.text()); });
await pg.goto(URL); await pg.waitForFunction(() => window.__app?.p); await pg.waitForTimeout(800);
await pg.evaluate(() => document.querySelectorAll('.modal-back').forEach((m) => m.remove()));
const modes = (process.env.MODES || 'gemgrab,showdown,bossfight').split(',');
for (const m of modes) {
  await pg.evaluate((m) => window.__app.play(m), m);
  await pg.waitForFunction(() => window.__match && window.__match.sim && window.__match.sim.phase, null, { timeout: 30000 });
  await pg.waitForTimeout(5500); await pg.screenshot({ path: `${out}/${m}-play.png` });
  await pg.evaluate(() => { const s = window.__match.sim; s.finish(s.players.find((p) => p.isHuman).team); });
  await pg.waitForSelector('.results', { timeout: 30000 }); await pg.waitForTimeout(400); await pg.screenshot({ path: `${out}/${m}-result.png` });
  const info = await pg.evaluate(() => { const p = window.__app.p; return { coins: p.coins, matches: p.stats.matches, trophies: Object.values(p.brawlers).reduce((s, x) => s + x.trophies, 0) }; }); console.log(m, JSON.stringify(info));
  await pg.evaluate(() => document.querySelector('.results .btn.blue')?.click()); await pg.waitForTimeout(500);
}
// Replay
const n = await pg.evaluate(() => { const a = window.__app; return a.p.replays.length; }); console.log('Replays', n);
console.log('Fehler:', errs.length); errs.slice(0, 20).forEach((e) => console.log(e));
await b.close(); process.exit(errs.length ? 1 : 0);
