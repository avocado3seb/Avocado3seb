// Welt-/Daten-Tests (reine Logik, ohne Browser): Strecken, Meisterschaften, Motorräder, Determinismus
import test from 'node:test';
import assert from 'node:assert/strict';
import { initWorld } from '../../motocross/src/worldgen.js';
import { W, REGIONS } from '../../motocross/src/world.js';
import { championships } from '../../motocross/src/careerdata.js';
import { BIKES } from '../../motocross/src/bikeData.js';
import { TRACK_CATS, climateWeather } from '../../motocross/src/tracks.js';

const stats = initWorld();

test('Welt: 10 Regionen, 100 Strecken, hunderte Trails', () => {
  assert.equal(REGIONS.length, 10);
  assert.equal(W.circuits.length, 101, "100 Strecken + ULTRA SPEEDWAY");
  assert.ok(stats.trails >= 250, 'Trails: ' + stats.trails);
  assert.ok(stats.hidden >= 60, 'versteckte Sprünge: ' + stats.hidden);
});

test('Strecken: gültige Geometrie, Kategorien, Freischaltstufen', () => {
  const names = new Set();
  for (const P of W.circuits) {
    assert.ok(P.len > 380 && P.len < (P.ultra ? 14000 : 2500), `${P.name}: Länge ${P.len}`);
    assert.ok(!names.has(P.name), 'doppelter Name ' + P.name); names.add(P.name);
    assert.ok(P.cats && Array.isArray(P.cats), 'Kategorien fehlen: ' + P.name);
    assert.ok(P.tier >= 0 && P.tier <= (P.ultra ? 4 : 3));
    assert.ok(Number.isFinite(P.x[0]) && Number.isFinite(P.z[0]) && Number.isFinite(P.h[0]));
    assert.ok(P.hw[0] > 4, 'Startgerade zu schmal');
  }
  for (const [k] of TRACK_CATS) { if (k === 'all') continue; const n = W.circuits.filter((P) => P.cats.includes(k)).length; assert.ok(n >= (k === 'ultra' ? 1 : 5), `Kategorie ${k} hat nur ${n} Strecken`); }
  assert.equal(W.circuits.filter((P) => P.indoor).length, 10, 'zehn Indoor-Arenen');
  assert.equal(W.circuits.filter((P) => P.night).length >= 20, true, 'Nacht + Indoor');
});

test('Meisterschaften: Runden verweisen auf Strecken passender Klasse', () => {
  const list = championships(); assert.ok(list.length >= 16);
  for (const ch of list) { assert.ok(ch.rounds.length >= 4, ch.id); for (const r of ch.rounds) { const P = W.circuits[r]; assert.ok(P, `${ch.id}: Runde ${r} fehlt`); assert.ok(P.tier <= ch.cls + (ch.cls === 0 ? 0 : 1), `${ch.id}: ${P.name} (Stufe ${P.tier}) zu schwer für Klasse ${ch.cls}`); } }
});

test('Motorräder: mindestens 100 Modelle mit eindeutiger Id', () => {
  assert.ok(BIKES.length >= 100, 'Bikes: ' + BIKES.length);
  assert.equal(new Set(BIKES.map((b) => b.id)).size, BIKES.length);
});

test('Wetter: Klima liefert gültige Werte, Hallen sind trocken', () => {
  const ok = ['clear', 'cloudy', 'rain', 'heavy', 'storm', 'fog', 'snow', 'dust'];
  for (const P of W.circuits) for (let s = 1; s < 6; s++) { const w = climateWeather(P, s * 977); assert.ok(ok.includes(w), w); if (P.indoor) assert.equal(w, 'clear'); }
});

test('Determinismus: gleicher Seed → gleiche Welt (Hauptthread == Worker)', () => {
  const a = W.circuits.map((P) => P.name + ':' + P.len.toFixed(3)).join('|'); initWorld(); const b = W.circuits.map((P) => P.name + ':' + P.len.toFixed(3)).join('|'); assert.equal(a, b);
});

test('ULTRA SPEEDWAY: riesiger Rundkurs (> 6 km), erst bei Garage-Stufe 5 freigeschaltet', async () => {
  const P = W.circuits[100]; assert.ok(P.ultra && P.len > 6000, 'Länge ' + P.len); assert.ok(P.meta.jumps.length > 30);
  const { trackUnlocked } = await import('../../motocross/src/tracks.js'); const { GARAGE_LEVELS, upgradeGarage, MAX_GARAGE, garageSlots } = await import('../../motocross/src/garagedata.js');
  const s = { cls: 3, level: 40, money: 5e6, garageLevel: 0, garage: [] }; assert.equal(trackUnlocked(P, s), false);
  for (let i = 0; i < MAX_GARAGE; i++) assert.ok(upgradeGarage(s).ok); assert.equal(s.garageLevel, MAX_GARAGE); assert.equal(trackUnlocked(P, s), true); assert.equal(garageSlots(s), 100);
  assert.ok(s.money < 5e6 - 1000000, 'Ausbau kostet Geld'); assert.equal(GARAGE_LEVELS.length, 6);
});

test('Städte: 5 Städte mit Straßen, Gebäuden, Laternen; Hügel im Sonnental', async () => {
  assert.ok(W.cities.length >= 4, 'Städte: ' + W.cities.length);
  for (const c of W.cities) { assert.ok(c.buildings.length >= 15, c.name + ': ' + c.buildings.length + ' Gebäude'); assert.ok(c.lamps.length > 10); }
  const metro = W.cities.find((c) => c.type === 'metro'); assert.ok(metro && Math.max(...metro.buildings.map((b) => b.h)) > 40, 'Hochhäuser in der Metropole');
  const { baseHeight } = await import('../../motocross/src/world.js'); let mn = 1e9, mx = -1e9; for (let x = -900; x < 900; x += 25) for (let z = -1000; z < 800; z += 25) { const h = baseHeight(x, z); mn = Math.min(mn, h); mx = Math.max(mx, h); } assert.ok(mx - mn > 20, 'Höhenunterschied ' + (mx - mn).toFixed(1));
});
