// ===================== 32_decor.js — Bäume, Tribünen, Zäune, Berge =====================
M4.trs = (x, y, z, rot, sc) => { const c = Math.cos(rot) * sc, s = Math.sin(rot) * sc; return new Float32Array([c, 0, -s, 0, 0, sc, 0, 0, s, 0, c, 0, x, y, z, 1]); };
const CROWD_COLS = [[.85, .15, .15], [.15, .35, .8], [.95, .8, .1], [.15, .6, .3], [.9, .9, .92], [.1, .1, .12], [.9, .45, .1], [.6, .2, .7], [.2, .75, .8]];
const SKIN = [[.95, .75, .6], [.8, .58, .42], [.55, .38, .28], [.35, .24, .18]];
const qDens = () => ({ low: 0.35, medium: 0.6, high: 1, ultra: 1.3 }[Settings.quality] || 1);

function makeProtos(TT) {
  const mb = new MB(8000), P = {}, jit = (c, k, r) => [c[0] * (1 + (r() - 0.5) * k), c[1] * (1 + (r() - 0.5) * k), c[2] * (1 + (r() - 0.5) * k)];
  const snowy = TT.ground === 'snow';
  for (let v = 0; v < 3; v++) { // Kiefern / Tannen
    const r = rng(100 + v), h = [1.0, 1.35, 0.8][v], w = [1.0, 0.8, 1.25][v];
    mb.cyl(0, 0, 0, 0.2 * w, 0.11, 2.8 * h, 6, [.28, .19, .11], 0, 0, false);
    const ncone = 4; for (let k = 0; k < ncone; k++) {
      const col = snowy ? [.62 + k * .04, .74 + k * .03, .66 + k * .03] : jit([.1 + k * .012, .26 + k * .02, .1], 0.25, r);
      mb.cyl(0, (1.5 + k * 1.5 * h), 0, (2.1 - k * 0.42) * w, 0.02, 2.4 * h, 8, col, 0, 0.03 + k * 0.045, false);
    }
    P['pine' + v] = mb.part();
  }
  for (let v = 0; v < 3; v++) { // Laubbäume
    const r = rng(200 + v), g = [[.2, .42, .12], [.28, .5, .14], [.45, .46, .12]][v];
    mb.cyl(0, 0, 0, 0.28, 0.16, 3.4, 6, [.34, .24, .15], 0, 0, false);
    for (let k = 0; k < 4; k++) mb.sphere((r() - 0.5) * 1.6, 3.8 + r() * 1.3, (r() - 0.5) * 1.6, 1.4 + r() * 0.8, 1.2 + r() * 0.6, 1.4 + r() * 0.8, 8, 5, jit(g, 0.3, r), 0, 0.12, 0.35, 11 + k + v * 5);
    P['leaf' + v] = mb.part();
  }
  { // Palme
    const r = rng(300); let x = 0, y = 0, a = 0.1;
    for (let k = 0; k < 6; k++) { mb.push(M4.mul(M4.trans(x, y, 0), M4.rotZ(-a))); mb.cyl(0, 0, 0, 0.22 - k * 0.018, 0.2 - k * 0.018, 1.2, 6, [.5, .4, .28], 0, 0, false); mb.pop(); x += Math.sin(a) * 1.2; y += Math.cos(a) * 1.2; a += 0.06; }
    for (let f = 0; f < 8; f++) {
      const ang = f / 8 * TAU, dx = Math.cos(ang), dz = Math.sin(ang), sx = -dz, sz = dx, col = [.2 + r() * .1, .5 + r() * .12, .15];
      let px = x, py = y, pz = 0, pw = 0.5;
      for (let s = 0; s < 3; s++) {
        const nx = px + dx * 1.2, nz = pz + dz * 1.2, ny = py + (s === 0 ? 0.5 : -0.25 - s * 0.3), pwn = s === 2 ? 0.05 : pw * 0.9;
        mb.quad([px + sx * pw, py, pz + sz * pw], [nx + sx * pwn, ny, nz + sz * pwn], [nx - sx * pwn, ny, nz - sz * pwn], [px - sx * pw, py, pz - sz * pw], col, 0, 0.2);
        px = nx; py = ny; pz = nz; pw = pwn;
      }
    }
    P.palm = mb.part();
  }
  { mb.cyl(0, 0, 0, 0.32, 0.28, 3.4, 8, [.22, .5, .24], 0, 0, true); mb.sphere(0, 3.4, 0, 0.3, 0.3, 0.3, 8, 4, [.22, .5, .24]); mb.cyl(0.32, 1.2, 0, 0.16, 0.14, 0.9, 6, [.22, .5, .24], 0, 0, true); mb.cyl(0.32, 1.2, 0, 0.16, 0.16, 0.5, 6, [.22, .5, .24]); mb.cyl(0.65, 1.5, 0, 0.15, 0.13, 1.1, 6, [.22, .5, .24], 0, 0, true); mb.cyl(-0.3, 1.6, 0, 0.14, 0.12, 0.8, 6, [.22, .5, .24], 0, 0, true); P.cactus = mb.part(); }
  { mb.cyl(0, 0, 0, 0.16, 0.08, 3, 5, [.35, .3, .24]); mb.push(M4.mul(M4.trans(0, 1.8, 0), M4.rotZ(-0.9))); mb.cyl(0, 0, 0, 0.08, 0.04, 1.4, 5, [.35, .3, .24]); mb.pop(); mb.push(M4.mul(M4.trans(0, 2.2, 0), M4.rotZ(0.8))); mb.cyl(0, 0, 0, 0.07, 0.03, 1.2, 5, [.35, .3, .24]); mb.pop(); P.dead = mb.part(); }
  const rockCols = TT.ground === 'desert' ? [[.62, .38, .24], [.7, .45, .28]] : TT.ground === 'snow' ? [[.5, .52, .56], [.62, .64, .7]] : TT.ground === 'sand' ? [[.64, .58, .48], [.55, .5, .44]] : [[.42, .41, .4], [.5, .48, .45]];
  for (let v = 0; v < 3; v++) { mb.sphere(0, 0.25, 0, 1, 0.8, 1, 7, 5, rockCols[v % 2], 0, 0, 0.55, 40 + v * 3); P['rock' + v] = mb.part(); }
  mb.sphere(0, 0.4, 0, 0.8, 0.6, 0.8, 7, 4, snowy ? [.7, .78, .7] : [.2, .38, .12], 0, 0.14, 0.4, 70); P.bush = mb.part();
  mb.cyl(0, 0, 0, 0.06, 0.0, 0.5, 4, [.3, .5, .15], 0, 0.1, false); mb.push(M4.mul(M4.trans(0.12, 0, 0.05), M4.rotZ(-0.3))); mb.cyl(0, 0, 0, 0.05, 0.0, 0.4, 4, [.34, .52, .16], 0, 0.1, false); mb.pop(); mb.push(M4.mul(M4.trans(-0.1, 0, -0.06), M4.rotZ(0.3))); mb.cyl(0, 0, 0, 0.05, 0.0, 0.42, 4, [.28, .46, .14], 0, 0.1, false); mb.pop(); P.tuft = mb.part();
  return P;
}

World.prototype.addObst = function (x, z, r, top, kind) {
  const o = { x, z, r, top, kind }, ci = Math.floor((x - this.x0) / 8), cj = Math.floor((z - this.z0) / 8);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { /* nur Mittelzelle, Radius klein */ }
  const k = ci * 2048 + cj; let arr = this.obst.get(k); if (!arr) { arr = []; this.obst.set(k, arr); } arr.push(o);
};
World.prototype.obstNear = function (x, z, r, y) {
  const ci = Math.floor((x - this.x0) / 8), cj = Math.floor((z - this.z0) / 8);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const arr = this.obst.get((ci + a) * 2048 + (cj + b)); if (!arr) continue;
    for (let q = 0; q < arr.length; q++) { const o = arr[q], dx = x - o.x, dz = z - o.z, rr = r + o.r; if (dx * dx + dz * dz < rr * rr && y < o.top) return o; }
  }
  return null;
};

World.prototype.flattenRect = function (cx, cz, ux, uz, hl, hd, y, margin) { // ux,uz = Längsrichtung, Rechteck-Halblängen hl (längs) und hd (quer)
  const vx = -uz, vz = ux, R = Math.hypot(hl, hd) + margin;
  const i0 = Math.max(0, Math.floor((cx - R - this.x0) / CELL)), i1 = Math.min(this.NX - 1, Math.ceil((cx + R - this.x0) / CELL));
  const j0 = Math.max(0, Math.floor((cz - R - this.z0) / CELL)), j1 = Math.min(this.NZ - 1, Math.ceil((cz + R - this.z0) / CELL));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const x = this.x0 + i * CELL - cx, z = this.z0 + j * CELL - cz, a = Math.abs(x * ux + z * uz), b = Math.abs(x * vx + z * vz);
    const da = Math.max(0, a - hl), db = Math.max(0, b - hd), d = Math.hypot(da, db), w = 1 - sstep(0, margin, d);
    if (w > 0) { const gi = j * this.NX + i; this.H[gi] = lerp(this.H[gi], y, w); if (w > 0.6) { const c = PALS.grassA; this.col[gi * 3] = c[0] * 0.9; this.col[gi * 3 + 1] = c[1] * 0.9; this.col[gi * 3 + 2] = c[2] * 0.9; } }
  }
};

World.prototype.addStand = function (mb, r, cx, cy, cz, ax, az, len, tiers, o) {
  o = o || {}; const yaw = Math.atan2(ax, az), cs = Math.cos(yaw), sn = Math.sin(yaw), dens = (o.dens != null ? o.dens : 0.85) * Math.min(1, qDens() + 0.2);
  mb.push(M4.mul(M4.trans(cx, cy, cz), M4.rotY(yaw)));
  const conc = o.col || [.58, .58, .6], depth = tiers * 0.9 + 1.2;
  mb.box(0, -2.0, depth / 2, len + 1, 4, depth, [.4, .4, .42]);
  for (let k = 0; k < tiers; k++) {
    const T = 0.55 * (k + 1), zc = 0.6 + 0.9 * k + 0.45;
    mb.box(0, T / 2, zc, len, T, 0.9, k % 2 ? [conc[0] * 0.9, conc[1] * 0.9, conc[2] * 0.92] : conc);
    for (let x = -len / 2 + 0.6; x < len / 2 - 0.4; x += 0.72) {
      if (r() > dens) continue; const xj = x + (r() - 0.5) * 0.2, cc = CROWD_COLS[Math.floor(r() * CROWD_COLS.length)], sk = SKIN[Math.floor(r() * SKIN.length)];
      mb.box(xj, T + 0.4, zc + 0.05, 0.44, 0.7, 0.3, cc, 0, -0.1); mb.box(xj, T + 0.9, zc + 0.05, 0.22, 0.24, 0.22, sk, 0, -0.1);
    }
  }
  mb.box(0, 0.55, 0.15, len, 0.06, 0.06, [.85, .85, .88]); mb.box(0, 1.0, 0.15, len, 0.06, 0.06, [.85, .85, .88]);
  mb.box(0, 0.35, 0.1, len, 0.7, 0.12, o.board || [.8, .1, .1]);
  if (o.roof) {
    const Ht = 0.55 * tiers + 3.4; mb.box(0, Ht, depth / 2 + 0.6, len + 2, 0.22, depth + 2.2, [.28, .3, .34]);
    for (let x = -len / 2; x <= len / 2; x += 14) mb.box(x, Ht / 2, depth + 0.8, 0.3, Ht, 0.3, [.5, .5, .54]);
    if (o.lights) for (let x = -len / 2 + 3; x < len / 2; x += 7) mb.box(x, Ht - 0.2, depth / 2 + 0.6, 1.6, 0.12, 0.5, [1, .96, .85], 1.4);
  }
  mb.pop();
  for (let x = -len / 2; x <= len / 2; x += 1.4) { const wx = cx + cs * x - sn * (-0.4), wz = cz - sn * x + cs * (-0.4); this.addObst(wx, wz, 0.9, cy + 2.5, 1); }
  (this.props.stands = this.props.stands || []).push({ x: cx + ax * (tiers * 0.45), z: cz + az * (tiers * 0.45), len });
};

World.prototype.buildDecor = async function (prog) {
  const TT = this.TT, trk = this.trk, hw = trk.hw, def = this.def, seed = def.seed, r = rng(seed + 777), qd = qDens();
  const protos = makeProtos(TT), items = []; // {p:proto name, x,y,z,rot,sc,tint, cell}
  const addItem = (p, x, z, sc, tint, y) => items.push({ p, x, y: y != null ? y : this.h(x, z) - 0.05, z, rot: r() * TAU, sc, tint });
  const area = (this.x1 - this.x0) * (this.z1 - this.z0), nzc = makeNoise(seed + 55);
  const CELLD = 64, ncx = Math.ceil((this.x1 - this.x0) / CELLD), ncz = Math.ceil((this.z1 - this.z0) / CELLD);
  const cellOf = (x, z) => Math.floor((z - this.z0) / CELLD) * ncx + Math.floor((x - this.x0) / CELLD);
  const cellB = new Map(); const mb = new MB(60000);
  const props = this.props; props.marshals = []; props.lamps = []; props.groups = []; props.boards = [];
  const mbFor = (x, z) => { const c = cellOf(x, z); let e = cellB.get(c); if (!e) { e = { mb: new MB(60000), c }; cellB.set(c, e); } return e.mb; };
  const flat = (x, z) => { const n = [0, 0, 0]; this.normal(x, z, n); return n[1]; };
  const ok = (x, z, clear) => { if (x < this.x0 + 8 || x > this.x1 - 8 || z < this.z0 + 8 || z > this.z1 - 8) return false; const gi = this.gi(x, z); return this.dist[gi] > hw + clear; };
  const T = TT, snow = TT.ground === 'snow';
  prog && prog(0.52, 'Tribünen & Anlagen…');
  // ---- Start/Ziel ----
  const p0 = trk.at(0, {}), L = trk.L;
  props.start = { x: p0.x, z: p0.z, tx: p0.tx, tz: p0.tz, nx: p0.nx, nz: p0.nz, y: this.h(p0.x, p0.z), psi: p0.psi };
  // Tribünen
  const standDef = [];
  if (T.stands >= 1) standDef.push(1);
  if (T.stands >= 2) standDef.push(-1);
  for (const side of standDef) {
    const off = hw + 15, cx = p0.x + p0.nx * side * off + p0.tx * -4, cz = p0.z + p0.nz * side * off - 0, base = this.h(p0.x + p0.nx * side * (hw + 8), p0.z + p0.nz * side * (hw + 8)) + 0.3;
    const len = T.indoor ? 60 : 64, tiers = 7;
    { // Tribüne nie auf einen anderen Streckenabschnitt bauen (enge Arenen)
      let clear = true; const tx = p0.tx, tz = p0.tz, sx = p0.nx * side, sz = p0.nz * side;
      for (let q = -len / 2; q <= len / 2 && clear; q += 4) for (let d = -3; d <= 11; d += 2) { const px = cx + tx * q + sx * d, pz = cz + tz * q + sz * d; if (this.dist && px > this.x0 && px < this.x1 && pz > this.z0 && pz < this.z1 && this.dist[this.gi(px, pz)] < hw + 1.5) { clear = false; break; } }
      if (!clear) continue;
    }
    this.flattenRect(cx + p0.nx * side * 3.5, cz + p0.nz * side * 3.5, p0.tx, p0.tz, len / 2 + 2, 7, base, 8);
    this.addStand(mbFor(cx, cz), r, cx, base, cz, p0.nx * side, p0.nz * side, len, tiers, { roof: true, lights: T.lamps || T.indoor, board: side > 0 ? [.1, .3, .75] : [.8, .1, .1] });
  }
  if (T.indoor) { // Arena: vier Tribünen + Wände + Dach
    const W = this.x1 - this.x0, D = this.z1 - this.z0, ym = 0.2;
    const sides = [[0, 1, this.x0 + W / 2, this.z0 + 6, W - 24], [0, -1, this.x0 + W / 2, this.z1 - 6, W - 24], [1, 0, this.x0 + 6, this.z0 + D / 2, D - 24], [-1, 0, this.x1 - 6, this.z0 + D / 2, D - 24]];
    const WH = 20, wallC = [.2, .21, .25], mbW = mbFor(this.x0 + W / 2, this.z0 + D / 2);
    for (const [ax, az, x, z, len] of sides) {
      const tangent = [-az, ax]; this.addStand(mbFor(x, z), r, x, ym, z, ax, az, len, 5, { roof: false, dens: 0.8, board: [.1, .1, .14] });
      // Wand dahinter
      const bx = x + ax * (5 * 0.9 + 1.4), bz = z + az * (5 * 0.9 + 1.4);
      for (let q = -len / 2; q < len / 2; q += 8) { const wx = bx - 0 + tangent[0] * q, wz = bz + tangent[1] * q; mbW.push(M4.mul(M4.trans(wx, 0, wz), M4.rotY(Math.atan2(ax, az)))); mbW.box(0, WH / 2, 0, 8.05, WH, 0.6, wallC); mbW.box(0, 5, -0.35, 8, 1.6, 0.1, [(q / 8) % 2 ? .8 : .1, .2, (q / 8) % 2 ? .1 : .7], 0.8); mbW.pop(); }
    }
    // Dach
    const rc = [this.x0 + W / 2, this.z0 + D / 2];
    for (let gx = this.x0; gx < this.x1; gx += 24) for (let gz = this.z0; gz < this.z1; gz += 24) {
      const m2 = mbFor(gx + 12, gz + 12); m2.box(gx + 12, WH + 0.6, gz + 12, 24, 0.5, 24, [.16, .17, .2]);
      m2.box(gx + 12, WH - 0.1, gz + 12, 20, 0.2, 2.4, [1, .97, .88], 1.6); m2.box(gx + 12, WH - 0.1, gz + 12, 2.4, 0.2, 20, [1, .97, .88], 1.6);
    }
    // Außenwand Kollision
    for (let x = this.x0 + 3; x < this.x1 - 3; x += 1.8) { this.addObst(x, this.z0 + 3, 1.2, 30, 1); this.addObst(x, this.z1 - 3, 1.2, 30, 1); }
    for (let z = this.z0 + 3; z < this.z1 - 3; z += 1.8) { this.addObst(this.x0 + 3, z, 1.2, 30, 1); this.addObst(this.x1 - 3, z, 1.2, 30, 1); }
    props.arena = true;
  } else {
    // Zaun am Weltrand (sichtbar, kollidierend)
    const inset = 7, mf = (x, z) => mbFor(x, z);
    const seg = (xa, za, xb, zb) => {
      const len = Math.hypot(xb - xa, zb - za), n = Math.floor(len / 3), ux = (xb - xa) / len, uz = (zb - za) / len, yaw = Math.atan2(ux, uz);
      for (let q = 0; q < n; q++) {
        const x = xa + ux * (q + 0.5) * 3, z = za + uz * (q + 0.5) * 3, y = this.h(x, z);
        const m = mf(x, z); m.push(M4.mul(M4.trans(x, y, z), M4.rotY(yaw)));
        const c = q % 4 < 2 ? [.9, .9, .92] : [.75, .1, .1]; m.box(0, 0.95, 0, 0.12, 1.9, 3, [.35, .35, .38]); m.box(0.08, 1.15, 0, 0.06, 1.1, 2.9, c); m.pop();
        if (q % 2 === 0) this.addObst(x, z, 1.2, y + 2, 1);
      }
    };
    seg(this.x0 + inset, this.z0 + inset, this.x1 - inset, this.z0 + inset); seg(this.x1 - inset, this.z0 + inset, this.x1 - inset, this.z1 - inset);
    seg(this.x1 - inset, this.z1 - inset, this.x0 + inset, this.z1 - inset); seg(this.x0 + inset, this.z1 - inset, this.x0 + inset, this.z0 + inset);
  }
  // Startgatter-Pfosten, Zielportal bei s=0, Schild
  { const m = mbFor(p0.x, p0.z), y = props.start.y;
    m.push(M4.mul(M4.trans(p0.x, y, p0.z), M4.rotY(p0.psi)));
    const W2 = hw + 1.4;
    m.box(-W2, 3.2, 0, 0.5, 6.4, 0.5, [.2, .2, .24]); m.box(W2, 3.2, 0, 0.5, 6.4, 0.5, [.2, .2, .24]); m.box(0, 6.5, 0, W2 * 2 + 0.6, 0.9, 0.5, [.14, .14, .17]);
    for (let q = 0; q < 18; q++) { const w = (W2 * 2) / 18; for (let k = 0; k < 2; k++) m.box(-W2 + w * (q + 0.5), 6.3 + k * 0.4, -0.3, w * 0.98, 0.4, 0.05, (q + k) % 2 ? [.95, .95, .95] : [.05, .05, .05]); }
    m.box(0, 7.4, 0, 6, 0.9, 0.3, [1, .42, 0], 0.4);
    m.pop();
    this.addObst(p0.x + p0.nx * W2, p0.z + p0.nz * W2, 0.45, y + 6, 3); this.addObst(p0.x - p0.nx * W2, p0.z - p0.nz * W2, 0.45, y + 6, 3);
    // Startgatter-Pfosten bei s = L-5 (Gatter wird dynamisch gezeichnet)
    const g = trk.at(L - 5, {}); props.gate = { x: g.x, z: g.z, tx: g.tx, tz: g.tz, psi: g.psi, y: this.h(g.x, g.z), s: L - 5 };
    const m2 = mbFor(g.x, g.z); m2.push(M4.mul(M4.trans(g.x, props.gate.y, g.z), M4.rotY(g.psi)));
    m2.box(-(hw + 0.8), 0.6, 0, 0.35, 1.2, 0.5, [.25, .25, .28]); m2.box(hw + 0.8, 0.6, 0, 0.35, 1.2, 0.5, [.25, .25, .28]); m2.pop();
    // Startampel
  }
  // ---- Banden, Reifenstapel, Strohballen, Zuschauer ----
  prog && prog(0.6, 'Streckenbegrenzung…');
  const N = trk.N, ds = trk.ds;
  const boardCols = [[.8, .1, .12], [.1, .3, .75], [.95, .8, .1], [.95, .95, .95], [.1, .6, .3], [1, .42, 0]];
  let lastMarshal = -999, lastLamp = -999, lastGroup = -999, gcount = 0;
  for (let i = 0; i < N; i += 3) {
    const s = i * ds, k = trk.ks[i], x = trk.X[i], z = trk.Z[i], nx = trk.TZ[i], nz = -trk.TX[i];
    if (s > L - 8 || s < 5) continue;
    const corner = Math.abs(k) > 0.022, out = k > 0 ? -1 : 1; // Außenseite
    if (corner && !T.indoor) {
      const lat = hw + 3.4, bx = x + nx * out * lat, bz = z + nz * out * lat, yaw = Math.atan2(trk.TX[i], trk.TZ[i]);
      if ((i / 3) % 2 === 0 && this.dist[this.gi(bx, bz)] > hw + 0.8) {
        const m = mbFor(bx, bz), col = boardCols[(i / 6 | 0) % boardCols.length]; m.push(M4.mul(M4.trans(bx, this.h(bx, bz), bz), M4.rotY(yaw)));
        m.box(0, 0.5, 0, 0.15, 1.0, 5.6, col); m.box(0.09, 0.5, 0, 0.04, 0.4, 5.2, [1, 1, 1]); m.box(0, 0.25, 0, 0.5, 0.5, 0.18, [.25, .25, .28]); m.pop();
        this.addObst(bx, bz, 1.0, 1.2, 1);
      } else if (this.dist[this.gi(bx, bz)] > hw + 0.8) { // Reifenstapel
        const bz2 = bz, y = this.h(bx, bz2), m = mbFor(bx, bz2);
        for (let q = 0; q < 3; q++) { m.cyl(bx, y + q * 0.28, bz2, 0.48, 0.48, 0.28, 8, q % 2 ? [.92, .92, .94] : [.8, .1, .1]); }
        this.addObst(bx, bz2, 0.5, y + 0.9, 1);
      }
    }
    if (T.indoor && Math.abs(k) > 0.03 && (i / 3) % 3 === 0 && this.dist[this.gi(x + nx * out * (hw + 1.8), z + nz * out * (hw + 1.8))] > hw + 0.9) { // Strohballen in Kurven (nie auf einem anderen Streckenteil)
      const bx = x + nx * out * (hw + 1.8), bz = z + nz * out * (hw + 1.8), y = this.h(bx, bz), m = mbFor(bx, bz); m.push(M4.mul(M4.trans(bx, y, bz), M4.rotY(Math.atan2(trk.TX[i], trk.TZ[i])))); m.box(0, 0.45, 0, 0.9, 0.9, 1.3, [.82, .68, .25]); m.pop(); this.addObst(bx, bz, 0.8, y + 1, 1);
    }
    if (corner && s - lastMarshal > 110 && !T.indoor) { lastMarshal = s; const lat = hw + 4.5, mx = x + nx * out * lat, mz = z + nz * out * lat; props.marshals.push({ x: mx, z: mz, y: this.h(mx, mz), yaw: Math.atan2(-nx * out, -nz * out), s }); }
    if (T.lamps && s - lastLamp > 52) { lastLamp = s; const side = (props.lamps.length % 2) ? 1 : -1, lat = hw + 3.5, lx = x + nx * side * lat, lz = z + nz * side * lat, ly = this.h(lx, lz), m = mbFor(lx, lz);
      m.cyl(lx, ly, lz, 0.18, 0.12, 9, 6, [.3, .3, .34], 0, 0, false); m.box(lx - nx * side * 1.0, ly + 9.1, lz - nz * side * 1.0, 2.2, 0.18, 0.5, [.2, .2, .22]); m.box(lx - nx * side * 1.8, ly + 8.95, lz - nz * side * 1.8, 0.9, 0.16, 0.6, [1, .95, .8], 2.0);
      props.lamps.push({ x: lx, z: lz, y: ly + 9, k: 1 }); this.addObst(lx, lz, 0.3, ly + 9, 3); }
    if (!T.indoor && T.stands >= 1 && corner && s - lastGroup > 260 && gcount < 3 && s > 60 && s < L - 80) { // Zuschauergruppe
      lastGroup = s; gcount++; const m = mbFor(x, z); for (let q = 0; q < 16; q++) { const lat = hw + 6.5 + (q % 2) * 0.9, gx = x + nx * out * lat + trk.TX[i] * (q - 8) * 0.8, gz = z + nz * out * lat + trk.TZ[i] * (q - 8) * 0.8, y = this.h(gx, gz); if (this.dist[this.gi(gx, gz)] < hw + 3) continue; const cc = CROWD_COLS[Math.floor(r() * CROWD_COLS.length)], sk = SKIN[Math.floor(r() * 4)]; m.box(gx, y + 0.8, gz, 0.46, 0.8, 0.32, cc, 0, -0.12); m.box(gx, y + 1.35, gz, 0.24, 0.26, 0.24, sk, 0, -0.12); m.box(gx, y + 0.35, gz, 0.4, 0.7, 0.3, [.2, .22, .3]); }
    }
  }
  // Nachtlicht in Gelände einbacken
  if (T.lamps) for (const l of props.lamps) { const R = 26, i0 = Math.floor((l.x - R - this.x0) / CELL), i1 = Math.ceil((l.x + R - this.x0) / CELL), j0 = Math.floor((l.z - R - this.z0) / CELL), j1 = Math.ceil((l.z + R - this.z0) / CELL);
    for (let j = Math.max(0, j0); j <= Math.min(this.NZ - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(this.NX - 1, i1); i++) { const dx = this.x0 + i * CELL - l.x, dz = this.z0 + j * CELL - l.z, d = Math.hypot(dx, dz) / R; if (d < 1) this.lamp[j * this.NX + i] += (1 - d) * (1 - d) * 1.3; } }
  if (T.stands >= 1 && T.lamps) for (const s of (props.stands || [])) { /* Tribünenlicht reicht über Emissive */ }
  // Bäume, Felsen, Büsche
  prog && prog(0.66, 'Vegetation…');
  const treeD = 0.5 * T.trees * qd, nTry = Math.floor(area / 100 * treeD * 2.5);
  const types = T.ground === 'desert' ? ['cactus', 'cactus', 'dead', 'rock0'] : T.ground === 'sand' ? ['palm', 'palm', 'bush'] : T.ground === 'snow' ? ['pine0', 'pine1', 'pine2', 'pine1', 'dead'] : T.ground === 'rock' ? ['pine0', 'pine1', 'rock1'] : ['pine0', 'pine1', 'pine2', 'leaf0', 'leaf1', 'leaf2'];
  for (let q = 0; q < nTry; q++) {
    const x = this.x0 + r() * (this.x1 - this.x0), z = this.z0 + r() * (this.z1 - this.z0);
    if (!ok(x, z, 5.5 + (T.trees > 0.9 ? 0 : 3))) continue;
    const m = nzc(x * 0.02, z * 0.02); if (T.trees > 0.9 ? m < -0.35 : m < 0.05 && r() < 0.8) continue;
    const gi = this.gi(x, z), h = this.H[gi]; if (T.ground === 'rock' && h > 0.5 * T.amp) continue;
    if (flat(x, z) < 0.82) continue;
    let ty = types[Math.floor(r() * types.length)];
    if (T.ground === 'forest' && r() < 0.6) ty = 'pine' + Math.floor(r() * 3);
    const sc = 0.8 + r() * 0.7, tint = [0.85 + r() * 0.3, 0.85 + r() * 0.3, 0.85 + r() * 0.3];
    addItem(ty, x, z, sc, tint);
    if (ty.startsWith('pine') || ty.startsWith('leaf') || ty === 'palm' || ty === 'dead' || ty === 'cactus') this.addObst(x, z, 0.32 * sc, h + 6, 0);
  }
  const rockN = Math.floor(area / 100 * (T.ground === 'rock' ? 0.12 : 0.025) * qd);
  for (let q = 0; q < rockN; q++) {
    const x = this.x0 + r() * (this.x1 - this.x0), z = this.z0 + r() * (this.z1 - this.z0); if (!ok(x, z, 4.5)) continue;
    const sc = 0.5 + r() * (T.ground === 'rock' ? 3.2 : 1.6); addItem('rock' + Math.floor(r() * 3), x, z, sc, [0.9 + r() * 0.2, 0.9 + r() * 0.2, 0.9 + r() * 0.2]); this.addObst(x, z, 0.85 * sc, this.h(x, z) + 0.7 * sc, 2);
  }
  if (T.ground !== 'desert' && T.ground !== 'snow') {
    const bN = Math.floor(area / 100 * 0.1 * qd);
    for (let q = 0; q < bN; q++) { const x = this.x0 + r() * (this.x1 - this.x0), z = this.z0 + r() * (this.z1 - this.z0); if (ok(x, z, 4)) addItem('bush', x, z, 0.7 + r() * 0.9, [0.8 + r() * 0.4, 0.8 + r() * 0.4, 0.8 + r() * 0.4]); }
    const tN = Math.floor(N * 2 * 4 * qd);
    for (let q = 0; q < tN; q++) { const i = Math.floor(r() * N), side = r() < 0.5 ? -1 : 1, lat = hw + 1.4 + r() * 14, x = trk.X[i] + trk.TZ[i] * side * lat, z = trk.Z[i] - trk.TX[i] * side * lat; if (ok(x, z, 1.4)) addItem('tuft', x, z, 0.7 + r() * 0.8, [0.8 + r() * 0.5, 0.9 + r() * 0.3, 0.7 + r() * 0.4]); }
  }
  // Items → Zell-Meshes
  prog && prog(0.72, 'Objekte werden gebündelt…');
  for (const it of items) { const mbx = mbFor(it.x, it.z); mbx.addPart(protos[it.p], M4.trs(it.x, it.y, it.z, it.rot, it.sc), it.tint); }
  this.decorMeshes = [];
  for (const e of cellB.values()) for (const m of e.mb.finish()) this.decorMeshes.push(m);
  this.Hbase.set(this.H);
  this.buildBackdrop();
};

World.prototype.buildBackdrop = function () {
  const T = this.TT, mb = new MB(60000), rr = rng(this.def.seed + 4242), nz = makeNoise(this.def.seed + 9);
  const cx = (this.x0 + this.x1) / 2, cz = (this.z0 + this.z1) / 2, R0 = Math.hypot(this.x1 - this.x0, this.z1 - this.z0) / 2 + 160, K = 120;
  if (!T.indoor) {
    const cols = {
      mountain: [[.42, .44, .5], [.95, .96, 1]], snow: [[.5, .56, .66], [.97, .98, 1]], forest: [[.2, .3, .24], [.3, .4, .32]], desert: [[.7, .45, .28], [.85, .62, .4]],
      sand: [[.6, .62, .55], [.7, .7, .6]], default: [[.3, .4, .32], [.45, .52, .42]]
    };
    const c = cols[this.def.type] || cols.default, big = (this.def.type === 'mountain' || this.def.type === 'snow') ? 1 : this.def.type === 'desert' ? 0.45 : 0.3;
    for (let layer = 0; layer < 2; layer++) {
      const Rl = R0 + layer * 420 + 120, Hm = (260 + layer * 200) * big + 40;
      for (let k = 0; k < K; k++) {
        const a0 = k / K * TAU, a1 = (k + 1) / K * TAU, h0 = Hm * (0.25 + 0.75 * Math.max(0, 0.5 + 0.5 * fbm(nz, Math.cos(a0) * 1.2 + layer * 7, Math.sin(a0) * 1.2, 3, 2, 0.5))), h1 = Hm * (0.25 + 0.75 * Math.max(0, 0.5 + 0.5 * fbm(nz, Math.cos(a1) * 1.2 + layer * 7, Math.sin(a1) * 1.2, 3, 2, 0.5)));
        const hm = (h0 + h1) / 2, ra = Rl + 260, p = (a, R, y) => [cx + Math.cos(a) * R, y, cz + Math.sin(a) * R];
        const top = mix3a(c[0], c[1], clamp(hm / Hm * 1.1 - 0.15, 0, 1)), low = mix3a(c[0], c[0], 0).map(v => v * 0.85);
        const am = (a0 + a1) / 2;
        mb.quad(p(a0, Rl, -30), p(a1, Rl, -30), p(a1, ra, h1), p(a0, ra, h0), top);
        mb.quad(p(a0, ra, h0), p(a1, ra, h1), p(a1, ra + 320, -30), p(a0, ra + 320, -30), low);
      }
    }
  }
  const out = mb.finish();
  // Boden-Rand (Skirt)
  const mb2 = new MB(60000), BIG = 9000, g = this.TT.ground, gc = g === 'sand' ? PALS.sandG : g === 'desert' ? PALS.desertG : g === 'snow' ? PALS.snowG : g === 'rock' ? PALS.rockD : g === 'forest' ? PALS.forestA : g === 'arena' ? PALS.arena : PALS.grassA;
  const sc = gc.map(v => v * 0.95);
  const q = (x0, z0, x1, z1) => mb2.quad([x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1], sc);
  if (!T.indoor) { q(cx - BIG, this.z1, cx + BIG, cz + BIG); q(cx - BIG, cz - BIG, cx + BIG, this.z0); q(this.x1, this.z0, cx + BIG, this.z1); q(cx - BIG, this.z0, this.x0, this.z1); }
  this.backdrop = out; this.skirt = mb2.finish();
  // Normalen nach oben für Skirt-Quads (Wicklung beliebig): erzwingen
  for (const m of this.skirt) { /* nichts: Normale aus Geometrie, ggf. nach unten → in Shader dunkel */ }
};

World.prototype.drawDecor = function (camPos, drawDist, o) {
  GFX.useSolid({ detail: 0.25, wet: o && o.wet, snow: o && o.snow, spot: o && o.spot });
  for (const m of this.decorMeshes) {
    const dx = m.bs[0] - camPos[0], dz = m.bs[2] - camPos[2], R = drawDist + m.bs[3];
    if (dx * dx + dz * dz > R * R) continue; GFX.drawMesh(m, true);
  }
};
World.prototype.drawBackdrop = function (camPos) {
  const e = GFX.fr.env; GFX.useSolid({ detail: 0, fog: 0.00042, snow: 0 });
  for (const m of this.backdrop) GFX.drawMesh(m, false);
  for (const m of this.skirt) GFX.drawMesh(m, false);
};
World.prototype.dispose = function () {
  for (const c of this.chunks) GFX.freeMesh(c.m);
  for (const m of this.decorMeshes || []) GFX.freeMesh(m);
  for (const m of this.backdrop || []) GFX.freeMesh(m);
  for (const m of this.skirt || []) GFX.freeMesh(m);
  this.chunks = [];
};
