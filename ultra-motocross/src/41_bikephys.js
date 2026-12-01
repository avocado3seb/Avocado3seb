// ===================== 41_bikephys.js — Fahrphysik =====================
const WB = { Lr: 0.72, Lf: 0.78, H: 0.5, Rf: 0.34, Rr: 0.33, EXT: 0.12, CMAX: 0.2, RIDER: 75 };
const GEAR_FRAC = [0.26, 0.42, 0.60, 0.79, 1.0];
function engCurve(type, x) {
  if (type === '2T') return Math.max(0.5, 0.3 + 1.05 * Math.exp(-Math.pow((x - 0.8) / 0.22, 2)));
  if (type === 'EV') return x < 0.65 ? 1.0 : 1.0 - (x - 0.65) * 0.8;
  return Math.max(0.55, 0.55 + 0.9 * x * (1.55 - x));
}
const DIFF = { arcade: { land: 1.35, roll: 1.35, obst: 11, wheelie: 0.7, coll: 12 }, normal: { land: 1.05, roll: 1.15, obst: 8, wheelie: 1.0, coll: 9 }, sim: { land: 0.85, roll: 0.95, obst: 6, wheelie: 1.25, coll: 7 } };
const TMP_N = [0, 1, 0];

class Bike {
  constructor(spec, cfg, opt) {
    opt = opt || {};
    this.spec = spec; this.cfg = cfg; this.name = opt.name || 'Fahrer'; this.isPlayer = !!opt.player; this.id = opt.id || 0;
    this.gearCfg = opt.gear || { jersey: cfg.c1, jersey2: cfg.c2, pants: '#202228', boots: '#e8e8e8', gloves: '#202228', helm: cfg.c1, helm2: cfg.c2, pat: 0, hp: 0 };
    this.parts = bikeParts(cfg, spec); this.rparts = riderParts(this.gearCfg);
    this.skill = opt.skill != null ? opt.skill : 1; this.powerMul = (opt.powerMul || 1) * Math.pow(1.03, (cfg.tune && cfg.tune.p) || 0);
    this.handMul = spec.handling * (1 + 0.03 * ((cfg.tune && cfg.tune.h) || 0));
    this.suspMul = spec.susp * (1 + 0.05 * ((cfg.tune && cfg.tune.s) || 0)); this.gripMul = spec.grip * (1 + 0.02 * ((cfg.tune && cfg.tune.g) || 0));
    this.mass = spec.mass + WB.RIDER; this.I = this.mass * 0.34;
    this.Pw = spec.kw * 1000 * 0.9 * this.powerMul; this.vtop = spec.top / 3.6;
    this.gearV = (spec.eng === 'EV' ? [0.55, 1.0] : GEAR_FRAC).map(f => f * this.vtop); this.nGears = this.gearV.length;
    this.tire = TIRES.find(t => t.id === cfg.tire) || TIRES[0];
    this.k = 7400 * this.suspMul * (this.mass / 165); this.cdc = 1150 * Math.sqrt(this.suspMul); this.cdr = 1500 * Math.sqrt(this.suspMul);
    this.sag0 = (this.mass * GRAV * 0.5) / this.k;
    this.p = [0, 1, 0]; this.v = [0, 0, 0]; this.yaw = 0; this.pitch = 0; this.omega = 0; this.roll = 0; this.yawRate = 0; this.steer = 0; this.slopeRoll = 0;
    this.thr = 0; this.brk = 0; this.in = { thr: 0, brk: 0, steer: 0, lean: 0, hop: 0 };
    this.compF = 0; this.compR = 0; this.spinF = 0; this.spinR = 0; this.gear = 0; this.rpm = 0.2; this.shiftT = 0; this.speed = 0;
    this.gF = false; this.gR = false; this.air = 0; this.airT0 = 0; this.airPos = [0, 0, 0]; this.flipAcc = 0; this.yawAcc = 0; this.maxAir = 0;
    this.crashed = false; this.crashT = 0; this.recT = 0; this.rider = true; this.events = [];
    this.rStand = 0; this.rLean = 0; this.rCrouch = 0; this.slip = 0; this.surfId = 0; this.hopCool = 0; this.lastN = 0;
    this.prog = 0; this.lap = 0; this.s = 0; this.hint = -1; this.lat = 0; this.dTrack = 0; this.finished = false; this.finishT = 0; this.dnf = false;
    this.rd = { p: [0, 0, 0], v: [0, 0, 0], a: [0, 0, 0], w: [0, 0, 0] };
    this.stats = { crashes: 0, airTime: 0, flips: 0, wheelie: 0, longJump: 0, dist: 0, topSpeed: 0, trick: 0 };
    this.wheelieT = 0; this.landLock = 0; this.badT = 0;
  }
  place(world, x, z, yaw, speed) {
    const g = world.h(x, z); this.p = [x, g + 0.83, z]; this.yaw = yaw; this.pitch = 0; this.omega = 0; this.roll = 0; this.yawRate = 0; this.steer = 0;
    const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = speed || 0; this.v = [sy * sp, 0, cy * sp]; this.crashed = false; this.rider = true; this.crashT = 0; this.recT = 0;
    this.air = 0; this.flipAcc = 0; this.thr = 0; this.brk = 0; this.gear = 0; this.compF = 0; this.compR = 0;
    this.pitch = this.groundPitch(world); this.hint = -1;
  }
  groundPitch(world) { const hx = Math.sin(this.yaw), hz = Math.cos(this.yaw), p = this.p; return Math.atan2(world.h(p[0] + hx * 0.9, p[2] + hz * 0.9) - world.h(p[0] - hx * 0.9, p[2] - hz * 0.9), 1.8); }

  update(dt, world, env, sess) {
    if (dt <= 0) return;
    const n = Math.min(8, Math.ceil(dt / (1 / 240))), h = dt / n;
    this.events.length = 0;
    this.gF = false; this.gR = false; let Nsum = 0;
    for (let i = 0; i < n; i++) { if (this.crashed) this.crashStep(h, world); else Nsum += this.sub(h, world, env); }
    this.lastN = Nsum / n;
    this.postFrame(dt, world, env, sess);
  }

  sub(h, world, env) {
    const spec = this.spec, m = this.mass, p = this.p, v = this.v, df = DIFF[Settings.difficulty] || DIFF.normal;
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), hx = sy, hz = cy, lx = cy, lz = -sy;
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const fx = hx * cp, fy = sp, fz = hz * cp, bx = -hx * sp, by = cp, bz = -hz * sp;
    const inp = this.in;
    this.thr += (inp.thr - this.thr) * Math.min(1, 7 * h); this.brk += (inp.brk - this.brk) * Math.min(1, 12 * h);
    let Fx = 0, Fy = -m * GRAV, Fz = 0, tau = 0, Ntot = 0, Nrear = 0, Nfront = 0;
    const wet = env.wet || 0;
    let contactAny = false, mudDrag = 0;
    // Motorkraft (Heckrad)
    const vh = v[0] * hx + v[2] * hz, vabs = Math.abs(vh);
    let Feng = 0;
    {
      const g = this.gear, vg = this.gearV[g], x = Math.max(0.22, vabs / vg), c = engCurve(spec.eng, Math.min(x, 1.0));
      Feng = this.thr * (this.shiftT > 0 ? 0 : 1) * (this.Pw / (0.8 * vg)) * c;
      if (vabs / vg > 1.0 && g === this.nGears - 1) Feng *= Math.max(0, 1 - (vabs / vg - 1.0) * 14);
      else if (vabs / vg > 1.04) Feng = 0;
      if (vh < -1) Feng = 0;
    }
    // Räder
    for (let w = 0; w < 2; w++) {
      const front = w === 1, xo = front ? WB.Lf : -WB.Lr, R = front ? WB.Rf : WB.Rr;
      const mx = p[0] + fx * xo + bx * -WB.H, my = p[1] + fy * xo + by * -WB.H, mz = p[2] + fz * xo + bz * -WB.H;
      const g = world.h(mx, mz); world.normal(mx, mz, TMP_N); const n0 = TMP_N[0], n1 = TMP_N[1], n2 = TMP_N[2];
      const gap = (my - g) * n1, c = R - gap;
      if (c < -WB.EXT) { if (front) this.compF = -WB.EXT; else this.compR = -WB.EXT; continue; }
      // Federung
      const rx = mx - p[0], ry = my - p[1], rz = mz - p[2], rh = rx * hx + rz * hz;
      const vmx = v[0] - hx * this.omega * ry, vmy = v[1] + this.omega * rh, vmz = v[2] - hz * this.omega * ry;
      const cdot = -(vmx * n0 + vmy * n1 + vmz * n2);
      let Fs = this.k * (c + this.sag0) * (1 + 1.4 * Math.max(0, c) * Math.max(0, c) * 6);
      if (c > WB.CMAX) Fs += 70000 * (c - WB.CMAX);
      const Fd = cdot > 0 ? this.cdc * cdot * (c > WB.CMAX ? 2.2 : 1) : this.cdr * cdot;
      let N = Fs + Fd; if (N < 0) N = 0;
      if (front) this.compF = c; else this.compR = c;
      if (N <= 0) continue;
      contactAny = true; if (front) this.gF = true; else this.gR = true; Ntot += N; if (front) Nfront += N; else Nrear += N;
      Fx += N * n0; Fy += N * n1; Fz += N * n2;
      const Fh = N * (n0 * hx + n2 * hz); tau += rh * N * n1 - ry * Fh;
      // Untergrund
      const sf = world.surfAt(mx, mz), S = SURF[sf]; this.surfId = sf;
      const wetK = (sf === 0 || sf === 4 || sf === 5 || sf === 1) ? 1 : 0.35;
      let mu = S.grip * (this.tire.g[S.key] || 1) * this.gripMul * (1 - 0.30 * wet * wetK) * (this.isPlayer ? 1 : 0.98);
      // Tangenten
      let tfx = hx - n0 * (hx * n0 + hz * n2), tfy = -n1 * (hx * n0 + hz * n2), tfz = hz - n2 * (hx * n0 + hz * n2); let tl = Math.hypot(tfx, tfy, tfz) || 1; tfx /= tl; tfy /= tl; tfz /= tl;
      let slx = lx - n0 * (lx * n0 + lz * n2), sly = -n1 * (lx * n0 + lz * n2), slz = lz - n2 * (lx * n0 + lz * n2); tl = Math.hypot(slx, sly, slz) || 1; slx /= tl; sly /= tl; slz /= tl;
      const vc_l = vmx * tfx + vmy * tfy + vmz * tfz, vc_s = vmx * slx + vmy * sly + vmz * slz;
      const lim = mu * N;
      let Flong = 0;
      if (!front) { // Antrieb
        let Fd2 = Feng; const lim2 = lim * 0.72;
        if (Fd2 > lim2) { this.slip = Math.min(1, (Fd2 - lim2) / lim2 + 0.2); Fd2 = lim2 * (Settings.assistTraction && this.isPlayer ? 0.93 : 0.88); } else this.slip = Math.max(0, this.slip - 6 * h);
        Flong += Fd2;
      }
      // Bremse
      const bshare = front ? 0.62 : 0.38;
      if (this.brk > 0.02) { const Fb = Math.min(this.brk * bshare * m * GRAV * 1.05 * spec.brake, lim * 0.82); Flong -= Fb * Math.max(-1, Math.min(1, vc_l * 4)); }
      // Rollwiderstand
      const rr = S.rr * (this.tire.rr || 1) * (1 + 0.9 * wet * (sf === 0 || sf === 4 ? 1 : 0.3)) * (sf === 1 ? 1 + wet * 0.6 : 1);
      Flong -= rr * N * Math.max(-1, Math.min(1, vc_l * 3));
      Flong = Math.max(-lim * 0.9, Math.min(lim * 0.9, Flong));
      mudDrag += S.soft * N * 0.0;
      // Seitenhaftung
      const latLim = Math.sqrt(Math.max(lim * lim - Flong * Flong * 0.6, (lim * 0.45) * (lim * 0.45)));
      const Fl = -Math.max(-latLim, Math.min(latLim, 16 * (m * 0.5) * vc_s));
      Fx += Flong * tfx + Fl * slx; Fy += Flong * tfy + Fl * sly; Fz += Flong * tfz + Fl * slz;
      const rch = rh - R * (n0 * hx + n2 * hz), rcy = ry - R * n1, Ft_h = Flong * (tfx * hx + tfz * hz), Ft_y = Flong * tfy;
      tau += rch * Ft_y - rcy * Ft_h;
      // Boden verformen (nur pro Frame ausreichend; hier nur Marker)
      if (front) this.dF = { x: mx - n0 * R, z: mz - n2 * R, y: my - n1 * R, n: N, sf, vs: Math.abs(vc_s), vl: vc_l }; else this.dR = { x: mx - n0 * R, z: mz - n2 * R, y: my - n1 * R, n: N, sf, vs: Math.abs(vc_s), vl: vc_l };
    }
    // Luftwiderstand
    { const wx = (env.windX || 0), wz = (env.windZ || 0), rvx = v[0] - wx, rvz = v[2] - wz, rv = Math.hypot(rvx, v[1], rvz), k = 0.5 * 1.2 * 0.58 * rv; Fx -= k * rvx; Fy -= k * v[1]; Fz -= k * rvz; }
    // Pitch-Eingaben
    const grounded = Ntot > 0;
    {
      const li = inp.lean;
      if (grounded) tau += li * (spec.eng === 'EV' ? 420 : 440) * this.handMul;
      else tau += li * 760 * this.handMul + (this.thr - 1.6 * this.brk) * 70 * (this.isPlayer ? 1 : 0.7);
      if (!grounded) {
        // Luftassistent: sanft zur Landehang-Neigung
        const kp = Settings.assistAir || !this.isPlayer ? 150 : 0, kd = Settings.assistAir || !this.isPlayer ? 34 : 6;
        if (Math.abs(li) < 0.05) { const tg = this.landPitch != null ? this.landPitch : 0; tau += -kp * wrapAng(this.pitch - tg) * 0.6 - kd * this.omega; }
        else tau += -3 * this.omega;
      } else tau += -14 * this.omega;
    }
    // Springen/Hop
    this.hopCool -= h;
    if (inp.hop && grounded && this.hopCool <= 0) { const nn = TMP_N; world.normal(p[0], p[2], nn); v[0] += nn[0] * 2.4; v[1] += nn[1] * 2.8; v[2] += nn[2] * 2.4; this.omega += 1.2; this.hopCool = 0.5; }
    // Integration
    v[0] += Fx / m * h; v[1] += Fy / m * h; v[2] += Fz / m * h;
    this.omega += tau / this.I * h; this.omega = clamp(this.omega, -9, 9);
    p[0] += v[0] * h; p[1] += v[1] * h; p[2] += v[2] * h; this.pitch += this.omega * h;
    // Gieren / Lehnen
    const vspd = Math.hypot(v[0], v[2]);
    if (grounded) {
      const S = SURF[this.surfId], mu = S.grip * (this.tire.g[S.key] || 1) * this.gripMul * (1 - 0.3 * wet);
      const aLat = mu * GRAV * 1.28 * this.handMul, wmax = Math.min(aLat / Math.max(vspd, 1.4), 2.15, 0.45 + vspd * 0.6);
      const tgt = inp.steer * wmax * (Nrear > 0 ? 1 : 0.4) * (Nfront > 0 ? 1 : 0.5);
      this.yawRate += (tgt - this.yawRate) * Math.min(1, 9 * h);
      const lt = clamp(Math.atan2(vh * this.yawRate, GRAV) * 0.95, -1.0, 1.0);
      this.roll += (lt - this.roll) * Math.min(1, 7 * h);
    } else {
      this.yawRate += (inp.steer * 0.5 - this.yawRate) * Math.min(1, 2.5 * h);
      this.roll += (-this.roll * 0.0 + inp.steer * 0.2 - this.roll) * Math.min(1, 1.2 * h);
    }
    this.yaw += this.yawRate * h; this.steer += (inp.steer - this.steer) * Math.min(1, 12 * h);
    // Luftzustand
    if (grounded) {
      if (this.air > 0.2) this.landed(world, df, vspd);
      this.air = 0; this.landLock = 0.0;
      // Dauerhafte Sturzbedingungen
      const tg = this.groundPitchFast(world), dp = this.pitch - tg;
      if (dp > 1.4 || dp < -1.15) { this.badT += h; if (this.badT > 0.1) this.crash('flip'); } else this.badT = 0;
      if (Math.abs(this.roll) > df.roll) this.crash('lowside');
      if (this.isPlayer || true) { const ux = -hx * sp, uy = cp, uz = -hz * sp; if (p[1] + uy * 0.62 < world.h(p[0] + ux * 0.62, p[2] + uz * 0.62) + 0.1) this.crash('body'); }
    } else {
      if (this.air === 0) { this.airPos = [p[0], p[1], p[2]]; this.flipAcc = 0; this.yawAcc = 0; this.landPitch = null; }
      this.air += h; this.flipAcc += this.omega * h; this.yawAcc += this.yawRate * h; if (this.air > this.maxAir) this.maxAir = this.air;
      // erwartete Landeneigung
      if (this.air > 0.05) { const lead = clamp(vspd * 0.45 + 2, 3, 22), t = world.h(p[0] + hx * lead, p[2] + hz * lead), t0 = world.h(p[0] + hx * (lead - 2), p[2] + hz * (lead - 2)); this.landPitch = Math.atan2(t - t0, 2); }
    }
    // Hindernisse
    const ob = world.obstNear(p[0], p[2], 0.45, p[1] - 0.3);
    if (ob) {
      const dx = p[0] - ob.x, dz = p[2] - ob.z, d = Math.hypot(dx, dz) || 1, nx = dx / d, nz = dz / d, pen = ob.r + 0.45 - d;
      p[0] += nx * pen; p[2] += nz * pen; const vn = -(v[0] * nx + v[2] * nz);
      if (vn > 0) { v[0] += nx * vn * 1.3; v[2] += nz * vn * 1.3; this.events.push({ t: 'hit', v: vn }); if (vn > df.obst * (ob.kind === 1 ? 1.0 : 0.7)) this.crash('obstacle'); }
    }
    // Weltgrenze
    p[0] = clamp(p[0], world.x0 + 3, world.x1 - 3); p[2] = clamp(p[2], world.z0 + 3, world.z1 - 3);
    // Nickwinkel begrenzen (nicht stabil über Kopf rechnen)
    if (this.pitch > 6.3 * 2 || this.pitch < -6.3 * 2) this.pitch = wrapAng(this.pitch);
    return Ntot;
  }
  groundPitchFast(world) { const p = this.p, hx = Math.sin(this.yaw), hz = Math.cos(this.yaw); return Math.atan2(world.h(p[0] + hx * 0.9, p[2] + hz * 0.9) - world.h(p[0] - hx * 0.9, p[2] - hz * 0.9), 1.8); }
  landed(world, df, vspd) {
    const p = this.p, v = this.v, tg = this.groundPitchFast(world), dp = wrapAng(this.pitch - tg);
    const hx = Math.sin(this.yaw), hz = Math.cos(this.yaw), lat = Math.abs(v[0] * hz - v[2] * hx);
    const dist = Math.hypot(p[0] - this.airPos[0], p[2] - this.airPos[2]);
    const imp = Math.abs(v[1]);
    this.lastLand = { air: +this.air.toFixed(2), dp: +dp.toFixed(2), lat: +lat.toFixed(1), imp: +imp.toFixed(1), spd: +vspd.toFixed(1) };
    this.events.push({ t: 'land', air: this.air, dist, imp, dp });
    this.stats.airTime += this.air; if (dist > this.stats.longJump && this.air > 0.5) this.stats.longJump = dist;
    let bad = false;
    if (Math.abs(dp) > df.land) bad = true; else if (lat > 7.5 && this.air > 0.3) bad = true; else if (imp > 17 && Math.abs(dp) > 0.5) bad = true;
    const flips = Math.floor(Math.abs(this.flipAcc) / 5.6);
    if (bad) this.crash('land'); else if (flips > 0 && this.air > 0.5) { this.stats.flips += flips; this.events.push({ t: 'flip', n: flips, back: this.flipAcc > 0 }); }
    this.yawAcc = 0; this.flipAcc = 0;
  }
  crash(kind) {
    if (this.crashed) return;
    this.crashed = true; this.crashT = 0; this.stats.crashes++; this.rider = false;
    const v = this.v, rd = this.rd, p = this.p, cp = Math.cos(this.pitch), sp = Math.sin(this.pitch), hx = Math.sin(this.yaw), hz = Math.cos(this.yaw);
    rd.p = [p[0] - hx * sp * 0.5, p[1] + cp * 0.55, p[2] - hz * sp * 0.5];
    const r1 = Math.random() - 0.5, r2 = Math.random() - 0.5, sp2 = Math.hypot(v[0], v[2]);
    rd.v = [v[0] * 0.85 + hz * r1 * 4, 2.5 + Math.random() * 3 + Math.abs(this.omega) * 0.3, v[2] * 0.85 - hx * r1 * 4]; rd.a = [Math.random() * 6, Math.random() * 6, Math.random() * 6]; rd.w = [(r1 * 2) * 9, r2 * 8, (Math.random() - 0.5) * 9];
    this.events.push({ t: 'crash', kind, v: sp2 });
    this.in = { thr: 0, brk: 0, steer: 0, lean: 0, hop: 0 };
    this.yawRate *= 0.5; this.crashRoll = (Math.random() < 0.5 ? -1 : 1) * 1.45;
  }
  crashStep(h, world) {
    const p = this.p, v = this.v, rd = this.rd; this.crashT += h;
    // Motorrad rutscht
    const g = world.h(p[0], p[2]) + 0.32; v[1] -= GRAV * h; p[0] += v[0] * h; p[1] += v[1] * h; p[2] += v[2] * h;
    if (p[1] < g) { p[1] = g; if (v[1] < 0) v[1] = -v[1] * 0.2; const k = Math.exp(-2.1 * h); v[0] *= k; v[2] *= k; }
    this.roll += (this.crashRoll - this.roll) * Math.min(1, 6 * h); this.pitch += (this.groundPitchFast(world) - this.pitch) * Math.min(1, 4 * h); this.omega = 0; this.yaw += this.yawRate * h; this.yawRate *= Math.exp(-1.5 * h);
    // Fahrer taumelt
    rd.v[1] -= GRAV * h; rd.p[0] += rd.v[0] * h; rd.p[1] += rd.v[1] * h; rd.p[2] += rd.v[2] * h;
    const gr = world.h(rd.p[0], rd.p[2]) + 0.25;
    if (rd.p[1] < gr) { rd.p[1] = gr; if (rd.v[1] < 0) rd.v[1] = -rd.v[1] * 0.3; const k = Math.exp(-3.2 * h); rd.v[0] *= k; rd.v[2] *= k; rd.w[0] *= k; rd.w[1] *= k; rd.w[2] *= k; }
    rd.a[0] += rd.w[0] * h; rd.a[1] += rd.w[1] * h; rd.a[2] += rd.w[2] * h;
    this.spinF *= 0.98; this.spinR *= 0.98;
  }
  postFrame(dt, world, env, sess) {
    const v = this.v, spd = Math.hypot(v[0], v[2]), hx = Math.sin(this.yaw), hz = Math.cos(this.yaw); this.speed = spd;
    const vh = v[0] * hx + v[2] * hz;
    if (spd > this.stats.topSpeed) this.stats.topSpeed = spd;
    // Räder drehen
    this.spinR += (this.gR ? vh / WB.Rr : (this.thr * 18 - this.brk * 10)) * dt * (this.gR ? 1 : 1); this.spinF += (this.gF ? vh / WB.Rf : 0) * dt * (this.gF ? 1 : 1);
    if (this.brk > 0.7 && this.gR) this.spinR *= 0.3;
    // Gänge & Drehzahl
    if (!this.crashed) {
      this.shiftT -= dt; const vg = this.gearV[this.gear], x = Math.abs(vh) / vg;
      if (x > 0.96 && this.gear < this.nGears - 1) { this.gear++; this.shiftT = 0.1; this.events.push({ t: 'shift' }); }
      else if (x < 0.40 && this.gear > 0 && this.shiftT <= 0) { this.gear--; this.shiftT = 0.05; }
      let target = Math.max(0.2, Math.abs(vh) / this.gearV[this.gear]);
      if (this.thr > 0.2 && target < 0.5) target = lerp(target, 0.5 + this.thr * 0.3, 0.7);
      if (this.slip > 0.1) target = Math.min(1.05, target + 0.25 * this.slip);
      if (!this.gR) target = Math.min(1.1, 0.35 + this.thr * 0.65);
      this.rpm += (target - this.rpm) * Math.min(1, 14 * dt);
      // Fahrerhaltung
      const stT = (spd > 9 || this.air > 0.1) && Math.abs(this.roll) < 0.4 ? 0.9 : spd > 4 && Math.abs(this.roll) < 0.4 ? 0.4 : 0;
      this.rStand += (stT - this.rStand) * Math.min(1, 3 * dt); this.rLean += (this.in.lean - this.rLean) * Math.min(1, 6 * dt);
      this.rCrouch += ((this.air > 0.2 ? -0.5 : (this.brk > 0.3 ? 0.6 : 0)) - this.rCrouch) * Math.min(1, 5 * dt);
      // Hinterradfahren
      if (this.gR && !this.gF && this.pitch - this.groundPitchFast(world) > 0.35) { this.wheelieT += dt; this.stats.wheelie += dt; } else this.wheelieT = 0;
    } else {
      this.rpm += (0.2 - this.rpm) * Math.min(1, 4 * dt);
      this.recT = 0;
    }
    // Hangneigung quer (nur Optik)
    { const lx = hz, lz = -hx, p = this.p; this.slopeRoll = -Math.atan2(world.h(p[0] + lx * 0.6, p[2] + lz * 0.6) - world.h(p[0] - lx * 0.6, p[2] - lz * 0.6), 1.2); }
    this.stats.dist += spd * dt;
  }
}
