// ===================== 40_bikemodel.js — Motorrad- & Fahrermodell (prozedural) =====================
const hexc = h => { h = h.replace('#', ''); return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255]; };
const shade = (c, k) => [clamp(c[0] * k, 0, 1), clamp(c[1] * k, 0, 1), clamp(c[2] * k, 0, 1)];
function segMat(p0, p1, side) {
  let yx = p1[0] - p0[0], yy = p1[1] - p0[1], yz = p1[2] - p0[2]; const l = Math.hypot(yx, yy, yz) || 1e-6; yx /= l; yy /= l; yz /= l;
  let sx = side ? side[0] : 1, sy = side ? side[1] : 0, sz = side ? side[2] : 0, d = sx * yx + sy * yy + sz * yz; sx -= yx * d; sy -= yy * d; sz -= yz * d;
  let sl = Math.hypot(sx, sy, sz); if (sl < 1e-4) { sx = 0; sy = 0; sz = 1; d = yz; sx -= yx * d; sy -= yy * d; sz -= yz * d; sl = Math.hypot(sx, sy, sz) || 1; }
  sx /= sl; sy /= sl; sz /= sl;
  const zx = sy * yz - sz * yy, zy = sz * yx - sx * yz, zz = sx * yy - sy * yx;
  return new Float32Array([sx, sy, sz, 0, yx, yy, yz, 0, zx, zy, zz, 0, p0[0], p0[1], p0[2], 1]);
}
MB.prototype.tube = function (p0, p1, r0, r1, seg, col, em) {
  const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]); this.push(segMat(p0, p1)); this.cyl(0, 0, 0, r0, r1, len, seg || 6, col, em || 0, 0, false); this.pop();
};
// 7-Segment-Ziffern auf einer Tafel (Tafelnormale +z, Mitte bei (cx,cy))
const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
MB.prototype.digits = function (str, cx, cy, z, dw, dh, col) {
  const n = str.length, gap = dw * 0.25, tot = n * dw + (n - 1) * gap, t = dw * 0.2;
  for (let i = 0; i < n; i++) {
    const segs = SEG[str[i]] || '', x0 = cx - tot / 2 + i * (dw + gap) + dw / 2;
    for (const s of segs) {
      let bx = x0, by = cy, w = dw, h = t;
      if (s === 'a') by = cy + dh / 2 - t / 2; else if (s === 'd') by = cy - dh / 2 + t / 2; else if (s === 'g') by = cy;
      else { w = t; h = dh / 2; by = cy + (s === 'b' || s === 'f' ? dh / 4 : -dh / 4); bx = x0 + (s === 'b' || s === 'c' ? dw / 2 - t / 2 : -dw / 2 + t / 2); }
      this.box(bx, by, z, w, h, 0.006, col);
    }
  }
};

function buildWheel(cfg, front, lod) {
  const mb = new MB(20000); mb.keep = true;
  const R = front ? 0.34 : 0.33, w = front ? 0.095 : 0.125, tire = TIRES.find(t => t.id === cfg.tire) || TIRES[0], tc = hexc(tire.col), rc = hexc(RIM_COLS[cfg.rimCol % RIM_COLS.length] || '#c8ccd2');
  mb.push(M4.rotZ(-Math.PI / 2));
  const pr = [[R * 0.62, -w * 0.45], [R * 0.80, -w * 0.56], [R * 0.94, -w * 0.52], [R * 0.99, -w * 0.28], [R, 0], [R * 0.99, w * 0.28], [R * 0.94, w * 0.52], [R * 0.80, w * 0.56], [R * 0.62, w * 0.45]];
  mb.lathe(pr, lod > 0 ? 12 : 20, tc);
  if (lod > 0) { mb.pop(); return mb.part(); }
  const kn = tire.id === 'sand' ? 10 : 18, kc = shade(tc, 1.35);
  for (let i = 0; i < kn; i++) { const a = i / kn * TAU; mb.push(M4.rotY(a)); mb.box(R + 0.006, (i % 2 ? 1 : -1) * w * 0.26, 0, 0.026, w * 0.42, 0.05, kc); mb.pop(); }
  mb.lathe([[R * 0.575, -w * 0.5], [R * 0.64, -w * 0.5], [R * 0.64, w * 0.5], [R * 0.575, w * 0.5]], 20, rc);
  mb.cyl(0, -w * 0.55, 0, 0.045, 0.045, w * 1.1, 8, shade(rc, 0.7));
  const rim = cfg.rim | 0;
  if (rim === 0) { for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, c = Math.cos(a), s = Math.sin(a); mb.tube([c * 0.04, (i % 2 ? 0.02 : -0.02), s * 0.04], [c * R * 0.59, (i % 2 ? -0.01 : 0.01), s * R * 0.59], 0.004, 0.004, 4, [.75, .76, .8]); } }
  else if (rim === 1) { mb.lathe([[0.05, 0.012], [R * 0.58, 0.012], [R * 0.58, -0.012], [0.05, -0.012]], 18, shade(rc, 0.9)); for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * TAU; mb.box(Math.cos(a) * R * 0.32, 0.014, Math.sin(a) * R * 0.32, 0.07, 0.004, 0.07, [.05, .05, .06]); } }
  else if (rim === 2) { mb.lathe([[0.05, 0.016], [R * 0.58, 0.016], [R * 0.58, -0.016], [0.05, -0.016]], 18, [.07, .07, .09]); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; mb.tube([Math.cos(a) * 0.05, 0.018, Math.sin(a) * 0.05], [Math.cos(a) * R * 0.57, 0.018, Math.sin(a) * R * 0.57], 0.011, 0.011, 4, shade(rc, 0.8)); } }
  else { for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; mb.tube([Math.cos(a) * 0.04, 0, Math.sin(a) * 0.04], [Math.cos(a + 0.5) * R * 0.59, 0, Math.sin(a + 0.5) * R * 0.59], 0.006, 0.006, 4, [.8, .8, .84]); } }
  // Bremsscheibe / Kettenrad
  if (front) mb.lathe([[0.07, w * 0.62], [0.115, w * 0.62], [0.115, w * 0.66], [0.07, w * 0.66]], 14, [.7, .72, .76]);
  else mb.lathe([[0.05, -w * 0.62], [0.105, -w * 0.62], [0.105, -w * 0.67], [0.05, -w * 0.67]], 16, [.25, .25, .28]);
  mb.pop(); return mb.part();
}

function plateTex(mb, num, plate, x, y, z, w, h, yaw) { // Nummerntafel (+z-Seite), optional gedreht
  const bc = hexc(plate.b), tc = hexc(plate.t);
  mb.push(M4.mul(M4.trans(x, y, z), M4.rotY(yaw || 0)));
  mb.box(0, 0, 0, w, h, 0.012, bc); mb.box(0, 0, -0.001, w + 0.016, h + 0.016, 0.01, shade(bc, 0.5));
  if (num) mb.digits(String(num).slice(0, 3), 0, 0, 0.008, Math.min(w * 0.3, 0.07) * (String(num).length > 2 ? 0.75 : 1), h * 0.62, tc);
  mb.pop();
}

function buildBikeBody(cfg, spec) {
  const mb = new MB(30000); mb.keep = true;
  const P = hexc(cfg.c1), S = hexc(cfg.c2), A = hexc(cfg.c3), Dk = [.10, .10, .12], Mt = [.72, .74, .78], Gy = [.34, .35, .39], seat = hexc(SEATS[cfg.seat % SEATS.length].c);
  const ev = spec.eng === 'EV', t2 = spec.eng === '2T', plate = PLATE_COLS[cfg.plate % PLATE_COLS.length];
  const sx = (x) => [x, -x];
  // Rahmen
  for (const x of [0.07, -0.07]) { mb.tube([x, 0.17, 0.40], [x, -0.38, -0.10], 0.022, 0.022, 6, Gy); mb.tube([x, 0.19, 0.36], [x, 0.18, -0.5], 0.02, 0.02, 6, Gy); mb.tube([x, -0.38, -0.10], [x, 0.14, -0.5], 0.018, 0.018, 5, Gy); }
  mb.tube([0, 0.15, 0.42], [0, -0.38, 0.3], 0.024, 0.024, 6, Gy);
  // Motor
  if (ev) { mb.box(0, -0.2, 0.02, 0.24, 0.3, 0.46, [.08, .08, .1]); mb.box(0, -0.2, 0.02, 0.245, 0.06, 0.4, A, 0.3); mb.push(M4.rotZ(Math.PI / 2)); mb.cyl(0.3 * 0 - 0.36, -0.1 * 0 - 0.13, -0.02 * 0 - 0.1, 0.1, 0.1, 0.26, 12, [.3, .3, .34]); mb.pop(); }
  else {
    mb.box(0, -0.32, 0.05, 0.26, 0.32, 0.36, Mt); mb.push(M4.mul(M4.trans(0, -0.14, 0.14), M4.rotX(-0.35))); mb.cyl(0, 0, 0, t2 ? 0.095 : 0.11, t2 ? 0.085 : 0.1, 0.3, 12, Mt); for (let i = 0; i < 4; i++) mb.cyl(0, 0.04 + i * 0.06, 0, 0.13, 0.13, 0.014, 12, shade(Mt, 0.82)); if (!t2) mb.box(0, 0.32, 0, 0.2, 0.06, 0.2, A); mb.pop();
    mb.push(M4.mul(M4.trans(0.14, -0.3, 0.09), M4.rotZ(-Math.PI / 2))); mb.cyl(0, 0, 0, 0.12, 0.12, 0.05, 14, shade(Mt, 0.85)); mb.pop();
  }
  mb.box(0, -0.485, 0.04, 0.2, 0.025, 0.44, [.5, .52, .56]);
  // Verkleidung/Tank
  const shr = (x) => { mb.box(x, 0.06, 0.28, 0.1, 0.26, 0.52, P); mb.box(x * 1.05, 0.13, 0.5, 0.06, 0.14, 0.16, P); };
  shr(0.135); shr(-0.135);
  mb.box(0, 0.255, 0.2, 0.2, 0.15, 0.46, P); mb.box(0, 0.28, 0.4, 0.14, 0.1, 0.12, shade(P, 1.1));
  mb.box(0, 0.2, -0.12, 0.17, 0.12, 0.28, shade(P, 0.92));
  // Sitz + Heck
  mb.box(0, 0.255, -0.24, 0.2, 0.065, 0.62, seat); mb.box(0, 0.24, 0.0, 0.18, 0.05, 0.12, shade(seat, 1.2));
  mb.push(M4.mul(M4.trans(0, 0.29, -0.7), M4.rotX(0.28))); mb.box(0, 0, 0, 0.17, 0.025, 0.46, S); mb.pop();
  // Nummerntafeln seitlich (Heck)
  plateTex(mb, cfg.num, plate, 0.098, 0.25, -0.56, 0.29, 0.24, Math.PI / 2);
  plateTex(mb, cfg.num, plate, -0.098, 0.25, -0.56, 0.29, 0.24, -Math.PI / 2);
  // Auspuff
  const sgn_ = 1, ex = 0.17;
  if (!ev) {
    mb.tube([ex, -0.2, 0.27], [ex + 0.03, 0.0, 0.1], 0.025, 0.025, 6, Mt);
    mb.tube([ex + 0.03, 0.0, 0.1], [ex + 0.05, 0.08, -0.15], t2 ? 0.035 : 0.03, t2 ? 0.095 : 0.03, 10, Mt);
    mb.tube([ex + 0.05, 0.08, -0.15], [ex + 0.05, 0.2, -0.45], t2 ? 0.095 : 0.03, 0.045, 10, Mt);
    mb.tube([ex + 0.04, 0.2, -0.45], [ex + 0.04, 0.3, -0.84], 0.055, 0.055, 10, A);
  }
  // Fußrasten + Federbein
  mb.box(0.22, -0.44, -0.05, 0.1, 0.02, 0.1, Dk); mb.box(-0.22, -0.44, -0.05, 0.1, 0.02, 0.1, Dk);
  mb.tube([0, 0.05, -0.28], [0, -0.38, -0.34], 0.026, 0.026, 8, A); mb.tube([0, 0.1, -0.27], [0, -0.1, -0.31], 0.04, 0.04, 8, A);
  // Verzierungen
  const pat = cfg.pat | 0;
  const side = (f) => { f(0.186, 1); f(-0.186, -1); };
  if (pat === 1) side((x, d) => { mb.box(x, 0.06, 0.28, 0.006, 0.07, 0.5, S); mb.box(x, 0.12, 0.28, 0.006, 0.02, 0.5, A); });
  else if (pat === 2) side((x, d) => mb.box(x, 0.0, 0.28, 0.006, 0.13, 0.5, S));
  else if (pat === 3) side((x, d) => { for (let i = 0; i < 4; i++) mb.box(x, 0.02 + (i % 2) * 0.1, 0.1 + i * 0.12, 0.006, 0.06, 0.13, S); });
  else if (pat === 4) side((x, d) => { for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) mb.box(x, 0.0 + j * 0.1, 0.06 + i * 0.1, 0.006, 0.09, 0.09, S); });
  else if (pat === 5) side((x, d) => { for (let i = 0; i < 4; i++) { mb.push(M4.mul(M4.trans(x, -0.02 + i * 0.015, 0.1 + i * 0.12), M4.rotX(0.5))); mb.box(0, 0, 0, 0.006, 0.05, 0.14 - i * 0.02, i % 2 ? A : S); mb.pop(); } });
  const stk = cfg.stk | 0;
  if (stk === 1) side((x) => { mb.box(x, 0.2, -0.12, 0.007, 0.05, 0.22, S); mb.box(x, 0.2, -0.12, 0.008, 0.02, 0.2, A); });
  else if (stk === 2) side((x) => { for (let i = 0; i < 3; i++) { mb.push(M4.mul(M4.trans(x, 0.19, -0.04 - i * 0.09), M4.rotX(Math.PI / 4))); mb.box(0, 0, 0, 0.007, 0.045, 0.045, [1, .9, .2]); mb.pop(); } });
  else if (stk === 3) side((x) => { for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) mb.box(x, 0.17 + j * 0.04, -0.03 - i * 0.04, 0.007, 0.04, 0.04, (i + j) % 2 ? [.05, .05, .05] : [.95, .95, .95]); });
  else if (stk === 4) side((x) => { mb.box(x, 0.2, -0.1, 0.007, 0.1, 0.1, [.95, .95, .95]); mb.box(x, 0.215, -0.1, 0.009, 0.03, 0.03, [.05, .05, .05]); });
  else if (stk === 5) side((x) => { for (let i = 0; i < 3; i++) { mb.push(M4.mul(M4.trans(x, 0.2, -0.0 - i * 0.07), M4.rotX(0.8))); mb.box(0, 0, 0, 0.007, 0.05, 0.02, A); mb.pop(); mb.push(M4.mul(M4.trans(x, 0.2, -0.0 - i * 0.07), M4.rotX(-0.8))); mb.box(0, 0, 0, 0.007, 0.05, 0.02, A); mb.pop(); } });
  return mb.part();
}
function buildFork(cfg, spec) {
  const mb = new MB(20000); mb.keep = true; const P = hexc(cfg.c1), A = hexc(cfg.c3), Gd = [.85, .7, .25], Dk = [.1, .1, .12], plate = PLATE_COLS[cfg.plate % PLATE_COLS.length];
  const T = [0, 0.2, 0.44], d = [0, -0.891, 0.454];
  const up = mb.constructor === MB ? new MB(20000) : null; up.keep = true;
  // oberer Teil (fix zur Lenkung): Gabelholme oben, Lenker, Tafel, Schutzblech
  for (const x of [0.07, -0.07]) up.tube([x, 0.18, 0.435], [x + 0.005 * Math.sign(x), 0.18 - 0.891 * 0.34, 0.435 + 0.454 * 0.34], 0.026, 0.026, 8, Gd);
  up.box(0, 0.2, 0.44, 0.2, 0.03, 0.07, Dk); up.box(0, 0.14, 0.42, 0.2, 0.025, 0.07, Dk);
  up.tube([-0.4, 0.34, 0.4], [0.4, 0.34, 0.4], 0.012, 0.012, 6, [.7, .7, .74]); up.tube([0.0, 0.2, 0.43], [0, 0.34, 0.4], 0.016, 0.016, 6, Dk);
  for (const x of [0.4, -0.4]) { up.tube([x * 0.97, 0.34, 0.4], [x * 1.04, 0.34, 0.4], 0.02, 0.02, 6, Dk); up.box(x * 0.9, 0.36, 0.34, 0.015, 0.02, 0.1, Dk); up.box(x, 0.375, 0.44, 0.03, 0.05, 0.1, A); }
  plateTex(up, cfg.num, plate, 0, 0.395, 0.5, 0.3, 0.27, 0); // Front-Tafel
  up.push(M4.mul(M4.trans(0, 0.56, 0.5), M4.rotX(0.0))); up.pop();
  up.push(M4.mul(M4.trans(0, -0.14, 0.65), M4.rotX(-0.35))); up.box(0, 0.42, 0.04, 0.12, 0.022, 0.5, P); up.pop();
  up.box(0, 0.285, 0.5, 0.07, 0.06, 0.05, [1, .98, .9], 0.5);
  const upP = up.part();
  // unterer Teil (Teleskop-Standrohr)
  for (const x of [0.07, -0.07]) mb.tube([x + 0.005 * Math.sign(x), 0.18 - 0.891 * 0.34 - 0.02, 0.435 + 0.454 * 0.34], [x + 0.01 * Math.sign(x), 0.18 - 0.891 * 0.74, 0.435 + 0.454 * 0.74], 0.03, 0.026, 8, [.78, .79, .82]);
  const lowP = mb.part();
  return { up: upP, low: lowP };
}
function buildSwing(cfg) {
  const mb = new MB(8000); mb.keep = true; const Dk = [.55, .56, .6];
  for (const x of [0.1, -0.1]) mb.tube([x, 0, 0], [x, -0.05, -0.62], 0.025, 0.02, 6, Dk);
  mb.box(0, -0.01, -0.3, 0.2, 0.025, 0.04, Dk);
  return mb.part();
}

function buildRider(g) {
  const mb = new MB(20000); mb.keep = true; const R = {};
  const jc = hexc(g.jersey), jc2 = hexc(g.jersey2), pc = hexc(g.pants), bc = hexc(g.boots), gl = hexc(g.gloves), hc = hexc(g.helm), hc2 = hexc(g.helm2), sk = [.88, .66, .52];
  // Torso (Ursprung Hüfte, y = Torso-Achse, z = vorn)
  mb.box(0, 0.04, 0, 0.3, 0.14, 0.2, pc);
  mb.box(0, 0.33, 0, 0.36, 0.42, 0.22, jc);
  mb.box(0, 0.38, 0.12, 0.3, 0.3, 0.05, jc2);
  if (g.pat === 1) { mb.box(0.2, 0.5, 0, 0.13, 0.12, 0.16, jc2); mb.box(-0.2, 0.5, 0, 0.13, 0.12, 0.16, jc2); }
  else if (g.pat === 2) { mb.box(0, 0.2, 0, 0.375, 0.07, 0.235, jc2); mb.box(0, 0.4, 0, 0.375, 0.05, 0.235, jc2); }
  mb.cyl(0, 0.53, 0, 0.065, 0.06, 0.1, 8, sk);
  R.torso = mb.part();
  // Helm (Ursprung Kopfmitte)
  mb.sphere(0, 0, 0, 0.145, 0.15, 0.17, 12, 8, hc);
  const hp = g.hp | 0;
  if (hp === 1) mb.box(0, 0.145, 0, 0.05, 0.02, 0.3, hc2); else if (hp === 2) mb.sphere(0, 0, 0, 0.147, 0.152, 0.172, 12, 8, hc2, 0, 0, 0, 0, 0), mb.sphere(0, -0.0, 0, 0.146, 0.151, 0.171, 12, 8, hc);
  else if (hp === 3) for (let i = 0; i < 6; i++) { const a = i * 1.0; mb.box(Math.cos(a) * 0.13, 0.05 + (i % 2) * 0.05, Math.sin(a) * 0.15, 0.03, 0.03, 0.03, [1, .9, .2]); }
  else if (hp === 4) for (let i = 0; i < 8; i++) mb.box((i % 4 - 1.5) * 0.06, 0.145, (i < 4 ? -0.05 : 0.05), 0.05, 0.015, 0.05, (i + (i < 4 ? 0 : 1)) % 2 ? hc2 : [.05, .05, .05]);
  mb.box(0, 0.0, 0.14, 0.21, 0.075, 0.06, [.06, .06, .08]); mb.box(0, 0.0, 0.17, 0.17, 0.05, 0.02, [.35, .55, .8], 0.2);
  mb.box(0, 0.1, 0.19, 0.18, 0.015, 0.18, hc2); mb.box(0, -0.09, 0.16, 0.14, 0.07, 0.1, hc);
  R.helm = mb.part();
  mb.tube([0, 0, 0], [0, 0.3, 0], 0.05, 0.044, 7, jc); R.uarm = mb.part();
  mb.tube([0, 0, 0], [0, 0.3, 0], 0.044, 0.04, 7, jc); mb.sphere(0, 0.31, 0, 0.056, 0.056, 0.056, 7, 5, gl); R.farm = mb.part();
  mb.tube([0, 0, 0], [0, 0.44, 0], 0.078, 0.066, 7, pc); R.thigh = mb.part();
  mb.tube([0, 0, 0], [0, 0.42, 0], 0.064, 0.072, 7, bc); mb.tube([0, 0.2, 0], [0, 0.0, 0], 0.07, 0.08, 7, shade(bc, 1.1)); R.shin = mb.part();
  mb.box(0, -0.02, 0.1, 0.11, 0.09, 0.3, bc); R.foot = mb.part();
  return R;
}

// Zwei-Knochen-IK; liefert Gelenkpunkt
function ik2(p0, p1, a, b, pole) {
  let dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2]; const d0 = Math.hypot(dx, dy, dz) || 1e-6; const ux = dx / d0, uy = dy / d0, uz = dz / d0;
  const d = Math.min(d0, a + b - 0.003), x = (d * d + a * a - b * b) / (2 * d), h = Math.sqrt(Math.max(a * a - x * x, 0));
  let pd = pole[0] * ux + pole[1] * uy + pole[2] * uz, qx = pole[0] - ux * pd, qy = pole[1] - uy * pd, qz = pole[2] - uz * pd; const ql = Math.hypot(qx, qy, qz) || 1; qx /= ql; qy /= ql; qz /= ql;
  return { j: [p0[0] + ux * x + qx * h, p0[1] + uy * x + qy * h, p0[2] + uz * x + qz * h], e: [p0[0] + ux * d, p0[1] + uy * d, p0[2] + uz * d] };
}

const PART_CACHE = new Map();
function bikeParts(cfg, spec) {
  const key = [spec.id, cfg.c1, cfg.c2, cfg.c3, cfg.pat, cfg.stk, cfg.seat, cfg.num, cfg.plate, cfg.rim, cfg.rimCol, cfg.tire].join('|');
  let p = PART_CACHE.get(key);
  if (!p) {
    if (PART_CACHE.size > 60) PART_CACHE.clear();
    const fk = buildFork(cfg, spec);
    p = { body: buildBikeBody(cfg, spec), up: fk.up, low: fk.low, swing: buildSwing(cfg), wf0: buildWheel(cfg, true, 0), wr0: buildWheel(cfg, false, 0), wf1: buildWheel(cfg, true, 1), wr1: buildWheel(cfg, false, 1) };
    PART_CACHE.set(key, p);
  }
  return p;
}
const RIDER_CACHE = new Map();
function riderParts(g) {
  const key = [g.jersey, g.jersey2, g.pants, g.boots, g.gloves, g.helm, g.helm2, g.pat, g.hp].join('|');
  let p = RIDER_CACHE.get(key); if (!p) { if (RIDER_CACHE.size > 40) RIDER_CACHE.clear(); p = buildRider(g); RIDER_CACHE.set(key, p); } return p;
}

const _mp = (m, x, y, z) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
// Fahrer zeichnen. fr = Matrix des Bezugssystems (Motorrad oder Sturz-Taumeln), pose = {hip, sh, head, handsL/R, feetL/R}
function drawRiderPose(mb, RP, fr, pose, steerPivot) {
  const W = (p) => _mp(fr, p[0], p[1], p[2]);
  const side = [fr[0], fr[1], fr[2]];
  const hipC = W(pose.hip), shC = W(pose.sh), headC = W(pose.head);
  // Torso
  mb.addPart(RP.torso, segMat(hipC, shC, side));
  // Helm: orientiert wie Torso aber Blick nach vorn (z-Achse des Rahmens)
  { const hm = M4.mul(fr, M4.trans(pose.head[0], pose.head[1], pose.head[2])); const q = M4.mul(hm, M4.rotX(-pose.headPitch || 0)); mb.addPart(RP.helm, q); }
  for (const sd of [1, -1]) {
    const hip = W([pose.hip[0] + sd * 0.1, pose.hip[1], pose.hip[2]]);
    const sho = W([pose.sh[0] + sd * 0.2, pose.sh[1] - 0.03, pose.sh[2]]);
    const hand = W(sd > 0 ? pose.handL : pose.handR), foot = W(sd > 0 ? pose.footL : pose.footR);
    const el = ik2(sho, hand, 0.3, 0.31, [sd * fr[0] * 0.6 + fr[4] * 0.5 - fr[8] * 0.2, sd * fr[1] * 0.6 + fr[5] * 0.5 - fr[9] * 0.2, sd * fr[2] * 0.6 + fr[6] * 0.5 - fr[10] * 0.2]);
    mb.addPart(RP.uarm, segMat(sho, el.j, side)); mb.addPart(RP.farm, segMat(el.j, el.e, side));
    const kn = ik2(hip, foot, 0.44, 0.43, [sd * fr[0] * 0.35 + fr[8], sd * fr[1] * 0.35 + fr[9], sd * fr[2] * 0.35 + fr[10]]);
    mb.addPart(RP.thigh, segMat(hip, kn.j, side)); mb.addPart(RP.shin, segMat(kn.j, kn.e, side));
    const fm = new Float32Array(fr); fm[12] = kn.e[0]; fm[13] = kn.e[1]; fm[14] = kn.e[2]; mb.addPart(RP.foot, fm);
  }
}

// Fahrerhaltung aus Bike-Zustand (lokal)
function ridePose(b, steer, out) {
  const st = b.rStand, lean = b.rLean; // st 0..1, lean -1..1 (+ = Gewicht nach hinten)
  const hip = [0, lerp(0.30, 0.55, st), lerp(-0.20, -0.08, st) - lean * 0.14];
  const tl = lerp(0.42, 0.62, st) - lean * 0.6 + b.rCrouch * 0.15; // Neigung nach vorn
  const sh = [0, hip[1] + Math.cos(tl) * 0.5, hip[2] + Math.sin(tl) * 0.5];
  const head = [0, sh[1] + Math.cos(tl - 0.15) * 0.24, sh[2] + Math.sin(tl - 0.15) * 0.24 + 0.02];
  const T = [0, 0.2, 0.44], cs = Math.cos(steer * 0.5), sn = Math.sin(steer * 0.5);
  const hnd = (x) => { const dx = x, dz = 0.4 - 0.44; return [T[0] + dx * cs + dz * sn, 0.38, T[2] - dx * sn + dz * cs]; };
  out.hip = hip; out.sh = sh; out.head = head; out.headPitch = -(tl - 0.5) * 0.4; out.handL = hnd(0.37); out.handR = hnd(-0.37);
  out.footL = [0.21, -0.43, -0.04]; out.footR = [-0.21, -0.43, -0.04]; return out;
}

// komplettes Motorrad (+Fahrer) in Dyn-Builder
function drawBikeInto(mb, b, lod, camPos) {
  const parts = b.parts, spec = b.spec;
  const lr = Math.sin(b.roll) * 0.85, lyo = -0.85 * (1 - Math.cos(b.roll));
  // seitliche Verschiebung (Lehnwinkel um Bodenlinie)
  const hx = Math.sin(b.yaw), hz = Math.cos(b.yaw), lx = hz, lz = -hx;
  const px = b.p[0] + lx * lr, py = b.p[1] + lyo, pz = b.p[2] + lz * lr;
  const B = M4.pose(px, py, pz, b.yaw, b.pitch, b.roll + b.slopeRoll * 0.0);
  const wf = lod > 1 ? parts.wf1 : lod > 0 ? parts.wf1 : parts.wf0, wr = lod > 0 ? parts.wr1 : parts.wr0;
  const tn = b.tint || null;
  mb.addPart(parts.body, B, tn);
  // Schwinge + Hinterrad
  const ang = clamp(b.compR / 0.6, -0.3, 0.45), swm = M4.mul(B, M4.mul(M4.trans(0, -0.45, -0.1), M4.rotX(ang)));
  mb.addPart(parts.swing, swm, tn);
  const rw = M4.mul(M4.mul(B, M4.trans(0, -0.5 + b.compR, -0.72)), M4.rotX(b.spinR)); mb.addPart(wr, rw, tn);
  // Gabel + Vorderrad
  const T = [0, 0.2, 0.44], fm = M4.mul(B, M4.mul(M4.trans(T[0], T[1], T[2]), M4.mul(M4.rotY(b.steer * 0.5), M4.trans(-T[0], -T[1], -T[2]))));
  mb.addPart(parts.up, fm, tn);
  const cf = clamp(b.compF, -0.14, 0.2), d = [0, -0.891, 0.454];
  const lowM = M4.mul(fm, M4.trans(-d[0] * cf, -d[1] * cf, -d[2] * cf)); mb.addPart(parts.low, lowM, tn);
  { const ax = [0, -0.5, 0.78]; const w2 = M4.mul(lowM, M4.mul(M4.trans(ax[0], ax[1], ax[2]), M4.rotX(b.spinF))); mb.addPart(wf, w2, tn); }
  // Fahrer
  if (b.rider && !b.crashed) {
    const pose = ridePose(b, b.steer, b.poseTmp || (b.poseTmp = {}));
    drawRiderPose(mb, b.rparts, B, pose);
  }
  b.drawM = B;
}
