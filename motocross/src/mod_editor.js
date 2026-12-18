// Streckeneditor: Kontrollpunkte setzen, Hindernisse platzieren, Gelände live formen, Testfahrt, Speichern, Teilen
import * as THREE from 'three';
import { G } from './state.js';
import { h } from './ui.js';
import { W, buildPath, sampleHeight, groundHeight, featInit } from './world.js';
import { EDITOR_FIELD } from './worldgen.js';
import { idxAtS } from './circuits.js';
import { S, SURF } from './surfaces.js';
import { clamp, fmtMoney, RNG, TAU, damp } from './util.js';
import { writeSave } from './save.js';

const V3 = THREE.Vector3;
const FEATS = { kick: ['Kicker', { L: 7, H: 2.2 }], table: ['Table-Top', { L: 18, H: 2.2 }], dbl: ['Double', { L: 8, H: 2.4, G: 12 }], tri: ['Triple', { L: 8, H: 2.4, G: 12, G2: 10 }], step: ['Step-Up', { L: 10, H: 2 }], whoops: ['Whoops', { L: 4, H: 0.4, N: 8 }], rollers: ['Rollers', { L: 9, H: 1.1, N: 6 }], log: ['Baumstamm', { L: 1.2, H: 0.45 }], drop: ['Drop', { L: 8, H: 1.8 }] };
const SURFS = [[S.HARD, 'Festgefahren'], [S.LOOSE, 'Lockerer Boden'], [S.SAND, 'Sand'], [S.MUD, 'Schlamm'], [S.CLAY, 'Lehm'], [S.GRAVEL, 'Schotter'], [S.SNOW, 'Schnee'], [S.ASH, 'Vulkanasche'], [S.GRASS, 'Gras']];
export function install() {
  let st = null; let ed = null;
  const T = () => G.save.tracks;
  function newTrack() { const f = EDITOR_FIELD; const pts = []; const R = 140; for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; pts.push([f.x + Math.cos(a) * R * (i % 2 ? 0.7 : 1), f.z + Math.sin(a) * R * (i % 2 ? 0.75 : 1) * 0.8]); } return { id: 'ct' + Date.now().toString(36), name: 'Meine Strecke', style: 'mx', surf: S.HARD, hw: 5, night: false, pts, feats: [], created: Date.now() }; }
  G.modules.editor = {
    open(track) { openEditor(track); }, close, exportTrack, importTrack, buildTrack, list: () => T(),
  };
  // -------------------------------------------------------------- Aufbau der Strecke in der Welt
  function buildTrack(t, forRace = false) {
    const f = EDITOR_FIELD; const P = buildPath(t.pts, { closed: true, spacing: 3, kind: 'track', flatH: f.h, hw: t.hw, bank: 7, berm: 1, shoulder: 6, prio: 9, surf: t.surf, surf2: t.surf === S.HARD ? S.LOOSE : -1, rough: 0.02, name: t.name, id: t.id });
    P.night = !!t.night; P.reg = 9; P.circuitId = 900; P.meta = { jumps: [], style: t.night ? 'night' : t.style, laps: 3, startS: 0, len: P.len, seed: 1 }; P.name = t.name; P.custom = true;
    const feats = []; const surfJ = t.surf === S.SAND ? S.SAND : t.surf === S.MUD ? S.LOOSE : t.surf === S.SNOW ? S.SNOW : S.HARD;
    for (const ft of t.feats) { const s = clamp(ft.s, 5, P.len - 5); const i = idxAtS(P, s); const f0 = { k: ft.k, x: P.x[i], z: P.z[i], a: P.ang[i], W: P.hw[i] * 1.7, surf: surfJ, e: 1.2, ...ft.p }; featInit(f0); feats.push(f0); const L = f0.L || 6; const reach = ft.k === 'dbl' ? L + (f0.G || 0) + (f0.La || 8) : ft.k === 'tri' ? L + (f0.G || 0) + (f0.La || 8) + (f0.G2 || 0) : ft.k === 'whoops' || ft.k === 'rollers' ? L * (f0.N || 6) : L;
      P.meta.jumps.push({ s0: s, s1: s + reach, k: ft.k, H: f0.H, L, G: f0.G || 0, safe: ['table', 'step', 'whoops', 'rollers', 'log', 'kick'].includes(ft.k) }); }
    P.meta.jumps.sort((a, b) => a.s0 - b.s0); return { P, feats };
  }
  function apply(t) {
    const { P, feats } = buildTrack(t); W.dyn.clear(); W.dynFeats.clear(); W.dyn.add(P); for (const f of feats) W.dynFeats.add(f); ed && (ed.P = P);
    G.terrain.syncDynamic(W.dyn.paths, W.dynFeats.list); const b = bbox(P); G.terrain.invalidate(b[0] - 40, b[1] - 40, b[2] + 40, b[3] + 40); return P;
  }
  function bbox(P) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < P.n; i++) { a = Math.min(a, P.x[i]); b = Math.min(b, P.z[i]); c = Math.max(c, P.x[i]); d = Math.max(d, P.z[i]); } return [a, b, c, d]; }
  // -------------------------------------------------------------- Editor-Modus
  function openEditor(track) {
    G.hideMenu?.(); G.clearEntities(); G.stopSession(); G.mode = 'editor'; G.input.enabled = false; const f = EDITOR_FIELD; const t = track || T()[0] || newTrack();
    ed = { t, tool: 'add', sel: -1, yaw: 0.6, pitch: 0.9, dist: 380, cx: f.x, cz: f.z, drag: null, keys: {}, mark: new THREE.Group(), line: null, P: null, featType: 'table', dirty: true, buildT: 0 }; G.scene.add(ed.mark); G.env.setTime(12); G.env.paused = true; G.env.setWeather('clear'); G.deform.mode = 'fixed'; G.deform.configure(1.0, f.x, f.z); G.deform.enabled = false;
    G.terrain.update(f.x, f.z); apply(t); bind(); G.customLoop = loop; G.camera.fov = 55; G.camera.updateProjectionMatrix(); panel(); refreshMarks();
  }
  function bind() {
    const cv = G.R.canvas; const dn = (e) => { if (e.target !== cv) return; ed.drag = { x: e.clientX, y: e.clientY, yaw: ed.yaw, pitch: ed.pitch, cx: ed.cx, cz: ed.cz, moved: false, btn: e.button, hit: pickPoint(e) }; if (ed.tool === 'move' && ed.drag.hit) { ed.sel = nearestPt(ed.drag.hit); ed.dragPt = ed.sel >= 0 && dist2D(ed.t.pts[ed.sel], ed.drag.hit) < 20; } };
    const mv = (e) => { const d = ed.drag; if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; if (Math.abs(dx) + Math.abs(dy) > 4) d.moved = true; if (ed.dragPt && d.moved) { const hit = pickPoint(e); if (hit) { ed.t.pts[ed.sel] = [hit.x, hit.z]; ed.dirty = true; ed.buildT = 0.2; refreshMarks(true); } return; } if (d.btn === 2 || e.shiftKey || d.moved) { if (d.btn === 2) { ed.yaw = d.yaw - dx * 0.005; ed.pitch = clamp(d.pitch + dy * 0.004, 0.15, 1.5); } else { const k = ed.dist * 0.0017; ed.cx = d.cx - (Math.cos(ed.yaw) * dx + Math.sin(ed.yaw) * dy) * k; ed.cz = d.cz + (Math.sin(ed.yaw) * dx - Math.cos(ed.yaw) * dy) * k; } } };
    const up = (e) => { const d = ed.drag; ed.drag = null; ed.dragPt = false; if (!d || d.moved || e.target !== cv || d.btn !== 0) return; const hit = pickPoint(e); if (hit) click(hit); };
    const wh = (e) => { ed.dist = clamp(ed.dist * (e.deltaY > 0 ? 1.1 : 0.9), 30, 900); }; const kd = (e) => { ed.keys[e.code] = true; if (e.code === 'Escape') close(); if (e.code === 'Delete' && ed.sel >= 0) delPt(ed.sel); }; const ku = (e) => { ed.keys[e.code] = false; }; const ctx = (e) => e.preventDefault();
    cv.addEventListener('pointerdown', dn); addEventListener('pointermove', mv); addEventListener('pointerup', up); cv.addEventListener('wheel', wh, { passive: true }); addEventListener('keydown', kd); addEventListener('keyup', ku); cv.addEventListener('contextmenu', ctx);
    ed.off = () => { cv.removeEventListener('pointerdown', dn); removeEventListener('pointermove', mv); removeEventListener('pointerup', up); cv.removeEventListener('wheel', wh); removeEventListener('keydown', kd); removeEventListener('keyup', ku); cv.removeEventListener('contextmenu', ctx); };
  }
  const dist2D = (p, q) => Math.hypot(p[0] - q.x, p[1] - q.z);
  function nearestPt(hit) { let b = -1, bd = 1e9; ed.t.pts.forEach((p, i) => { const d = dist2D(p, hit); if (d < bd) { bd = d; b = i; } }); return b; }
  function pickPoint(e) { const cam = G.camera; const r = G.R.canvas.getBoundingClientRect(); const nx = ((e.clientX - r.left) / r.width) * 2 - 1, ny = -((e.clientY - r.top) / r.height) * 2 + 1; const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(nx, ny), cam); const o = ray.ray.origin, d = ray.ray.direction; let t = 1, prev = 0; for (let i = 0; i < 1400; i++) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (y < sampleHeight(x, z)) { let a = prev, b = t; for (let k = 0; k < 14; k++) { const m = (a + b) / 2; if (o.y + d.y * m < sampleHeight(o.x + d.x * m, o.z + d.z * m)) b = m; else a = m; } const tt = (a + b) / 2; return { x: o.x + d.x * tt, z: o.z + d.z * tt, y: o.y + d.y * tt }; } prev = t; t += Math.max(1.5, t * 0.012); } return null; }
  function click(hit) {
    const t = ed.t;
    if (ed.tool === 'add') { // zwischen die nächsten Punkte einfügen
      if (t.pts.length < 3) { t.pts.push([hit.x, hit.z]); } else { let bi = 0, bd = 1e9; for (let i = 0; i < t.pts.length; i++) { const a = t.pts[i], b = t.pts[(i + 1) % t.pts.length]; const dx = b[0] - a[0], dz = b[1] - a[1]; const l2 = dx * dx + dz * dz; let u = clamp(((hit.x - a[0]) * dx + (hit.z - a[1]) * dz) / l2, 0, 1); const d = Math.hypot(hit.x - (a[0] + dx * u), hit.z - (a[1] + dz * u)); if (d < bd) { bd = d; bi = i; } } t.pts.splice(bi + 1, 0, [hit.x, hit.z]); } ed.dirty = true; ed.buildT = 0; G.audio.ui('click');
    } else if (ed.tool === 'del') { const i = nearestPt(hit); if (i >= 0 && dist2D(t.pts[i], hit) < 25) delPt(i); }
    else if (ed.tool === 'feat') { if (!ed.P) return; const pj = projectOnTrack(hit); if (pj && pj.d < t.hw + 10) { const [nm, p] = FEATS[ed.featType]; t.feats.push({ k: ed.featType, s: pj.s, p: { ...p } }); ed.dirty = true; ed.buildT = 0; G.audio.ui('click'); } else G.toast('Klicke direkt auf die Strecke', 'bad'); }
    else if (ed.tool === 'unfeat') { const pj = projectOnTrack(hit); if (pj) { let bi = -1, bd = 1e9; t.feats.forEach((f, i) => { const d = Math.abs(f.s - pj.s); if (d < bd) { bd = d; bi = i; } }); if (bi >= 0 && bd < 40) { t.feats.splice(bi, 1); ed.dirty = true; ed.buildT = 0; } } }
    else if (ed.tool === 'sel') { ed.sel = nearestPt(hit); }
    refreshMarks();
  }
  function delPt(i) { if (ed.t.pts.length <= 4) { G.toast('Mindestens 4 Punkte', 'bad'); return; } ed.t.pts.splice(i, 1); ed.sel = -1; ed.dirty = true; ed.buildT = 0; refreshMarks(); }
  function projectOnTrack(hit) { const P = ed.P; if (!P) return null; let bi = 0, bd = 1e18; for (let i = 0; i < P.n - 1; i++) { const dx = hit.x - P.x[i], dz = hit.z - P.z[i]; const d = dx * dx + dz * dz; if (d < bd) { bd = d; bi = i; } } return { s: bi * P.spacing, d: Math.sqrt(bd) }; }
  function refreshMarks(light) {
    const g = ed.mark; while (g.children.length) { const c = g.children.pop(); c.geometry?.dispose(); } const t = ed.t; const sm = new THREE.SphereGeometry(2.2, 10, 8);
    t.pts.forEach((p, i) => { const y = sampleHeight(p[0], p[1]); const m = new THREE.Mesh(sm, new THREE.MeshBasicMaterial({ color: i === 0 ? 0x3ddc84 : i === ed.sel ? 0xffd400 : 0xff6a00, depthTest: false })); m.position.set(p[0], y + 3, p[1]); m.renderOrder = 10; g.add(m); });
    if (ed.P) { const P = ed.P; const pts = []; for (let i = 0; i < P.n; i += 2) pts.push(new V3(P.x[i], sampleHeight(P.x[i], P.z[i]) + 0.6, P.z[i])); const lg = new THREE.BufferGeometry().setFromPoints(pts); const ln = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0xffffff, depthTest: false })); ln.renderOrder = 9; g.add(ln); const cm = new THREE.ConeGeometry(1.8, 4, 8); t.feats.forEach((f) => { const i = idxAtS(P, f.s); const m = new THREE.Mesh(cm, new THREE.MeshBasicMaterial({ color: 0x4af, depthTest: false })); m.position.set(P.x[i], sampleHeight(P.x[i], P.z[i]) + 5, P.z[i]); m.renderOrder = 10; g.add(m); }); // Start-Pfeil
      const q = idxAtS(P, 0); const sg = new THREE.Mesh(new THREE.BoxGeometry(P.hw[0] * 2, 0.3, 1.2), new THREE.MeshBasicMaterial({ color: 0x3ddc84, depthTest: false })); sg.position.set(P.x[q], sampleHeight(P.x[q], P.z[q]) + 1, P.z[q]); sg.rotation.y = P.ang[q]; sg.renderOrder = 10; g.add(sg); }
    updStats();
  }
  function loop(dt, rdt) {
    const cam = G.camera; const k = ed.keys; const sp = (k.ShiftLeft ? 3 : 1) * ed.dist * 0.9 * rdt; const fx = -Math.sin(ed.yaw), fz = -Math.cos(ed.yaw); if (k.KeyW) { ed.cx += fx * sp; ed.cz += fz * sp; } if (k.KeyS) { ed.cx -= fx * sp; ed.cz -= fz * sp; } if (k.KeyA) { ed.cx += fz * sp; ed.cz -= fx * sp; } if (k.KeyD) { ed.cx -= fz * sp; ed.cz += fx * sp; } if (k.KeyQ) ed.yaw += rdt; if (k.KeyE) ed.yaw -= rdt;
    const cy = sampleHeight(ed.cx, ed.cz); const cp = Math.cos(ed.pitch); cam.position.set(ed.cx + Math.sin(ed.yaw) * cp * ed.dist, cy + Math.sin(ed.pitch) * ed.dist + 8, ed.cz + Math.cos(ed.yaw) * cp * ed.dist); cam.lookAt(ed.cx, cy, ed.cz);
    if (ed.dirty) { ed.buildT -= rdt; if (ed.buildT <= 0) { ed.dirty = false; apply(ed.t); refreshMarks(); } }
    G.terrain.update(ed.cx, ed.cz); G.env.update(rdt, cam.position, false, new V3(ed.cx, cy, ed.cz)); G.fx.update(rdt); G.R.render(rdt, 0, G.env.nightFactor); return true;
  }
  function close() { if (!ed) return; ed.off(); G.scene.remove(ed.mark); G.customLoop = null; G.ui.close(); G.env.paused = false; G.input.enabled = true; G.deform.enabled = true; G.deform.mode = 'follow'; const f = EDITOR_FIELD; ed = null; writeSave(); G.showMainMenu(); }
  // -------------------------------------------------------------- Oberfläche
  let statsEl = null;
  function updStats() { if (!statsEl || !ed || !ed.P) return; const P = ed.P; statsEl.textContent = `Länge ${(P.len).toFixed(0)} m · ${ed.t.pts.length} Punkte · ${ed.t.feats.length} Hindernisse`; }
  function panel() {
    const t = ed.t; const tools = [['add', '➕ Punkt'], ['move', '✋ Verschieben'], ['del', '🗑 Punkt löschen'], ['feat', '🏔 Hindernis'], ['unfeat', '✖ Hindernis weg'], ['sel', '🎯 Wählen']];
    const featSel = h('select', { onchange: (e) => { ed.featType = e.target.value; ed.tool = 'feat'; panel(); } }, ...Object.entries(FEATS).map(([k, [n]]) => h('option', { value: k, selected: ed.featType === k }, n)));
    const sl = (label, min, max, step, val, cb, fmt = (v) => v) => { const o = h('span', { style: { float: 'right', color: '#9aa6b6' } }, fmt(val)); return h('div', null, h('label', null, label, o), h('input', { type: 'range', min, max, step, value: val, oninput: (e) => { o.textContent = fmt(+e.target.value); cb(+e.target.value); } })); };
    const btn = (l, fn, c = '') => h('button', { class: 'btn small ' + c, style: { margin: '2px' }, onclick: () => { G.audio.ui('click'); fn(); } }, l);
    statsEl = h('div', { class: 'dim', style: { fontSize: '12px', margin: '4px 0' } }); const name = h('input', { value: t.name, style: { width: '100%' }, onchange: (e) => (t.name = e.target.value.slice(0, 32)) });
    const saved = T().map((s, i) => h('div', { class: 'row', style: { margin: '2px 0' } }, h('span', { style: { flex: 1, fontSize: '13px' } }, s.name), btn('Laden', () => { ed.off(); G.scene.remove(ed.mark); const keep = G.customLoop; openEditor(s); }, 'ghost'), btn('✕', () => { G.save.tracks.splice(i, 1); writeSave(); panel(); }, 'red')));
    const el = h('div', { class: 'photo', style: { left: '14px', right: 'auto', width: '330px' } }, h('div', { class: 'row' }, h('b', null, '🛠 Streckeneditor'), h('div', { class: 'sp' }), btn('✕', close, 'ghost')), name, statsEl,
      h('div', { class: 'dim', style: { fontSize: '11px' } }, 'Links-Klick: Werkzeug · Rechte Maustaste ziehen: drehen · Ziehen: verschieben · Mausrad: Zoom · WASD: bewegen'),
      h('div', null, ...tools.map(([k, l]) => h('button', { class: 'btn small ' + (ed.tool === k ? '' : 'ghost'), style: { margin: '2px' }, onclick: () => { ed.tool = k; panel(); } }, l))), ed.tool === 'feat' ? h('div', { style: { margin: '6px 0' } }, 'Hindernis-Typ: ', featSel) : null,
      sl('Streckenbreite', 3, 8, 0.2, t.hw, (v) => { t.hw = v; ed.dirty = true; ed.buildT = 0.3; }, (v) => (v * 2).toFixed(1) + ' m'),
      h('label', null, 'Untergrund'), h('select', { onchange: (e) => { t.surf = +e.target.value; ed.dirty = true; ed.buildT = 0; } }, ...SURFS.map(([v, n]) => h('option', { value: v, selected: t.surf === v }, n))),
      h('label', null, h('input', { type: 'checkbox', checked: t.night || null, onchange: (e) => (t.night = e.target.checked) }), ' Nachtstrecke (Flutlicht)'),
      h('div', { style: { marginTop: '8px' } }, btn('🏍 Testfahrt', () => test(false)), btn('🏁 Rennen mit KI', () => test(true)), btn('🎲 Zufall', () => { random(); }, 'ghost'), btn('💾 Speichern', save), btn('🔗 Teilen (Code)', () => share(), 'ghost'), btn('📥 Importieren', () => doImport(), 'ghost'), btn('🆕 Neu', () => { ed.t = newTrack(); apply(ed.t); panel(); refreshMarks(); }, 'ghost')),
      saved.length ? h('div', null, h('h4', { style: { margin: '10px 0 4px' } }, 'Gespeicherte Strecken'), ...saved) : null);
    G.ui.layer.innerHTML = ''; G.ui.layer.classList.remove('on'); G.ui.layer.style.pointerEvents = 'none'; G.ui.layer.append(el); G.ui.blocking = true; G.ui.hud.style.display = 'none'; updStats();
  }
  function validate() { const P = ed.P; if (!P) return 'Keine Strecke'; if (P.len < 320) return 'Die Strecke ist zu kurz (mind. 320 m)'; for (let i = 0; i < P.n; i += 4) if (Math.abs(P.curv[i]) > 0.24) return 'Eine Kurve ist zu eng (Radius < 4 m)'; const q = ed.t.pts; const segs = q.map((p, i) => [p, q[(i + 1) % q.length]]); const cross = (a, b, c, d) => { const o = (p, r, s) => (r[0] - p[0]) * (s[1] - p[1]) - (r[1] - p[1]) * (s[0] - p[0]); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; }; for (let i = 0; i < segs.length; i++) for (let j = i + 2; j < segs.length; j++) { if (i === 0 && j === segs.length - 1) continue; if (cross(segs[i][0], segs[i][1], segs[j][0], segs[j][1])) return 'Die Strecke kreuzt sich selbst'; } return null; }
  function test(withAI) {
    const err = validate(); if (err) { G.toast(err, 'bad', 4000); return; } const t = ed.t; const P = apply(t); ed.off(); G.scene.remove(ed.mark); G.customLoop = null; G.ui.close(); G.env.paused = false; ed = null; G.input.enabled = true; G.deform.enabled = true;
    G.modules.race.start({ circuit: P, laps: 2, cls: G.save.cls, field: withAI ? 8 : 1, time: t.night ? 22.4 : 12, weather: 'clear', prizeMul: 0, onExit: () => { G.modules.editor.open(t); } });
  }
  function save() { const t = ed.t; const i = T().findIndex((s) => s.id === t.id); if (i >= 0) T()[i] = JSON.parse(JSON.stringify(t)); else T().push(JSON.parse(JSON.stringify(t))); writeSave(); G.toast('Strecke gespeichert', 'good'); panel(); }
  function exportTrack(t) { return btoa(unescape(encodeURIComponent(JSON.stringify({ v: 1, n: t.name, s: t.style, f: t.surf, w: t.hw, nt: t.night ? 1 : 0, p: t.pts.map((p) => [Math.round(p[0] - EDITOR_FIELD.x), Math.round(p[1] - EDITOR_FIELD.z)]), o: t.feats.map((f) => [f.k, Math.round(f.s), f.p]) })))); }
  function importTrack(code) { try { const d = JSON.parse(decodeURIComponent(escape(atob(code.trim())))); return { id: 'ct' + Date.now().toString(36), name: d.n || 'Import', style: d.s || 'mx', surf: d.f, hw: d.w || 5, night: !!d.nt, pts: d.p.map((p) => [p[0] + EDITOR_FIELD.x, p[1] + EDITOR_FIELD.z]), feats: d.o.map((o) => ({ k: o[0], s: o[1], p: o[2] })), created: Date.now() }; } catch { return null; } }
  function share() { const c = exportTrack(ed.t); navigator.clipboard?.writeText(c).catch(() => { }); const el = h('div', { class: 'modal' }, h('div', { class: 'mbox' }, h('h3', null, 'Strecken-Code'), h('p', { class: 'dim' }, 'Kopiere den Code und schicke ihn Freunden (sie nutzen „Importieren“). In Mehrspieler-Lobbys wird deine Strecke automatisch mitgesendet.'), h('textarea', { rows: 5, style: { width: '100%' }, readonly: true }, c), h('div', { class: 'row', style: { marginTop: '8px' } }, h('button', { class: 'btn', onclick: () => el.remove() }, 'OK')))); G.ui.root.append(el); }
  function doImport() { const el = h('div', { class: 'modal' }, h('div', { class: 'mbox' }, h('h3', null, 'Strecke importieren'), h('textarea', { rows: 5, id: 'impcode', style: { width: '100%' } }), h('div', { class: 'row', style: { marginTop: '8px' } }, h('button', { class: 'btn', onclick: () => { const t = importTrack(document.getElementById('impcode').value); if (t) { el.remove(); ed.t = t; apply(t); panel(); refreshMarks(); G.toast('Strecke importiert', 'good'); } else G.toast('Ungültiger Code', 'bad'); } }, 'Importieren'), h('button', { class: 'btn ghost', onclick: () => el.remove() }, 'Abbrechen')))); G.ui.root.append(el); }
  function random() { const r = new RNG(Date.now() % 100000); const f = EDITOR_FIELD; const n = 8 + r.int(5); const pts = []; const off = r.range(0, TAU); for (let i = 0; i < n; i++) { const a = off + (i / n) * TAU; const rr = (95 + r.range(0, 70)) * (i % 3 === 1 ? 0.7 : 1); pts.push([f.x + Math.cos(a) * rr * 1.2, f.z + Math.sin(a) * rr * 0.9]); } ed.t.pts = pts; ed.t.feats = []; apply(ed.t); const P = ed.P; let s = 90; const types = ['table', 'dbl', 'whoops', 'step', 'rollers', 'kick', 'tri']; while (s < P.len - 80) { const i = idxAtS(P, s); let ok = true; for (let q = 0; q < 14; q++) if (Math.abs(P.curv[(i + q) % (P.n - 1)]) > 0.02) ok = false; if (ok) { const k = r.pick(types); ed.t.feats.push({ k, s, p: { ...FEATS[k][1] } }); s += 70 + r.range(0, 40); } else s += 12; } ed.dirty = true; ed.buildT = 0; refreshMarks(); }
}
