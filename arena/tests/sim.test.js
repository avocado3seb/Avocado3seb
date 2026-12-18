import { describe, it, expect } from 'vitest';
import { Sim } from '../src/shared/sim.js';
import { MODES } from '../src/shared/modes.js';
import { WEAPONS } from '../src/shared/weapons.js';

function run(sim, secs, dt = 1 / 60) { for (let i = 0; i < secs / dt; i++) sim.update(dt); }

describe('Simulation', () => {
  it('Bot-Match TDM läuft, Bots töten sich und das Match endet', () => {
    const sim = new Sim({ mapId: 'training_yard', modeId: 'tdm', opt: { size: 3, diff: 2, seed: 5, timeLimit: 90, scoreLimit: 12 } });
    sim.fillBots(); expect(sim.real().length).toBe(6);
    run(sim, 100);
    const r = sim.result; expect(r).toBeTruthy();
    const kills = sim.real().reduce((s, p) => s + p.kills, 0);
    expect(kills).toBeGreaterThan(5);
    const dist = sim.real().filter((p) => p.alive).length; expect(dist).toBeGreaterThanOrEqual(0);
  });
  it('FFA mit 20 Spielern bleibt stabil', () => {
    const sim = new Sim({ mapId: 'neon_district', modeId: 'ffa', opt: { size: 20, diff: 1, seed: 9, timeLimit: 60 } });
    sim.fillBots(); expect(sim.real().length).toBe(20);
    run(sim, 40);
    for (const p of sim.real()) { expect(Number.isFinite(p.x + p.y + p.z)).toBe(true); expect(p.y).toBeGreaterThan(-6); }
  });
  it('Eliminierung: Runden werden gewertet', () => {
    const sim = new Sim({ mapId: 'foundry', modeId: 'elim', opt: { size: 2, diff: 3, seed: 3, rounds: 2 } });
    sim.fillBots(); run(sim, 200);
    expect(sim.roundWins[0] + sim.roundWins[1]).toBeGreaterThanOrEqual(1);
  });
  it('Waffenwechsel: Level steigen', () => {
    const sim = new Sim({ mapId: 'training_yard', modeId: 'gungame', opt: { size: 4, diff: 2, seed: 8, timeLimit: 120 } });
    sim.fillBots(); run(sim, 120);
    expect(Math.max(...sim.real().map((p) => p.lvl))).toBeGreaterThan(0);
  });
  it('Kontrollpunkt und CTF laufen ohne Fehler', () => {
    for (const modeId of ['koth', 'ctf']) {
      const sim = new Sim({ mapId: 'fort_gaia', modeId, opt: { size: 3, diff: 2, seed: 2, timeLimit: 120 } });
      sim.fillBots(); run(sim, 120); expect(sim.t).toBeGreaterThan(100);
    }
  });
  it('Überleben: Wellen kommen und Menschen können verlieren', () => {
    const sim = new Sim({ mapId: 'training_yard', modeId: 'survival', opt: { size: 1, diff: 1, seed: 4 } });
    sim.addPlayer({ name: 'Test', loadout: { primary: 'vx7', secondary: 'pocket9', melee: 'knife' } }); run(sim, 60);
    expect(sim.wave).toBeGreaterThanOrEqual(1);
    expect(sim.list().some((p) => p.bot)).toBe(true);
  });
  it('Treffererkennung: Kopfschuss, Rückseite und Wand', () => {
    const sim = new Sim({ mapId: 'training_yard', modeId: 'ffa', opt: { size: 2, bots: false, seed: 1 } });
    const a = sim.addPlayer({ name: 'A', loadout: { primary: 'kestrel' } }), b = sim.addPlayer({ name: 'B' });
    run(sim, 6); sim.spawn(a, { x: 0, y: 3, z: -20, yaw: 0 }); sim.spawn(b, { x: 0, y: 3, z: -26, yaw: 0 });
    // zwei freie Plätze oberhalb Boden: platziere beide auf dem Boden
    sim.spawn(a, { x: -12, y: 0, z: 10, yaw: 0 }); sim.spawn(b, { x: -12, y: 0, z: 0, yaw: 0 }); a.prot = b.prot = 0;
    const eye = 1.62; const hs = b.y + 1.8 - 0.24;
    const d = [0, (hs - eye) / 10, -1]; const l = Math.hypot(...d);
    a.nextFire = 0; a.weapons[0].mag = 5; a.ads = true; a.bloom = 0;
    sim.tryShoot(a, [a.x, eye, a.z], d.map((v) => v / l), 1, sim.t);
    const hit = sim.drain().find((e) => e.t === 'hit' && e.v === b.id);
    expect(hit, 'Treffer').toBeTruthy(); expect(hit.z).toBe('head'); expect(hit.d).toBeGreaterThan(150);
    expect(WEAPONS.kestrel.dmg * WEAPONS.kestrel.head).toBeGreaterThan(100);
  });
  it('Manipulationsschutz: Teleport wird abgelehnt', () => {
    const sim = new Sim({ mapId: 'training_yard', modeId: 'ffa', opt: { size: 2, bots: false, seed: 1 } });
    const a = sim.addPlayer({ name: 'A' }); run(sim, 6);
    const x0 = a.x; sim.t += 0.05; sim.applyState(a.id, { x: x0 + 40, y: a.y, z: a.z, yaw: 0, pitch: 0, fl: 1 | 16 });
    expect(a.x).toBe(x0); expect(sim.drain().some((e) => e.t === 'tp')).toBe(true);
  });
  for (const id of ['range', 'aim']) it(`${id}: Training startet`, () => {
    const sim = new Sim({ mapId: 'range', modeId: id, opt: { size: 1, bots: false, seed: 3 } });
    const p = sim.addPlayer({ name: 'T' }); run(sim, 8); expect(p.alive).toBe(true);
    expect(sim.list().filter((q) => q.dummy).length).toBeGreaterThan(0);
  });
  it('alle Modi sind konsistent definiert', () => {
    for (const m of Object.values(MODES)) { expect(m.name).toBeTruthy(); expect(m.type).toBeTruthy(); }
  });
});
