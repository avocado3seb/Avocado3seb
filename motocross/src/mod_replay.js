// Replay-System: Aufzeichnung aller Fahrer (30 Hz) und Wiedergabe mit TV-/Verfolger-/Helm-/Heli-/Frei-Kameras, Zeitlupe, Spulen
import * as THREE from 'three';
import { G } from './state.js';
import { h } from './ui.js';
import { clamp, fmtTime, lerp } from './util.js';
import { CamRig, CAM_NAMES, CAM_MODES } from './camera.js';
import { sampleHeight } from './world.js';

const FPS = 30, F = 16; // Floats pro Fahrer-Frame
export function install() {
  let rec = null, play = null;
  G.modules.replay = {
    begin(sess) { const n = sess.ents.length; const cap = FPS * 900; rec = { ents: sess.ents, n, cap, data: sess.ents.map(() => new Float32Array(cap * F)), frames: 0, acc: 0, marks: [], t0: 0, sess }; },
    record(sess, dt) {
      if (!rec || sess !== rec.sess) return; if (sess.state === 'intro') return; while (rec.data.length < sess.ents.length) rec.data.push(new Float32Array(rec.cap * F)); rec.ents = sess.ents; rec.acc += dt; const step = 1 / FPS; while (rec.acc >= step && rec.frames < rec.cap) { rec.acc -= step; const fi = rec.frames++; rec.ents.forEach((e, i) => { const b = e.bike, d = rec.data[i], o = fi * F; d[o] = b.p.x; d[o + 1] = b.p.y; d[o + 2] = b.p.z; d[o + 3] = b.q.x; d[o + 4] = b.q.y; d[o + 5] = b.q.z; d[o + 6] = b.q.w; d[o + 7] = b.delta; d[o + 8] = b.front.omega; d[o + 9] = b.rear.omega; d[o + 10] = b.front.L; d[o + 11] = b.rear.L; d[o + 12] = b.lean; d[o + 13] = (b.crashed ? 1 : 0) + (b.c.brake > 0.2 ? 2 : 0) + (b.grounded === 0 ? 4 : 0) + (b.c.thr > 0.5 ? 8 : 0); d[o + 14] = b.rpm; d[o + 15] = b.comOff.z; }); }
    },
    mark(name) { if (rec) rec.marks.push({ t: rec.frames / FPS, name }); }, end() { }, open(sess) { openReplay(sess); }, has() { return !!rec && rec.frames > 60; },
  };
  function openReplay(sess) {
    if (!rec || rec.sess !== sess || rec.frames < 60) { G.toast('Kein Replay verfügbar', 'bad'); return; } G.ui.close(); G.input.enabled = false;
    const ents = rec.ents; for (const e of ents) { e.clearRagdoll?.(); e.bike.crashed = false; e.visible = true; e.model.root.visible = true; e.bike.alive = true; }
    const dur = rec.frames / FPS; play = { t: 0, speed: 1, playing: true, mode: 'tv', target: 0, free: null, cam: new CamRig(G.camera), keys: {}, dur, auto: true }; play.cam.setMode('tv'); G.mode = 'replay';
    G.customLoop = replayFrame; buildBar(); G.ui.hud.style.display = 'none';
    play.kd = (ev) => { if (ev.code === 'Space') { play.playing = !play.playing; } if (ev.code === 'Escape') closeReplay(); }; addEventListener('keydown', play.kd);
  }
  const tmpQ = new THREE.Quaternion(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), tmpV = new THREE.Vector3();
  function apply(e, i, t, dt) {
    const d = rec.data[i]; const f = clamp(t * FPS, 0, rec.frames - 1.001); const k = Math.floor(f), u = f - k; const o0 = k * F, o1 = (k + 1) * F; const b = e.bike;
    const px = lerp(d[o0], d[o1], u), py = lerp(d[o0 + 1], d[o1 + 1], u), pz = lerp(d[o0 + 2], d[o1 + 2], u); const pv = b.p.clone(); b.p.set(px, py, pz);
    qa.set(d[o0 + 3], d[o0 + 4], d[o0 + 5], d[o0 + 6]); qb.set(d[o1 + 3], d[o1 + 4], d[o1 + 5], d[o1 + 6]); b.q.slerpQuaternions(qa, qb, u); b.updateAxes();
    b.delta = lerp(d[o0 + 7], d[o1 + 7], u); b.front.omega = lerp(d[o0 + 8], d[o1 + 8], u); b.rear.omega = lerp(d[o0 + 9], d[o1 + 9], u); b.front.L = lerp(d[o0 + 10], d[o1 + 10], u); b.rear.L = lerp(d[o0 + 11], d[o1 + 11], u); b.lean = lerp(d[o0 + 12], d[o1 + 12], u); const fl = d[o0 + 13] | 0; b.c.brake = fl & 2 ? 1 : 0; b.grounded = fl & 4 ? 0 : 2; b.c.thr = fl & 8 ? 1 : 0; b.rpm = d[o0 + 14]; b.comOff.set(0, 0, d[o0 + 15]);
    if (dt > 0) { b.v.set((px - pv.x) / dt, (py - pv.y) / dt, (pz - pv.z) / dt); } b.speed = b.v.length(); b.vFwd = b.v.dot(b.bz); b.pitch = Math.atan2(b.bz.y, Math.hypot(b.bz.x, b.bz.z)); b.crashed = (fl & 1) === 1; b.c.steer = b.delta * 10; b.c.riderZ = 0; b.c.crouch = 0;
    e.model.sync(b, dt); e.rider.root.visible = !b.crashed || true; e.rider.pose(b, b.c, dt, e.model.gripL, e.model.gripR, e.model.body);
    if (b.grounded === 2 && b.speed > 6 && G.fx && e.dist < 120) { b.rear.contact = true; b.rear.P.copy(b.p).y -= 0.7; b.rear.dust = 0.6; b.rear.surf = 1; b.rear.slipK = 0.08; b.rear.sw ??= new Float32Array(12); if (G.frame % 3 === 0) G.fx.wheel(b.rear, b, dt * 3, G.fx.surfRef); b.rear.contact = false; }
  }
  function replayFrame(dt, rdt) {
    if (!play) return false; const p = play; if (p.playing) p.t += rdt * p.speed; p.t = clamp(p.t, 0, p.dur - 0.05); if (p.t >= p.dur - 0.06 && p.speed > 0) p.playing = false;
    const ents = rec.ents; const tg = ents[clamp(p.target, 0, ents.length - 1)]; for (let i = 0; i < ents.length; i++) { ents[i].dist = ents[i].bike.p.distanceTo(G.camera.position); apply(ents[i], i, p.t, rdt * Math.max(0.0001, p.playing ? Math.abs(p.speed) : 0.0001)); }
    // Kamera
    if (p.mode === 'free') { const sp = (p.keys.ShiftLeft ? 30 : 9) * rdt; const f = new THREE.Vector3(0, 0, -1).applyQuaternion(G.camera.quaternion), r = new THREE.Vector3(1, 0, 0).applyQuaternion(G.camera.quaternion); if (p.keys.KeyW) G.camera.position.addScaledVector(f, sp); if (p.keys.KeyS) G.camera.position.addScaledVector(f, -sp); if (p.keys.KeyD) G.camera.position.addScaledVector(r, sp); if (p.keys.KeyA) G.camera.position.addScaledVector(r, -sp); G.camera.lookAt(G.camera.position.clone().add(f)); }
    else { p.cam.update(rdt, tg.bike, { rider: tg.rider, pos: tg.bike.p }); }
    // Welt-Update
    const fp = tg.bike.p; G.terrain.update(fp.x, fp.z); G.terrain.uniforms.uTime.value += rdt; G.env.update(rdt, G.camera.position, false, fp); G.fx.setFog(G.env.fogColor, G.env.scene.fog.density, 0.35 + 0.65 * (1 - G.env.nightFactor)); G.fx.update(rdt); G.modules.props?.update?.(rdt); G.modules.spectators?.update?.(rdt);
    G.R.render(rdt, clamp((tg.bike.speed - 14) / 28, 0, 1) * 0.6, G.env.nightFactor); if (p.bar) { p.slider.value = (p.t / p.dur) * 1000; p.timeEl.textContent = `${fmtTime(p.t, false)} / ${fmtTime(p.dur, false)}`; }
    if (!p.autoCamT) p.autoCamT = 0; return true;
  }
  function buildBar() {
    const p = play; const sel = (opts, cur, cb) => { const e = h('select', { onchange: () => cb(e.value) }, ...opts.map(([v, l]) => h('option', { value: v, selected: String(v) === String(cur) }, l))); return e; };
    p.slider = h('input', { type: 'range', min: 0, max: 1000, value: 0, oninput: (e) => { p.t = (e.target.value / 1000) * p.dur; } }); p.timeEl = h('span', { class: 'dim' }, '');
    const marks = h('div', { class: 'row' }); for (const m of rec.marks) marks.append(h('button', { class: 'btn small ghost', onclick: () => (p.t = Math.max(0, m.t - 1)) }, m.name === 'start' ? '⏮ Start' : '🏁 Ziel'));
    const bar = h('div', { class: 'replaybar' }, h('div', { class: 'row' }, h('b', null, '🎬 Replay'), h('div', { class: 'sp' }), p.timeEl, h('button', { class: 'btn small ghost', onclick: closeReplay }, '✕ Schließen')), p.slider,
      h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: () => (p.playing = !p.playing) }, '⏯'), h('button', { class: 'btn small ghost', onclick: () => (p.t = Math.max(0, p.t - 5)) }, '⏪ 5s'), h('button', { class: 'btn small ghost', onclick: () => (p.t = Math.min(p.dur, p.t + 5)) }, '5s ⏩'), sel([[-1, '◀ Rückwärts'], [0.1, '0,1×'], [0.25, '0,25×'], [0.5, '0,5×'], [1, '1×'], [2, '2×'], [4, '4×']], 1, (v) => (p.speed = +v)),
        sel(CAM_MODES.filter((m) => m !== 'far').map((m) => [m, CAM_NAMES[m]]).concat([['free', 'Freie Kamera']]), p.mode, (v) => { p.mode = v; if (v !== 'free') p.cam.setMode(v); else { p.keys = {}; p.fk = (e) => (p.keys[e.code] = true); p.fku = (e) => (p.keys[e.code] = false); addEventListener('keydown', p.fk); addEventListener('keyup', p.fku); } }), sel(rec.ents.map((e, i) => [i, `${i + 1}. ${e.name}`]), p.target, (v) => (p.target = +v)), marks));
    G.ui.root.append(bar); p.bar = bar;
  }
  function closeReplay() { if (!play) return; removeEventListener('keydown', play.kd); if (play.fk) { removeEventListener('keydown', play.fk); removeEventListener('keyup', play.fku); } play.bar.remove(); const sess = rec.sess; play = null; G.customLoop = null; G.mode = 'race'; G.ui.hud.style.display = ''; G.cam.init = false; for (const e of sess.ents) { e.bike.crashed = false; } sess.showResults(); }
}
