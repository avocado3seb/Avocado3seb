// Foto-Modus: freie Kamera, Objektive (FOV), Schärfentiefe, Beleuchtung/Tageszeit, Filter, Zeitlupe, Aufnahme
import * as THREE from 'three';
import { G } from './state.js';
import { h } from './ui.js';
import { clamp } from './util.js';
import { CAM_NAMES } from './camera.js';

export function install() {
  let st = null; const V3 = THREE.Vector3;
  const FILTERS = { Neutral: { sat: 1.08, con: 1.06, f: [1, 1, 1], vig: 0.32 }, Warm: { sat: 1.2, con: 1.1, f: [1.12, 1.0, 0.86], vig: 0.4 }, Kalt: { sat: 1.0, con: 1.08, f: [0.88, 0.98, 1.14], vig: 0.35 }, 'Schwarz-Weiß': { sat: 0.0, con: 1.25, f: [1, 1, 1], vig: 0.5 }, Kino: { sat: 0.85, con: 1.3, f: [1.05, 0.98, 0.9], vig: 0.6 }, Vintage: { sat: 0.7, con: 0.95, f: [1.1, 0.98, 0.8], vig: 0.55 }, Lebendig: { sat: 1.45, con: 1.12, f: [1, 1.02, 1], vig: 0.3 } };
  G.modules.photo = {
    open() {
      if (st) return; const cam = G.camera; const p = G.player; const R = G.R; G.photoMode = true; G.input.enabled = false; G.ui.hud.style.display = 'none';
      st = { fov: cam.fov, yaw: 0, pitch: 0, pos: cam.position.clone(), speed: 1, ts: 1, slow: false, dof: false, focus: 10, aperture: 0.0004, exposure: R.exposure, filter: 'Neutral', grid: false, keys: {}, thumbs: [], hideRider: false, drag: null, auto: false, tOld: G.env.time };
      const e = new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ'); st.yaw = e.y; st.pitch = e.x; G.timeScale = 1; applyFilter('Neutral');
      const kd = (ev) => { st.keys[ev.code] = true; if (ev.code === 'Escape') close(); if (ev.code === 'KeyP' && !st.typing) close(); if (ev.code === 'Space') { ev.preventDefault(); G.timeScale = G.timeScale > 0 ? 0 : st.ts; } }; const ku = (ev) => { st.keys[ev.code] = false; };
      const dn = (ev) => { if (ev.target.closest && ev.target.closest('.photo')) return; st.drag = { x: ev.clientX, y: ev.clientY, yaw: st.yaw, pitch: st.pitch }; }; const mv = (ev) => { if (!st.drag) return; st.yaw = st.drag.yaw - (ev.clientX - st.drag.x) * 0.004; st.pitch = clamp(st.drag.pitch - (ev.clientY - st.drag.y) * 0.004, -1.5, 1.5); }; const up = () => (st.drag = null); const wh = (ev) => { st.fov = clamp(st.fov + ev.deltaY * 0.03, 12, 110); sync(); };
      addEventListener('keydown', kd); addEventListener('keyup', ku); addEventListener('pointerdown', dn); addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('wheel', wh, { passive: true }); st.off = () => { removeEventListener('keydown', kd); removeEventListener('keyup', ku); removeEventListener('pointerdown', dn); removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('wheel', wh); };
      const prev = G.customLoop; G.hooks.frame.push(tick); st.tick = tick; buildPanel(); sync();
    },
    close,
  };
  function tick(dt) { if (!st) return; const cam = G.camera; const sp = (st.keys.ShiftLeft ? 25 : 7) * Math.min(dt, 0.05) * (st.fov / 60 < 0.5 ? 0.4 : 1); const f = new V3(0, 0, -1).applyEuler(new THREE.Euler(st.pitch, st.yaw, 0, 'YXZ')), r = new V3(1, 0, 0).applyEuler(new THREE.Euler(0, st.yaw, 0, 'YXZ'));
    if (st.keys.KeyW) st.pos.addScaledVector(f, sp); if (st.keys.KeyS) st.pos.addScaledVector(f, -sp); if (st.keys.KeyD) st.pos.addScaledVector(r, sp); if (st.keys.KeyA) st.pos.addScaledVector(r, -sp); if (st.keys.KeyE) st.pos.y += sp; if (st.keys.KeyQ) st.pos.y -= sp;
    cam.position.copy(st.pos); cam.rotation.set(st.pitch, st.yaw, 0, 'YXZ');
    if (st.auto && G.player) { const air = G.player.bike.grounded === 0; G.timeScale = G.timeScale === 0 ? 0 : air ? 0.3 : st.ts; }
    if (st.dof && G.R.bokeh) { const p = G.player; const d = p ? cam.position.distanceTo(p.bike.p) : st.focus; if (st.autoFocus) { st.focus = d; } G.R.setDof(true, st.focus, st.aperture); }
  }
  function sync() { G.camera.fov = st.fov; G.camera.updateProjectionMatrix(); G.R.exposure = st.exposure; }
  function applyFilter(name) { const f = FILTERS[name]; st.filter = name; const u = G.R.grade?.uniforms; if (u) { u.uSat.value = f.sat; u.uContrast.value = f.con; u.uFilter.value.set(...f.f); u.uVig.value = f.vig; } }
  function close() {
    if (!st) return; st.off(); const R = G.R; R.setDof(false); R.exposure = 1; const u = R.grade?.uniforms; if (u) { u.uSat.value = 1.08; u.uContrast.value = 1.06; u.uFilter.value.set(1, 1, 1); u.uVig.value = 0.32; } G.photoMode = false; G.timeScale = 1; G.input.enabled = true; G.ui.hud.style.display = ''; G.ui.close(); const i = G.hooks.frame.indexOf(st.tick); if (i >= 0) G.hooks.frame.splice(i, 1); document.getElementById('game').style.outline = ''; if (st.gridEl) st.gridEl.remove(); G.cam.init = false; G.env.paused = G.session?.name === 'race'; st = null;
  }
  function snap() { const R = G.R; R.render(0.0001, 0, G.env.nightFactor); const cv = document.getElementById('game'); const hdr = st.gridEl && st.gridEl.style.display !== 'none'; cv.toBlob((b) => { const url = URL.createObjectURL(b); const a = document.createElement('a'); a.href = url; a.download = `ultra-motocross_${Date.now()}.png`; a.click(); const th = document.createElement('canvas'); th.width = 120; th.height = 68; th.getContext('2d').drawImage(cv, 0, 0, 120, 68); st.thumbs.unshift(th.toDataURL()); st.thumbs.length = Math.min(st.thumbs.length, 6); updThumbs(); G.audio.tone(1200, 0.06, 0.1, 'square'); setTimeout(() => URL.revokeObjectURL(url), 5000); }, 'image/png'); G.toast('Foto gespeichert', 'good'); }
  let thumbsEl = null; function updThumbs() { if (thumbsEl) { thumbsEl.innerHTML = ''; st.thumbs.forEach((t) => thumbsEl.append(h('img', { src: t, style: { width: '86px', borderRadius: '4px', margin: '2px' } }))); } }
  function buildPanel() {
    const R = G.R; const sl = (label, min, max, step, val, cb, fmt = (v) => v) => { const out = h('span', { style: { float: 'right', color: '#9aa6b6' } }, fmt(val)); const inp = h('input', { type: 'range', min, max, step, value: val, oninput: (e) => { const v = +e.target.value; out.textContent = fmt(v); cb(v); } }); return h('div', null, h('label', null, label, out), inp); };
    const presets = [['Verfolger', () => { const b = G.player.bike; const f = new V3(Math.sin(b.yaw), 0, Math.cos(b.yaw)); st.pos.copy(b.p).addScaledVector(f, -5).add(new V3(0, 1.8, 0)); look(b.p); }], ['Von vorn', () => { const b = G.player.bike; const f = new V3(Math.sin(b.yaw), 0, Math.cos(b.yaw)); st.pos.copy(b.p).addScaledVector(f, 4.5).add(new V3(0, 1.1, 0)); look(b.p); }], ['Seite', () => { const b = G.player.bike; const f = new V3(Math.cos(b.yaw), 0, -Math.sin(b.yaw)); st.pos.copy(b.p).addScaledVector(f, 4.2).add(new V3(0, 0.9, 0)); look(b.p); }], ['Flach (Boden)', () => { const b = G.player.bike; const f = new V3(Math.sin(b.yaw), 0, Math.cos(b.yaw)); st.pos.copy(b.p).addScaledVector(f, 5.5).add(new V3(2.5, -0.2, 0)); look(b.p); }], ['Hubschrauber', () => { const b = G.player.bike; st.pos.copy(b.p).add(new V3(8, 14, 8)); look(b.p); }], ['Helm', () => { const b = G.player.bike; st.pos.copy(b.p).add(new V3(0, 0.75, 0)); st.yaw = b.yaw + Math.PI; st.pitch = -0.05; }]];
    const look = (t) => { const d = new V3().subVectors(t, st.pos); st.yaw = Math.atan2(-d.x, -d.z); st.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); };
    thumbsEl = h('div'); const grid = h('div', { style: { position: 'absolute', inset: 0, pointerEvents: 'none', display: 'none', backgroundImage: 'linear-gradient(rgba(255,255,255,.35) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.35) 1px,transparent 1px)', backgroundSize: '33.333% 33.333%' } }); G.ui.root.append(grid); st.gridEl = grid;
    const el = h('div', { class: 'photo' }, h('div', { class: 'row' }, h('b', null, '📷 Foto-Modus'), h('div', { class: 'sp' }), h('button', { class: 'btn small ghost', onclick: close }, '✕')),
      h('div', { class: 'dim', style: { fontSize: '11px' } }, 'WASD bewegen · Q/E hoch/runter · Maus ziehen: schauen · Mausrad: Zoom · Leertaste: Pause · Shift: schneller'),
      h('div', { style: { marginTop: '8px' } }, ...presets.map(([n, f]) => h('button', { class: 'btn small ghost', style: { margin: '2px' }, onclick: () => { if (G.player) f(); } }, n))),
      sl('Brennweite (Sichtfeld)', 12, 110, 1, st.fov, (v) => { st.fov = v; sync(); }, (v) => Math.round(v) + '° · ' + Math.round(24 / Math.tan((v * Math.PI) / 360) / 2.0) + ' mm'), sl('Belichtung', 0.3, 2.2, 0.05, st.exposure, (v) => { st.exposure = v; sync(); }, (v) => v.toFixed(2)),
      sl('Tageszeit', 0, 24, 0.1, G.env.time, (v) => { G.env.setTime(v); G.env.paused = true; }, (v) => `${Math.floor(v)}:${String(Math.floor((v % 1) * 60)).padStart(2, '0')}`),
      h('label', null, 'Wetter'), h('select', { onchange: (e) => G.env.setWeather(e.target.value) }, ...[['clear', 'Klar'], ['cloudy', 'Bewölkt'], ['rain', 'Regen'], ['fog', 'Nebel'], ['storm', 'Sturm'], ['dust', 'Staub'], ['snow', 'Schnee']].map(([v, l]) => h('option', { value: v }, l))),
      h('label', null, 'Filter'), h('select', { onchange: (e) => applyFilter(e.target.value) }, ...Object.keys(FILTERS).map((k) => h('option', { value: k }, k))),
      sl('Zeitlupe (Geschwindigkeit)', 0.05, 1, 0.05, 1, (v) => { st.ts = v; if (G.timeScale > 0) G.timeScale = v; }, (v) => v.toFixed(2) + '×'),
      h('label', null, h('input', { type: 'checkbox', onchange: (e) => (st.auto = e.target.checked) }), ' Automatische Zeitlupe in der Luft'),
      h('div', { style: { margin: '6px 0' } }, h('label', null, h('input', { type: 'checkbox', disabled: !R.bokeh || null, onchange: (e) => { st.dof = e.target.checked; if (!st.dof) R.setDof(false); } }), ' Schärfentiefe (Unschärfe)'), h('div', null, sl('Fokus-Entfernung', 1, 80, 0.5, st.focus, (v) => { st.focus = v; st.autoFocus = false; }, (v) => v.toFixed(1) + ' m'), sl('Blende (Unschärfe)', 0.0001, 0.003, 0.0001, st.aperture, (v) => (st.aperture = v), (v) => 'f/' + (1 / (v * 900 + 0.2)).toFixed(1)), h('label', null, h('input', { type: 'checkbox', onchange: (e) => (st.autoFocus = e.target.checked) }), ' Autofokus auf Fahrer'))),
      h('label', null, h('input', { type: 'checkbox', onchange: (e) => (grid.style.display = e.target.checked ? '' : 'none') }), ' Drittel-Raster'),
      h('label', null, h('input', { type: 'checkbox', onchange: (e) => { if (G.player) G.player.rider.root.visible = !e.target.checked; } }), ' Fahrer ausblenden'),
      h('div', { class: 'row', style: { marginTop: '10px' } }, h('button', { class: 'btn', onclick: snap }, '📸 Foto aufnehmen'), h('button', { class: 'btn ghost', onclick: close }, 'Beenden')), thumbsEl);
    G.ui.layer.innerHTML = ''; G.ui.layer.classList.remove('on'); G.ui.layer.style.pointerEvents = 'none'; G.ui.layer.append(el); G.ui.blocking = true; st.panel = el; G.ui.hud.style.display = 'none';
  }
}
