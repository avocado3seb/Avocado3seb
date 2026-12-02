// Riesige Garage: Showroom-Halle mit 100 Motorrädern, Werkstatt (Wartung, Prüfen, Waschen, Tuning, Design), Händler & Shops
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { G } from './state.js';
import { h } from './ui.js';
import { BIKES, BRANDS, CLASSES, PATTERNS, UPGRADES, TIRES, COMPONENTS, GEARING, ECU_MAPS, newOwned, computeSpec, rating } from './bikeData.js';
import { createBikeModel } from './bikeModel.js';
import { RiderModel } from './rider.js';
import { surfaceTex, canvasTex } from './textures.js';
import { labelTex } from './props.js';
import { clamp, fmtMoney, lerp, damp, TAU, RNG } from './util.js';
import { writeSave, activeBike } from './save.js';
import { Bike } from './physics.js';
import { W } from './world.js';
import { GARAGE_LEVELS, MAX_GARAGE, garageInfo, garageSlots, garageDiscount, upgradeCap, nextGarage, canUpgradeGarage, upgradeGarage } from './garagedata.js';

const V3 = THREE.Vector3;
const S = () => G.save;
const disc = () => Math.min(0.5, (G.modules.career?.teamDiscount?.() || 0) + garageDiscount(G.save));
const price = (p) => Math.round(p * (1 - disc()));

export function install() {
  let scene, cam, env, hall, lazy = new Map(), spots = [], selected = null, view = 'hall', active = null, activeRider = null, orbit = { yaw: 0.6, pitch: 0.18, dist: 4.2, tx: 0, ty: 0.55, tz: 0, ty2: 0.55 }, free = { x: 0, y: 1.7, z: 28, yaw: Math.PI, pitch: 0 }, mode = 'orbit', ready = false, tags = null, prevMode = 'menu', washState = null, focus = null, panelEl = null, light, washFx = null, keys = {}, tabName = 'overview', wasPlayerPos = null;
  const spot = (bi, ci) => ({ x: -54 + ci * 12, z: -27 + bi * 6 });
  function buildScene() {
    scene = new THREE.Scene(); scene.background = new THREE.Color(0x0e1218); cam = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 400);
    const pm = new THREE.PMREMGenerator(G.R.renderer); env = pm.fromScene(new RoomEnvironment(), 0.04); scene.environment = env.texture; scene.environmentIntensity = 0.7;
    const W_ = 130, D_ = 70, Hh = 14;
    const ft = surfaceTex('concrete'); const fl = ft.clone(); fl.needsUpdate = true; fl.wrapS = fl.wrapT = THREE.RepeatWrapping; fl.repeat.set(26, 14); const floor = new THREE.Mesh(new THREE.PlaneGeometry(W_, D_), new THREE.MeshStandardMaterial({ map: fl, roughness: 0.32, metalness: 0.15, color: 0xb8bec6 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
    const wallM = new THREE.MeshStandardMaterial({ color: 0x23282f, roughness: 0.85 }); for (const [w, d, x, z, ry] of [[W_, Hh, 0, -D_ / 2, 0], [W_, Hh, 0, D_ / 2, Math.PI], [D_, Hh, -W_ / 2, 0, Math.PI / 2], [D_, Hh, W_ / 2, 0, -Math.PI / 2]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), wallM); m.position.set(x, Hh / 2, z); m.rotation.y = ry; scene.add(m); }
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W_, D_), new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.9 })); ceil.rotation.x = Math.PI / 2; ceil.position.y = Hh; scene.add(ceil);
    // Lichtbänder
    const lm = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff5e0, emissiveIntensity: 4 }); for (let x = -55; x <= 55; x += 22) for (let z = -28; z <= 28; z += 14) { const s = new THREE.Mesh(new THREE.BoxGeometry(10, 0.15, 0.9), lm); s.position.set(x, Hh - 0.3, z); scene.add(s); }
    scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x30343c, 0.55)); light = new THREE.SpotLight(0xffffff, 380, 40, 0.8, 0.6, 1.4); light.castShadow = true; light.shadow.mapSize.set(2048, 2048); light.shadow.bias = -0.0003; light.shadow.normalBias = 0.03; scene.add(light, light.target);
    // Markenreihen: Banner an der Seitenwand + Podeste
    const podM = new THREE.MeshStandardMaterial({ color: 0x2b3038, roughness: 0.5, metalness: 0.4 }); const podG = new THREE.CylinderGeometry(2.1, 2.2, 0.22, 36);
    BRANDS.forEach((b, bi) => {
      const ban = new THREE.Mesh(new THREE.PlaneGeometry(7, 2.4), new THREE.MeshStandardMaterial({ map: labelTex(b.name.toUpperCase(), b.c[0], b.c[2] === '#ffffff' ? '#fff' : b.c[1] === '#111111' ? '#fff' : '#111', 512, 160), emissive: 0x222222 })); ban.position.set(-W_ / 2 + 0.05, 3.6, -27 + bi * 6); ban.rotation.y = Math.PI / 2; scene.add(ban);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(W_ - 4, 0.02, 0.35), new THREE.MeshStandardMaterial({ color: new THREE.Color(b.c[0]), emissive: new THREE.Color(b.c[0]), emissiveIntensity: 0.6 })); stripe.position.set(0, 0.012, -27 + bi * 6 + 2.7); scene.add(stripe);
      for (let ci = 0; ci < 10; ci++) { const id = bi * 10 + ci; const p = spot(bi, ci); const pod = new THREE.Mesh(podG, podM); pod.position.set(p.x, 0.11, p.z); pod.receiveShadow = true; scene.add(pod); const sg = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.7), new THREE.MeshStandardMaterial({ map: labelTex(BIKES[id].model.replace(/^.*? /, '').slice(0, 16), '#15181d', '#fff', 256, 64), roughness: 0.4 })); sg.position.set(p.x, 0.5, p.z + 2.55); sg.rotation.x = -0.4; scene.add(sg); spots[id] = { x: p.x, z: p.z, pod, sign: sg, model: null, id }; }
    });
    // Werkstatt-Ecke (Hebebühne) vorn
    const lift = new THREE.Group(); const base = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.5, 1.4), new THREE.MeshStandardMaterial({ color: 0xff6a00, roughness: 0.5, metalness: 0.5 })); base.position.y = 0.25; base.castShadow = base.receiveShadow = true; lift.add(base); const plat = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.12, 1.1), new THREE.MeshStandardMaterial({ color: 0x555a62, roughness: 0.4, metalness: 0.8 })); plat.position.y = 0.56; lift.add(plat); lift.position.set(0, 0, 30); scene.add(lift); hall = { lift };
    // Werkzeugwände
    const wallTools = new THREE.Mesh(new THREE.PlaneGeometry(26, 6), new THREE.MeshStandardMaterial({ map: canvasTex(1024, 256, (g, w, h) => { g.fillStyle = '#20252c'; g.fillRect(0, 0, w, h); const rng = new RNG(3); for (let i = 0; i < 60; i++) { g.fillStyle = ['#d33', '#3ad', '#ddd', '#fa0', '#6c6'][rng.int(5)]; g.fillRect(rng.range(8, w - 30), rng.range(10, h - 60), rng.range(6, 18), rng.range(30, 70)); } g.fillStyle = '#9aa'; g.font = '700 38px system-ui'; g.fillText('WERKSTATT', 30, 44); }), roughness: 0.9 })); wallTools.position.set(0, 3.4, D_ / 2 - 0.05); wallTools.rotation.y = Math.PI; scene.add(wallTools);
    ready = true;
  }
  // ------------------------------------------------------------ Lazy-Bikes im Showroom
  function updateLazy() {
    const p = view === 'hall' && mode === 'free' ? free : orbit.focus || { x: orbit.tx, z: orbit.tz }; const cx = mode === 'free' ? free.x : orbit.tx, cz = mode === 'free' ? free.z : orbit.tz; let built = 0;
    for (const sp of spots) {
      if (!sp) continue; const d = Math.hypot(sp.x - cx, sp.z - cz);
      if (d < 26 && !sp.model && built < 1) { const own = newOwned(sp.id, 'show' + sp.id); const m = createBikeModel(own, { low: false }); m.root.position.set(sp.x, 0.22 + 0.72 * m.scale, sp.z); m.root.rotation.y = 0.6; m.root.rotation.z = 0; m.body.rotation.z = 0; scene.add(m.root); m.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; } }); sp.model = m; built++; sp.model.wF = 0; }
      else if (d > 40 && sp.model) { scene.remove(sp.model.root); sp.model.dispose(); sp.model = null; }
      if (sp.model) { sp.model.root.rotation.y += (selected === sp.id ? 0.4 : 0) * 0.016; }
    }
  }
  // ------------------------------------------------------------ Hauptschleife der Garage
  function frame(dt) {
    if (!ready) return true; const dts = Math.min(0.05, dt || 0.016);
    // Kamera
    if (mode === 'free') { const sp = (keys.ShiftLeft ? 14 : 6) * dts; const fx = Math.sin(free.yaw), fz = Math.cos(free.yaw); if (keys.KeyW) { free.x -= fx * sp; free.z -= fz * sp; } if (keys.KeyS) { free.x += fx * sp; free.z += fz * sp; } if (keys.KeyA) { free.x -= fz * sp; free.z += fx * sp; } if (keys.KeyD) { free.x += fz * sp; free.z -= fx * sp; } free.x = clamp(free.x, -62, 62); free.z = clamp(free.z, -33, 33); cam.position.set(free.x, free.y, free.z); cam.rotation.set(free.pitch, free.yaw, 0, 'YXZ'); }
    else {
      const tgt = focus ? focus.pos : new V3(orbit.tx, orbit.ty, orbit.tz); orbit.cx = damp(orbit.cx ?? tgt.x, tgt.x, 6, dts); orbit.cy = damp(orbit.cy ?? tgt.y, tgt.y, 6, dts); orbit.cz = damp(orbit.cz ?? tgt.z, tgt.z, 6, dts); const dist = focus ? focus.dist : orbit.dist; orbit.dd = damp(orbit.dd ?? dist, dist, 5, dts);
      if (!drag && !focus && view !== 'wash') orbit.yaw += dts * 0.08; const cp = Math.cos(orbit.pitch); cam.position.set(orbit.cx + Math.sin(orbit.yaw) * cp * orbit.dd, orbit.cy + Math.sin(orbit.pitch) * orbit.dd, orbit.cz + Math.cos(orbit.yaw) * cp * orbit.dd); cam.lookAt(orbit.cx, orbit.cy, orbit.cz);
    }
    cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix();
    if (view === 'hall') updateLazy();
    if (active) { active.sync(fakeBike, dts); active.root.position.set(hall.lift.position.x, 0.62 + 0.72 * active.scale, hall.lift.position.z); active.root.rotation.y = view === 'hall' ? 0 : washState ? 1.2 : 0.8 + (drag ? 0 : Math.sin(G.t * 0.2) * 0.0); if (activeRider) activeRider.pose(fakeBike, fakeBike.c, dts, active.gripL, active.gripR, active.body); }
    light.position.set(orbit.cx + 6, 11, orbit.cz + 5); light.target.position.set(orbit.cx, 0.5, orbit.cz); light.intensity = 420;
    if (washState) washTick(dts);
    // Etiketten
    G.t += dts; renderGarage(dts); return true;
  }
  function renderGarage(dt) { const R = G.R; if (R.composer) { R.renderPass.scene = scene; R.renderPass.camera = cam; const gt = R.gtao?.enabled; if (R.gtao) R.gtao.enabled = false; R.render(dt, 0, 0); if (R.gtao) R.gtao.enabled = !!gt; } else { R.renderer.render(scene, cam); } }
  const fakeBike = new Bike({}, { detail: false }); fakeBike.c.autoShift = true; fakeBike.speed = 0; fakeBike.grounded = 2; fakeBike.front.L = fakeBike.Lmax_f - 0.07; fakeBike.rear.L = fakeBike.Lmax_r - 0.07; fakeBike.p.set(0, 0, 0); fakeBike.comOff.set(0, 0, 0);
  // ------------------------------------------------------------ Öffnen/Schließen
  let drag = null;
  function bindInput() {
    const cv = G.R.canvas; const down = (e) => { if (G.ui.layer.contains(e.target) && e.target !== G.ui.layer) return; drag = { x: e.clientX, y: e.clientY, yaw: orbit.yaw, pitch: orbit.pitch, fy: free.yaw, fp: free.pitch, moved: false }; };
    const move = (e) => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true; if (washState && washState.spray) { return; } if (mode === 'free') { free.yaw = drag.fy - dx * 0.004; free.pitch = clamp(drag.fp - dy * 0.003, -1.1, 1.1); } else { orbit.yaw = drag.yaw - dx * 0.007; orbit.pitch = clamp(drag.pitch + dy * 0.005, -0.15, 1.2); } };
    const up = (e) => { if (drag && !drag.moved && view === 'hall' && !G.ui.layer.contains(e.target)) pickBike(e); drag = null; };
    const wheel = (e) => { if (mode === 'orbit') orbit.dist = clamp(orbit.dist * (e.deltaY > 0 ? 1.1 : 0.9), 1.8, 14); };
    const kd = (e) => { keys[e.code] = true; if (e.code === 'Escape') close(); }; const ku = (e) => { keys[e.code] = false; };
    cv.addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up); cv.addEventListener('wheel', wheel, { passive: true }); addEventListener('keydown', kd); addEventListener('keyup', ku);
    bindInput.off = () => { cv.removeEventListener('pointerdown', down); removeEventListener('pointermove', move); removeEventListener('pointerup', up); cv.removeEventListener('wheel', wheel); removeEventListener('keydown', kd); removeEventListener('keyup', ku); };
  }
  function pickBike(e) {
    const ray = new THREE.Raycaster(); const r = G.R.canvas.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), cam); let best = null, bd = 1e9;
    for (const sp of spots) { if (!sp?.model) continue; const hits = ray.intersectObject(sp.model.root, true); if (hits.length && hits[0].distance < bd) { bd = hits[0].distance; best = sp.id; } }
    if (best != null) select(best);
  }
  function enterGarage(v) {
    if (!ready) buildScene();
    prevMode = G.mode; G.mode = 'garage'; G.customLoop = (dt, rdt) => frame(rdt); G.input.enabled = false; G.ui.hud.style.display = 'none'; G.audio.engines.forEach((e) => e.node.port.postMessage({ gain: 0 })); bindInput(); G.timeScale = 1; G.ui.root.classList.remove('menuMode'); G.hideMenu?.(); G.input.enabled = false;
    spawnActive(); view = v; applyView(); G.ui.hud.style.display = 'none';
  }
  function close() {
    if (G.mode !== 'garage') return; bindInput.off?.(); drag = null; keys = {}; G.customLoop = null; const R = G.R; if (R.composer) { R.renderPass.scene = G.scene; R.renderPass.camera = G.camera; }
    if (active) { scene.remove(active.root); active.dispose(); active = null; activeRider = null; } for (const sp of spots) if (sp?.model) { scene.remove(sp.model.root); sp.model.dispose(); sp.model = null; }
    G.ui.close(); G.ui.hud.style.display = ''; G.input.enabled = true; writeSave(); G.audio.ui('click');
    if (prevMode === 'menu') { G.mode = 'menu'; G.showMainMenu(); } else { G.mode = prevMode === 'garage' ? 'ride' : prevMode; if (G.session?.name === 'ride') { const p = G.player; G.makePlayer(p?.bike.p.x ?? W_hq().x, p?.bike.p.z ?? W_hq().z + 40, p?.bike.yaw ?? 0); } }
  }
  const W_hq = () => ({ x: 0, z: 0, ...(G.hqPos || {}) });
  function spawnActive() {
    if (active) { scene.remove(active.root); active.dispose(); } const own = activeBike(S()); active = createBikeModel(own, { low: false, livery: { sponsors: G.modules.career?.activeSponsors?.() } }); scene.add(active.root); active.root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    fakeBike.spec = computeSpec(own); fakeBike.sc = active.scale; fakeBike.front.L = fakeBike.Lmax_f - 0.08 * 1; fakeBike.rear.L = fakeBike.Lmax_r - 0.07;
    activeRider = new RiderModel({ kit: S().kit, scale: active.scale, num: own.look.num, name: S().name }); active.body.add(activeRider.root); fakeBike.lean = 0; fakeBike.pitch = 0; fakeBike.q.identity(); fakeBike.updateAxes(); fakeBike.p.set(0, 0, 0);
    active.sync(fakeBike, 0.016);
  }
  function applyView() {
    G.ui.close(); G.ui.hud.style.display = 'none'; if (view === 'hall') { mode = 'free'; free.x = 0; free.z = 18; free.y = 1.7; free.yaw = Math.PI; free.pitch = -0.05; selected = null; hall.lift.visible = true; active.root.visible = false; focus = null; hallPanel(); }
    else if (view === 'showroom') { mode = 'orbit'; active.root.visible = false; orbit.tx = 0; orbit.tz = 0; hallPanel(); }
    else { mode = 'orbit'; active.root.visible = true; orbit.tx = hall.lift.position.x; orbit.ty = 1.1; orbit.tz = hall.lift.position.z; orbit.dist = 4.2; orbit.cx = orbit.tx; orbit.cy = orbit.ty; orbit.cz = orbit.tz; orbit.yaw = 0.7; orbit.pitch = 0.15; focus = null; workshopPanel(); }
  }
  function select(id) { selected = id; const sp = spots[id]; orbit.tx = sp.x; orbit.ty = 0.9; orbit.tz = sp.z; mode = 'orbit'; orbit.dist = 3.6; orbit.cx = sp.x; orbit.cy = 0.9; orbit.cz = sp.z; hallPanel(); G.audio.ui('click'); }
  // ------------------------------------------------------------ UI: Halle
  const tabsBar = (cur) => h('div', { class: 'tabs' }, ...[['hall', '🏭 Showroom (100 Bikes)'], ['work', '🔧 Werkstatt'], ['exit', '✕ Verlassen']].map(([k, l]) => h('div', { class: 'tab' + (k === cur ? ' on' : ''), onclick: () => { G.audio.ui('click'); if (k === 'exit') close(); else { view = k === 'hall' ? 'hall' : 'work'; applyView(); } } }, l)));
  function floatPanel(title, content, side = 'right', w = 380) {
    const el = h('div', { class: 'photo', style: { [side]: '14px', top: '14px', width: w + 'px', pointerEvents: 'auto', maxHeight: '94vh' } }, h('div', { class: 'row' }, h('b', null, title), h('div', { class: 'sp' }), h('span', { class: 'gold' }, fmtMoney(S().money))), content); G.ui.layer.innerHTML = ''; G.ui.layer.classList.remove('on'); G.ui.layer.style.pointerEvents = 'none'; G.ui.layer.append(el); G.ui.blocking = true; panelEl = el; return el;
  }
  function hallPanel() {
    const s = S(); const fb = hallFilter; const list = h('div', { style: { maxHeight: '38vh', overflow: 'auto' } });
    const inGarage = (id) => s.garage.some((g) => g.model === id);
    const bikes = BIKES.filter((b) => (fb.brand === 'all' || b.brand === fb.brand) && (fb.cls === 'all' || b.cls === fb.cls));
    for (const b of bikes) { const own = inGarage(b.id); list.append(h('div', { class: 'card' + (selected === b.id ? ' sel' : ''), style: { padding: '6px 8px', marginBottom: '4px', cursor: 'pointer' }, onclick: () => select(b.id) }, h('div', { class: 'row' }, h('b', { style: { fontSize: '13px' } }, b.model), h('div', { class: 'sp' }), own ? pill('besitzt', 'g') : h('span', { class: 'gold', style: { fontSize: '12px' } }, fmtMoney(price(b.price)))), h('div', { class: 'd' }, b.desc))); }
    const sel = selected != null ? BIKES[selected] : null; const detail = sel ? h('div', { class: 'card', style: { marginBottom: '8px' } }, h('b', null, sel.model), h('div', { class: 'd' }, `${CLASSES[sel.cls].name} · Baujahr ${sel.year} · Klasse ${sel.tier}`), statBars(computeSpec(newOwned(sel.id))), h('div', { class: 'row', style: { marginTop: '8px' } },
      inGarage(sel.id) ? [btn('Fahren / Auswählen', () => { s.active = s.garage.find((g) => g.model === sel.id).uid; writeSave(); spawnActive(); G.toast('Aktives Bike: ' + sel.model); hallPanel(); }, 'small'), btn('Verkaufen', () => sell(sel.id), 'small red')] : btn(`Kaufen ${fmtMoney(price(sel.price))}`, () => buy(sel), 'small', s.money < price(sel.price)))) : h('div', { class: 'dim', style: { margin: '6px 0' } }, 'Klicke ein Motorrad in der Halle an oder wähle es aus der Liste. Mit WASD + Maus läufst du durch die Halle.');
    const brandSel = h('select', { onchange: (e) => { fb.brand = e.target.value; hallPanel(); } }, h('option', { value: 'all' }, 'Alle Marken'), ...BRANDS.map((b) => h('option', { value: b.id, selected: fb.brand === b.id }, b.name))); const clsSel = h('select', { onchange: (e) => { fb.cls = e.target.value; hallPanel(); } }, h('option', { value: 'all' }, 'Alle Klassen'), ...Object.entries(CLASSES).map(([k, c]) => h('option', { value: k, selected: fb.cls === k }, c.name)));
    floatPanel('Showroom', h('div', null, tabsBar('hall'), h('div', { class: 'row', style: { marginBottom: '6px' } }, brandSel, clsSel, btn(mode === 'free' ? '🎥 Orbit' : '🚶 Gehen', () => { mode = mode === 'free' ? 'orbit' : 'free'; hallPanel(); }, 'small ghost')), detail, list, h('div', { class: 'dim', style: { fontSize: '11px' } }, `Garage: ${s.garage.length} Motorräder · Team-Rabatt ${Math.round(disc() * 100)} %`)), 'left', 400);
  }
  const hallFilter = { brand: 'all', cls: 'all' };
  const pill = (t, c = '') => h('span', { class: 'pill ' + c }, t); const btn = (l, fn, cls = '', dis) => h('button', { class: 'btn ' + cls, disabled: dis || null, onclick: () => { G.audio.ui('click'); fn(); } }, l);
  function statBars(sp) {
    const mk = (n, v, c = '') => h('div', null, h('div', { class: 'kv' }, h('span', null, n), h('span', null, Math.round(v * 100) + '')), h('div', { class: `bar ${c}` }, h('i', { style: { width: clamp(v, 0, 1) * 100 + '%' } })));
    const pw = sp.power / 58, wt = 1 - (sp.mass - 55) / 70, spd = sp.vTop / 140, hnd = clamp((sp.travelF + sp.travelR) / 0.7 * 0.6 + sp.tireGrip * 0.25 + (1 - (sp.mass - 55) / 120) * 0.25, 0, 1);
    return h('div', { style: { marginTop: '6px' } }, mk('Leistung', pw), mk('Leichtbau', wt, 'grn'), mk('Topspeed', spd), mk('Handling', hnd, 'grn'), h('div', { class: 'd', style: { marginTop: '4px' } }, `${sp.power.toFixed(0)} kW · ${sp.mass.toFixed(0)} kg · ${sp.vTop.toFixed(0)} km/h · ${sp.gears} Gänge · ${sp.kind === '2t' ? '2-Takt' : sp.kind === 'ev' ? 'Elektro' : '4-Takt'}`));
  }
  function buy(b) { const s = S(); const p = price(b.price); if (s.money < p) return; if (s.garage.length >= garageSlots(s)) { G.toast(`Garage voll (${garageSlots(s)} Stellplätze) – baue sie im Werkstatt-Tab „Ausbau“ aus!`, 'bad', 4500); return; } s.money -= p; const o = newOwned(b.id); s.garage.push(o); s.active = o.uid; G.audio.ui('buy'); G.toast(`${b.model} gekauft!`, 'gold'); writeSave(); spawnActive(); hallPanel(); }
  function sell(id) { const s = S(); if (s.garage.length <= 1) { G.toast('Du brauchst mindestens ein Motorrad', 'bad'); return; } const o = s.garage.find((g) => g.model === id); const v = Math.round(BIKES[id].price * 0.55 * (1 - (o.wear.engine + o.wear.susp) * 0.1)); s.money += v; s.garage = s.garage.filter((g) => g !== o); if (s.active === o.uid) s.active = s.garage[0].uid; G.toast(`Verkauft für ${fmtMoney(v)}`); writeSave(); spawnActive(); hallPanel(); }
  // ------------------------------------------------------------ UI: Werkstatt
  function workshopPanel(tab = tabName) {
    tabName = tab; const s = S(); const own = activeBike(s); const sp = computeSpec(own);
    const tabs = [['overview', 'Übersicht'], ['maint', 'Wartung'], ['inspect', 'Prüfen'], ['wash', 'Waschen'], ['tune', 'Tuning'], ['design', 'Design'], ['garage', 'Meine Bikes'], ['upgrade', '🏗 Ausbau']];
    const body = h('div'); const bar = h('div', { class: 'tabs' }, ...tabs.map(([k, l]) => h('div', { class: 'tab' + (k === tab ? ' on' : ''), onclick: () => { G.audio.ui('click'); workshopPanel(k); } }, l)));
    const V = { overview: wsOverview, maint: wsMaint, inspect: wsInspect, wash: wsWash, tune: wsTune, design: wsDesign, garage: wsGarage, upgrade: wsUpgrade };
    body.append(V[tab](own, sp)); floatPanel('Werkstatt · ' + own.name.replace(/^.*? /, ''), h('div', null, tabsBar('work'), bar, body), 'left', 430);
    if (tab !== 'inspect') focus = null; if (tab === 'design') { focus = { pos: new V3(hall.lift.position.x, 1.15, hall.lift.position.z), dist: 3.6 }; }
  }
  function wsOverview(own, sp) {
    const wearAvg = Object.values(own.wear).reduce((a, b) => a + b, 0) / 6; const dirtAvg = Object.values(own.dirt).reduce((a, b) => a + b, 0) / 6;
    return h('div', null, h('div', { class: 'card' }, h('b', null, own.name), h('div', { class: 'd' }, BIKES[own.model].desc), statBars(sp), h('div', { class: 'kv', style: { marginTop: '6px' } }, h('span', null, 'Gefahren'), h('span', null, own.km.toFixed(1) + ' km · ' + own.hours.toFixed(1) + ' h'))), h('div', { class: 'card', style: { marginTop: '8px' } }, h('div', { class: 'kv' }, h('span', null, 'Gesamtzustand'), h('span', { class: wearAvg > 0.5 ? 'bad' : 'good' }, Math.round((1 - wearAvg) * 100) + ' %')), h('div', { class: 'bar grn' }, h('i', { style: { width: (1 - wearAvg) * 100 + '%' } })), h('div', { class: 'kv', style: { marginTop: '6px' } }, h('span', null, 'Sauberkeit'), h('span', null, Math.round((1 - dirtAvg) * 100) + ' %')), h('div', { class: 'bar' }, h('i', { style: { width: (1 - dirtAvg) * 100 + '%' } }))),
      h('div', { class: 'row', style: { marginTop: '8px' } }, btn('🔧 Alles warten', () => serviceAll(own), 'small'), btn('🚿 Waschen', () => workshopPanel('wash'), 'small ghost')));
  }
  function serviceCost(id, own) { const c = COMPONENTS.find((x) => x.id === id); const w = own.wear[id]; return Math.max(0, Math.round(price(c.cost) * (0.25 + w * 0.9))); }
  function wsMaint(own) {
    const t = h('div'); for (const c of COMPONENTS) { const w = own.wear[c.id]; const cost = serviceCost(c.id, own); t.append(h('div', { class: 'card', style: { marginBottom: '6px', padding: '8px' } }, h('div', { class: 'row' }, h('span', null, c.icon + ' ' + c.name), h('div', { class: 'sp' }), h('span', { class: w > 0.6 ? 'bad' : w > 0.3 ? 'acc' : 'good' }, Math.round((1 - w) * 100) + ' %')), h('div', { class: 'bar ' + (w > 0.6 ? 'red' : 'grn') }, h('i', { style: { width: (1 - w) * 100 + '%' } })), h('div', { class: 'row', style: { marginTop: '6px' } }, h('span', { class: 'dim', style: { fontSize: '12px' } }, w < 0.05 ? 'neuwertig' : `Austausch/Revision ${fmtMoney(cost)}`), h('div', { class: 'sp' }), btn('Warten', () => { const s = S(); if (s.money < cost) { G.toast('Zu wenig Geld', 'bad'); return; } s.money -= cost; own.wear[c.id] = 0; G.audio.ui('buy'); writeSave(); workshopPanel('maint'); }, 'small', w < 0.03)))); }
    return h('div', null, t, btn('Alles warten (' + fmtMoney(COMPONENTS.reduce((a, c) => a + serviceCost(c.id, own), 0)) + ')', () => serviceAll(own), 'small'));
  }
  function serviceAll(own) { const total = COMPONENTS.reduce((a, c) => a + serviceCost(c.id, own), 0); const s = S(); if (s.money < total) { G.toast('Zu wenig Geld', 'bad'); return; } s.money -= total; for (const c of COMPONENTS) own.wear[c.id] = 0; G.audio.ui('buy'); G.toast('Motorrad komplett gewartet', 'good'); writeSave(); workshopPanel(tabName); }
  const PARTS = { tire: { n: 'Reifen', p: new V3(0, -0.36, -0.76), t: 'Profiltiefe und Gummimischung. Abgefahrene Reifen haben deutlich weniger Grip.' }, brake: { n: 'Bremsen', p: new V3(0, -0.36, 0.72), t: 'Belagstärke und Scheibenzustand. Schlechte Beläge verlängern den Bremsweg.' }, engine: { n: 'Motor', p: new V3(0, -0.1, 0.05), t: 'Verschleiß von Kolben/Ringen. Hoher Verschleiß kostet Leistung.' }, susp: { n: 'Fahrwerk', p: new V3(0, 0.1, 0.55), t: 'Öl & Dichtungen der Gabel sowie das Federbein. Wirkt auf Ansprechverhalten.' }, chain: { n: 'Kette', p: new V3(0.1, -0.3, -0.45), t: 'Längung und Rost. Eine lose Kette frisst Antriebsleistung.' }, filter: { n: 'Luftfilter', p: new V3(0, 0.15, -0.15), t: 'Verschmutzung des Luftfilters. Verdreckte Filter drosseln den Motor.' } };
  function wsInspect(own) {
    const out = h('div', null, h('div', { class: 'dim', style: { marginBottom: '8px' } }, 'Prüfe einzelne Bauteile: Die Kamera fährt heran und du siehst Zustand und Empfehlung.')); const info = h('div', { class: 'card', style: { marginTop: '8px' } }, 'Wähle ein Bauteil.');
    for (const [k, pt] of Object.entries(PARTS)) out.append(btn(`${pt.n}`, () => { const w = own.wear[k]; const wp = pt.p.clone().multiplyScalar(active.scale).applyQuaternion(active.root.quaternion).add(active.root.position); focus = { pos: wp, dist: 1.6 }; orbit.pitch = 0.1; info.innerHTML = ''; info.append(h('b', null, pt.n), h('div', { class: 'd' }, pt.t), h('div', { class: 'kv' }, h('span', null, 'Zustand'), h('span', { class: w > 0.6 ? 'bad' : w > 0.3 ? 'acc' : 'good' }, Math.round((1 - w) * 100) + ' % – ' + (w > 0.6 ? 'schlecht, bitte ersetzen' : w > 0.3 ? 'befriedigend' : 'gut'))), h('div', { class: 'bar ' + (w > 0.6 ? 'red' : 'grn') }, h('i', { style: { width: (1 - w) * 100 + '%' } })), btn('Warten ' + fmtMoney(serviceCost(k, own)), () => { const s = S(); const c = serviceCost(k, own); if (s.money < c) { G.toast('Zu wenig Geld', 'bad'); return; } s.money -= c; own.wear[k] = 0; G.audio.ui('buy'); writeSave(); workshopPanel('inspect'); }, 'small', w < 0.03)); }, 'small ghost')), out.append(' ');
    out.append(h('div', null), info); return out;
  }
  function wsWash(own) {
    const d = own.dirt; const row = (k, n) => h('div', null, h('div', { class: 'kv' }, h('span', null, n), h('span', null, Math.round(d[k] * 100) + ' % schmutzig')), h('div', { class: 'bar' }, h('i', { style: { width: d[k] * 100 + '%' } })));
    return h('div', null, h('div', { class: 'dim', style: { marginBottom: '8px' } }, 'Mit dem Hochdruckreiniger Schmutz entfernen: Maustaste halten und über das Motorrad fahren (Touch: Finger ziehen).'), row('wheelF', 'Vorderrad'), row('wheelR', 'Hinterrad'), row('frame', 'Rahmen & Gabel'), row('engine', 'Motor'), row('plastic', 'Verkleidung'), row('chain', 'Kette'),
      h('div', { class: 'row', style: { marginTop: '10px' } }, btn('🚿 Waschen starten', () => startWash(), 'small'), btn('Profi-Wäsche ' + fmtMoney(price(40)), () => { const s = S(); const c = price(40); if (s.money < c) { G.toast('Zu wenig Geld', 'bad'); return; } s.money -= c; for (const k of Object.keys(d)) d[k] = 0; active.setAllDirt(d); G.audio.ui('buy'); writeSave(); workshopPanel('wash'); }, 'small ghost')));
  }
  function wsTune(own, sp) {
    const s = S(); const out = h('div');
    const cap = upgradeCap(s); for (const [k, u] of Object.entries(UPGRADES)) { const lv = own.upg[k] || 0; const next = u.levels[lv + 1] && lv + 1 <= cap ? u.levels[lv + 1] : null; const locked = !next && u.levels[lv + 1]; out.append(h('div', { class: 'card', style: { marginBottom: '6px', padding: '8px' } }, h('div', { class: 'row' }, h('b', null, u.name), h('div', { class: 'sp' }), h('span', { class: 'dim' }, `Stufe ${lv}/${u.levels.length - 1}`)), lv ? h('div', { class: 'd' }, '✔ ' + u.levels[lv].n + ' – ' + u.levels[lv].d) : h('div', { class: 'd' }, 'Serie'), next ? h('div', { class: 'row', style: { marginTop: '6px' } }, h('span', { style: { fontSize: '12px' } }, next.n + ' – ' + next.d), h('div', { class: 'sp' }), btn(fmtMoney(price(next.cost)), () => { const c = price(next.cost); if (s.money < c) { G.toast('Zu wenig Geld', 'bad'); return; } s.money -= c; own.upg[k] = lv + 1; G.audio.ui('buy'); writeSave(); workshopPanel('tune'); }, 'small', s.money < price(next.cost))) : h('div', locked ? { class: 'dim', style: { fontSize: '12px' } } : { class: 'good', style: { fontSize: '12px' } }, locked ? `🔒 „${u.levels[lv + 1].n}“ – Garage-Stufe ${lv + 1} nötig (Tab Ausbau)` : 'Maximal ausgebaut'))); }
    // Prüfstand (Dyno): Leistungs- und Drehmomentkurve des aktuell getunten Motors
    { const sp2 = computeSpec(own); const bk = new Bike(sp2, { detail: false }); const cv = h('canvas', { width: 720, height: 300, style: { width: '100%', maxWidth: '380px', background: '#0a0e14', borderRadius: '6px' } }); const g = cv.getContext('2d'); const W2 = 720, H2 = 300, pad = 34; const pts = []; let pMax = 1, tMax = 1, pk = null;
      for (let rpm = sp2.idle + 500; rpm <= sp2.redline; rpm += 150) { const w = (rpm * Math.PI) / 30; const T = Math.max(0, bk.engineTorque(w, 1)); const P = (T * w) / 1000; pts.push([rpm, T, P]); if (P > pMax) { pMax = P; pk = rpm; } tMax = Math.max(tMax, T); }
      g.strokeStyle = 'rgba(255,255,255,.1)'; g.fillStyle = '#9aa6b6'; g.font = '16px system-ui'; for (let i = 0; i <= 4; i++) { const y = pad + ((H2 - pad * 2) * i) / 4; g.beginPath(); g.moveTo(pad, y); g.lineTo(W2 - pad, y); g.stroke(); } const r0 = pts[0][0], r1 = pts[pts.length - 1][0]; for (let i = 0; i <= 4; i++) { const rr = r0 + ((r1 - r0) * i) / 4; g.fillText(Math.round(rr / 100) / 10 + 'k', pad + ((W2 - pad * 2) * i) / 4 - 10, H2 - 8); }
      const line = (idx, max, col) => { g.strokeStyle = col; g.lineWidth = 3; g.beginPath(); pts.forEach((p, i) => { const x = pad + ((p[0] - r0) / (r1 - r0)) * (W2 - pad * 2), y = H2 - pad - (p[idx] / max) * (H2 - pad * 2); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); }; line(2, pMax * 1.05, '#ff6a00'); line(1, tMax * 1.05, '#4aa8ff'); g.fillStyle = '#ff6a00'; g.fillText(`${pMax.toFixed(1)} kW @ ${Math.round(pk / 100) / 10}k`, pad + 6, pad - 10); g.fillStyle = '#4aa8ff'; g.fillText(`${tMax.toFixed(1)} Nm`, W2 - pad - 90, pad - 10);
      const ecu = h('select', { onchange: (e) => { own.map = e.target.value; writeSave(); workshopPanel('tune'); } }, ...Object.entries(ECU_MAPS).map(([k, m]) => h('option', { value: k, selected: (own.map || 'standard') === k }, `${m.n} – ${m.d}`)));
      out.append(h('div', { class: 'card', style: { marginTop: '6px' } }, h('b', null, '📈 Prüfstand (Dyno)'), cv, h('div', { class: 'row', style: { marginTop: '6px' } }, h('span', { style: { fontSize: '13px' } }, 'Motormapping (ECU)'), ecu), h('div', { class: 'd' }, 'Orange = Leistung, Blau = Drehmoment. Tuning-Teile und Mapping verändern die Kurven sofort.'))); }
    const tires = h('select', { onchange: (e) => { own.tire = e.target.value; writeSave(); workshopPanel('tune'); } }, ...Object.entries(TIRES).map(([k, t]) => h('option', { value: k, selected: own.tire === k }, `${t.name} (${t.d})`)));
    out.append(h('div', { class: 'card', style: { marginTop: '6px' } }, h('b', null, 'Reifen'), h('div', { style: { margin: '6px 0' } }, tires), h('div', { class: 'kv' }, h('span', null, 'Kettenritzel (Getriebe)'), h('span', null, own.gear > 0 ? '+' + own.gear : own.gear)), h('input', { type: 'range', min: GEARING.min, max: GEARING.max, step: 1, value: own.gear, style: { width: '100%' }, onchange: (e) => { own.gear = +e.target.value; writeSave(); workshopPanel('tune'); } }), h('div', { class: 'd' }, GEARING.d)));
    const tune = (k, n, d) => h('div', null, h('div', { class: 'kv' }, h('span', null, n), h('span', null, own.tune[k] > 0 ? '+' + own.tune[k] : own.tune[k])), h('input', { type: 'range', min: -5, max: 5, step: 1, value: own.tune[k], style: { width: '100%' }, onchange: (e) => { own.tune[k] = +e.target.value; writeSave(); }, title: d }));
    out.append(h('div', { class: 'card', style: { marginTop: '6px' } }, h('b', null, 'Fahrwerk einstellen (Klicks)'), tune('pre', 'Federvorspannung', 'härter = weniger Einfedern'), tune('comp', 'Druckstufe', 'Dämpfung beim Einfedern'), tune('reb', 'Zugstufe', 'Dämpfung beim Ausfedern'), h('div', { class: 'd' }, 'Weich = mehr Grip in Whoops, hart = stabiler bei großen Sprüngen.')));
    return out;
  }
  function wsDesign(own) {
    const look = own.look; const kit = s_kit(); const upd = () => { active.setLivery(look); writeSave(); }; const colorRow = (label, obj, key, cb) => h('div', { class: 'row', style: { margin: '4px 0' } }, h('div', { style: { width: '130px', fontSize: '13px' } }, label), h('input', { type: 'color', value: toHex(obj[key]), oninput: (e) => { obj[key] = e.target.value; cb(); } }));
    const pat = h('select', { onchange: (e) => { look.pat = +e.target.value; upd(); } }, ...PATTERNS.map((p, i) => h('option', { value: i, selected: look.pat === i }, ['Einfarbig', 'Streifen', 'Chevron', 'Spritzer', 'Verlauf', 'Flammen', 'Camouflage', 'Geometrie', 'Karo', 'Welle'][i])));
    const num = h('input', { type: 'number', min: 1, max: 999, value: look.num, style: { width: '80px' }, onchange: (e) => { look.num = clamp(+e.target.value || 1, 1, 999); upd(); } });
    const kcb = () => { activeRider.setKit(S().kit); writeSave(); };
    return h('div', null, h('div', { class: 'card' }, h('b', null, 'Motorrad-Design'), colorRow('Hauptfarbe', look, 'c1', upd), colorRow('Zweitfarbe', look, 'c2', upd), colorRow('Akzentfarbe', look, 'c3', upd), colorRow('Felgen', look, 'rim', () => { upd(); }), colorRow('Sitzbank', look, 'seat', () => { active.mats.mSeat.color.set(look.seat); writeSave(); }), h('div', { class: 'row', style: { margin: '4px 0' } }, h('div', { style: { width: '130px', fontSize: '13px' } }, 'Muster'), pat), h('div', { class: 'row', style: { margin: '4px 0' } }, h('div', { style: { width: '130px', fontSize: '13px' } }, 'Startnummer'), num)),
      h('div', { class: 'card', style: { marginTop: '8px' } }, h('b', null, 'Fahrer-Ausrüstung'), colorRow('Trikot', kit, 'jersey', kcb), colorRow('Hose', kit, 'pants', kcb), colorRow('Helm', kit, 'helmet', kcb), colorRow('Handschuhe', kit, 'gloves', kcb), colorRow('Stiefel', kit, 'boots', kcb), colorRow('Akzent', kit, 'accent', kcb)),
      h('div', { class: 'row', style: { marginTop: '8px' } }, btn('Zufallsdesign', () => { const r = new RNG(Date.now()); look.c1 = `hsl(${r.int(360)},75%,50%)`; look.c2 = `hsl(${r.int(360)},60%,18%)`; look.c3 = '#ffffff'; look.pat = r.int(10); look.rim = r.pick(['#e0b020', '#c0c0c0', '#202020', '#e03030']); upd(); workshopPanel('design'); }, 'small ghost')), h('div', { class: 'd' }, 'Sponsoren-Aufkleber erscheinen automatisch.'));
  }
  const s_kit = () => S().kit; const toHex = (c) => { try { return '#' + new THREE.Color(c).getHexString(); } catch { return '#ffffff'; } };
  function wsUpgrade() {
    const s = S(); const cur = garageInfo(s), nx = nextGarage(s), chk = canUpgradeGarage(s); const out = h('div');
    out.append(h('div', { class: 'card sel' }, h('div', { class: 'row' }, h('b', { style: { fontSize: '17px' } }, `${cur.icon} ${cur.name}`), h('div', { class: 'sp' }), pill(`Stufe ${cur.lvl}/${MAX_GARAGE}`, 'o')), h('div', { class: 'd' }, cur.perk), h('div', { class: 'kv', style: { marginTop: '6px' } }, h('span', null, 'Stellplätze'), h('span', null, `${s.garage.length}/${cur.slots}`)), h('div', { class: 'kv' }, h('span', null, 'Teile-/Service-Rabatt'), h('span', null, Math.round(cur.disc * 100) + ' %')), h('div', { class: 'kv' }, h('span', null, 'Tuning bis Stufe'), h('span', null, upgradeCap(s)))));
    if (nx) out.append(h('div', { class: 'card', style: { marginTop: '8px' } }, h('b', null, `Nächste Stufe: ${nx.icon} ${nx.name}`), h('div', { class: 'd' }, nx.perk), h('div', { class: 'kv' }, h('span', null, 'Kosten'), h('span', { class: 'gold' }, fmtMoney(nx.cost))), h('div', { class: 'kv' }, h('span', null, 'Fahrer-Level'), h('span', { class: (s.level || 1) >= nx.req ? 'good' : 'bad' }, `${nx.req} (du: ${s.level})`)), btn(chk.ok ? `Ausbauen · ${fmtMoney(nx.cost)}` : '🔒 ' + chk.why, () => { const r = upgradeGarage(s); if (r.ok) { G.audio.ui('buy'); G.toast(`Garage ausgebaut: ${r.level.name}!`, 'gold', 5000); if (r.level.lvl === MAX_GARAGE) G.toast('⭐ ULTRA SPEEDWAY freigeschaltet – findest du auf der Karte der Freifahrt!', 'gold', 8000); writeSave(); G.modules.hq?.rebuild?.(); workshopPanel('upgrade'); } }, 'small', !chk.ok)));
    else out.append(h('div', { class: 'card', style: { marginTop: '8px' } }, h('b', { class: 'good' }, '⭐ ULTRA SPEEDWAY freigeschaltet'), h('div', { class: 'd' }, `Die riesige Rennstrecke (${((W.circuits[100]?.len || 0) / 1000).toFixed(1)} km Rundkurs) wartet in der Freifahrt-Welt – im Rennen-Menü, auf der Karte und per Schnellreise.`), btn('Zur ULTRA SPEEDWAY fahren', () => { const P = W.circuits[100]; if (P) { close(); setTimeout(() => G.startRide({ x: P.x[0] - 8, z: P.z[0] - 30, yaw: P.ang[0] }), 100); } }, 'small')));
    out.append(h('h4', { style: { margin: '12px 0 4px' } }, 'Alle Ausbaustufen'), ...GARAGE_LEVELS.map((l) => h('div', { class: 'card' + (l.lvl <= cur.lvl ? ' sel' : ''), style: { marginBottom: '4px', padding: '6px 8px', opacity: l.lvl <= cur.lvl ? 1 : 0.7 } }, h('div', { class: 'row' }, h('span', null, `${l.icon} ${l.name}`), h('div', { class: 'sp' }), h('span', { class: 'dim', style: { fontSize: '12px' } }, l.cost ? fmtMoney(l.cost) : 'Start')), h('div', { class: 'd' }, l.perk))));
    return out;
  }
  function wsGarage(own) {
    const s = S(); const out = h('div'); for (const g of s.garage) { out.append(h('div', { class: 'card' + (g.uid === s.active ? ' sel' : ''), style: { marginBottom: '6px', padding: '8px', cursor: 'pointer' }, onclick: () => { s.active = g.uid; writeSave(); spawnActive(); workshopPanel('garage'); } }, h('div', { class: 'row' }, h('b', null, g.name), h('div', { class: 'sp' }), g.uid === s.active ? pill('aktiv', 'g') : null), h('div', { class: 'd' }, BIKES[g.model].desc))); } out.append(btn('Zum Showroom (neue Bikes kaufen)', () => { view = 'hall'; applyView(); }, 'small')); return out;
  }
  // ------------------------------------------------------------ Waschen (Minispiel)
  function startWash() {
    if (!active) return; view = 'wash'; washState = { spray: false, t: 0, total: 0, drops: [] }; focus = null; orbit.dist = 3.2; orbit.pitch = 0.12; const cv = G.R.canvas;
    const d = activeBike(S()).dirt; const info = h('div', { class: 'card' }, h('div', { class: 'big-num', id: 'washpct' }, '–'), h('div', { class: 'dim' }, 'Maus gedrückt halten und über schmutzige Stellen ziehen. Rechtsklick/Ziehen daneben dreht die Kamera nicht – nutze Mausrad zum Zoomen.'), btn('Fertig', () => { endWash(); }, 'small'));
    floatPanel('Hochdruckreiniger', info, 'left', 360);
    const ray = new THREE.Raycaster(); const mouse = new THREE.Vector2();
    const spray = (e) => { const r = cv.getBoundingClientRect(); mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); washState.m = e; ray.setFromCamera(mouse, cam); washState.ray = ray; };
    const dn = (e) => { if (view !== 'wash') return; washState.spray = true; spray(e); }; const mv = (e) => { if (washState?.spray) spray(e); }; const upp = () => { if (washState) washState.spray = false; };
    cv.addEventListener('pointerdown', dn); addEventListener('pointermove', mv); addEventListener('pointerup', upp); washState.off = () => { cv.removeEventListener('pointerdown', dn); removeEventListener('pointermove', mv); removeEventListener('pointerup', upp); };
    // Wasser-Partikel
    const g = new THREE.BufferGeometry(); const N = 300; const pos = new Float32Array(N * 3); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.05, color: 0xbfe4ff, transparent: true, opacity: 0.8 })); scene.add(pts); washState.pts = pts; washState.pos = pos; washState.vel = new Float32Array(N * 3); washState.life = new Float32Array(N); washState.nxt = 0;
  }
  function washTick(dt) {
    const w = washState; const own = activeBike(S()); const d = own.dirt;
    if (w.spray && w.ray) { const hits = w.ray.intersectObject(active.root, true).filter((h) => h.object.material && h.object.material.userData.dirtUni); if (hits.length) { const hit = hits[0]; const uni = hit.object.material.userData.dirtUni; if (uni.value > 0) { uni.value = Math.max(0, uni.value - dt * 0.45); for (const k of Object.keys(active.dirt)) if (active.dirt[k] === uni) d[k] = uni.value; } for (let i = 0; i < 6; i++) { const k = w.nxt = (w.nxt + 1) % 300; w.pos[k * 3] = hit.point.x; w.pos[k * 3 + 1] = hit.point.y; w.pos[k * 3 + 2] = hit.point.z; w.vel[k * 3] = (Math.random() - 0.5) * 2; w.vel[k * 3 + 1] = Math.random() * 2; w.vel[k * 3 + 2] = (Math.random() - 0.5) * 2; w.life[k] = 0.5; } } }
    for (let k = 0; k < 300; k++) { if (w.life[k] > 0) { w.life[k] -= dt; w.vel[k * 3 + 1] -= 9 * dt; w.pos[k * 3] += w.vel[k * 3] * dt; w.pos[k * 3 + 1] += w.vel[k * 3 + 1] * dt; w.pos[k * 3 + 2] += w.vel[k * 3 + 2] * dt; } else w.pos[k * 3 + 1] = -50; } w.pts.geometry.attributes.position.needsUpdate = true;
    const el = document.getElementById('washpct'); const avg = Object.values(d).reduce((a, b) => a + b, 0) / 6; if (el) el.textContent = `Sauberkeit ${Math.round((1 - avg) * 100)} %`;
  }
  function endWash() { if (washState) { washState.off?.(); scene.remove(washState.pts); washState = null; } view = 'work'; writeSave(); G.toast('Motorrad gewaschen', 'good'); workshopPanel('wash'); }
  // ------------------------------------------------------------ Shops (Teile / Ausrüster)
  function openShop(kind) {
    const s = S(); const el = (kind === 'gear') ? shopGear() : shopParts(); const p = G.ui.panel(kind === 'gear' ? 'Fahrer-Ausstatter' : 'Teile-Shop', el, { cls: 'wide', onBack: () => { G.ui.close(); G.input.enabled = true; } }); G.input.enabled = false; G.ui.open(p, { hideHud: false }); G.ui.layer.style.pointerEvents = 'auto';
  }
  function shopParts() {
    const s = S(); const own = activeBike(s); const rerender = () => { G.ui.close(); openShop('parts'); }; const out = h('div', { class: 'grid g2' });
    const left = h('div', null, h('h4', null, 'Verschleißteile'), ...COMPONENTS.map((c) => { const cost = serviceCost(c.id, own); return h('div', { class: 'card', style: { marginBottom: '6px', padding: '8px' } }, h('div', { class: 'row' }, h('span', null, c.icon + ' ' + c.name), h('div', { class: 'sp' }), h('span', { class: own.wear[c.id] > 0.5 ? 'bad' : '' }, Math.round((1 - own.wear[c.id]) * 100) + ' %'), btn(fmtMoney(cost), () => { if (s.money < cost) { G.toast('Zu wenig Geld', 'bad'); return; } s.money -= cost; own.wear[c.id] = 0; G.audio.ui('buy'); writeSave(); rerender(); }, 'small', own.wear[c.id] < 0.03))); }));
    const right = h('div', null, h('h4', null, 'Tuning-Teile'), ...Object.entries(UPGRADES).map(([k, u]) => { const lv = own.upg[k] || 0; const nx = u.levels[lv + 1]; return h('div', { class: 'card', style: { marginBottom: '6px', padding: '8px' } }, h('b', null, u.name + ' (' + lv + '/' + (u.levels.length - 1) + ')'), nx ? h('div', { class: 'row' }, h('span', { style: { fontSize: '12px' } }, nx.n + ' – ' + nx.d), h('div', { class: 'sp' }), btn(fmtMoney(price(nx.cost)), () => { const c = price(nx.cost); if (s.money < c) { G.toast('Zu wenig Geld', 'bad'); return; } s.money -= c; own.upg[k] = lv + 1; G.audio.ui('buy'); writeSave(); rerender(); }, 'small', s.money < price(nx.cost))) : h('div', { class: 'good' }, 'Maximal')); }), h('div', { class: 'dim' }, 'Einbau im Shop inklusive. Für Design & Einstellungen die Garage besuchen.'));
    out.append(left, right); return out;
  }
  const GEAR = [
    ['Orange Racing', { jersey: '#ff6a00', pants: '#141414', helmet: '#f4f4f4', accent: '#ff6a00' }, 0], ['Weiß/Blau', { jersey: '#f2f2f2', pants: '#1c4fd8', helmet: '#1c4fd8', accent: '#ffd400' }, 150], ['Schwarz Stealth', { jersey: '#1a1a1a', pants: '#0a0a0a', helmet: '#1a1a1a', accent: '#ff2a2a' }, 220], ['Neon Grün', { jersey: '#7dff00', pants: '#111', helmet: '#111', accent: '#7dff00' }, 260], ['Rot Factory', { jersey: '#d6001c', pants: '#111', helmet: '#f4f4f4', accent: '#fff' }, 300],
    ['Gold Edition', { jersey: '#e0b020', pants: '#111', helmet: '#e0b020', accent: '#fff' }, 900], ['Camouflage', { jersey: '#4b5d3a', pants: '#2c3626', helmet: '#4b5d3a', accent: '#c8b560' }, 420], ['Violett Wave', { jersey: '#8e44ad', pants: '#111', helmet: '#f2f2f2', accent: '#00e5ff' }, 380], ['Ice Blue', { jersey: '#7fd6ff', pants: '#12344a', helmet: '#f2f2f2', accent: '#fff' }, 340], ['Retro 80s', { jersey: '#ffcf00', pants: '#e0301e', helmet: '#f2f2f2', accent: '#1c4fd8' }, 480],
  ];
  function shopGear() {
    const s = S(); const rerender = () => { G.ui.close(); openShop('gear'); }; const grid = h('div', { class: 'grid gauto' });
    GEAR.forEach(([n, k, c], i) => { const id = 'kit' + i; const own = s.owned.gear.includes(id); const cur = s.kit.jersey === k.jersey && s.kit.helmet === k.helmet; grid.append(h('div', { class: 'card' + (cur ? ' sel' : '') }, h('div', { class: 'row' }, h('div', { style: { width: '44px', height: '28px', borderRadius: '5px', background: `linear-gradient(90deg,${k.jersey} 40%,${k.pants} 40% 70%,${k.helmet} 70%)`, border: '1px solid #fff4' } }), h('b', null, n)), h('div', { class: 'd' }, own ? 'im Besitz' : fmtMoney(price(c))), btn(cur ? 'Aktiv' : own ? 'Anziehen' : 'Kaufen', () => { if (!own) { const p = price(c); if (s.money < p) { G.toast('Zu wenig Geld', 'bad'); return; } s.money -= p; s.owned.gear.push(id); G.audio.ui('buy'); } Object.assign(s.kit, k); writeSave(); rerender(); }, 'small', cur))); });
    return h('div', null, h('div', { class: 'dim', style: { marginBottom: '8px' } }, 'Eigene Farben stellst du in der Werkstatt unter „Design“ ein.'), grid);
  }
  G.modules.garage = { open(v = 'hall', tab) { enterGarage(v === 'showroom' ? 'hall' : v === 'hall' ? 'hall' : 'work'); if (tab) setTimeout(() => workshopPanel(tab), 80); }, openWorkshop() { enterGarage('work'); }, openShop, openWash() { enterGarage('work'); setTimeout(() => { workshopPanel('wash'); startWash(); }, 50); } };
  G.hqPos = null;
}
