// Navigationsgitter (2,5D) + A* für Bots – Browser und Server
import { MOVE } from './movement.js';

class Heap {
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  push(n, f) { const a = this.a; a.push([f, n]); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop() { const a = this.a, top = a[0], last = a.pop(); if (a.length) { a[0] = last; let i = 0; for (;;) { let l = i * 2 + 1, r = l + 1, m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } } return top[1]; }
}

export class Nav {
  constructor(world, cell = 1.5) {
    this.w = world; this.cell = cell; const b = world.bounds;
    this.x0 = b.minX + cell / 2; this.z0 = b.minZ + cell / 2;
    this.gw = Math.floor((b.maxX - b.minX) / cell); this.gd = Math.floor((b.maxZ - b.minZ) / cell);
    this.floors = new Array(this.gw * this.gd); // je Zelle: Array von Knoten-IDs
    this.nodes = []; // {x,y,z,cx,cz,e:[[id,cost]]}
    this.build();
  }
  cx(x) { return Math.floor((x - this.x0) / this.cell + 0.5); }
  cz(z) { return Math.floor((z - this.z0) / this.cell + 0.5); }
  build() {
    const { w, gw, gd, cell } = this, r = MOVE.radius - 0.02;
    for (let cz = 0; cz < gd; cz++) for (let cx = 0; cx < gw; cx++) {
      const x = this.x0 + cx * cell, z = this.z0 + cz * cell;
      const tops = new Set();
      for (const s of w.query(x - 0.3, -50, z - 0.3, x + 0.3, 60, z + 0.3, [])) tops.add(Math.round(s.maxy * 100) / 100);
      const ids = [];
      for (const h of [...tops].sort((a, b) => a - b)) {
        if (h > 40) continue;
        if (w.overlaps(x, h + MOVE.step + 0.01, z, r, MOVE.hStand - MOVE.step - 0.05)) continue;
        const id = this.nodes.length; this.nodes.push({ x, y: h, z, cx, cz, e: [] }); ids.push(id);
      }
      this.floors[cz * gw + cx] = ids;
    }
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    for (const n of this.nodes) {
      for (const [dx, dz] of dirs) {
        const nx = n.cx + dx, nz = n.cz + dz; if (nx < 0 || nz < 0 || nx >= gw || nz >= gd) continue;
        const diag = dx && dz;
        if (diag && (!this.floors[n.cz * gw + nx].length || !this.floors[nz * gw + n.cx].length)) continue;
        for (const id of this.floors[nz * gw + nx]) {
          const m = this.nodes[id], dy = m.y - n.y;
          if (dy > 0.9) continue; // bis 0,9 m: Bots springen
          if (dy < -0.06 && !(dy >= -3.2)) continue;
          if (dy < -MOVE.step) { // Abstieg nur zur obersten tieferen Fläche
            const best = this.floors[nz * gw + nx].filter((q) => this.nodes[q].y < n.y - 0.05).pop(); if (best !== id) continue;
          }
          const hy = Math.max(n.y, m.y);
          const mx = (n.x + m.x) / 2, mz = (n.z + m.z) / 2;
          if (w.overlaps(mx, hy + MOVE.step + 0.04, mz, r, MOVE.hStand - MOVE.step - 0.1)) continue;
          if (diag && (w.overlaps(n.x + dx * cell, hy + MOVE.step + 0.04, n.z, r, MOVE.hStand - MOVE.step - 0.1) || w.overlaps(n.x, hy + MOVE.step + 0.04, n.z + dz * cell, r, MOVE.hStand - MOVE.step - 0.1))) continue;
          n.e.push([id, (diag ? 1.414 : 1) * cell + Math.abs(dy) * 0.5 + (dy < -MOVE.step ? 2 : 0)]);
        }
      }
    }
  }
  nearest(x, y, z) {
    let best = -1, bd = 1e9;
    const c0 = this.cx(x), z0 = this.cz(z);
    for (let rad = 0; rad <= 4 && best < 0; rad++) {
      for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== rad) continue;
        const cx = c0 + dx, cz = z0 + dz; if (cx < 0 || cz < 0 || cx >= this.gw || cz >= this.gd) continue;
        for (const id of this.floors[cz * this.gw + cx]) { const n = this.nodes[id]; const d = Math.abs(n.y - y) * 2 + Math.hypot(n.x - x, n.z - z); if (n.y <= y + 0.7 && d < bd) { bd = d; best = id; } }
      }
    }
    return best;
  }
  /** Pfad als Array von {x,y,z}; leer wenn keiner */
  path(from, to, maxIter = 6000) {
    const s = this.nearest(from.x, from.y, from.z), g = this.nearest(to.x, to.y, to.z);
    if (s < 0 || g < 0) return [];
    if (s === g) return [{ x: to.x, y: this.nodes[g].y, z: to.z }];
    const N = this.nodes, open = new Heap(), came = new Map(), gs = new Map([[s, 0]]), closed = new Set();
    const h = (i) => Math.hypot(N[i].x - N[g].x, N[i].z - N[g].z) + Math.abs(N[i].y - N[g].y);
    open.push(s, h(s)); let it = 0;
    while (open.size && it++ < maxIter) {
      const cur = open.pop(); if (closed.has(cur)) continue; closed.add(cur);
      if (cur === g) {
        const out = []; let c = g; while (c !== undefined) { out.push({ x: N[c].x, y: N[c].y, z: N[c].z }); c = came.get(c); }
        out.reverse(); out.shift(); return out;
      }
      for (const [nb, cost] of N[cur].e) {
        if (closed.has(nb)) continue; const ng = gs.get(cur) + cost;
        if (ng < (gs.get(nb) ?? Infinity)) { gs.set(nb, ng); came.set(nb, cur); open.push(nb, ng + h(nb)); }
      }
    }
    return [];
  }
  randomNode(rng) { return this.nodes[Math.floor(rng.next() * this.nodes.length)]; }
  /** Menge der von start erreichbaren Knoten (für Tests) */
  reachable(start) {
    const s = this.nearest(start.x, start.y, start.z), seen = new Set([s]), q = [s];
    while (q.length) { const c = q.pop(); for (const [n] of this.nodes[c].e) if (!seen.has(n)) { seen.add(n); q.push(n); } }
    return seen;
  }
}
