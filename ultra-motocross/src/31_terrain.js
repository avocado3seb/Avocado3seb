// ===================== 31_terrain.js — Höhenfeld, Oberflächen, Chunk-Meshes =====================
const CH = 32, CELL = 1.5;
const PALS = {
  dirt: [.47, .32, .20], mud: [.27, .18, .11], sand: [.80, .68, .47], snow: [.91, .94, .98], gravel: [.50, .45, .39], desert: [.74, .50, .28],
  grassA: [.24, .38, .13], grassB: [.36, .43, .17], forestA: [.13, .22, .09], forestB: [.21, .29, .11], rock: [.42, .40, .38], rockD: [.30, .28, .27],
  arena: [.30, .29, .31], sandG: [.83, .72, .50], desertG: [.82, .63, .38], snowG: [.93, .95, .98], red: [.62, .32, .18]
};
const mix3a = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function makeBaseH(def, TT, seed) {
  const n1 = makeNoise(seed + 11), n2 = makeNoise(seed + 23), n3 = makeNoise(seed + 37), A = TT.amp, R = def.R, st = def.stretch;
  switch (def.type) {
    case 'indoor': return () => 0;
    case 'mountain': return (x, z) => {
      const r = Math.hypot(x / st, z), a = fbm(n1, x * 0.004, z * 0.004, 4, 2, 0.5), rid = Math.max(0, 1 - Math.abs(fbm(n2, x * 0.006, z * 0.006, 3, 2, 0.5)) * 1.7);
      return A * (0.5 * a + 0.4 * rid + 0.1) + A * 0.8 * sstep(R * 0.95, R * 2.0, r);
    };
    case 'desert': return (x, z) => { const d = 1 - Math.abs(n1(x * 0.007 + n2(x * 0.003, z * 0.003) * 2.0, z * 0.012)); return A * (0.15 * fbm(n3, x * 0.01, z * 0.01, 3, 2, 0.5) + 0.6 * d * d); };
    case 'sand': return (x, z) => A * (0.35 * fbm(n1, x * 0.01, z * 0.01, 3, 2, 0.5) + 0.25 * fbm(n2, x * 0.03, z * 0.03, 2, 2, 0.5));
    case 'snow': return (x, z) => A * (0.6 * fbm(n1, x * 0.006, z * 0.006, 4, 2, 0.5) + 0.2 * fbm(n2, x * 0.02, z * 0.02, 2, 2, 0.5));
    default: return (x, z) => A * fbm(n1, x * 0.005, z * 0.005, 4, 2, 0.5) + A * 0.18 * fbm(n2, x * 0.02, z * 0.02, 2, 2, 0.5);
  }
}

class World {
  constructor(def, custom) { this.def = def; this.TT = TTYPES[def.type]; this.custom = custom || null; this.chunks = []; this.dirty = new Set(); this.decor = []; this.obst = new Map(); this.props = {}; }

  async build(prog) {
    prog = prog || (() => { });
    const def = this.def, TT = this.TT, seed = def.seed;
    this.baseH0 = makeBaseH(def, TT, seed);
    this.trk = buildTrack(def, this.baseH0, this.custom);
    const trk = this.trk, b = trk.bounds, M = TT.indoor ? 42 : 125, span = CH * CELL;
    this.x0 = Math.floor((b.minX - M) / span) * span; this.x1 = Math.ceil((b.maxX + M) / span) * span;
    this.z0 = Math.floor((b.minZ - M) / span) * span; this.z1 = Math.ceil((b.maxZ + M) / span) * span;
    this.ncx = Math.round((this.x1 - this.x0) / span); this.ncz = Math.round((this.z1 - this.z0) / span);
    const NX = this.NX = this.ncx * CH + 1, NZ = this.NZ = this.ncz * CH + 1;
    const nv = NX * NZ;
    this.H = new Float32Array(nv); this.dist = new Float32Array(nv).fill(99); this.latA = new Float32Array(nv);
    this.surf = new Uint8Array(nv); this.col = new Float32Array(nv * 3); this.dark = new Uint8Array(nv); this.lamp = new Float32Array(nv); this.pud = new Uint8Array(nv);
    this.sArr = new Float32Array(nv);
    prog(0.1, 'Gelände wird modelliert…'); await yieldUI();
    const hw = trk.hw, o = {}, FSv = trk.FS, groundSurf = SURF_OF[TT.ground], trackSurf = SURF_OF[TT.surf];
    const bw = TT.indoor ? 5 : 60;
    for (let j = 0; j < NZ; j++) {
      const z = this.z0 + j * CELL;
      for (let i = 0; i < NX; i++) {
        const x = this.x0 + i * CELL, gi = j * NX + i;
        const bd = Math.min(x - this.x0, this.x1 - x, z - this.z0, this.z1 - z);
        let h = this.baseH0(x, z) * sstep(0, bw, bd);
        if (trk.near(x, z, o) && o.d < hw + 18) {
          const Fi = Math.floor(o.s / FSv), Fv = trk.F[Fi] || 0;
          const lat = clamp(o.lat, -(hw + 4), hw + 4);
          const ht = trk.centerH(o.s) - trk.bankTilt(o.s) * lat;
          const bl = 7 + 2.4 * Math.abs(Fv) + (TT.indoor ? 2 : 0);
          const w = 1 - sstep(hw + 0.8, hw + 0.8 + bl, o.d);
          h = lerp(h, ht, w);
          this.dist[gi] = o.d; this.latA[gi] = o.lat; this.sArr[gi] = o.s;
        }
        this.H[gi] = h;
      }
      if ((j & 31) === 31) { prog(0.1 + 0.25 * j / NZ, 'Gelände wird modelliert…'); await yieldUI(); }
    }
    // Oberflächen & Farben
    prog(0.38, 'Oberflächen & Texturen…'); await yieldUI();
    const nzc = makeNoise(seed + 5), nzd = makeNoise(seed + 6);
    const amp = Math.max(TT.amp, 1);
    for (let j = 0; j < NZ; j++) {
      const z = this.z0 + j * CELL;
      for (let i = 0; i < NX; i++) {
        const gi = j * NX + i, x = this.x0 + i * CELL, h = this.H[gi];
        const hl = this.H[gi - (i > 0 ? 1 : 0)], hr = this.H[gi + (i < NX - 1 ? 1 : 0)], hd = this.H[gi - (j > 0 ? NX : 0)], hu = this.H[gi + (j < NZ - 1 ? NX : 0)];
        const ny = 1 / Math.hypot((hl - hr) / (2 * CELL), 1, (hd - hu) / (2 * CELL));
        const d = this.dist[gi], p1 = nzc(x * 0.045, z * 0.045), p2 = nzc(x * 0.2 + 7, z * 0.2), p3 = hash2(i, j);
        const patch = 0.5 + 0.5 * nzc(x * 0.012 + 40, z * 0.012);
        // Untergrund
        let g;
        switch (TT.ground) {
          case 'grass': g = mix3a(PALS.grassA, PALS.grassB, patch); break;
          case 'forest': g = mix3a(PALS.forestA, PALS.forestB, patch); break;
          case 'sand': g = mix3a(PALS.sandG, PALS.sand, patch * 0.6); break;
          case 'desert': g = mix3a(PALS.desertG, PALS.red, clamp(0.35 + 0.5 * (nzd(x * 0.01, z * 0.02) * 0.5 + 0.5) + (h / amp) * 0.2, 0, 0.8) * 0.5); break;
          case 'snow': g = mix3a(PALS.snowG, [.82, .87, .94], patch * 0.5); break;
          case 'rock': g = mix3a(mix3a(PALS.grassA, PALS.rock, sstep(0.12, 0.35, h / amp)), PALS.rockD, patch * 0.5); if (h / amp > 0.78) g = mix3a(g, PALS.snowG, sstep(0.78, 0.95, h / amp)); break;
          default: g = PALS.arena;
        }
        if (TT.ground !== 'snow' && ny < 0.82) g = mix3a(g, TT.ground === 'desert' ? PALS.red : PALS.rock, sstep(0.82, 0.62, ny));
        if (TT.ground === 'snow' && ny < 0.7) g = mix3a(g, PALS.rock, sstep(0.7, 0.5, ny));
        // Strecke
        const tm = 1 - sstep(hw - 0.2, hw + 1.6, d);
        let c = g;
        if (tm > 0) {
          let tcol = PALS[TT.surf === 'dirt' ? 'dirt' : TT.surf];
          const lat = Math.abs(this.latA[gi]), line = 0.075 * Math.exp(-Math.pow(lat - hw * 0.38, 2) / 1.8);
          let k = 0.9 + 0.2 * (0.5 + 0.5 * p2) - line;
          if (d > hw - 0.3) k *= 0.82; // Rand etwas dunkler
          tcol = [tcol[0] * k, tcol[1] * k, tcol[2] * k];
          if (TT.surf === 'mud') { const m = 0.5 + 0.5 * p1; tcol = mix3a(tcol, [.36, .25, .16], m * 0.5); }
          c = mix3a(g, tcol, tm);
          this.surf[gi] = tm > 0.5 ? trackSurf : groundSurf;
        } else this.surf[gi] = groundSurf;
        const v = 0.92 + 0.16 * p3 + 0.08 * p1;
        this.col[gi * 3] = c[0] * v; this.col[gi * 3 + 1] = c[1] * v; this.col[gi * 3 + 2] = c[2] * v;
        // Pfützen-Potenzial
        let pot = TT.surf === 'mud' && tm > 0.4 ? 0.55 + 0.4 * p1 : 0.2 + 0.4 * p1;
        this.pud[gi] = clamp(pot * 255, 0, 255);
      }
      if ((j & 63) === 63) await yieldUI();
    }
    // sanftes Ambient-Occlusion (Kuhlen dunkler, Kuppen heller)
    for (let j = 2; j < NZ - 2; j++) for (let i = 2; i < NX - 2; i++) {
      const gi = j * NX + i; let s = 0;
      s += this.H[gi - 3 * 0 - 2] + this.H[gi + 2] + this.H[gi - 2 * NX] + this.H[gi + 2 * NX] + this.H[gi - NX - 2] + this.H[gi + NX + 2] + this.H[gi - NX + 2] + this.H[gi + NX - 2];
      const ao = clamp((this.H[gi] - s / 8) * 0.28, -0.3, 0.1), k = 1 + ao;
      this.col[gi * 3] *= k; this.col[gi * 3 + 1] *= k; this.col[gi * 3 + 2] *= k;
      const low = clamp((s / 8 - this.H[gi]) * 1.4, 0, 1); this.pud[gi] = clamp(this.pud[gi] + low * 120, 0, 255);
    }
    this.Hbase = this.H.slice();
    prog(0.5, 'Landschaft wird bepflanzt…'); await yieldUI();
    await this.buildDecor(prog);          // 32_decor.js
    prog(0.8, 'Gelände-Meshes werden gebaut…'); await yieldUI();
    this.idx = new Uint16Array(CH * CH * 6);
    { let q = 0; const W = CH + 1; for (let j = 0; j < CH; j++) for (let i = 0; i < CH; i++) { const a = j * W + i, bb = a + 1, c = a + W, d = c + 1; this.idx[q++] = a; this.idx[q++] = c; this.idx[q++] = bb; this.idx[q++] = bb; this.idx[q++] = c; this.idx[q++] = d; } }
    for (let cj = 0; cj < this.ncz; cj++) {
      for (let ci = 0; ci < this.ncx; ci++) this.chunks.push(this.makeChunk(ci, cj));
      if ((cj & 3) === 3) { prog(0.8 + 0.18 * cj / this.ncz, 'Gelände-Meshes werden gebaut…'); await yieldUI(); }
    }
    prog(1, 'Fertig'); return this;
  }

  makeChunk(ci, cj) {
    const nv = (CH + 1) * (CH + 1), f = new Float32Array(nv * VSZ), ch = { ci, cj, f, m: null, bs: [0, 0, 0, 0] };
    this.fillChunk(ch);
    ch.m = GFX.upload(f, this.idx, ch.bs); return ch;
  }
  fillChunk(ch) {
    const { ci, cj, f } = ch, NX = this.NX, NZ = this.NZ, H = this.H, col = this.col;
    let mn = 1e9, mx = -1e9, q = 0;
    for (let jj = 0; jj <= CH; jj++) for (let ii = 0; ii <= CH; ii++) {
      const i = ci * CH + ii, j = cj * CH + jj, gi = j * NX + i, h = H[gi];
      const hl = H[gi - (i > 0 ? 1 : 0)], hr = H[gi + (i < NX - 1 ? 1 : 0)], hd = H[gi - (j > 0 ? NX : 0)], hu = H[gi + (j < NZ - 1 ? NX : 0)];
      let nx = (hl - hr) / (2 * CELL), nz = (hd - hu) / (2 * CELL); const l = Math.hypot(nx, 1, nz); nx /= l; nz /= l; const ny = 1 / l;
      if (h < mn) mn = h; if (h > mx) mx = h;
      const dk = this.dark[gi] / 255, wear = 1 - 0.5 * dk, sf = this.surf[gi];
      let r = col[gi * 3] * wear, g = col[gi * 3 + 1] * wear, b = col[gi * 3 + 2] * wear;
      if (dk > 0.15 && SURF[sf].soft > 0.3) { const t = Math.min(1, dk * 0.8); r = lerp(r, 0.2, t * 0.5); g = lerp(g, 0.14, t * 0.5); b = lerp(b, 0.09, t * 0.5); }
      const o = q * VSZ;
      f[o] = this.x0 + i * CELL; f[o + 1] = h; f[o + 2] = this.z0 + j * CELL; f[o + 3] = nx; f[o + 4] = ny; f[o + 5] = nz;
      f[o + 6] = r; f[o + 7] = g; f[o + 8] = b; f[o + 9] = this.lamp[gi]; f[o + 10] = 0; f[o + 11] = this.pud[gi] / 255; q++;
    }
    const span = CH * CELL;
    ch.bs[0] = this.x0 + (ci + 0.5) * span; ch.bs[2] = this.z0 + (cj + 0.5) * span; ch.bs[1] = (mn + mx) / 2; ch.bs[3] = Math.hypot(span / 2, span / 2, (mx - mn) / 2) + 2;
  }
  refreshDirty(max) {
    let n = 0;
    for (const k of this.dirty) {
      const ch = this.chunks[k]; if (!ch) { this.dirty.delete(k); continue; }
      this.fillChunk(ch); const gl = GFX.gl; gl.bindBuffer(gl.ARRAY_BUFFER, ch.m.vbo); gl.bufferSubData(gl.ARRAY_BUFFER, 0, ch.f);
      this.dirty.delete(k); if (++n >= (max || 3)) break;
    }
  }
  markDirty(i, j) { const ci = Math.min(this.ncx - 1, Math.max(0, Math.floor(i / CH))), cj = Math.min(this.ncz - 1, Math.max(0, Math.floor(j / CH))); this.dirty.add(cj * this.ncx + ci); const ei = i % CH, ej = j % CH; if (ei <= 1 && ci > 0) this.dirty.add(cj * this.ncx + ci - 1); if (ej <= 1 && cj > 0) this.dirty.add((cj - 1) * this.ncx + ci); if (ei >= CH - 1 && ci < this.ncx - 1) this.dirty.add(cj * this.ncx + ci + 1); if (ej >= CH - 1 && cj < this.ncz - 1) this.dirty.add((cj + 1) * this.ncx + ci); }

  // ---- Abfragen ----
  h(x, z) {
    let fx = (x - this.x0) / CELL, fz = (z - this.z0) / CELL;
    fx = clamp(fx, 0, this.NX - 1.001); fz = clamp(fz, 0, this.NZ - 1.001);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, NX = this.NX, H = this.H, gi = j * NX + i;
    const ha = H[gi], hb = H[gi + 1], hc = H[gi + NX], hd = H[gi + NX + 1];
    return u + v <= 1 ? ha + (hb - ha) * u + (hc - ha) * v : hd + (hc - hd) * (1 - u) + (hb - hd) * (1 - v);
  }
  normal(x, z, o) {
    const e = 0.7, hl = this.h(x - e, z), hr = this.h(x + e, z), hd = this.h(x, z - e), hu = this.h(x, z + e);
    let nx = hl - hr, nz = hd - hu, ny = 2 * e; const l = Math.hypot(nx, ny, nz); o[0] = nx / l; o[1] = ny / l; o[2] = nz / l; return o;
  }
  gi(x, z) { const i = clamp(Math.round((x - this.x0) / CELL), 0, this.NX - 1), j = clamp(Math.round((z - this.z0) / CELL), 0, this.NZ - 1); return j * this.NX + i; }
  surfAt(x, z) { return this.surf[this.gi(x, z)]; }
  distAt(x, z) { return this.dist[this.gi(x, z)]; }
  inside(x, z, m) { m = m || 0; return x > this.x0 + m && x < this.x1 - m && z > this.z0 + m && z < this.z1 - m; }
  // Bodenverformung (weiche Untergründe) + Reifenspur-Verdunklung
  deform(x, z, depth, wear, maxSink) {
    const fx = (x - this.x0) / CELL, fz = (z - this.z0) / CELL, i0 = Math.round(fx), j0 = Math.round(fz);
    if (i0 < 1 || j0 < 1 || i0 >= this.NX - 1 || j0 >= this.NZ - 1) return;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const i = i0 + di, j = j0 + dj, gi = j * this.NX + i; const dd = Math.hypot(i - fx, j - fz); if (dd > 1.25) continue;
      const w = 1 - dd / 1.25;
      if (depth > 0) { const lim = this.Hbase[gi] - maxSink; this.H[gi] = Math.max(lim, this.H[gi] - depth * w); }
      this.dark[gi] = Math.min(255, this.dark[gi] + wear * w * 255);
      this.markDirty(i, j);
    }
  }
  drawTerrain(camPos, drawDist, o) {
    GFX.useSolid({ detail: 1, wet: o && o.wet, snow: o && o.snow, spot: o && o.spot });
    const dd = drawDist * drawDist;
    for (const ch of this.chunks) {
      const dx = ch.bs[0] - camPos[0], dz = ch.bs[2] - camPos[2];
      if (dx * dx + dz * dz > (drawDist + ch.bs[3]) * (drawDist + ch.bs[3])) continue;
      GFX.drawMesh(ch.m, true);
    }
  }
}
