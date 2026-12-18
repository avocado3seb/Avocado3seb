import { describe, it, expect } from 'vitest';
import { MAP_DEFS, getMap } from '../src/shared/maps.js';
import { World } from '../src/shared/collision.js';
import { Nav } from '../src/shared/nav.js';
import { MOVE } from '../src/shared/movement.js';

describe('Karten', () => {
  for (const def of MAP_DEFS) {
    it(`${def.id}: Spawns frei, verbunden und Ziele erreichbar`, () => {
      const m = getMap(def.id);
      const w = new World(m.boxes, m.bounds);
      expect(m.spawns.length).toBeGreaterThanOrEqual(12);
      for (const s of m.spawns) {
        expect(w.overlaps(s.x, s.y + 0.01, s.z, MOVE.radius, MOVE.hStand), `Spawn ${s.x},${s.z} in Wand`).toBe(false);
        expect(w.groundBelow(s.x, s.y + 0.05, s.z, 0.2, 0.5), `Spawn ${s.x},${s.z} ohne Boden`).not.toBeNull();
      }
      if (def.arch === 'parkour') return; // Parkour: Sprünge, kein Gitter-Zusammenhang
      const nav = new Nav(w);
      const t0 = m.spawns.find((s) => s.t === 0), t1 = m.spawns.find((s) => s.t === 1);
      const reach = nav.reachable(t0);
      expect(nav.nearest(t1.x, t1.y, t1.z) >= 0).toBe(true);
      expect(reach.has(nav.nearest(t1.x, t1.y, t1.z)), 'Teams verbunden').toBe(true);
      for (const s of m.spawns) expect(reach.has(nav.nearest(s.x, s.y, s.z)), `Spawn ${s.x},${s.z} erreichbar`).toBe(true);
      if (m.pts.hill && m.pts.hill.x > -900) { const hh = m.pts.hill; expect(reach.has(nav.nearest(hh.x, hh.y, hh.z)), 'Kontrollpunkt erreichbar').toBe(true); }
      const low = nav.nodes.map((n, i) => [n, i]).filter(([n]) => n.y <= 0.1); const frac = low.filter(([, i]) => reach.has(i)).length / low.length;
      expect(frac, "Bodenfläche erreichbar").toBeGreaterThan(0.9);
    });
  }
});
