// Motorrad-Physik: Starrkörper (6 DoF) mit Federbeinen (Federung/Dämpfung/Anschlag), Reifenkräften (Schlupf, Reibungskreis),
// Motor/Kupplung/Getriebe, Lastwechsel (Wheelies/Stoppies entstehen physikalisch), Rollbalance des Fahrers, Luftkontrolle, Sturzmodell.
import * as THREE from 'three';
import { heightWithDeform, sampleSurface, W } from './world.js';
import { SURF, NSURF, S } from './surfaces.js';
import { clamp, lerp, smoothstep, sign } from './util.js';
import { COLL } from './colliders.js';

export const G0 = 9.81;
export const DT = 1 / 240;
const V3 = THREE.Vector3, Q = THREE.Quaternion;
const UP = new V3(0, 1, 0);
const WET_SENS = [0.3, 0.25, 0.15, 0, -0.05, 0.1, 0.35, 0, 0.35, 0.2, 0.4, 0];
const TIRE_MATCH = { // Reifentyp → Faktor je Bodenart
  all: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  hard: [0.95, 1.1, 0.88, 0.7, 0.85, 1.0, 1.05, 0.85, 1.1, 0.85, 1.08, 0.7],
  soft: [1.05, 0.95, 1.08, 1.0, 0.95, 0.95, 0.9, 0.95, 0.85, 1.0, 0.98, 1.0],
  mud: [1.1, 0.92, 1.05, 1.25, 0.95, 0.9, 0.85, 1.05, 0.8, 0.95, 1.0, 1.0],
  sand: [0.95, 0.9, 1.0, 0.85, 1.22, 0.9, 0.85, 0.95, 0.8, 1.18, 0.95, 0.9],
};

// ---- Standardwerte; Motorrad-Spezifikation überschreibt ----
export const DEFAULT_SPEC = {
  name: 'Standard 450F', kind: '4t', mass: 106, scale: 1.0, riderMass: 76,
  power: 41, powerRpm: 9000, torqueRpm: 7600, idle: 1800, redline: 11200, engI: 0.04,
  gears: 5, v1: 56, vTop: 125, // km/h in 1. Gang / letzter Gang bei Drehzahlbegrenzer
  fk: 9800, fcc: 1250, fcr: 2600, rk: 10800, rcc: 1350, rcr: 2900, travelF: 0.30, travelR: 0.31, preload: 0.09,
  tireGrip: 1.0, tireType: 'all', brakeF: 520, brakeR: 240, rr: 1.0, cdA: 0.58, drive: 1.0, sagBias: 0, wear: { tire: 0, brake: 0, engine: 0, susp: 0, chain: 0 },
};

class Wheel {
  constructor(R, rt, I, front) { this.R = R; this.rt = rt; this.I = I; this.front = front; this.omega = 0; this.L = 0; this.x = 0; this.xd = 0; this.contact = false; this.N = 0; this.n = new V3(0, 1, 0); this.P = new V3(); this.C = new V3(); this.slipK = 0; this.slipA = 0; this.Fx = 0; this.Fy = 0; this.surf = 0; this.sw = new Float32Array(NSURF); this.mu = 1; this.bottomed = false; this.hGround = 0; this.pen = 0; this.sampleT = 0; this.rr = 0.03; this.deform = 0; this.loose = 0; this.dust = 0; this.v = new V3(); this.lockedAmt = 0; }
}

export class Bike {
  constructor(spec = {}, opts = {}) {
    const s = this.spec = { ...DEFAULT_SPEC, ...spec }; this.opts = opts;
    const sc = s.scale; this.sc = sc;
    // Geometrie (relativ zum Schwerpunkt; X links, Y oben, Z vorne)
    this.Rf = 0.34 * sc; this.Rr = 0.325 * sc; this.rtf = 0.045 * sc; this.rtr = 0.055 * sc;
    const rake = 0.47; this.af = new V3(0, -Math.cos(rake), Math.sin(rake)); // Gabelachse (oben → Rad)
    this.ar = new V3(0, -0.99, -0.14).normalize();
    this.Lnom_f = 0.62 * sc; this.Lnom_r = 0.60 * sc;
    const axF = new V3(0, -(0.72 * sc - this.Rf), 0.72 * sc), axR = new V3(0, -(0.72 * sc - this.Rr), -0.76 * sc);
    this.Mf = axF.clone().addScaledVector(this.af, -this.Lnom_f); this.Mr = axR.clone().addScaledVector(this.ar, -this.Lnom_r);
    this.Lmax_f = this.Lnom_f + s.preload * sc; this.Lmin_f = this.Lmax_f - s.travelF * sc; this.Lmax_r = this.Lnom_r + s.preload * sc; this.Lmin_r = this.Lmax_r - s.travelR * sc;
    this.m = s.mass + s.riderMass;
    this.I = new V3(54 * (this.m / 182) * sc * sc, 40 * (this.m / 182) * sc * sc, 24 * (this.m / 182) * sc * sc); // X Nicken, Y Gieren, Z Rollen
    this.front = new Wheel(this.Rf, this.rtf, 0.34 * sc, true); this.rear = new Wheel(this.Rr, this.rtr, 0.52 * sc, false);
    this.front.L = this.Lmax_f; this.rear.L = this.Lmax_r;
    // Zustand
    this.p = new V3(); this.q = new Q(); this.v = new V3(); this.wb = new V3(); // wb: Winkelgeschwindigkeit im Körperkoordinatensystem
    this.c = { thr: 0, brake: 0, fbrake: 0, rbrake: 0, steer: 0, clutch: 0, riderZ: 0, riderX: 0, crouch: 0, gearUp: false, gearDown: false, trick: 0, autoShift: true };
    this.assist = { traction: 0.0, wheelie: 0.0, brake: 0.0, stability: 0.0 };
    this.delta = 0; this.thrS = 0; this.comOff = new V3(); this.comTgt = new V3();
    this.rpm = s.idle; this.gear = 1; this.shiftT = 0; this.clutchEng = 1; this.we = (s.idle * Math.PI) / 30; this.Tc = 0;
    this.buildEngine();
    this.air = 0; this.airT = 0; this.crashed = false; this.crashT = 0; this.crashWhy = ''; this.events = []; this.grounded = 0;
    this.Ftot = new V3(0, G0 * this.m, 0); this.Eup = new V3(0, 1, 0); this.speed = 0; this.vFwd = 0; this.lean = 0; this.pitch = 0; this.latG = 0; this.longG = 0;
    this.stats = { maxAir: 0, jumpDist: 0, wheelieT: 0, stoppieT: 0, topSpeed: 0, dist: 0, bottomOuts: 0, crashes: 0 }; this.airStart = new V3(); this.airSpin = new V3(); this.maxAirH = 0;
    this.wheelieT = 0; this.stoppieT = 0; this.alive = true; this.heat = 0; this.fuel = 1; this.cleanT = 0; this.landV = 0; this.yawRate = 0; this.hWater = 0; this.inWater = false;
    this.prevV = new V3(); this.accel = new V3(); this.t = 0; this.tmp = { a: new V3(), b: new V3(), c: new V3(), d: new V3(), e: new V3(), f: new V3(), g: new V3(), h: new V3(), qa: new Q(), qb: new Q() };
    this.bx = new V3(1, 0, 0); this.by = new V3(0, 1, 0); this.bz = new V3(0, 0, 1);
    this.probes = [[0.3, 0.55, 0.55], [-0.3, 0.55, 0.55], [0, 0.45, -0.95], [0.32, -0.1, 0.0], [-0.32, -0.1, 0.0], [0, 0.35, 0.15], [0, 0.5, 0.85], [0, -0.38, 0.72], [0, -0.40, -0.76], [0.2, 0.2, 0.9], [-0.2, 0.2, 0.9]].map((a) => new V3(a[0] * sc, a[1] * sc, a[2] * sc));
    this.probeR = [0.1, 0.1, 0.1, 0.1, 0.1, 0.12, 0.1, 0.3, 0.3, 0.1, 0.1].map((r) => r * sc);
    this.pw = this.probes.map(() => new V3());
    this.ragSpawn = null;
  }
  buildEngine() {
    const s = this.spec; const peakW = s.power * 1000; const rt = s.torqueRpm, rp = s.powerRpm; const two = s.kind === '2t', ev = s.kind === 'ev';
    const shape = (rpm) => {
      if (ev) { const k = rpm / s.redline; return rpm < 400 ? 0.6 + rpm / 400 * 0.4 : (k < 0.45 ? 1 : 1 - 0.55 * ((k - 0.45) / 0.55) ** 1.5); }
      const lo = rt * (two ? 0.85 : 0.95), hi = (s.redline - rt) * (two ? 0.85 : 1.05);
      const d = rpm - rt; const z = d < 0 ? d / lo : d / hi; let v = Math.exp(-z * z * (two ? 1.0 : 0.9));
      if (two) v *= 0.62 + 0.38 * smoothstep(rt * 0.4, rt * 0.8, rpm); // Powerband-Einsatz (2T: spürbarer Kick, aber fahrbares Drehmoment unten)
      return Math.max(0.32, v);
    };
    let best = 0; for (let r = 1500; r <= s.redline; r += 100) best = Math.max(best, shape(r) * r * Math.PI / 30);
    this.Tscale = (peakW / best) * 1.18; this.shape = shape; this.peakT = 0; for (let r = 1500; r <= s.redline; r += 100) this.peakT = Math.max(this.peakT, shape(r) * this.Tscale);
    // Gangübersetzungen aus Geschwindigkeiten
    const wRed = (s.redline * Math.PI) / 30; this.G = [0]; const n = s.gears;
    for (let g = 1; g <= n; g++) { const v = (s.v1 / 3.6) * Math.pow(s.vTop / s.v1, (g - 1) / Math.max(1, n - 1)); this.G.push((wRed * this.Rr) / v * (s.finalRatio || 1)); }
    this.eI = s.engI * (ev ? 1.6 : 1); this.Tfric0 = this.peakT * 0.06; this.Tfric1 = this.peakT * 0.0008 * (ev ? 0.3 : 1); this.TcMax = this.peakT * 2.4;
  }
  engineTorque(w, thr) {
    const s = this.spec; const rpm = (w * 30) / Math.PI; let T = this.shape(rpm) * this.Tscale * (1 - 0.18 * (s.wear.engine || 0)) * thr;
    const lim = smoothstep(s.redline - 100, s.redline + 200, rpm); T *= 1 - lim; // Drehzahlbegrenzer
    const fr = (this.Tfric0 + this.Tfric1 * rpm * 0.1) * (1 - thr * 0.85); // Motorbremse
    return T - fr;
  }
  place(x, z, yaw, hover = 0.0) {
    const h = heightWithDeform(x, z); const q = this.q.setFromAxisAngle(UP, yaw);
    this.p.set(x, h + 0.72 * this.sc + hover, z); this.v.set(0, 0, 0); this.wb.set(0, 0, 0); this.front.L = this.Lmax_f - 0.07; this.rear.L = this.Lmax_r - 0.07; this.front.omega = this.rear.omega = 0;
    this.crashed = false; this.crashT = 0; this.delta = 0; this.air = 0; this.airT = 0; this.gear = 1; this.we = (this.spec.idle * Math.PI) / 30; this.alive = true; this.comOff.set(0, 0, 0); this.comTgt.set(0, 0, 0);
    this.Ftot.set(0, G0 * this.m, 0); this.Eup.set(0, 1, 0); this.inWater = false; this.wheelieT = this.stoppieT = 0; this.updateAxes();
    for (const w of [this.front, this.rear]) { w.x = w.xd = 0; w.contact = true; }
  }
  updateAxes() { this.bx.set(1, 0, 0).applyQuaternion(this.q); this.by.set(0, 1, 0).applyQuaternion(this.q); this.bz.set(0, 0, 1).applyQuaternion(this.q); }
  // Karosserie-/Rendernullpunkt (nominaler Schwerpunkt, vom echten abweichend wegen Fahrerverlagerung)
  nominal(out) { return out.copy(this.comOff).applyQuaternion(this.q).negate().add(this.p); }
  get yaw() { return Math.atan2(this.bz.x, this.bz.z); }
  get kmh() { return this.vFwd * 3.6; }
  springF(w, x, T) {
    const k = w.front ? this.spec.fk : this.spec.rk; const kk = k * (1 + (this.spec.sagBias || 0)) * (1 - 0.2 * (this.spec.wear.susp || 0));
    let F = kk * x + (0.9 * kk * x * x * x) / (T * T) * 0.6; const xb = 0.8 * T; if (x > xb) F += 60000 * (x - xb) + 9e5 * (x - xb) * (x - xb);
    return F;
  }
  die() { this.alive = false; }
  saveBike(why) {
    // KI-Fahrer fangen Rutscher/Kipper ab: aufrichten, Tempo verlieren
    const yaw = this.yaw; const n = (this.rear.contact ? this.rear.n : this.front.n); const pitchKeep = clamp(Math.atan2(-n.z * Math.cos(yaw) - n.x * Math.sin(yaw), n.y), -0.35, 0.35);
    this.q.setFromEuler(new THREE.Euler(-pitchKeep, yaw, 0, 'YXZ')); this.wb.set(0, 0, 0); this.v.multiplyScalar(0.8); const vv = this.v.length();
    this.front.omega = this.rear.omega = Math.max(0, vv / this.Rr); this.we = Math.max(this.we * 0.9, (this.spec.idle * Math.PI) / 30); this.slideT = 0; this.tilt = 0; this.updateAxes(); this.events.push({ t: 'save', why });
  }
  crash(why, force = false) {
    if (this.crashed) return;
    if (this.saveMode && !force && SAVEABLE.has(why)) { if (this.t - (this.lastSave || -9) > 0.5) { this.lastSave = this.t; this.saveBike(why); } return; } this.crashed = true; this.crashT = 0; this.crashWhy = why; this.stats.crashes++; this.events.push({ t: 'crash', why, speed: this.speed });
    this.ragSpawn = { v: this.v.clone(), w: this.wb.clone() };
  }
  // ----------------------------------------------------------------- Reifenkontakt
  tireHeight(w, cx, cz, fx, fz, Reff, detail) {
    const idx = detail ? S_FULL : S_LITE; let yc = -1e9; const hs = this._hs || (this._hs = new Float32Array(5));
    for (let j = 0; j < idx.length; j++) {
      const s = idx[j]; const d = Reff * s; const g = heightWithDeform(cx + fx * d, cz + fz * d); hs[j] = g; const y = g + Reff * Math.sqrt(1 - s * s); if (y > yc) yc = y;
    }
    // Steigung entlang der Radebene
    w.sf = detail ? (hs[3] - hs[1]) / (0.9 * Reff) : (hs[2] - hs[0]) / (1.0 * Reff); return yc;
  }
  wheelStep(w, Mw, aw, fh, lh, dt, brakeT, driveT, detail) {
    const t = this.tmp; const sp = this.spec; const T = w.front ? (this.Lmax_f - this.Lmin_f) : (this.Lmax_r - this.Lmin_r); const Lmax = w.front ? this.Lmax_f : this.Lmax_r, Lmin = w.front ? this.Lmin_f : this.Lmin_r;
    // Rollwinkel → effektiver Radius
    const cosphi = clamp(this.by.dot(w.n), 0.3, 1); const Reff = (w.R - w.rt) * cosphi + w.rt;
    let L = w.L, yc = 0;
    for (let it = 0; it < 2; it++) {
      const cx = Mw.x + aw.x * L, cz = Mw.z + aw.z * L;
      yc = this.tireHeight(w, cx, cz, fh.x, fh.z, Reff, detail); L = (yc - Mw.y) / aw.y;
    }
    const Lg = L; const xPrev = w.x; const Fprev = this.springF(w, xPrev, T);
    const cr = (w.front ? sp.fcr : sp.rcr);
    const Lfree = Math.min(Lmax, w.L + dt * Fprev / cr);
    const margin = 0.024; let contact = Lg < Lfree + margin; let Lnew = contact ? Math.max(Math.min(Lg, Lfree), Lmin) : Lfree;
    const pen = contact && Lg < Lmin ? Lmin - Lg : 0;
    const x = Lmax - Lnew; let xd = clamp(w.xd + (clamp((x - xPrev) / dt, -9, 9) - w.xd) * 0.5, -9, 9);
    w.L = Lnew; w.x = x; w.xd = xd; w.pen = pen; w.bottomed = x > 0.97 * T;
    // Kontaktpunkt, Normale
    t.a.set(Mw.x + aw.x * Lnew, Mw.y + aw.y * Lnew, Mw.z + aw.z * Lnew); w.C.copy(t.a);
    if (!contact) { w.contact = false; w.N = 0; const F = this.springF(w, x, T); w.Fs = F; w.Fext = 0; w.slipK = 0; w.slipA = 0; w.Fx = 0; w.Fy = 0; return { F, N: 0, contact: false, aw }; }
    // Normale aus Höhenproben
    const sf = w.sf; const e = 0.14; const hl = heightWithDeform(t.a.x + lh.x * e, t.a.z + lh.z * e), hr = heightWithDeform(t.a.x - lh.x * e, t.a.z - lh.z * e); const sl = (hl - hr) / (2 * e);
    const n = w.n.set(-sf * fh.x - sl * lh.x, 1, -sf * fh.z - sl * lh.z).normalize();
    w.P.copy(w.C).addScaledVector(n, -Reff); w.hGround = w.P.y;
    // Federkraft → Normalkraft
    let Fs = this.springF(w, x, T) + (xd > 0 ? (sp.fcc && w.front ? sp.fcc : sp.rcc) * xd / (1 + 0.8 * xd) : cr * xd); if (Fs < 0) Fs = 0;
    const lw = w.front ? 1.0 : 1.0; Fs = Math.min(Fs, 38000);
    let Fpen = pen * 70000; const ca = Math.max(0.55, -aw.dot(n)); let N = Fs / ca + Fpen; if (x > 0.995 * T) this.noteBottom(w);
    N = Math.min(N, 42000); w.N = N; w.Fs = Fs; w.contact = true; w.Reff = Reff;
    return { F: Fs, N, contact: true, aw };
  }
  noteBottom(w) { if (!w.bnote || this.t - w.bnote > 0.4) { w.bnote = this.t; this.stats.bottomOuts++; this.events.push({ t: 'bottom', front: w.front, v: Math.abs(w.xd) }); } }
  surfaceAt(w) {
    const P = w.P; const slope = Math.sqrt(1 / Math.max(0.2, w.n.y * w.n.y) - 1);
    const b = sampleSurface(P.x, P.z, P.y, slope, w.sw); w.surf = b;
    let mu = 0, rr = 0, def = 0, loose = 0, dust = 0; const wet = W.wet; const tt = TIRE_MATCH[this.spec.tireType] || TIRE_MATCH.all;
    for (let k = 0; k < NSURF; k++) { const wk = w.sw[k]; if (wk <= 0) continue; const sf = SURF[k]; mu += wk * sf.grip * tt[k] * (1 - wet * WET_SENS[k]); rr += wk * sf.rr * (1 + wet * (k === S.GRASS || k === S.LOOSE || k === S.CLAY ? 1.6 : 0)); def += wk * sf.deform * (1 + wet * 1.4); loose += wk * sf.loose; dust += wk * sf.dust * (1 - wet * 0.85); }
    w.mu = mu * this.spec.tireGrip * (1 - 0.3 * (this.spec.wear.tire || 0)); w.rr = rr; w.deform = Math.min(1.4, def); w.loose = loose; w.dust = dust;
    const sn = W.snow || 0; if (sn > 0.02) { w.mu *= 1 - 0.3 * sn * (1 - w.sw[S.SNOW]); w.deform = Math.min(1.4, w.deform + 0.3 * sn); w.rr += 0.02 * sn; }
    w.puddle = 0; if (W.puddleAt) { const pd = W.puddleAt(P.x, P.z); if (pd > 0) { w.puddle = pd; w.mu *= 1 - 0.38 * pd; w.rr += 0.06 * pd; w.loose = Math.min(1, w.loose + 0.25 * pd); w.dust = 0; } }
  }
  // ----------------------------------------------------------------- Simulationsschritt
  step(dt) {
    const t = this.tmp, c = this.c, sp = this.spec; this.t += dt;
    if (!this.alive) return;
    this.updateAxes(); const f = this.front, r = this.rear;
    const bx = this.bx, by = this.by, bz = this.bz;
    // Fahrer-Schwerpunktverlagerung
    const crouch = c.crouch; this.comTgt.set(0, 0.04 * c.riderZ * 0 - 0.05 * crouch, 0.12 * c.riderZ * this.sc + (crouch > 0 ? -0.02 : 0)); this.comOff.lerp(this.comTgt, Math.min(1, dt * 7));
    // Aufhängungsanker relativ zum Schwerpunkt
    const mfL = t.a.copy(this.Mf).sub(this.comOff), mrL = t.b.copy(this.Mr).sub(this.comOff);
    const Mfw = new V3().copy(mfL).applyQuaternion(this.q).add(this.p), Mrw = new V3().copy(mrL).applyQuaternion(this.q).add(this.p);
    const afw = new V3().copy(this.af).applyQuaternion(this.q), arw = new V3().copy(this.ar).applyQuaternion(this.q);
    // Lenkwinkel (geschwindigkeitsabhängig)
    const v = this.v.length(); this.speed = v; this.vFwd = this.v.dot(bz);
    const muE = Math.max(0.35, (this.front.contact ? this.front.mu : 0.8)); const kAss = 1.12 - 0.2 * this.assist.stability; const dmax = clamp(1.48 * this.sc * G0 * muE * kAss / Math.max(v * v, 4), 0.02, 0.5); const dTgt = c.steer * dmax * (this.crashed ? 0 : 1); const rate = 6.5 * dt; this.delta += clamp(dTgt - this.delta, -rate, rate);
    // Fahrtrichtung der Räder (horizontal)
    const fh = new V3(bz.x, 0, bz.z); if (fh.lengthSq() < 1e-4) fh.set(bx.x, 0, bx.z).cross(UP); fh.normalize();
    const lh = new V3(fh.z, 0, -fh.x); // links (UP × fh)
    const fhF = fh.clone().applyAxisAngle(UP, this.delta * 0.9);
    const lhF = new V3(fhF.z, 0, -fhF.x);
    // Bremsen/Antrieb
    const fb = clamp(c.brake + c.fbrake, 0, 1), rb = clamp(c.brake * 0.55 + c.rbrake, 0, 1);
    let thr = c.thr; if (this.assist.traction > 0 && r.contact) thr *= 1 - this.assist.traction * smoothstep(0.22, 0.6, Math.abs(r.slipK)); if (this.assist.wheelie > 0 && this.pitch > 0.14) thr *= 1 - this.assist.wheelie * smoothstep(0.14, 0.5, this.pitch);
    this.thrS += (thr - this.thrS) * Math.min(1, dt * 14);
    let brakeF = fb * this.spec.brakeF * (1 - 0.35 * (this.spec.wear.brake || 0)), brakeR = rb * this.spec.brakeR * (1 - 0.35 * (this.spec.wear.brake || 0));
    if (this.assist.brake > 0 && f.contact) { const lim = 1 - this.assist.brake * smoothstep(0.12, 0.3, -f.slipK); brakeF *= lim; }
    if (this.crashed) { brakeF = brakeR = 0; }
    // Getriebe
    this.updateGear(dt); const Gr = this.gear > 0 ? this.G[this.gear] : 0;
    // Motor + Kupplung (implizit)
    const We = this.we; const Te = this.crashed ? this.engineTorque(We, 0) : this.engineTorque(We, this.thrS);
    let engage = 0; if (Gr > 0 && this.shiftT <= 0 && !this.crashed) { const tr = this.spec.torqueRpm || 8000; const centrif = smoothstep(Math.max(2300, tr * 0.33), Math.max(4000, tr * 0.58), (We * 30) / Math.PI); engage = (this.spec.kind === 'ev' ? 1 : centrif) * (1 - clamp(c.clutch, 0, 1)); }
    const Iw = r.I; const delta = We - Gr * r.omega; const Text = -r.Fx * r.R * (r.contact ? 1 : 0);
    let Tc = 0;
    if (engage > 0.001) { const dFree = delta + dt * (Te / this.eI - Gr * Text / Iw); let Tstar = dFree / (dt * (1 / this.eI + (Gr * Gr) / Iw)); Tc = clamp(Tstar, -this.TcMax * engage, this.TcMax * engage); }
    let We2 = We + (dt * (Te - Tc)) / this.eI; const idleW = (this.spec.idle * Math.PI) / 30; if (We2 < idleW * 0.9) We2 += (idleW * 0.9 - We2) * Math.min(1, dt * 30); We2 = clamp(We2, idleW * 0.7, ((this.spec.redline * 1.06) * Math.PI) / 30);
    this.we = We2; this.rpm = (We2 * 30) / Math.PI; this.Tc = Tc; const driveT = Tc * Gr * (this.spec.drive || 1);
    // Räder
    const detail = this.opts.detail !== false;
    let rf = null, rr = null;
    if (this.crashed) { f.contact = r.contact = false; f.N = r.N = 0; f.slipK = r.slipK = f.slipA = r.slipA = 0; f.Fx = r.Fx = f.Fy = r.Fy = 0; f.omega *= 1 - dt * 1.2; r.omega *= 1 - dt * 1.2; }
    else { rf = this.wheelStep(f, Mfw, afw, fhF, lhF, dt, brakeF, 0, detail); rr = this.wheelStep(r, Mrw, arw, fh, lh, dt, brakeR, driveT, detail); }
    // Kräfte sammeln
    const F = t.c.set(0, -G0 * this.m, 0), Tq = t.d.set(0, 0, 0);
    { const vx = this.v.x, vy = this.v.y, vz = this.v.z, vv = Math.hypot(vx, vy, vz); if (vv > 0.5) { const k = 0.5 * 1.2 * 0.55 * (this.c.crouch > 0.5 ? 0.85 : 1); F.x -= k * vv * vx; F.y -= k * vv * vy; F.z -= k * vv * vz; } }
    if (W.windV && this.alive) { const wx = W.windV.x, wz = W.windV.z; if (wx || wz) { const vx = this.v.x, vz = this.v.z, rx = vx - wx, rz = vz - wz, rs = Math.hypot(rx, rz), vs = Math.hypot(vx, vz); F.x -= 0.9 * (rs * rx - vs * vx); F.z -= 0.9 * (rs * rz - vs * vz); } }
    this.Ftot.set(0, 0, 0); let nContact = 0;
    const addF = (Fv, P) => { F.add(Fv); const rv = t.e.copy(P).sub(this.p); Tq.add(rv.cross(Fv)); };
    const vc = new V3(), wWorld = new V3().copy(this.wb).applyQuaternion(this.q);
    for (const [w, info, fw, lw, brakeT, drive] of (this.crashed ? [] : [[f, rf, fhF, lhF, brakeF, 0], [r, rr, fh, lh, brakeR, driveT]])) {
      const axis = w.front ? afw : arw;
      if (!w.contact) { // Rad ohne Bodenkontakt: masseloses Rad überträgt keine Kraft (Feder = Dämpfer), nur Raddrehung
        this.wheelFree(w, dt, drive, brakeT); continue;
      }
      nContact++;
      if (!w.sampleT || this.t - w.sampleT > 0.012 || w.sw[0] + w.sw[1] + w.sw[2] === 0 && w.sampleT === 0) { w.sampleT = this.t; this.surfaceAt(w); }
      // Kontaktgeschwindigkeit
      const rv = t.e.copy(w.P).sub(this.p); vc.copy(wWorld).cross(rv).add(this.v);
      const vn = vc.dot(w.n); const vt = t.g.copy(vc).addScaledVector(w.n, -vn);
      // Radebene auf Boden projiziert
      const fw2 = new V3().copy(fw).addScaledVector(w.n, -fw.dot(w.n)).normalize(); const lw2 = new V3().crossVectors(w.n, fw2);
      const vlong = vt.dot(fw2), vlat = vt.dot(lw2); w.dirX = fw2.x; w.dirZ = fw2.z;
      const Rr = w.Reff || w.R; const N = w.N;
      // Reibung: μ mit Lastempfindlichkeit
      const Fnom = this.m * G0 * 0.5; const mu = w.mu * (1 - 0.07 * (N / Fnom - 1)) * (1 + 0.0);
      const Fmax = Math.max(1, mu * N);
      // Schlupf
      const vabs = Math.abs(vlong); const kappa0 = (w.omega * Rr - vlong) / (vabs + 1.6); const alpha = Math.atan2(vlat, vabs + 0.9 + 2.2 * Math.max(0, 1 - vabs / 3.5)) 
      const loose = w.loose; const Bx = 11 * (1 - 0.35 * loose), By = 8.6 * (1 - 0.3 * loose);
      const peak = (B, C, E, x) => { const bx = B * x; return Math.sin(C * Math.atan(bx - E * (bx - Math.atan(bx)))); };
      let fx = peak(Bx, 1.55, 0.2 + 0.4 * loose, kappa0), fy = -peak(By, 1.5, 0.1 + 0.3 * loose, alpha);
      // Reibungskreis (weich)
      const mag = Math.hypot(fx, fy); if (mag > 1) { fx /= mag; fy /= mag; }
      let Fx = fx * Fmax, Fy = fy * Fmax;
      // blockierende Räder: Gleitreibung leicht geringer
      if (Math.abs(kappa0) > 0.85) { Fx *= 0.9; }
      // Rollwiderstand/Spurwiderstand
      const rrF = (w.rr * (this.spec.rr || 1) + 0.03 * Math.max(0, w.deform - 0.2) * 0) * N * (vlong === 0 ? 0 : Math.sign(vlong)) * smoothstep(0.1, 1.5, vabs);
      Fx -= rrF;
      // implizite Radgleichung
      const dFdk = Fmax * 11 * 1.55 / (1 + (11 * kappa0) ** 2); const kw = (dFdk * Rr) / (vabs + 1.6);
      let Tw = drive - Math.sign(w.omega || 1) * 0; let omega = w.omega;
      const dw = (Tw - Rr * Fx) / (w.I / dt + Rr * kw); const dwx = clamp(dw, -400, 400);
      omega += dwx; Fx += kw * dwx;
      // Bremse (reibt Radbewegung ab)
      if (brakeT > 0) { const dmax2 = (brakeT * dt) / w.I; if (Math.abs(omega) <= dmax2) omega = 0; else omega -= Math.sign(omega) * dmax2; }
      // Bremsmoment wirkt auf Boden über Schlupf im nächsten Schritt (indirekt); zusätzlich direkter Bremsanteil für Stabilität
      w.omega = omega; w.slipK = kappa0; w.slipA = alpha; w.Fx = Fx; w.Fy = Fy; w.lockedAmt = Math.abs(omega) < 1 && vabs > 2 ? 1 : 0; w.vlong = vlong; w.vlat = vlat;
      // Kräfte anwenden
      const Fv = t.f.set(0, 0, 0).addScaledVector(fw2, Fx).addScaledVector(lw2, Fy).addScaledVector(w.n, N);
      this.Ftot.add(Fv); addF(Fv, w.P);
      // Rollmoment der Reifenkräfte nicht in Rollachse anwenden (Fahrer balanciert) – außer beim Sturz
      if (!this.crashed) { const rvv = t.e.copy(w.P).sub(this.p); const tq = rvv.cross(Fv); const roll = tq.dot(bz); Tq.addScaledVector(bz, -roll); }
      // Rückwirkung der Radbeschleunigung auf den Rahmen (Luft/Lastwechsel)
      Tq.addScaledVector(bx, -w.I * (dwx / dt) * 0.0);
    }
    // Luftwiderstand, Wasser
    const vrel = this.v.length(); const cd = this.spec.cdA * (1 - 0.18 * (c.crouch > 0.5 ? 1 : 0)) * 0.6 * 1.2 * vrel; F.addScaledVector(this.v, -cd);
    // Bodenreaktions-Richtung für die Balance (tiefpassgefiltert)
    this.grounded = nContact;
    // Luftsteuerung / Balance
    if (!this.crashed) this.rider(dt, nContact, Tq, f, r, bx, by, bz);
    // Kollisionen mit Bäumen/Felsen, Wasser, Sturzproben
    this.collide(dt, F, Tq, addF);
    if (this.crashed) this.crashPhysics(dt, F, Tq);
    // Integration
    this.prevV.copy(this.v); this.v.addScaledVector(F, dt / this.m); { const vl = this.v.length(); if (vl > 62) this.v.multiplyScalar(62 / vl); } this.p.addScaledVector(this.v, dt);
    const tqB = t.e.copy(Tq).applyQuaternion(t.qa.copy(this.q).invert()); const wb = this.wb; const Iw3 = this.I;
    // Euler-Gleichung: I ω' = τ − ω × Iω
    const Iwv = t.f.set(Iw3.x * wb.x, Iw3.y * wb.y, Iw3.z * wb.z); const gyro = t.g.copy(wb).cross(Iwv); tqB.sub(gyro);
    wb.x += (tqB.x / Iw3.x) * dt; wb.y += (tqB.y / Iw3.y) * dt; wb.z += (tqB.z / Iw3.z) * dt;
    wb.x *= 1 - 0.015 * dt * 60 * 0.1; // minimale Strukturdämpfung
    const wl = wb.length(); if (wl > 22) wb.multiplyScalar(22 / wl);
    if (wl > 1e-8) { t.h.copy(wb).multiplyScalar(1 / wl); t.qb.setFromAxisAngle(t.h, wl * dt); this.q.multiply(t.qb).normalize(); }
    this.accel.copy(this.v).sub(this.prevV).multiplyScalar(1 / dt);
    this._wheelReact = 0; this.post(dt, nContact);
    if (!isFinite(this.p.x + this.p.y + this.p.z + this.v.x + this.q.x)) this.recover();
  }
  recover() { const g = heightWithDeform(this.lastGood?.x || 0, this.lastGood?.z || 0); this.place(this.lastGood?.x || 0, this.lastGood?.z || 0, this.lastGood?.yaw || 0); this.events.push({ t: 'recover' }); }
  wheelFree(w, dt, drive, brakeT) {
    // freies Rad: drehbar durch Antrieb/Bremse
    let om = w.omega + (drive * dt) / w.I; if (brakeT > 0) { const d = (brakeT * dt) / w.I; if (Math.abs(om) <= d) om = 0; else om -= Math.sign(om) * d; }
    const dw = om - w.omega; w.omega = om; if (!w.front && !this.crashed) { this.airReact = (this.airReact || 0) + dw; this.tmp.d.addScaledVector(this.bx, 0); }
    this._wheelReact = (this._wheelReact || 0) + (w.I * dw) / dt * (w.front ? 0 : 1); // Reaktionsmoment (Hinterrad) → Nicken
    w.vlong = 0; w.slipK = 0; w.slipA = 0; w.Fx = 0; w.Fy = 0;
  }
  updateGear(dt) {
    const c = this.c, sp = this.spec; this.shiftT = Math.max(0, this.shiftT - dt);
    if (c.gearUp && this.gear < sp.gears && this.shiftT <= 0) { this.gear++; this.shiftT = 0.1; c.gearUp = false; } else if (c.gearUp) c.gearUp = false;
    if (c.gearDown && this.gear > 1 && this.shiftT <= 0) { this.gear--; this.shiftT = 0.1; c.gearDown = false; } else if (c.gearDown) c.gearDown = false;
    this.shiftCool = Math.max(0, (this.shiftCool || 0) - dt);
    if (c.autoShift && this.shiftT <= 0 && this.shiftCool <= 0 && !this.crashed) {
      // Schaltentscheidung nach Fahrgeschwindigkeit (nicht nach durchdrehendem Hinterrad) – ein Gang pro Schaltvorgang, Sperrzeit gegen Pendeln
      const wGround = Math.max(0, this.vFwd) / this.Rr; const wWheel = Math.min(Math.abs(this.rear.omega), wGround * 1.12 + 2); const rpmAt = (wWheel * this.G[this.gear] * 30) / Math.PI;
      const up = this.spec.redline * (this.spec.kind === '2t' ? 0.95 : 0.955), downRpm = this.spec.torqueRpm * 0.6;
      const rpmNext = this.gear < sp.gears ? (wWheel * this.G[this.gear + 1] * 30) / Math.PI : 0;
      if (rpmAt > up && this.rpm > up * 0.97 && this.gear < sp.gears && c.thr > 0.2 && rpmNext > this.spec.torqueRpm * 0.55) { this.gear++; this.shiftT = 0.07; this.shiftCool = 0.45; }
      else if (this.gear > 1 && (this.G[this.gear - 1] * wWheel * 30 / Math.PI) < this.spec.redline * 0.86 && rpmAt < downRpm) { this.gear--; this.shiftT = 0.07; this.shiftCool = 0.35; }
    }
  }
  // Fahrerverhalten: Balance in der Rollachse, Luftkontrolle, Gewichtsverlagerung
  rider(dt, nContact, Tq, f, r, bx, by, bz) {
    const c = this.c, t = this.tmp;
    // Pitch/Roll-Winkel für Anzeige
    const fwdH = Math.sqrt(bz.x * bz.x + bz.z * bz.z); this.pitch = Math.atan2(bz.y, fwdH); // + = Nase oben
    if (nContact > 0 || this.airT < 0.08) {
      // Rollbalance: Körper-Oben auf die scheinbare Schwerkraft (g + Zentripetalbeschleunigung) ausrichten (+ Fahrerlehnung)
      const wW = new V3().copy(this.wb).applyQuaternion(this.q); this.yawW = wW.y;
      const ac = clamp(this.vFwd * wW.y, -13, 13); const lh = new V3(bz.z, 0, -bz.x); if (lh.lengthSq() > 1e-6) lh.normalize();
      const E = new V3(0, G0, 0).addScaledVector(lh, ac).normalize(); this.Eup.copy(E); if (c.riderX !== 0) E.applyAxisAngle(bz, -c.riderX * 0.12);
      const cr = new V3().crossVectors(by, E); const ang = Math.atan2(cr.dot(bz), by.dot(E)); const w = (nContact === 2 ? 1 : 0.7);
      const wn = 11, z = 1.0; const rollRate = this.wb.z; const tau = clamp(this.I.z * w * (wn * wn * ang - 2 * z * wn * rollRate), -2800, 2800);
      Tq.addScaledVector(bz, tau); this.tilt = Math.abs(ang);
      this.lean = Math.atan2(by.dot(new V3(bz.z, 0, -bz.x)), by.y); // + = nach links
      if (this.assist.stability > 0) { Tq.y -= this.wb.y * 110 * this.assist.stability * (this.speed > 3 ? 1 : 0.3); }
    } else {
      this.lean = Math.atan2(by.dot(new V3(bz.z, 0, -bz.x)), by.y);
    }
    // Luft: Reaktionsmoment Hinterrad (Gas → Nase hoch), Fahrer-Pitch/Whip
    if (nContact === 0) {
      const react = this._wheelReact || 0; Tq.addScaledVector(bx, -react * 0.9);
      const pitchIn = c.riderZ * -1; // vor = Nase runter
      { const k = 0.35 + 0.65 * this.assist.stability; const sideA = Math.asin(clamp(by.dot(new V3(bz.z, 0, -bz.x)), -1, 1)); Tq.addScaledVector(bz, -sideA * 55 * k - this.wb.z * 4 * k); Tq.addScaledVector(bx, Math.sin(this.pitch) * 22 * k * (this.airT > 0.15 ? 1 : 0.3)); }
      Tq.addScaledVector(bx, (pitchIn * 260) - this.wb.x * 20 * (Math.abs(c.riderZ) < 0.05 ? 1.2 : 0.4));
      Tq.addScaledVector(bz, c.riderX * -190 - this.wb.z * 14 * (Math.abs(c.riderX) < 0.05 ? 1 : 0.4));
      Tq.addScaledVector(by, c.steer * 60 - this.wb.y * 6);
      if (c.trick) Tq.addScaledVector(bz, c.trick * 140);
      // Landeassistenz: sanft an Boden ausrichten (nur mit Hilfe aktiv)
      if (this.assist.stability > 0.2 && this.airT > 0.2) { const grd = Math.sin(this.pitch); Tq.addScaledVector(bx, grd * 28 * this.assist.stability); const sideAng = Math.asin(clamp(by.dot(new V3(bz.z, 0, -bz.x)), -1, 1)); Tq.addScaledVector(bz, -sideAng * 90 * this.assist.stability); }
    }
    this._wheelReact = 0;
    // Wheelie-/Stoppie-Zeit
    const wh = !f.contact && r.contact && this.pitch > 0.2 && this.vFwd > 2; this.wheelieT = wh ? this.wheelieT + dt : 0; const st = f.contact && !r.contact && this.pitch < -0.2 && this.vFwd > 2; this.stoppieT = st ? this.stoppieT + dt : 0;
    this.stats.wheelieT = Math.max(this.stats.wheelieT, this.wheelieT); this.stats.stoppieT = Math.max(this.stats.stoppieT, this.stoppieT);
    // Vorderrad-Last für Crashchecks
    // Aufwärts-Pumpen (Vorspannung)
    if (c.crouch > 0 && nContact > 0) { Tq.addScaledVector(bx, 0); this.pumpF = c.crouch * 650; } else this.pumpF = 0;
  }
  collide(dt, F, Tq, addF) {
    const t = this.tmp; if (this.crashed) return;
    // Pumpe/Vorspannung als Kraft entlang −by
    if (this.pumpF) F.addScaledVector(this.by, -this.pumpF);
    // Bäume/Felsen
    const px = this.p.x, pz = this.p.z; const fw = t.a.copy(this.bz); const pts = [[px + fw.x * 0.8, pz + fw.z * 0.8], [px, pz], [px - fw.x * 0.8, pz - fw.z * 0.8]];
    for (const [x, z] of pts) {
      const l = COLL.at(x, z); if (!l) continue;
      for (let i = 0; i < l.length; i++) {
        const o = l[i]; const dx = x - o.x, dz = z - o.z; const rr = o.r + 0.28; const d2 = dx * dx + dz * dz; if (d2 > rr * rr) continue;
        const gh = heightWithDeform(o.x, o.z); if (o.t === 2 && this.p.y - 0.72 > gh + o.r * 1.2) continue; // über Felsen springen
        const d = Math.sqrt(d2) + 1e-4; const nx = dx / d, nz = dz / d; const vn = this.v.x * nx + this.v.z * nz;
        if (vn < 0) { const imp = -vn; this.v.x -= (1.2 * vn) * nx; this.v.z -= (1.2 * vn) * nz; this.p.x += nx * (rr - d) * 0.8; this.p.z += nz * (rr - d) * 0.8; if (imp > 4.5) { this.events.push({ t: 'hit', v: imp, kind: o.t }); this.crash(o.t === 2 ? 'rock' : 'tree'); return; } else this.events.push({ t: 'bump', v: imp }); }
      }
    }
    // Wasser
    const gh = heightWithDeform(this.p.x, this.p.z); this.hWater = -gh; this.inWater = gh < -0.35; if (gh < -0.55 && this.grounded > 0) { this.events.push({ t: 'water' }); this.crash('water'); }
    // Rahmenaufsetzer: beide Federn am Anschlag und Körper tief
    if (this.p.y - gh < 0.34 * this.sc && !this.crashed) { const pushUp = (0.34 * this.sc - (this.p.y - gh)) * 40000; F.y += pushUp; F.addScaledVector(this.v, -80); if (this.v.y < -6) this.crash('frame'); }
    // Sturzkriterien
    if (this.grounded > 0) {
      if ((this.tilt || 0) > 1.15 && this.speed > 2) this.crash('tipover');
      const fr = this.front; if (fr.contact && Math.abs(fr.slipA) > 0.62 + 0.3 * this.assist.stability && this.speed > 6 && Math.abs(fr.vlong) > 3) { this.slideT = (this.slideT || 0) + dt; if (this.slideT > 0.12) this.crash('washout'); } else this.slideT = 0;
      if (this.pitch < -1.0 && this.front.contact && !this.rear.contact && this.speed > 4) this.crash('endo');
      if (this.pitch > 1.25 && this.speed > 2) this.crash('loop');
    }
  }
  crashPhysics(dt, F, Tq) {
    const t = this.tmp; this.crashT += dt;
    // Körperproben gegen Boden → Reibung/Abprallen
    for (let i = 0; i < this.probes.length; i++) {
      const pw = this.pw[i].copy(this.probes[i]).sub(this.comOff).applyQuaternion(this.q).add(this.p); const h = heightWithDeform(pw.x, pw.z); const d = h - (pw.y - this.probeR[i]);
      if (d > 0) {
        const rv = t.e.copy(pw).sub(this.p); const wW = t.f.copy(this.wb).applyQuaternion(this.q); const vp = t.g.copy(wW).cross(rv).add(this.v);
        const vn = vp.y; const Fn = clamp(d * 14000 - vn * 300, 0, 6000); const mu = 0.7; const vt = new V3(vp.x, 0, vp.z); const vl = vt.length();
        const Ff = vl > 0.05 ? vt.multiplyScalar(-mu * Fn / vl) : new V3(); Ff.y += Fn; F.add(Ff); Tq.add(new V3().copy(rv).cross(Ff));
      }
    }
    Tq.x += -this.wb.x * 15; Tq.y += -this.wb.y * 15; Tq.z += -this.wb.z * 15;
  }
  post(dt, nContact) {
    // Luftzeit, Landung
    const wasAir = this.air > 0; if (nContact === 0) { this.airT += dt; if (this.airT > 0.12 && !wasAir) { this.air = 1; this.airStart.copy(this.p); this.maxAirH = 0; this.airSpin.set(0, 0, 0); this.preV = this.v.clone(); } if (this.air) { this.maxAirH = Math.max(this.maxAirH, this.p.y - this.airStart.y); this.airSpin.x += this.wb.x * dt; this.airSpin.z += this.wb.z * dt; this.airSpin.y += this.wb.y * dt; } }
    else {
      if (this.air && this.airT > 0.25) {
        const vn = -this.prevV.dot(this.front.contact ? this.front.n : this.rear.n); const dist = Math.hypot(this.p.x - this.airStart.x, this.p.z - this.airStart.z); const dh = this.p.y - this.airStart.y;
        // Landung auswerten
        const pitchErr = this.pitch - Math.atan2(-(this.front.contact ? this.front.n : this.rear.n).z * 0 + 0, 1); const sideAng = Math.abs(Math.asin(clamp(this.by.dot(new V3(this.bz.z, 0, -this.bz.x)), -1, 1)));
        const info = { t: 'land', time: this.airT, v: vn, dist, height: this.maxAirH, spin: this.airSpin.clone(), side: sideAng, pitch: this.pitch, speed: this.speed };
        this.events.push(info); this.landV = vn; this.stats.maxAir = Math.max(this.stats.maxAir, this.airT); this.stats.jumpDist = Math.max(this.stats.jumpDist, dist);
        // Harte, schiefe Landung → Sturz
        const wrong = Math.abs(this.pitch) > 0.95 || sideAng > 0.9 || (this.front.contact && !this.rear.contact && this.pitch < -0.6 && vn > 6);
        if (wrong && vn > 3) { this.crash(sideAng > 0.9 ? 'sidelanding' : this.pitch < 0 ? 'nosedive' : 'backflop'); }
        else if (vn > (this.saveMode ? 20 : 17)) { this.crash('hardlanding'); }
        else { this.events.push({ t: 'thud', v: vn }); }
      }
      this.air = 0; this.airT = 0;
    }
    this.stats.topSpeed = Math.max(this.stats.topSpeed, this.speed); this.stats.dist += this.speed * dt;
    this.yawRate = this.wb.y; const bz = this.bz; this.latG = (this.accel.dot(new V3(bz.z, 0, -bz.x))) / G0; this.longG = this.accel.dot(bz) / G0;
    if (nContact > 0 && this.speed > 1) this.lastGood = { x: this.p.x, z: this.p.z, yaw: this.yaw };
    if (this.crashed && this.crashT > 6) this.crashT = 6;
  }
  // Zusammenfassung für Anzeigen
  get compF() { return this.front.x / (this.Lmax_f - this.Lmin_f); }
  get compR() { return this.rear.x / (this.Lmax_r - this.Lmin_r); }
}
const SAVEABLE = new Set(['washout', 'tipover', 'loop', 'endo', 'backflop', 'sidelanding', 'nosedive', 'frame']);
const S_FULL = [-0.85, -0.45, 0, 0.45, 0.85]; const S_LITE = [-0.5, 0, 0.5];
