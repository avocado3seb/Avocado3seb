// Prozedurale Modelle: Waffen (mit Skins), Charaktere (mit Animationen/Emotes), Ego-Waffenmodell
import * as THREE from 'three';
import { skinTexture, glowSprite } from './textures.js';
import { SKIN_BY_ID, CHAR_BY_ID, EMOTES, parseSkin } from '../data/cosmetics.js';
import { WEAPONS } from '../shared/weapons.js';

const col = (c) => new THREE.Color(c);
// ---------------------------------------------------------------- Skin-Materialien
const matCache = new Map(); const animated = [];
export function weaponMats(styleId, energyColor = 0) {
  const st = SKIN_BY_ID[styleId] || SKIN_BY_ID.standard; const key = st.id + ':' + energyColor;
  if (matCache.has(key)) return matCache.get(key);
  const tex = skinTexture(st);
  const body = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex, metalness: st.metal, roughness: st.rough, envMapIntensity: 1.2, emissive: st.emi ? col(st.emi) : 0x000000, emissiveMap: st.emi ? tex : null, emissiveIntensity: st.glow * 0.8 });
  const dark = new THREE.MeshStandardMaterial({ color: col(st.c1).multiplyScalar(0.35).lerp(col(0x16181c), 0.5), metalness: 0.85, roughness: 0.4, envMapIntensity: 1.1 });
  const ac = energyColor || st.emi || 0xd97757; const accent = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: col(ac), emissiveIntensity: energyColor ? 2.4 : 1.2 + st.glow, roughness: 0.3 });
  const o = { body, dark, accent, st }; matCache.set(key, o);
  if (st.anim !== 'none' || st.glow) animated.push(o);
  return o;
}
export function updateSkins(t) {
  for (const o of animated) {
    const st = o.st;
    if (st.anim === 'scroll') { o.body.map.offset.x = (t * 0.03) % 1; o.body.map.offset.y = (t * 0.015) % 1; }
    else if (st.anim === 'pulse') { o.body.emissiveIntensity = st.glow * (0.55 + 0.45 * Math.sin(t * 3)); }
    else if (st.anim === 'hue') { const c = new THREE.Color().setHSL((t * 0.15) % 1, 0.8, 0.6); o.body.emissive.copy(c); o.body.emissiveIntensity = 0.6; o.accent.emissive.copy(c); }
  }
}

// ---------------------------------------------------------------- Waffenmodell
export function buildWeapon(wid, styleId = 'standard') {
  const w = WEAPONS[wid], m = w.m, g = new THREE.Group(); g.name = wid;
  const mats = weaponMats(styleId, w.energy ? w.tracer : 0);
  const box = (x, y, z, sx, sy, sz, mat, parent = g) => { const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat); mesh.position.set(x, y, z); mesh.castShadow = false; parent.add(mesh); return mesh; };
  const cyl = (x, y, z, r, len, mat, parent = g, rx = true) => { const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 12), mat); mesh.position.set(x, y, z); if (rx) mesh.rotation.x = Math.PI / 2; parent.add(mesh); return mesh; };
  const parts = { mag: null, pump: null, muzzle: new THREE.Object3D() };
  if (m.blade) { // Nahkampf
    box(0, 0, 0.05, 0.035, 0.035, 0.16, mats.dark); box(0, 0, -0.03, 0.06, 0.012, 0.025, mats.dark);
    const blade = box(0, 0, -0.03 - m.len / 2, 0.012, m.energy ? 0.045 : 0.035, m.len, m.energy ? mats.accent : mats.body);
    if (m.energy) box(0, 0, -0.03 - m.len / 2, 0.02, 0.06, m.len * 0.95, new THREE.MeshBasicMaterial({ color: w.tracer, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
    parts.muzzle.position.set(0, 0, -0.03 - m.len); g.add(parts.muzzle); g.userData = { parts, w }; return g;
  }
  const L = m.len, rl = L * 0.52;
  if (m.pistol) {
    const slide = box(0, 0.045, -0.02, 0.034, 0.045, rl, mats.body); box(0, -0.0, 0.02, 0.03, 0.04, rl * 0.6, mats.dark);
    const grip = box(0, -0.06, 0.07, 0.032, 0.13, 0.05, mats.dark); grip.rotation.x = 0.18;
    if (m.revolver) { cyl(0, 0.03, -0.02, 0.04, 0.07, mats.dark, g, true); }
    box(0, 0.08, 0.1, 0.012, 0.012, 0.012, mats.dark); box(0, 0.08, -0.12, 0.01, 0.014, 0.01, mats.dark);
    cyl(0, 0.045, -rl / 2 - 0.04, 0.012, m.barrel + 0.06, mats.dark);
    if (m.mag) { parts.mag = box(0, -0.1, 0.075, 0.026, m.mag + 0.04, 0.04, mats.dark); }
    parts.muzzle.position.set(0, 0.045, -rl / 2 - 0.1 - m.barrel * 0.4);
  } else {
    box(0, 0, -L * 0.1, 0.055, m.h, rl, mats.body);
    box(0, m.h * 0.35, -L * 0.1 - 0.02, 0.04, m.h * 0.35, rl * 0.7, mats.dark);
    const frontZ = -L * 0.1 - rl / 2;
    box(0, -0.005, frontZ - 0.12, 0.05, m.h * 0.8, 0.26, mats.dark); // Handschutz
    cyl(0, 0.01, frontZ - m.barrel / 2 - 0.02, m.heavy ? 0.022 : 0.016, m.barrel + 0.12, mats.dark);
    if (m.energy) { cyl(0, 0.01, frontZ - 0.15, 0.03, 0.26, mats.accent); for (let i = 0; i < 3; i++) cyl(0, 0.01, frontZ - 0.05 - i * 0.08, 0.036, 0.015, mats.body); }
    if (m.stock > 0) { const st = box(0, -0.01, L * 0.1 + rl / 2 + m.stock / 2 - 0.02, 0.05, m.h * 1.1, m.stock, mats.dark); st.rotation.x = -0.05; box(0, -0.01, L * 0.1 + rl / 2 + m.stock, 0.055, m.h * 1.25, 0.025, mats.body); }
    const grip = box(0, -m.h / 2 - 0.045, L * 0.1 + 0.04, 0.034, 0.11, 0.045, mats.dark); grip.rotation.x = 0.28;
    if (m.mag) { const mg = box(0, -m.h / 2 - 0.06 - (m.box ? 0.03 : 0), -L * 0.1 + 0.02, m.box ? 0.08 : 0.034, m.mag + (m.box ? 0.04 : 0.02), m.box ? 0.12 : 0.05, mats.dark); mg.rotation.x = m.box ? 0 : 0.08; parts.mag = mg; }
    if (m.pump) parts.pump = box(0, -0.012, frontZ - 0.1, 0.05, 0.05, 0.16, mats.body);
    const sy = m.h / 2 + 0.012;
    if (m.sight === 'dot') { box(0, sy + 0.012, -L * 0.1, 0.035, 0.03, 0.06, mats.dark); box(0, sy + 0.022, -L * 0.1 - 0.02, 0.026, 0.02, 0.005, new THREE.MeshBasicMaterial({ color: 0xff3a2a })); }
    else if (m.sight === 'iron') { box(0, sy + 0.01, L * 0.1 + 0.1, 0.02, 0.025, 0.01, mats.dark); box(0, sy + 0.012, frontZ - 0.05, 0.008, 0.025, 0.008, mats.dark); }
    else if (m.sight === 'scope') { cyl(0, sy + 0.035, -L * 0.1, 0.022, 0.2, mats.dark); box(0, sy + 0.01, -L * 0.1, 0.014, 0.02, 0.08, mats.dark); }
    else if (m.sight === 'bigscope') { cyl(0, sy + 0.04, -L * 0.1, 0.03, 0.34, mats.dark); cyl(0, sy + 0.04, -L * 0.1 - 0.17, 0.034, 0.02, mats.dark); box(0, sy + 0.012, -L * 0.1 - 0.06, 0.014, 0.025, 0.04, mats.dark); box(0, sy + 0.012, -L * 0.1 + 0.07, 0.014, 0.025, 0.04, mats.dark); }
    parts.muzzle.position.set(0, 0.01, frontZ - m.barrel - 0.1);
  }
  g.add(parts.muzzle);
  // Zubehör-Streifen
  g.userData = { parts, w, sightY: (m.pistol ? 0.075 : m.h / 2 + (m.sight === 'bigscope' ? 0.075 : m.sight === 'scope' ? 0.06 : 0.035)) };
  g.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  return g;
}

// ---------------------------------------------------------------- Charaktere
const nameCache = new Map();
export function nameSprite(text, color = '#f4efe6') {
  const key = text + color; if (nameCache.has(key)) return nameCache.get(key).clone();
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 48; const g = cv.getContext('2d'); g.font = '700 26px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,.65)'; g.strokeText(text, 128, 26); g.fillStyle = color; g.fillText(text, 128, 26);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false })); s.scale.set(1.3, 0.24, 1); s.renderOrder = 20;
  nameCache.set(key, s); return s.clone();
}

export function buildCharacter(def, o = {}) {
  const teamC = o.teamColor, acc = teamC ?? def.acc; const k = def.build === 'bulky' ? 1.14 : def.build === 'slim' ? 0.9 : 1; const robot = def.build === 'robot' || def.head === 'robot';
  const suit = new THREE.MeshStandardMaterial({ color: col(def.suit), roughness: robot ? 0.35 : 0.75, metalness: robot ? 0.8 : 0.1, envMapIntensity: 0.9 });
  const armor = new THREE.MeshStandardMaterial({ color: col(def.armor), roughness: 0.5, metalness: 0.35 });
  const skin = new THREE.MeshStandardMaterial({ color: col(def.skin), roughness: 0.7, metalness: robot ? 0.7 : 0 });
  const glow = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: col(acc), emissiveIntensity: 1.8 + def.glow, roughness: 0.3 });
  const root = new THREE.Group(); const rig = { root, acc: glow, mats: { suit, armor, skin, glow } };
  const add = (p, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = false; p.add(m); return m; };
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  rig.hips = new THREE.Group(); rig.hips.position.y = 0.92; root.add(rig.hips);
  add(rig.hips, B(0.4 * k, 0.22, 0.24), suit, 0, 0, 0);
  rig.torso = new THREE.Group(); rig.torso.position.y = 0.11; rig.hips.add(rig.torso);
  add(rig.torso, B(0.5 * k, 0.55, 0.28), suit, 0, 0.28, 0); add(rig.torso, B(0.46 * k, 0.34, 0.31), armor, 0, 0.36, 0.01); add(rig.torso, B(0.12, 0.05, 0.325), glow, 0, 0.5, 0.01);
  add(rig.torso, B(0.34 * k, 0.1, 0.12), armor, 0, 0.05, 0.1);
  rig.aim = new THREE.Group(); rig.aim.position.y = 0.5; rig.torso.add(rig.aim); // Schulter-/Kopf-Pivot (Neigung)
  rig.head = new THREE.Group(); rig.head.position.y = 0.18; rig.aim.add(rig.head);
  add(rig.head, new THREE.SphereGeometry(0.115, 14, 12), skin, 0, 0.07, 0); add(rig.torso, B(0.12, 0.1, 0.1), skin, 0, 0.58, 0);
  const h = def.head, hc = 0.07;
  const eye = (x) => add(rig.head, B(0.03, 0.02, 0.01), new THREE.MeshBasicMaterial({ color: 0x111111 }), x, hc + 0.02, 0.105);
  if (h === 'helmet') { const s = add(rig.head, new THREE.SphereGeometry(0.14, 16, 12, 0, 6.3, 0, 1.75), armor, 0, hc + 0.02, 0); s.scale.set(1, 1, 1.05); add(rig.head, B(0.2, 0.05, 0.03), glow, 0, hc + 0.0, 0.125); }
  else if (h === 'cap') { add(rig.head, new THREE.SphereGeometry(0.125, 14, 10, 0, 6.3, 0, 1.4), armor, 0, hc + 0.04, 0); add(rig.head, B(0.2, 0.015, 0.13), armor, 0, hc + 0.05, 0.12); eye(-0.04); eye(0.04); }
  else if (h === 'hood') { const s = add(rig.head, new THREE.SphereGeometry(0.145, 14, 12), suit, 0, hc + 0.015, -0.01); s.scale.set(1, 1.05, 1.05); add(rig.head, B(0.15, 0.06, 0.03), new THREE.MeshBasicMaterial({ color: 0x0a0a0a }), 0, hc + 0.02, 0.125); add(rig.head, B(0.11, 0.015, 0.02), glow, 0, hc + 0.02, 0.14); }
  else if (h === 'visor') { add(rig.head, new THREE.SphereGeometry(0.135, 14, 12, 0, 6.3, 0, 1.9), armor, 0, hc + 0.02, 0); add(rig.head, B(0.24, 0.07, 0.06), glow, 0, hc + 0.02, 0.1); }
  else if (h === 'robot') { add(rig.head, B(0.25, 0.22, 0.22), suit, 0, hc + 0.02, 0); add(rig.head, B(0.2, 0.04, 0.02), glow, 0, hc + 0.04, 0.115); add(rig.head, new THREE.CylinderGeometry(0.008, 0.008, 0.12), armor, 0.08, hc + 0.18, 0); add(rig.head, new THREE.SphereGeometry(0.02), glow, 0.08, hc + 0.24, 0); }
  else if (h === 'mask') { add(rig.head, new THREE.SphereGeometry(0.13, 14, 10, 0, 6.3, 0, 1.5), armor, 0, hc + 0.04, 0); add(rig.head, B(0.19, 0.12, 0.05), armor, 0, hc - 0.01, 0.1); add(rig.head, B(0.15, 0.015, 0.02), glow, 0, hc + 0.03, 0.128); }
  else if (h === 'horns') { add(rig.head, new THREE.SphereGeometry(0.135, 14, 10, 0, 6.3, 0, 1.7), armor, 0, hc + 0.02, 0); for (const s of [-1, 1]) { const c = add(rig.head, new THREE.ConeGeometry(0.035, 0.22, 6), glow, s * 0.11, hc + 0.18, 0); c.rotation.z = -s * 0.4; } add(rig.head, B(0.2, 0.04, 0.03), glow, 0, hc, 0.125); }
  else if (h === 'crest') { add(rig.head, B(0.04, 0.12, 0.26), glow, 0, hc + 0.16, -0.02); eye(-0.04); eye(0.04); }
  else if (h === 'hat') { add(rig.head, new THREE.CylinderGeometry(0.2, 0.2, 0.012, 16), armor, 0, hc + 0.07, 0); add(rig.head, new THREE.CylinderGeometry(0.1, 0.12, 0.12, 12), armor, 0, hc + 0.14, 0); add(rig.head, B(0.18, 0.02, 0.02), glow, 0, hc + 0.1, 0.12); eye(-0.04); eye(0.04); }
  else if (h === 'bubble') { add(rig.head, new THREE.SphereGeometry(0.17, 16, 12), new THREE.MeshStandardMaterial({ color: 0x9ad8ff, transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0.3 }), 0, hc + 0.03, 0); add(rig.torso, B(0.3, 0.2, 0.12), armor, 0, 0.3, -0.2); eye(-0.04); eye(0.04); }
  else { eye(-0.04); eye(0.04); }
  // Arme (an Aim-Pivot)
  const arm = (s) => {
    const sh = new THREE.Group(); sh.position.set(s * 0.3 * k, 0.0, 0); rig.aim.add(sh);
    add(sh, B(0.14, 0.12, 0.14), armor, 0, 0.02, 0); add(sh, B(0.11, 0.3, 0.11), suit, 0, -0.16, 0);
    const el = new THREE.Group(); el.position.y = -0.31; sh.add(el); add(el, B(0.1, 0.28, 0.1), suit, 0, -0.14, 0); add(el, B(0.11, 0.1, 0.12), glow, 0, -0.03, 0); add(el, B(0.09, 0.09, 0.1), skin, 0, -0.3, 0);
    return { sh, el };
  };
  rig.armR = arm(1); rig.armL = arm(-1);
  const leg = (s) => {
    const hp = new THREE.Group(); hp.position.set(s * 0.13 * k, -0.08, 0); rig.hips.add(hp);
    add(hp, B(0.17, 0.46, 0.18), suit, 0, -0.22, 0); add(hp, B(0.18, 0.12, 0.19), armor, 0, -0.38, 0.01);
    const kn = new THREE.Group(); kn.position.y = -0.45; hp.add(kn); add(kn, B(0.15, 0.44, 0.16), suit, 0, -0.2, 0); add(kn, B(0.17, 0.12, 0.2), armor, 0, -0.38, 0.03); add(kn, B(0.17, 0.08, 0.3), glow, 0, -0.43, 0.03);
    return { hp, kn };
  };
  rig.legR = leg(1); rig.legL = leg(-1);
  rig.hand = new THREE.Group(); rig.hand.position.set(0.17 * k, -0.18, -0.34); rig.aim.add(rig.hand); // Waffenhalter
  rig.phase = 0; rig.pose = { crouch: 0, lean: 0, slide: 0, lay: 0 };
  if (o.bigHead) rig.head.scale.setScalar(1.7);
  root.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  return rig;
}
export function setRigAccent(rig, hex) { rig.acc.emissive.set(hex); }

// ---------------------------------------------------------------- Animation
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (v, to, k, dt) => v + (to - v) * Math.min(1, k * dt);
/** st: {speed, crouch, slide, air, pitch, grip:'rifle'|'pistol'|'melee', swing, emote, dead, t} */
export function animateChar(rig, st, dt) {
  const P = rig.pose; P.crouch = ease(P.crouch, st.crouch ? 1 : 0, 12, dt); P.slide = ease(P.slide, st.slide ? 1 : 0, 10, dt); P.lean = ease(P.lean, Math.min(1, st.speed / 8) * (st.slide ? 0 : 1), 8, dt);
  rig.phase += st.speed * dt * (st.crouch ? 1.5 : 1.15); const ph = rig.phase, amp = Math.min(1, st.speed / 7) * (1 - P.slide);
  const sw = Math.sin(ph) * amp * 0.95;
  const air = st.air ? 1 : 0; P.air = ease(P.air || 0, air, 10, dt);
  rig.hips.position.y = 0.92 - P.crouch * 0.34 - P.slide * 0.3 + Math.abs(Math.cos(ph)) * 0.035 * amp - P.air * 0.03;
  rig.hips.rotation.x = P.slide * -0.9 + P.lean * 0.12 + P.crouch * 0.05; rig.root.rotation.x = 0;
  rig.torso.rotation.x = P.lean * 0.1 - P.slide * 0.1;
  const t0 = P.crouch * 1.0;
  for (const [L, s] of [[rig.legR, 1], [rig.legL, -1]]) {
    const a = sw * s;
    L.hp.rotation.x = -a * 0.9 - t0 * 0.95 - P.slide * 1.2 - P.air * 0.5 * s; L.kn.rotation.x = Math.max(0, a * 1.3) * (1 - P.crouch) + t0 * 1.55 + P.slide * (s > 0 ? 1.2 : 0.2) + P.air * 0.9;
    L.hp.rotation.z = s * 0.02 + t0 * s * 0.1;
  }
  // Arme & Kopf: Pose je nach Waffenart
  const pitch = st.pitch || 0; rig.aim.rotation.x = -pitch * 0.85; rig.head.rotation.x = -pitch * 0.15;
  const ads = st.ads ? 1 : 0; P.ads = ease(P.ads || 0, ads, 14, dt);
  if (st.grip === 'rifle') {
    rig.armR.sh.rotation.set(-1.2 - P.ads * 0.1, 0, 0.12); rig.armR.el.rotation.set(-0.5, 0, 0);
    rig.armL.sh.rotation.set(-1.35, 0, -0.55 - P.ads * 0.05); rig.armL.el.rotation.set(-0.35, 0.3, 0);
    rig.hand.position.set(0.14, -0.2, -0.3); rig.hand.rotation.set(0, 0, 0);
  } else if (st.grip === 'pistol') {
    rig.armR.sh.rotation.set(-1.35, 0, 0.05); rig.armR.el.rotation.set(-0.15, 0, 0); rig.armL.sh.rotation.set(-1.3, 0, -0.35); rig.armL.el.rotation.set(-0.2, 0, 0);
    rig.hand.position.set(0.1, -0.28, -0.45);
  } else { // Nahkampf
    const swing = st.swing || 0; rig.armR.sh.rotation.set(-0.5 - swing * 1.3, 0, 0.25); rig.armR.el.rotation.set(-1.0 + swing * 0.5, 0, 0);
    rig.armL.sh.rotation.set(sw * 0.7, 0, -0.1); rig.armL.el.rotation.set(-0.3, 0, 0); rig.hand.position.set(0.22, -0.34, -0.26); rig.hand.rotation.set(-1.0 + swing * 1.2, 0, 0);
  }
  if (st.grip !== 'melee') rig.hand.rotation.set(0, 0, 0);
  if (amp > 0.1 && st.grip === 'melee') { rig.armR.sh.rotation.x += -sw * 0.4; }
  // Emotes (überschreiben)
  if (st.emote) EMOTE_FN[EMOTES[st.emote - 1]?.id]?.(rig, st.t, dt);
  // Tod: nach hinten kippen
  if (st.dead !== undefined) { P.lay = ease(P.lay, st.dead ? 1 : 0, 6, dt); rig.root.rotation.x = -P.lay * 1.5; rig.root.position.y = -P.lay * 0.1; } else { P.lay = 0; rig.root.rotation.x = 0; rig.root.position.y = 0; }
}
const EMOTE_FN = {
  wave(r, t) { r.armR.sh.rotation.set(0, 0, -2.6 + Math.sin(t * 9) * 0.25); r.armR.el.rotation.set(0, 0, -0.3 + Math.sin(t * 9) * 0.3); },
  salute(r) { r.armR.sh.rotation.set(-0.3, 0, -1.3); r.armR.el.rotation.set(0, 0, -2.0); r.armL.sh.rotation.set(0, 0, 0.1); r.armL.el.rotation.set(0, 0, 0); },
  clap(r, t) { const c = Math.abs(Math.sin(t * 8)); r.armR.sh.rotation.set(-1.4, 0, 0.5 - c * 0.5); r.armL.sh.rotation.set(-1.4, 0, -0.5 + c * 0.5); r.armR.el.rotation.set(-0.7, 0, 0); r.armL.el.rotation.set(-0.7, 0, 0); },
  shrug(r, t) { const s = Math.sin(Math.min(1, (t % 3) * 2) * 3.1); r.armR.sh.rotation.set(-0.4, 0, 0.7 + s * 0.3); r.armL.sh.rotation.set(-0.4, 0, -0.7 - s * 0.3); r.armR.el.rotation.set(-1.2, 0, 0); r.armL.el.rotation.set(-1.2, 0, 0); r.aim.position.y = 0.5 + s * 0.04; },
  flex(r, t) { const p = 0.5 + Math.sin(t * 5) * 0.1; r.armR.sh.rotation.set(0, 0, -1.6); r.armL.sh.rotation.set(0, 0, 1.6); r.armR.el.rotation.set(0, 0, -1.9 - p * 0.3); r.armL.el.rotation.set(0, 0, 1.9 + p * 0.3); r.hips.position.y -= 0.02; },
  point(r) { r.armR.sh.rotation.set(-1.55, 0, -0.1); r.armR.el.rotation.set(0, 0, 0); r.armL.sh.rotation.set(0, 0, 0.1); r.armL.el.rotation.set(-0.2, 0, 0); },
  think(r) { r.armR.sh.rotation.set(-1.0, 0, -0.1); r.armR.el.rotation.set(-2.1, 0, 0); r.armL.sh.rotation.set(-0.9, 0, 0.7); r.armL.el.rotation.set(-1.4, 0, 0); r.head.rotation.x = 0.2; },
  cheer(r, t) { const u = Math.abs(Math.sin(t * 7)); r.armR.sh.rotation.set(0, 0, -2.6 - u * 0.3); r.armL.sh.rotation.set(0, 0, 2.6 + u * 0.3); r.armR.el.rotation.set(0, 0, 0); r.armL.el.rotation.set(0, 0, 0); r.hips.position.y += u * 0.15; },
  dance(r, t) { const s = Math.sin(t * 8); r.hips.rotation.z = s * 0.2; r.hips.position.y += Math.abs(s) * 0.08; r.armR.sh.rotation.set(-0.3, 0, -2.0 + s * 0.6); r.armL.sh.rotation.set(-0.3, 0, 2.0 + s * 0.6); r.armR.el.rotation.set(0, 0, -0.8); r.armL.el.rotation.set(0, 0, 0.8); r.legR.hp.rotation.x = s * 0.5; r.legL.hp.rotation.x = -s * 0.5; r.torso.rotation.z = -s * 0.15; },
  spin(r, t) { r.root.rotation.y = t * 7; r.armR.sh.rotation.set(0, 0, -1.5); r.armL.sh.rotation.set(0, 0, 1.5); r.armR.el.rotation.set(0, 0, -0.1); r.armL.el.rotation.set(0, 0, 0.1); },
  robot(r, t) { const s = Math.floor(t * 4) % 4; const a = [0, 1, 0, -1][s]; r.armR.sh.rotation.set(-0.2, 0, -1.4 + a * 0.6); r.armL.sh.rotation.set(-0.2, 0, 1.4 - a * 0.6); r.armR.el.rotation.set(0, 0, -1.57); r.armL.el.rotation.set(0, 0, 1.57); r.torso.rotation.y = a * 0.4; r.head.rotation.y = -a * 0.5; },
  floss(r, t) { const s = Math.sin(t * 9); r.hips.rotation.z = s * 0.28; r.armR.sh.rotation.set(0.3, 0, -0.5 - s * 0.5); r.armL.sh.rotation.set(0.3, 0, 0.5 - s * 0.5); r.armR.el.rotation.set(0, 0, 0); r.armL.el.rotation.set(0, 0, 0); r.legR.kn.rotation.x = 0.5; r.legL.kn.rotation.x = 0.5; r.hips.position.y -= 0.08; r.torso.rotation.z = s * 0.2; },
};
export const gripOf = (w) => (w.slot === 'melee' ? 'melee' : w.m.pistol ? 'pistol' : 'rifle');

// ---------------------------------------------------------------- Ego-Waffe (Viewmodel)
export class ViewModel {
  constructor(gfx) {
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(58, 1, 0.01, 10); this.scene.add(this.camera);
    this.scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x403830, 1.5)); const d = new THREE.DirectionalLight(0xfff0dd, 2.2); d.position.set(1, 2, 1); this.scene.add(d);
    this.rig = new THREE.Group(); this.camera.add(this.rig); this.slots = []; this.cur = -1; this.t = 0; this.sway = new THREE.Vector2(); this.kickT = 0; this.kickV = 0; this.reloadK = 0; this.equipK = 1; this.swingT = 0; this.flashT = 0; this.pumpT = 0;
    this.arm = new THREE.Group(); this.rig.add(this.arm); this.armMat = null; this.visible = true;
    const fm = new THREE.SpriteMaterial({ map: glowSprite(), color: 0xffd9a0, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false }); this.flash = new THREE.Sprite(fm); this.flash.scale.setScalar(0.3); this.flash.visible = false; this.flash.renderOrder = 30; this.rig.add(this.flash);
    this.light = new THREE.PointLight(0xffc080, 0, 3, 2); this.rig.add(this.light);
    this.pos = new THREE.Vector3(); this.lastYaw = 0; this.lastPitch = 0;
  }
  setCharacter(def) {
    this.arm.clear(); const suit = new THREE.MeshStandardMaterial({ color: col(def.suit), roughness: 0.7 }), glove = new THREE.MeshStandardMaterial({ color: col(def.armor), roughness: 0.6, metalness: 0.2 }), glow = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: col(def.acc), emissiveIntensity: 1.6 });
    const mk = (x, y, z, w, h, d, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); this.arm.add(b); return b; };
    this.rArm = new THREE.Group(); this.lArm = new THREE.Group(); this.arm.add(this.rArm, this.lArm);
    for (const [g, s] of [[this.rArm, 1], [this.lArm, -1]]) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, 0.42), suit); f.position.set(0, 0, 0.21); g.add(f); const c = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 0.1), glow); c.position.set(0, 0.04, 0.08); g.add(c); const h = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.07, 0.11), glove); h.position.set(0, 0, -0.02); g.add(h); void s; }
    void mk;
  }
  /** weapons: [{id, style}] */
  setWeapons(list) {
    for (const s of this.slots) this.rig.remove(s.g); this.slots = list.map((x) => { const g = buildWeapon(x.id, x.style); g.visible = false; this.rig.add(g); return { g, w: WEAPONS[x.id], id: x.id }; }); this.cur = -1;
  }
  equip(i) { if (i === this.cur) return; if (this.slots[this.cur]) this.slots[this.cur].g.visible = false; this.cur = i; const s = this.slots[i]; if (s) { s.g.visible = true; this.equipK = 0; this.reloadK = 0; } }
  kick(w) { this.kickV += (w.cls === 'sg' || w.cls === 'sniper' ? 1.6 : w.cls === 'pistol' ? 0.9 : 0.6) * (1 + w.recoilP * 0.12); this.flashT = 0.055; if (w.pump) this.pumpT = 0.45; }
  swing() { this.swingT = 0.32; }
  /** st: {speed, ads(0..1), sprint, slide, crouch, air, reload(0..1 progress|-1), look:{dx,dy}, bob} */
  update(dt, st, aspect, fov) {
    this.t += dt; const s = this.slots[this.cur]; this.camera.aspect = aspect; this.camera.fov = fov; this.camera.updateProjectionMatrix();
    if (!s) return; const w = s.w; const m = w.m;
    this.equipK = Math.min(1, this.equipK + dt / Math.max(0.15, w.equip)); const eq = 1 - Math.pow(1 - this.equipK, 3);
    this.kickT += (this.kickV - this.kickT) * Math.min(1, dt * 40); this.kickV *= Math.max(0, 1 - dt * 14);
    this.flashT = Math.max(0, this.flashT - dt); this.swingT = Math.max(0, this.swingT - dt); this.pumpT = Math.max(0, this.pumpT - dt);
    const sp = Math.min(1, st.speed / 8); const bob = st.bob ? Math.sin(this.t * (st.sprint ? 13 : 9.5)) * 0.006 * sp : 0, bob2 = st.bob ? Math.abs(Math.cos(this.t * (st.sprint ? 13 : 9.5))) * 0.008 * sp : 0;
    this.sway.x += ((st.look.dx * -0.0009) - this.sway.x) * Math.min(1, dt * 10); this.sway.y += ((st.look.dy * -0.0009) - this.sway.y) * Math.min(1, dt * 10);
    const ads = st.ads; const sightY = s.g.userData.sightY || 0.07;
    let x = lerpN(0.2, 0, ads), y = lerpN(-0.19, -sightY - 0.002, ads), z = lerpN(-0.44, -0.3 - (w.scope ? 0.04 : 0), ads);
    if (m.blade) { x = 0.22; y = -0.2; z = -0.38; }
    x += bob * 0.8 * (1 - ads) + this.sway.x * (1 - ads * 0.7); y += bob2 * (1 - ads) + this.sway.y * (1 - ads * 0.7) - (1 - eq) * 0.25; z += this.kickT * 0.05;
    let rx = this.kickT * 0.07 + (1 - eq) * -0.7, ry = 0, rz = 0;
    if (st.sprint && ads < 0.1) { x -= 0.06; y -= 0.05; rx += -0.22; ry += 0.55; rz += -0.1; }
    if (st.slide) { rz += 0.35; y -= 0.03; }
    if (st.reload >= 0 && this.slots[this.cur]) { const k = st.reload, e = Math.sin(Math.min(1, k) * Math.PI); y -= e * 0.1; rx += -e * 0.5; rz += e * 0.55; x -= e * 0.04; const mg = s.g.userData.parts.mag; if (mg && !m.pistol) { mg.position.y = (mg.userData.y0 ??= mg.position.y) - (k > 0.3 && k < 0.6 ? 0.18 : 0); } }
    else { const mg = s.g.userData.parts.mag; if (mg && mg.userData.y0 !== undefined) mg.position.y = mg.userData.y0; }
    if (m.blade) { const k = this.swingT / 0.32; if (this.swingT > 0) { const p = 1 - k; rx += -0.9 * Math.sin(p * Math.PI); ry += -0.7 * Math.sin(p * Math.PI) + 0.4 * p; x -= 0.15 * Math.sin(p * Math.PI); z -= 0.12 * Math.sin(p * Math.PI); rz += 0.8 * Math.sin(p * Math.PI); } }
    const pump = s.g.userData.parts.pump; if (pump) pump.position.z = pump.userData.z0 === undefined ? (pump.userData.z0 = pump.position.z) : pump.userData.z0 + (this.pumpT > 0 ? Math.sin((1 - this.pumpT / 0.45) * Math.PI) * 0.1 : 0);
    s.g.position.set(x, y, z); s.g.rotation.set(rx, ry, rz);
    // Arme folgen der Waffe
    const gp = s.g.position;
    if (this.rArm) { this.rArm.position.set(gp.x + 0.02, gp.y - 0.03, gp.z + 0.06); this.rArm.rotation.set(0.25, -0.12, 0); this.lArm.position.set(gp.x - 0.05, gp.y - 0.06, gp.z - (m.pistol ? 0.0 : m.blade ? 0.2 : 0.3)); this.lArm.rotation.set(0.15, 0.25, 0); this.lArm.visible = !m.blade; if (m.pistol) { this.lArm.position.set(gp.x - 0.03, gp.y - 0.05, gp.z + 0.08); this.lArm.rotation.set(0.2, -0.1, 0); } const hide = st.reload >= 0 ? 0 : 0; void hide; }
    // Mündungsfeuer
    const mp = s.g.userData.parts.muzzle; this.flash.visible = this.flashT > 0 && !m.blade; if (this.flash.visible) { const v = new THREE.Vector3(); mp.getWorldPosition(v); this.rig.worldToLocal(v); this.flash.position.copy(v); this.flash.scale.setScalar(0.18 + Math.random() * 0.2); this.flash.material.rotation = Math.random() * 6; this.flash.material.color.set(w.energy ? w.tracer : 0xffd9a0); this.light.position.copy(v); this.light.color.set(w.energy ? w.tracer : 0xffc080); this.light.intensity = 2.2; } else this.light.intensity = 0;
    this.rig.visible = this.visible;
  }
  muzzleWorld(out) { const s = this.slots[this.cur]; if (!s) return false; s.g.userData.parts.muzzle.getWorldPosition(out); return true; }
}
const lerpN = (a, b, t) => a + (b - a) * t;
export { lerp, parseSkin };
