// Physik-Test: Motorrad beschleunigt auf Strecke, bleibt stabil, keine NaN-Werte
import test from 'node:test';
import assert from 'node:assert/strict';
import { initWorld } from '../../motocross/src/worldgen.js';
import { W } from '../../motocross/src/world.js';
import { Bike, DT } from '../../motocross/src/physics.js';
import { TrackRef } from '../../motocross/src/track.js';
import { BIKES, newOwned, computeSpec } from '../../motocross/src/bikeData.js';

initWorld();
for (const idx of [0, 4, 9, 50, 99]) {
  test(`Bike #${idx} (${BIKES[idx]?.model}): Start, Gas, 5 s stabil`, () => {
    const P = W.circuits[idx % W.circuits.length]; const T = new TrackRef(P); const g = T.grid(0);
    const b = new Bike(computeSpec(newOwned(idx)), { detail: false }); b.place(g.x, g.z, g.ang); b.c.thr = 1; b.c.clutch = 0;
    for (let i = 0; i < 240 * 5; i++) { b.c.thr = 1; b.step(DT); if (i % 120 === 0) assert.ok(Number.isFinite(b.p.x + b.p.y + b.p.z + b.v.length()), 'NaN in Bike-State'); }
    assert.ok(b.speed > (b.spec.power > 25 ? 8 : 1.5), `zu langsam: ${b.speed.toFixed(1)} m/s`); assert.ok(b.speed < 70); assert.ok(!b.crashed, 'Sturz bei Geradeausfahrt: ' + b.crashWhy);
  });
}
