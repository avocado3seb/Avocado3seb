// AABB-Welt mit Raster: Bewegungs- und Strahlabfragen (Browser + Server)
const CS = 6; // Zellgröße (m)

export class World {
  /** boxes: {x,y,z,w,h,d,s?} – x/z Mitte, y Unterkante; s===0 → nicht solide (Deko) */
  constructor(boxes, bounds) {
    this.bounds = bounds; // {minX,maxX,minZ,maxZ}
    this.solids = [];
    for (const b of boxes) {
      if (b.s === 0) continue;
      this.solids.push({
        minx: b.x - b.w / 2, maxx: b.x + b.w / 2, miny: b.y, maxy: b.y + b.h,
        minz: b.z - b.d / 2, maxz: b.z + b.d / 2, k: b.k, id: this.solids.length,
      });
    }
    this.ox = bounds.minX - 2; this.oz = bounds.minZ - 2;
    this.gw = Math.ceil((bounds.maxX - bounds.minX + 4) / CS); this.gd = Math.ceil((bounds.maxZ - bounds.minZ + 4) / CS);
    this.cells = new Array(this.gw * this.gd);
    for (const s of this.solids) {
      const x0 = Math.max(0, Math.floor((s.minx - this.ox) / CS)), x1 = Math.min(this.gw - 1, Math.floor((s.maxx - this.ox) / CS));
      const z0 = Math.max(0, Math.floor((s.minz - this.oz) / CS)), z1 = Math.min(this.gd - 1, Math.floor((s.maxz - this.oz) / CS));
      for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) {
        const i = cz * this.gw + cx; (this.cells[i] || (this.cells[i] = [])).push(s);
      }
    }
    this.stamp = 0; this.marks = new Int32Array(this.solids.length);
    this._out = [];
  }
  /** Alle soliden Boxen im Quader (Ergebnis-Array wird wiederverwendet) */
  query(minx, miny, minz, maxx, maxy, maxz, out = this._out) {
    out.length = 0; this.stamp++;
    const x0 = Math.max(0, Math.floor((minx - this.ox) / CS)), x1 = Math.min(this.gw - 1, Math.floor((maxx - this.ox) / CS));
    const z0 = Math.max(0, Math.floor((minz - this.oz) / CS)), z1 = Math.min(this.gd - 1, Math.floor((maxz - this.oz) / CS));
    for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) {
      const c = this.cells[cz * this.gw + cx]; if (!c) continue;
      for (let i = 0; i < c.length; i++) {
        const s = c[i]; if (this.marks[s.id] === this.stamp) continue; this.marks[s.id] = this.stamp;
        if (s.maxx > minx && s.minx < maxx && s.maxy > miny && s.miny < maxy && s.maxz > minz && s.minz < maxz) out.push(s);
      }
    }
    return out;
  }
  /** Körper (Fuß-Position x,y,z; Radius r; Höhe h) kollidiert? */
  overlaps(x, y, z, r, h) { return this.query(x - r, y + 0.002, z - r, x + r, y + h, z + r).length > 0; }
  /** Höhe der höchsten Fläche unter dem Fuß (innerhalb maxDrop) oder null */
  groundBelow(x, y, z, r, maxDrop) {
    const l = this.query(x - r, y - maxDrop - 0.01, z - r, x + r, y + 0.05, z + r); let best = null;
    for (const s of l) if (s.maxy <= y + 0.05 && s.maxy >= y - maxDrop - 0.01 && (best === null || s.maxy > best)) best = s.maxy;
    return best;
  }
  /** Strahl gegen Welt: liefert {t, nx,ny,nz, k} oder null. dir normiert. */
  ray(ox, oy, oz, dx, dy, dz, max = 300) {
    const ex = ox + dx * max, ey = oy + dy * max, ez = oz + dz * max;
    const list = this.query(Math.min(ox, ex) - 0.01, Math.min(oy, ey) - 0.01, Math.min(oz, ez) - 0.01, Math.max(ox, ex) + 0.01, Math.max(oy, ey) + 0.01, Math.max(oz, ez) + 0.01, []);
    let best = null, bt = max;
    for (const s of list) {
      const h = rayBox(ox, oy, oz, dx, dy, dz, s.minx, s.miny, s.minz, s.maxx, s.maxy, s.maxz);
      if (h && h.t < bt) { bt = h.t; best = { t: h.t, nx: h.nx, ny: h.ny, nz: h.nz, k: s.k }; }
    }
    return best;
  }
  /** Sichtlinie frei? */
  los(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, d = Math.hypot(dx, dy, dz); if (d < 0.01) return true;
    return !this.ray(ax, ay, az, dx / d, dy / d, dz / d, d - 0.05);
  }
}

/** Slab-Test. Gibt {t,nx,ny,nz} (t≥0) oder null */
export function rayBox(ox, oy, oz, dx, dy, dz, x0, y0, z0, x1, y1, z1) {
  let tmin = -Infinity, tmax = Infinity, nx = 0, ny = 0, nz = 0;
  // X
  if (Math.abs(dx) < 1e-9) { if (ox < x0 || ox > x1) return null; }
  else { let t1 = (x0 - ox) / dx, t2 = (x1 - ox) / dx, n = -1; if (t1 > t2) { const t = t1; t1 = t2; t2 = t; n = 1; } if (t1 > tmin) { tmin = t1; nx = n; ny = 0; nz = 0; } if (t2 < tmax) tmax = t2; if (tmin > tmax) return null; }
  if (Math.abs(dy) < 1e-9) { if (oy < y0 || oy > y1) return null; }
  else { let t1 = (y0 - oy) / dy, t2 = (y1 - oy) / dy, n = -1; if (t1 > t2) { const t = t1; t1 = t2; t2 = t; n = 1; } if (t1 > tmin) { tmin = t1; nx = 0; ny = n; nz = 0; } if (t2 < tmax) tmax = t2; if (tmin > tmax) return null; }
  if (Math.abs(dz) < 1e-9) { if (oz < z0 || oz > z1) return null; }
  else { let t1 = (z0 - oz) / dz, t2 = (z1 - oz) / dz, n = -1; if (t1 > t2) { const t = t1; t1 = t2; t2 = t; n = 1; } if (t1 > tmin) { tmin = t1; nx = 0; ny = 0; nz = n; } if (t2 < tmax) tmax = t2; if (tmin > tmax) return null; }
  if (tmax < 0) return null;
  return { t: Math.max(tmin, 0), nx, ny, nz };
}
export function raySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {
  const lx = cx - ox, ly = cy - oy, lz = cz - oz;
  const tca = lx * dx + ly * dy + lz * dz; const d2 = lx * lx + ly * ly + lz * lz - tca * tca;
  if (d2 > r * r) return null; const thc = Math.sqrt(r * r - d2);
  let t = tca - thc; if (t < 0) t = tca + thc; return t < 0 ? null : t;
}
