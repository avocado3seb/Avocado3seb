// End-to-End-Smoketest (Playwright/Chromium, Software-Rendering): Menü, Garage, Karriere, Rennen (Halle, Gewitter), Editor
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../dist');
if (!fs.existsSync(ROOT)) { console.error('dist/ fehlt – erst `npm run build` ausführen'); process.exit(2); }
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.txt': 'text/plain' };
const server = http.createServer((req, res) => { let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); res.end('nf'); return; } res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); });
await new Promise((r) => server.listen(0, '127.0.0.1', r)); const BASE = `http://127.0.0.1:${server.address().port}/motocross/index.html`;

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const errors = []; let failed = 0;
const check = (ok, msg) => { console.log((ok ? '  ✔ ' : '  ✖ ') + msg); if (!ok) failed++; };
async function open(query) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); }); page.on('pageerror', (e) => errors.push('PAGEERROR ' + String(e).slice(0, 300)));
  await page.goto(`${BASE}?q=low&debug=1&simfast=1${query}`);
  return page;
}
try {
  console.log('Menü & Welt');
  let page = await open('');
  await page.waitForFunction(() => window.__G && window.__G.mode === 'menu' && !document.getElementById('loading'), null, { timeout: 180000 });
  check(true, 'Hauptmenü erreicht');
  const info = await page.evaluate(() => ({ circuits: window.__G.W?.circuits?.length ?? null, title: document.title, bikes: window.__G.save.garage.length }));
  check(/ULTRA MOTOCROSS SIMULATOR/i.test(info.title), 'Titel: ' + info.title);
  check(info.bikes >= 1, 'Speicherstand mit Garage');
  const tabs = await page.evaluate(async () => { const G = window.__G; const out = []; for (const k of ['home', 'cal', 'champ', 'rank', 'team', 'spons', 'lic', 'quick', 'stats']) { try { G.modules.career.open(k); out.push(k); } catch (e) { out.push(k + ':ERR ' + e.message); } } return out; });
  check(tabs.every((t) => !t.includes('ERR')), 'Karriere-Tabs: ' + tabs.join(','));
  const modes = await page.evaluate(() => { const G = window.__G, out = []; for (const f of ['openTimeTrial', 'openTournaments', 'openSeason', 'openChallenges', 'openStunt', 'openProfile']) { try { G.modules.modes[f](); out.push(f); } catch (e) { out.push(f + ':ERR ' + e.message); } } return out; });
  check(modes.every((t) => !t.includes('ERR')), 'Spielmodi: ' + modes.join(','));
  const up = await page.evaluate(() => { const G = window.__G; G.save.money = 2e6; G.save.level = 30; return G.W.circuits.length + '|' + G.W.circuits[100]?.name; });
  check(up === '101|ULTRA SPEEDWAY', 'Welt: 100 Strecken + ' + up);
  await page.close();

  for (const [name, q, expect] of [['Rennen auf Indoor-Arena', '&race=9&laps=1&field=6', (g) => g.env.indoor], ['Rennen im Gewitter', '&race=1&laps=1&field=6&w=storm', (g) => g.env.weather.target === 'storm' && g.env.wet > 0.5], ['Rennen auf der ULTRA SPEEDWAY', '&race=100&laps=1&field=6', (g) => g.session.P.ultra], ['Rennen im Schnee', '&race=44&laps=1&field=4&w=snow', (g) => g.env.snow > 0.5]]) {
    console.log(name);
    page = await open(q);
    await page.waitForFunction(() => window.__G && window.__G.mode === 'race' && !document.getElementById('loading'), null, { timeout: 180000 });
    await page.waitForTimeout(9000);
    const r = await page.evaluate(() => { const g = window.__G; const p = g.player.bike; return { state: g.session.state, speed: p.speed, alive: p.alive, ok: null, name: g.session.P.name }; });
    const ok = await page.evaluate(`(${expect.toString()})(window.__G)`);
    check(['race', 'count', 'intro'].includes(r.state), `${r.name}: Zustand ${r.state}`); check(ok, 'Umgebung/Wetter passt');
    await page.close();
  }
  console.log('Konsole');
  check(errors.length === 0, errors.length ? 'Fehler: ' + [...new Set(errors)].slice(0, 5).join(' | ') : 'keine Konsolenfehler');
} catch (e) { console.error(e); failed++; }
await browser.close(); server.close();
if (failed) { console.error(`\n${failed} Prüfung(en) fehlgeschlagen`); process.exit(1); }
console.log('\nAlle Smoke-Tests bestanden');
