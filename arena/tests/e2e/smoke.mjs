// Browser-Rauchtest: Menüs erreichbar, Profil, Match startet, Schießen funktioniert, keine Konsolenfehler
import { serve, launch } from './lib.mjs';
import fs from 'node:fs';
const shots = process.env.SHOTS || '';
const { srv, port } = await serve(); const b = await launch(); const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } }); const page = await ctx.newPage();
const errors = []; page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
let fail = 0; const ok = (c, msg) => { console.log((c ? 'OK   ' : 'FAIL ') + msg); if (!c) fail++; };
const shot = async (n) => { if (shots) { fs.mkdirSync(shots, { recursive: true }); await page.screenshot({ path: `${shots}/${n}.png` }); } };
await page.goto(`http://127.0.0.1:${port}/`); await page.waitForSelector('#wname'); ok(true, 'Willkommensbildschirm sichtbar'); await shot('01-welcome');
await page.fill('#wname', 'Tester'); await page.click('[data-act=createProfile]'); await page.waitForSelector('.nav'); ok((await page.textContent('.hero h1')).includes('Tester'), 'Profil erstellt, Startseite zeigt Namen'); await shot('02-home');
for (const id of ['play', 'online', 'training', 'locker', 'shop', 'pass', 'missions', 'ranks', 'profile', 'settings', 'home']) {
  await page.click(`.nav [data-to=${id}]`); await page.waitForTimeout(250); const has = await page.evaluate(() => document.querySelector('.main') && document.querySelector('.main').innerText.length > 40); ok(has, `Menü „${id}“ erreichbar`); await shot('10-' + id);
}
// Einstellungs-Tabs
await page.click('.nav [data-to=settings]'); for (const t of ['crosshair', 'graphics', 'audio', 'hud', 'devices', 'network', 'controls']) { await page.click(`.tabs [data-id=${t}]`); await page.waitForTimeout(100); ok(await page.evaluate(() => document.querySelector('.main').innerText.length > 30), `Einstellungen/${t}`); }
// Shop-Tabs
await page.click('.nav [data-to=shop]'); for (const t of ['weekly', 'all', 'weapons', 'daily']) { await page.click(`.tabs [data-id=${t}]`); await page.waitForTimeout(80); }
ok(true, 'Shop-Tabs');
// Match starten (Team-Deathmatch)
await page.click('.nav [data-to=play]'); await page.click('[data-act=startSetup]'); await page.waitForFunction(() => window.__arena.game.state === 'play', null, { timeout: 15000 }); ok(true, 'Match gestartet');
await page.evaluate(() => { const g = window.__arena.game; g.setPaused(false); });
await page.waitForFunction(() => window.__arena.game.phase === 'live', null, { timeout: 30000 }); ok(true, 'Spielphase „live“ erreicht');
const info = await page.evaluate(() => { const g = window.__arena.game; return { alive: g.alive, hp: g.hp, ents: g.ents.size, ws: g.ws.length, roster: g.roster.size }; }); ok(info.alive && info.hp === 100 && info.ents >= 3, `Spieler lebt, ${info.ents} andere Spieler im Match`);
await shot('20-match');
// Schießen: Maus links gedrückt halten, bis Munition verbraucht wurde (zustandsbasiert, auch bei langsamen Frames)
const W = (fn, t = 20000) => page.waitForFunction(fn, null, { timeout: t }).then(() => true, () => false);
const before = await page.evaluate(() => window.__arena.game.ws[window.__arena.game.cur].mag);
await page.evaluate(() => { window.__arena.game.input.mouse[0] = true; });
const fired = await page.waitForFunction((b) => window.__arena.game.ws[window.__arena.game.cur].mag < b, before, { timeout: 20000 }).then(() => true, () => false);
await page.evaluate(() => { window.__arena.game.input.mouse[0] = false; });
const after = await page.evaluate(() => window.__arena.game.ws[window.__arena.game.cur].mag); ok(fired, `Schießen verbraucht Munition (${before} → ${after})`);
// Nachladen, Waffenwechsel
await page.evaluate(() => { const i = window.__arena.game.input; i.pressed.add('reload'); });
ok(await W(() => window.__arena.game.ws[0].mag === 30), 'Nachladen füllt Magazin');
await page.evaluate(() => { window.__arena.game.input.pressed.add('slot2'); }); ok(await W(() => window.__arena.game.cur === 1), 'Waffenwechsel auf Sekundärwaffe');
// Bewegung: vorwärts laufen, bis 2 m zurückgelegt sind
const p0 = await page.evaluate(() => [window.__arena.game.body.x, window.__arena.game.body.z]); await page.evaluate(() => { window.__arena.game.input.held.add('forward'); window.__arena.game.input.held.add('sprint'); });
const moved = await page.waitForFunction((p) => Math.hypot(window.__arena.game.body.x - p[0], window.__arena.game.body.z - p[1]) > 2, p0, { timeout: 20000 }).then(() => true, () => false);
await page.evaluate(() => { window.__arena.game.input.held.clear(); }); ok(moved, 'Bewegung funktioniert');
// Pause
await page.evaluate(() => window.__arena.game.setPaused(true)); await page.waitForSelector('[data-act=resume]'); ok(true, 'Pause-Menü'); await shot('21-pause');
await page.click('[data-act=leaveMatch]'); await page.waitForSelector('[data-act=mclose][data-v="1"]'); await page.click('[data-act=mclose][data-v="1"]'); await page.waitForSelector('.nav'); ok(true, 'Match verlassen, zurück im Menü');
// Speichern
const saved = await page.evaluate(() => { window.__arena.store.save(); return JSON.parse(localStorage.getItem('avocado-arena.v1')).d.active; }); ok(!!saved, 'Fortschritt in localStorage gespeichert');
console.log(errors.length ? 'KONSOLENFEHLER:\n' + [...new Set(errors)].join('\n') : 'Keine Konsolenfehler'); if (errors.length) fail++;
await b.close(); srv.close(); process.exit(fail ? 1 : 0);
