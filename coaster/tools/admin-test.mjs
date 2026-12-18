// Admin-Test: 3 Browser (Host, Admin Avocado3seb, Gast Bob) gegen coaster/tools/mock-relay.mjs. Start: node coaster/tools/mock-relay.mjs & node coaster/tools/admin-test.mjs
import { createRequire } from 'module'; import { execSync } from 'child_process';
const require = createRequire(import.meta.url); const { chromium } = require(execSync('npm root -g').toString().trim() + '/playwright');
const BASE = 'http://127.0.0.1:5173/coaster/index.html?light=1&relay=' + encodeURIComponent('ws://127.0.0.1:8787');
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] });
let fails = 0; const check = (n, ok, x = '') => { console.log((ok ? '✔ ' : '✖ ') + n + (x ? ' ' + x : '')); if (!ok) fails++; };
const errs = []; const mk = async t => { const p = await browser.newPage({ viewport: { width: 800, height: 500 } }); p.on('pageerror', e => errs.push(t + ' ' + e.message)); await p.goto(BASE); await p.waitForFunction(() => window.__app && window.__app.park && window.__app.state === 'menu', null, { timeout: 120000 }); return p; };
const [A, B, C] = [await mk('A'), await mk('B'), await mk('C')];
const code = await A.evaluate(async () => { await window.__app.net.host('Anna'); return window.__app.net.code; });
await B.evaluate(async code => { const a = window.__app; a.account.token = 'tokA'; a.account.name = 'Avocado3seb'; await a.net.join(code, 'Avocado3seb'); }, code);
await C.evaluate(async code => { const a = window.__app; a.account.token = 'tokC'; a.account.name = 'Bob'; await a.net.join(code, 'Bob'); }, code);
await A.waitForTimeout(800);
check('Admin-Abzeichen: Host sieht Avocado3seb als Admin', await A.evaluate(() => { const r = [...window.__app.net.remotes.values()].find(x => x.name === 'Avocado3seb'); return !!r && r.admin === true; }));
check('Bob ist kein Admin', await A.evaluate(() => { const r = [...window.__app.net.remotes.values()].find(x => x.name === 'Bob'); return !!r && r.admin === false; }));
check('Bob sieht Admin-Abzeichen', await C.evaluate(() => { const r = [...window.__app.net.remotes.values()].find(x => x.name === 'Avocado3seb'); return !!r && r.admin === true; }));
check('meAdmin nur für Avocado3seb', await B.evaluate(() => window.__app.net.meAdmin) && !(await C.evaluate(() => window.__app.net.meAdmin)));
// Admin ändert Wetter und Zeit
await B.evaluate(() => { window.__app.net.sendChat('/wetter storm'); window.__app.net.sendChat('/zeit 22'); });
await C.waitForFunction(() => window.__app.env.weatherName === 'storm' && Math.abs(window.__app.env.hour - 22) < 0.6, null, { timeout: 15000 }).then(() => check('Admin-Befehl /wetter + /zeit wirkt bei allen', true)).catch(() => check('Admin-Befehl /wetter + /zeit wirkt bei allen', false, JSON.stringify(null)));
// Nicht-Admin: manipulierter Client sendet Befehl direkt → Host lehnt ab
await C.evaluate(() => window.__app.net.send({ t: 'cmd', c: 'wetter', a: 'fog' }));
await A.waitForTimeout(1500);
check('Host lehnt Befehl eines Nicht-Admins ab', (await A.evaluate(() => window.__app.env.weatherName)) === 'storm');
check('Nicht-Admin bekommt Ablehnung', await C.evaluate(() => window.__app.net.log.some(l => l.text.includes('Keine Admin-Rechte'))));
await C.evaluate(() => window.__app.net.sendChat('/kick Anna')); 
check('Nicht-Admin: /befehl im Chat unbekannt', await C.evaluate(() => window.__app.net.log.some(l => l.text.includes('nur für Admins'))));
// Ansage
await B.evaluate(() => window.__app.net.sendChat('/ansage Parkfest um 20 Uhr'));
await C.waitForTimeout(1200);
check('/ansage erreicht alle', await C.evaluate(() => window.__app.net.log.some(l => l.text.includes('Parkfest um 20 Uhr'))) && await A.evaluate(() => window.__app.net.log.some(l => l.text.includes('Parkfest um 20 Uhr'))));
// Kick
await B.evaluate(() => window.__app.net.sendChat('/kick Bob'));
await C.waitForFunction(() => window.__app.net.mode === 'off', null, { timeout: 10000 }).then(() => check('/kick entfernt den Spieler', true)).catch(() => check('/kick entfernt den Spieler', false));
check('Host: Bob ist weg', await A.evaluate(() => ![...window.__app.net.remotes.values()].some(r => r.name === 'Bob')));
await C.evaluate(async code => { try { await window.__app.net.join(code, 'Bob'); } catch (e) {} }, code); await C.waitForTimeout(1500);
check('Gesperrter Spieler kommt nicht wieder rein', await C.evaluate(() => window.__app.net.mode !== 'client'));
console.log(errs.join('\n') || 'keine Seitenfehler'); await browser.close(); process.exit(fails ? 1 : 0);
