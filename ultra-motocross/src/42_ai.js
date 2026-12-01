// ===================== 42_ai.js — KI-Fahrer & Streckenfortschritt =====================
const _q = {};
// Position auf der Strecke aktualisieren (Fortschritt über Runden entrollt)
function trackProgress(b, trk) {
  const o = b._o || (b._o = {});
  const hinted = b.hint >= 0;
  trk.near(b.p[0], b.p[2], o, hinted ? b.hint : undefined, hinted ? 45 : undefined);
  if (o.i < 0) return;
  // bei großem Abstand zur Strecke globale Suche (z. B. nach Respawn)
  if (hinted && o.d > 40) trk.near(b.p[0], b.p[2], o);
  b.hint = o.i; b.lat = o.lat; b.dTrack = o.d;
  const L = trk.L; let d = o.s - b.s; if (d > L / 2) d -= L; else if (d < -L / 2) d += L;
  if (b.progInit) { b.prog += d; } else { b.progInit = true; b.prog = (b.prog || 0); }
  b.s = o.s;
}

function aiDrive(b, sess, dt) {
  const w = sess.world, trk = w.trk, p = b.p, v = b.speed, skill = b.skill, hw = trk.hw;
  trackProgress(b, trk);
  const inn = b.in;
  if (b.crashed || sess.state === 'prestart') { inn.thr = 0; inn.brk = 0; inn.steer = 0; inn.lean = 0; inn.hop = 0; return; }
  if (sess.state === 'countdown') { inn.thr = b.launchRev ? 0.6 : 0; inn.brk = 0; inn.steer = 0; inn.lean = 0; return; }
  const wet = sess.env ? sess.env.wet : 0;
  // Spur / Ideallinie
  const kNow = trk.at(b.s + 8, _q).k;
  let lt = (b.laneBase || 0) + clamp(kNow * 60, -2.2, 2.2) * 0.6;
  // Blockade durch Vordermann
  if (sess.bikes) {
    let block = null, bd = 14;
    for (const o of sess.bikes) { if (o === b || o.crashed) continue; let d = o.s - b.s; if (d > trk.L / 2) d -= trk.L; else if (d < -trk.L / 2) d += trk.L; if (d > 1 && d < bd && Math.abs(o.lat - b.lat) < 1.7) { block = o; bd = d; } }
    if (block) { const side = (b.lat >= block.lat ? 1 : -1); b.laneBias = clamp((b.laneBias || 0) + side * 2.8 * dt, -3.4, 3.4); }
    else b.laneBias = (b.laneBias || 0) * (1 - Math.min(1, 0.6 * dt));
  }
  lt = clamp(lt + (b.laneBias || 0), -(hw - 1.6), hw - 1.6);
  b.lane = (b.lane || 0) + clamp(lt - (b.lane || 0), -1.6 * dt, 1.6 * dt);
  const Ld = clamp(5 + v * 0.5, 7, 26);
  // Vor/auf Sprüngen: Zielpunkt = Landepunkt (gerade Flugbahn), Spur mittig
  let aimS = b.s + Ld, aimLane = b.lane;
  const jf = trk.featureAt(b.s + 6);
  if (jf && jf.type !== 'whoops' && jf.type !== 'rollers' && b.s < jf.s1 - 6) { aimS = Math.max(b.s + Ld, jf.s0 + (jf.s1 - jf.s0) * 0.72); aimLane = b.lane * 0.3; }
  const q = trk.at(aimS, _q);
  const tx = q.x + q.nx * aimLane, tz = q.z + q.nz * aimLane;
  const err = wrapAng(Math.atan2(tx - p[0], tz - p[2]) - b.yaw);
  let steer = clamp(err * 1.9 - b.yawRate * 0.18, -1, 1);
  // Fehler
  b.mistakeT = (b.mistakeT || 0) - dt;
  if (b.mistakeT <= 0 && Math.random() < dt * 0.012 * (1.15 - skill) * (1 + wet) && v > 12) { b.mistakeT = 0.7; b.mistakeBias = (Math.random() - 0.5) * 0.9; }
  if (b.mistakeT > 0) steer += b.mistakeBias || 0;
  // Zielgeschwindigkeit
  const i0 = Math.floor(b.s / trk.ds), span = Math.ceil(Math.max(12, v * 1.2 + v * v / 8) / trk.ds); let vt = 99; // Bremsweg-Vorausschau: erlaubtes Tempo wächst mit dem Abstand zur Kurve
  for (let k = 0; k <= span; k++) { const vm = trk.vmax[(i0 + k) % trk.N], vp = Math.sqrt(vm * vm + 11 * Math.max(0, k * trk.ds - 2)); if (vp < vt) vt = vp; }
  vt *= (0.74 + 0.28 * skill) * (b.paceVar || 1) * (b.bb || 1) * (1 - 0.15 * wet);
  const offT = Math.abs(b.lat) - trk.hw; if (offT > 0.5) vt = Math.min(vt, Math.max(7, 15 - offT * 1.1)); // neben der Strecke: runter vom Gas, zurück auf Kurs
  const dv = vt - v;
  let thr = clamp(dv * 0.7 + 0.2, 0, 1), brk = dv < -0.4 ? clamp(-dv * 0.45, 0, 1) : 0;
  // Nicken: Wheelie unterdrücken, Landung ausrichten
  let lean = 0; const grounded = b.gF || b.gR;
  const gp = b.groundPitchFast(w), rel = b.pitch - gp;
  if (grounded) { if (rel > 0.22) { lean = -clamp((rel - 0.08) * 3.2 + b.omega * 0.5, 0, 1); thr *= 0.35; } else if (rel < -0.25) lean = clamp(-rel * 2, 0, 1); }
  else if (b.air > 0.06) { const tg = b.landPitch != null ? b.landPitch : 0; lean = clamp(wrapAng(tg - b.pitch) * 2.6 - b.omega * 0.55, -1, 1); thr *= 0.4; }
  if (!grounded && b.air > 0.06) steer = clamp(wrapAng(Math.atan2(b.v[0], b.v[2]) - b.yaw) * 2.5, -0.6, 0.6);
  inn.thr = thr; inn.brk = brk; inn.steer = steer; inn.lean = lean; inn.hop = 0;
}
