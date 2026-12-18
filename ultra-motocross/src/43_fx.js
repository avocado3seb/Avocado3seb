// ===================== 43_fx.js — Partikel, Reifenspuren, Schatten, Regen/Schnee =====================
const FX = (() => {
  const MAXP = 3200;
  const X = new Float32Array(MAXP), Y = new Float32Array(MAXP), Z = new Float32Array(MAXP);
  const VX = new Float32Array(MAXP), VY = new Float32Array(MAXP), VZ = new Float32Array(MAXP);
  const LF = new Float32Array(MAXP), LM = new Float32Array(MAXP), SZ = new Float32Array(MAXP), GR = new Float32Array(MAXP);
  const CR = new Float32Array(MAXP), CG = new Float32Array(MAXP), CB = new Float32Array(MAXP), CA = new Float32Array(MAXP);
  const DR = new Float32Array(MAXP), GV = new Float32Array(MAXP);
  let np = 0; const out = new Float32Array(MAXP * 8);
  const q = () => Math.max(0, Settings.particles);

  function spawn(x, y, z, vx, vy, vz, life, size, grow, r, g, b, a, drag, grav) {
    let i;
    if (np < MAXP) i = np++; else i = (Math.random() * MAXP) | 0;
    X[i] = x; Y[i] = y; Z[i] = z; VX[i] = vx; VY[i] = vy; VZ[i] = vz; LF[i] = life; LM[i] = life; SZ[i] = size; GR[i] = grow;
    CR[i] = r; CG[i] = g; CB[i] = b; CA[i] = a; DR[i] = drag; GV[i] = grav;
  }

  // Reifenspuren (Ringpuffer aus Band-Segmenten)
  const MAXR = 2400; const rib = { p: new Float32Array(MAXR * 8), a: new Float32Array(MAXR), n: 0, head: 0 };
  const dcData = new Float32Array(MAXR * 4 * 9), dcIx = new Uint16Array(MAXR * 6);
  for (let i = 0; i < MAXR; i++) { const o = i * 4; dcIx.set([o, o + 1, o + 2, o, o + 2, o + 3], i * 6); }
  const shData = new Float32Array(40 * 4 * 9), shIx = new Uint16Array(40 * 6);
  for (let i = 0; i < 40; i++) { const o = i * 4; shIx.set([o, o + 1, o + 2, o, o + 2, o + 3], i * 6); }
  const lastRib = new WeakMap();

  // Regen/Schnee: Hash-Tabellen
  const NH = 1400; const H1 = new Float32Array(NH), H2 = new Float32Array(NH), H3 = new Float32Array(NH);
  { const r = rng(77); for (let i = 0; i < NH; i++) { H1[i] = r(); H2[i] = r(); H3[i] = r(); } }
  const rainBuf = new Float32Array(NH * 8), snowBuf = new Float32Array(900 * 8), sandBuf = new Float32Array(300 * 8);

  const api = {
    get count() { return np; },
    reset() { np = 0; rib.n = 0; rib.head = 0; },
    spawn,
    update(dt, wind) {
      const wx = (wind && wind.x) || 0, wz = (wind && wind.z) || 0;
      for (let i = 0; i < np;) {
        LF[i] -= dt;
        if (LF[i] <= 0) { np--; if (i !== np) { const j = np; X[i] = X[j]; Y[i] = Y[j]; Z[i] = Z[j]; VX[i] = VX[j]; VY[i] = VY[j]; VZ[i] = VZ[j]; LF[i] = LF[j]; LM[i] = LM[j]; SZ[i] = SZ[j]; GR[i] = GR[j]; CR[i] = CR[j]; CG[i] = CG[j]; CB[i] = CB[j]; CA[i] = CA[j]; DR[i] = DR[j]; GV[i] = GV[j]; } continue; }
        const k = Math.exp(-DR[i] * dt);
        VX[i] = VX[i] * k + wx * dt * 0.8; VZ[i] = VZ[i] * k + wz * dt * 0.8; VY[i] = VY[i] * k - GV[i] * dt;
        X[i] += VX[i] * dt; Y[i] += VY[i] * dt; Z[i] += VZ[i] * dt; SZ[i] += GR[i] * dt; i++;
      }
    },
    draw(camPos) {
      let n = 0; const cx = camPos[0], cy = camPos[1], cz = camPos[2];
      for (let i = 0; i < np; i++) {
        const dx = X[i] - cx, dy = Y[i] - cy, dz = Z[i] - cz; if (dx * dx + dy * dy + dz * dz > 260 * 260) continue;
        const t = LF[i] / LM[i], a = CA[i] * Math.min(1, t * 3.2) * (0.35 + 0.65 * t); const o = n * 8;
        out[o] = X[i]; out[o + 1] = Y[i]; out[o + 2] = Z[i]; out[o + 3] = SZ[i]; out[o + 4] = CR[i]; out[o + 5] = CG[i]; out[o + 6] = CB[i]; out[o + 7] = a; n++;
      }
      GFX.points(out, n);
    },

    // ---- Emitter ----
    wheelFx(b, world, env, dt, camPos) {
      const dxc = b.p[0] - camPos[0], dzc = b.p[2] - camPos[2]; if (dxc * dxc + dzc * dzc > 140 * 140) return;
      const pq = q(); if (pq <= 0) return; if (b.crashed) return;
      const hx = Math.sin(b.yaw), hz = Math.cos(b.yaw), sp = b.speed;
      const S = SURF[b.surfId] || SURF[0], dust = S.dust, wet = env.wet || 0;
      const rx = b.p[0] - hx * 0.72, rz = b.p[2] - hz * 0.72, ry = world.h(rx, rz);
      if (b.gR && sp > 2.5) {
        const wheelSpin = Math.abs(b.spinR - (b._lastSpinR || b.spinR)) / Math.max(dt, 1e-3) * 0.33; b._lastSpinR = b.spinR;
        const slipMs = Math.max(0, wheelSpin - sp) + b.slip * 6, intensity = (0.3 + Math.min(1.5, sp / 18)) * (0.4 + b.thr * 0.8) * (S.soft > 0.3 ? 1.4 : 1) + slipMs * 0.08;
        let nn = Math.min(6, intensity * 60 * dt * pq + Math.random());
        const dryF = 1 - Math.min(1, wet * 1.2) * (S.mud ? 0 : 0.8);
        while (nn-- > 0) {
          const jx = (Math.random() - 0.5) * 0.4, jz = (Math.random() - 0.5) * 0.4;
          if (S.mud || wet > 0.5) {
            // Schlammbrocken
            if (Math.random() < 0.55) spawn(rx + jx, ry + 0.12, rz + jz, -hx * (3 + Math.random() * 5) + (Math.random() - 0.5) * 2, 2 + Math.random() * 3.2, -hz * (3 + Math.random() * 5) + (Math.random() - 0.5) * 2, 0.7 + Math.random() * 0.5, 0.1 + Math.random() * 0.12, 0, dust[0] * 0.8, dust[1] * 0.8, dust[2] * 0.8, 0.9, 0.3, 14);
          }
          if (dryF > 0.2 || S.key === 'sand' || S.key === 'snow') spawn(rx + jx, ry + 0.1, rz + jz, -hx * (0.8 + Math.random() * 1.6) * Math.min(1, sp / 12) + (Math.random() - 0.5) * 1.4, 0.5 + Math.random() * 1.2, -hz * (0.8 + Math.random() * 1.6) * Math.min(1, sp / 12) + (Math.random() - 0.5) * 1.4, 0.8 + Math.random() * 1.2 * (S.key === 'sand' ? 1.3 : 1), 0.35 + Math.random() * 0.4, 1.0 + Math.random() * 0.8, dust[0], dust[1], dust[2], (0.22 + 0.2 * Math.min(1, sp / 25)) * dryF, 1.4, -0.12);
        }
        // Wasser spritzt auf Pfützen
        if (wet > 0.35 && sp > 6 && world.surfAt) {
          let nw = Math.min(4, (wet - 0.3) * sp * 0.12 * 60 * dt * pq); while (nw-- > 0) spawn(rx, ry + 0.1, rz, -hx * 2 * Math.random() + (Math.random() - 0.5) * 2.5, 1.6 + Math.random() * 2.2, -hz * 2 * Math.random() + (Math.random() - 0.5) * 2.5, 0.5 + Math.random() * 0.4, 0.07 + Math.random() * 0.08, 0.1, 0.78, 0.82, 0.88, 0.5, 0.4, 13);
        }
        // Reifenspur
        if ((b.slip > 0.25 || b.brk > 0.75 || S.soft > 0.4) && sp > 3) api.addRib(b, rx, rz, world, S, wet);
      } else b._ribLast = null;
      // Vorderrad-Staub bei weichem Untergrund
      if (b.gF && sp > 8 && S.soft > 0.4 && Math.random() < 0.5 * pq * dt * 60) { const fx2 = b.p[0] + hx * 0.78, fz2 = b.p[2] + hz * 0.78; spawn(fx2, world.h(fx2, fz2) + 0.1, fz2, (Math.random() - 0.5) * 1.5, 0.7, (Math.random() - 0.5) * 1.5, 0.7, 0.3, 1, dust[0], dust[1], dust[2], 0.16, 1.5, -0.1); }
    },
    addRib(b, rx, rz, world, S, wet) {
      const hx = Math.sin(b.yaw), hz = Math.cos(b.yaw), lx = hz, lz = -hx, w = 0.09;
      const last = b._ribLast, y = world.h(rx, rz) + 0.03; const k = S.soft > 0.4 ? 0.5 : 0.65;
      if (last && Math.hypot(rx - last.x, rz - last.z) > 0.9) {
        const o = (rib.head % MAXR); const P = rib.p, i8 = o * 8;
        P[i8] = last.x - last.lx * w; P[i8 + 1] = last.z - last.lz * w; P[i8 + 2] = last.x + last.lx * w; P[i8 + 3] = last.z + last.lz * w;
        P[i8 + 4] = rx + lx * w; P[i8 + 5] = rz + lz * w; P[i8 + 6] = rx - lx * w; P[i8 + 7] = rz - lz * w;
        rib.a[o] = (S.soft > 0.4 ? 0.34 : 0.22) * (1 - wet * 0.3) * (1 + b.slip); rib.head++; rib.n = Math.min(MAXR, rib.n + 1);
        b._ribLast = { x: rx, z: rz, lx, lz };
      } else if (!last) b._ribLast = { x: rx, z: rz, lx, lz };
    },
    drawRibs(world, camPos, env) {
      if (!rib.n) return; let n = 0; const col = [0.05, 0.04, 0.035]; const dark = (env.snow > 0.3) ? [0.5, 0.52, 0.58] : col;
      for (let i = 0; i < rib.n; i++) {
        const P = rib.p, i8 = i * 8, cx = (P[i8] + P[i8 + 4]) * 0.5 - camPos[0], cz = (P[i8 + 1] + P[i8 + 5]) * 0.5 - camPos[2]; if (cx * cx + cz * cz > 160 * 160) continue;
        const o = n * 36; const a = rib.a[i];
        for (let c = 0; c < 4; c++) { const x = P[i8 + c * 2], z = P[i8 + c * 2 + 1], u = (c === 0 || c === 3) ? 0 : 1; const vv = o + c * 9; dcData[vv] = x; dcData[vv + 1] = world.h(x, z) + 0.035; dcData[vv + 2] = z; dcData[vv + 3] = u; dcData[vv + 4] = c < 2 ? 0 : 1; dcData[vv + 5] = dark[0]; dcData[vv + 6] = dark[1]; dcData[vv + 7] = dark[2]; dcData[vv + 8] = a; }
        n++;
      }
      if (n) GFX.decals(dcData, n * 4, dcIx, n * 6, 1, GFX.dcBuf2 || undefined);
    },
    shadows(bikes, world, camPos, env) {
      const sunUp = Math.max(0, env.sunDir[1]), strength = Math.min(0.5, 0.15 + env.sunCol[0] * 0.25) * (env.night > 0.6 ? 0.55 : 1) * (1 - env.cloud * 0.4); let n = 0;
      for (const b of bikes) {
        if (n >= 40) break; const dx = b.p[0] - camPos[0], dz = b.p[2] - camPos[2]; if (dx * dx + dz * dz > 120 * 120) continue;
        const gy = world.h(b.p[0], b.p[2]), ht = Math.max(0, b.p[1] - 0.83 - gy), a = strength / (1 + ht * 0.6), r = 1 + ht * 0.12;
        const hx = Math.sin(b.yaw), hz = Math.cos(b.yaw), lx = hz, lz = -hx, L = 1.25 * r, Wd = 0.6 * r;
        const ox = -env.sunDir[0] * 0.25 * (1 + ht * 0.2), oz = -env.sunDir[2] * 0.25 * (1 + ht * 0.2) + 0; const cx = b.p[0] - ox * 0, cz = b.p[2];
        const cs = [[-Wd, -L], [Wd, -L], [Wd, L], [-Wd, L]]; const o = n * 36;
        for (let c = 0; c < 4; c++) { const x = cx + lx * cs[c][0] + hx * cs[c][1], z = cz + lz * cs[c][0] + hz * cs[c][1]; const vv = o + c * 9; dcData2(shData, vv, x, world.h(x, z) + 0.05, z, c === 0 || c === 3 ? 0 : 1, c < 2 ? 0 : 1, a); }
        n++;
      }
      if (n) GFX.decals(shData, n * 4, shIx, n * 6, 0, GFX.dcBuf);
    },
    // Aufprall / Sturz / Landung
    burst(x, y, z, S, amount, up, spd) {
      const pq = q(); if (pq <= 0) return; const dust = S ? S.dust : [0.5, 0.42, 0.3]; let n = amount * pq;
      while (n-- > 0) { const a = Math.random() * TAU, s = Math.random() * (spd || 3); spawn(x + Math.cos(a) * 0.2, y + 0.1, z + Math.sin(a) * 0.2, Math.cos(a) * s, (up || 1.5) * (0.4 + Math.random()), Math.sin(a) * s, 0.9 + Math.random() * 1.0, 0.4 + Math.random() * 0.5, 1.6, dust[0], dust[1], dust[2], 0.34, 1.6, -0.1); }
    },
    sparks(x, y, z, vx, vz, n) {
      const pq = q(); if (pq <= 0) return; n *= pq; while (n-- > 0) spawn(x, y + 0.1, z, vx * 0.3 + (Math.random() - 0.5) * 4, 1 + Math.random() * 3, vz * 0.3 + (Math.random() - 0.5) * 4, 0.25 + Math.random() * 0.35, 0.06, 0, 1, 0.7 + Math.random() * 0.2, 0.2, 1, 0.5, 11);
    },
    exhaust(b, dt, camPos) {
      if (b.spec.eng === 'EV' || b.crashed) return; const pq = q(); if (pq <= 0.2) return; const dx = b.p[0] - camPos[0], dz = b.p[2] - camPos[2]; if (dx * dx + dz * dz > 60 * 60) return;
      if (Math.random() > (0.35 + b.thr * 0.7) * dt * 40 * pq) return; const hx = Math.sin(b.yaw), hz = Math.cos(b.yaw), blue = b.spec.eng === '2T' ? 0.82 : 0.6;
      spawn(b.p[0] - hx * 1.0, b.p[1] + 0.1, b.p[2] - hz * 1.0, -hx * 1.2 + (Math.random() - 0.5) * 0.3, 0.4, -hz * 1.2 + (Math.random() - 0.5) * 0.3, 0.7, 0.1, 0.5, blue, blue, blue, b.spec.eng === '2T' ? 0.11 : 0.06, 1.5, -0.05);
    },

    // ---- Wetter-Overlays ----
    rain(camPos, intens, wind, time) {
      if (intens <= 0.02) return; const n = Math.floor(NH * Math.min(1, intens) * Math.min(1, 0.4 + 0.6 * q()));
      const fall = 17 + intens * 6, wxd = (wind && wind.x) || 0, wzd = (wind && wind.z) || 0;
      for (let i = 0; i < n; i++) {
        const x = camPos[0] + (H1[i] * 2 - 1) * 26, z = camPos[2] + (H2[i] * 2 - 1) * 26, ph = (time * fall + H3[i] * 24) % 24, y = camPos[1] + 12 - ph, o = i * 8;
        rainBuf[o] = x; rainBuf[o + 1] = y; rainBuf[o + 2] = z; rainBuf[o + 3] = 0.05; rainBuf[o + 4] = x - wxd * 0.07; rainBuf[o + 5] = y + 0.75; rainBuf[o + 6] = z - wzd * 0.07; rainBuf[o + 7] = 0.6;
      }
      GFX.lines(rainBuf, n * 2, [0.78, 0.84, 0.95, 0.5 * Math.min(1, intens + 0.3)]);
    },
    snow(camPos, intens, time, wind) {
      if (intens <= 0.02) return; const n = Math.floor(900 * Math.min(1, intens) * Math.min(1, 0.4 + 0.6 * q())); const wxd = (wind && wind.x) || 0, wzd = (wind && wind.z) || 0;
      for (let i = 0; i < n; i++) {
        const ph = (time * (1.6 + H3[i] * 1.2) + H1[i] * 20) % 16, x = camPos[0] + (H1[i] * 2 - 1) * 22 + Math.sin(time * 0.8 + H2[i] * 20) * 0.7 + wxd * ph * 0.25, z = camPos[2] + (H2[i] * 2 - 1) * 22 + Math.cos(time * 0.7 + H1[i] * 17) * 0.7 + wzd * ph * 0.25, y = camPos[1] + 9 - ph; const o = i * 8;
        snowBuf[o] = x; snowBuf[o + 1] = y; snowBuf[o + 2] = z; snowBuf[o + 3] = 0.045 + H3[i] * 0.05; snowBuf[o + 4] = 0.95; snowBuf[o + 5] = 0.97; snowBuf[o + 6] = 1; snowBuf[o + 7] = 0.8;
      }
      GFX.points(snowBuf, n);
    },
    sandStorm(camPos, intens, time, wind) {
      if (intens <= 0.05) return; const n = Math.floor(260 * intens * Math.min(1, 0.4 + 0.6 * q())); const wxd = (wind && wind.x) || 1, wzd = (wind && wind.z) || 0.2;
      const buf = sandBuf;
      for (let i = 0; i < n; i++) { const ph = (time * (9 + H3[i] * 6) + H1[i] * 40) % 40, x = camPos[0] + (H1[i] * 2 - 1) * 24 + ph * Math.sign(wxd) * 1 - 20, z = camPos[2] + (H2[i] * 2 - 1) * 24, y = camPos[1] + (H3[i] - 0.4) * 8, o = i * 8; buf.set([x, y, z, 0.35 + H3[i] * 0.5, 0.78, 0.6, 0.38, 0.12 * intens], o); }
      GFX.points(buf, n);
    },
    // Regentropfen am Boden: kleine Splash-Partikel um den Spieler
    rainSplash(camPos, world, intens, dt) {
      if (intens < 0.1 || q() <= 0) return; let n = intens * 40 * dt * q();
      while (n-- > 0) { const x = camPos[0] + (Math.random() * 2 - 1) * 16, z = camPos[2] + (Math.random() * 2 - 1) * 16; spawn(x, world.h(x, z) + 0.03, z, (Math.random() - 0.5) * 0.8, 0.9 + Math.random() * 0.7, (Math.random() - 0.5) * 0.8, 0.28, 0.05, 0.1, 0.8, 0.85, 0.92, 0.5, 0.1, 9); }
    }
  };
  function dcData2(arr, o, x, y, z, u, v, a) { arr[o] = x; arr[o + 1] = y; arr[o + 2] = z; arr[o + 3] = u; arr[o + 4] = v; arr[o + 5] = 0; arr[o + 6] = 0; arr[o + 7] = 0; arr[o + 8] = a; }
  return api;
})();
