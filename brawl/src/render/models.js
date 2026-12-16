// Prozedurale Brawler-Modelle: Körperform, Hut, Rückenteil und Werkzeug entstehen aus Codes der Brawler-Daten.
// Modell schaut lokal in +X; rechte Hand liegt bei +Z.
import * as THREE from 'three';

const geoCache = new Map();
const matCache = new Map();
const G = (key, make) => { let g = geoCache.get(key); if (!g) { g = make(); geoCache.set(key, g); } return g; };
export function mat(color, o = {}) {
  const key = color + '|' + (o.e || 0) + '|' + (o.r ?? 0.55) + '|' + (o.m ?? 0.05) + '|' + (o.t || 0) + '|' + (o.side || 0);
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: o.r ?? 0.55, metalness: o.m ?? 0.05, emissive: o.e ? color : 0x000000, emissiveIntensity: o.e || 0, transparent: !!o.t, opacity: o.t || 1, side: o.side ? THREE.DoubleSide : THREE.FrontSide });
    matCache.set(key, m);
  }
  return m;
}
export const OUTLINE = new THREE.MeshBasicMaterial({ color: 0x120a22, side: THREE.BackSide });

const mesh = (geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; return o; };
export const sph = (r, c, o) => mesh(G('s' + r, () => new THREE.SphereGeometry(r, 16, 12)), mat(c, o));
export const box = (w, h, d, c, o) => mesh(G(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)), mat(c, o));
export const cyl = (rt, rb, h, c, o, seg = 14) => mesh(G(`c${rt},${rb},${h},${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg)), mat(c, o));
export const cone = (r, h, c, o, seg = 12) => mesh(G(`k${r},${h},${seg}`, () => new THREE.ConeGeometry(r, h, seg)), mat(c, o));
export const tor = (R, r, c, o) => mesh(G(`t${R},${r}`, () => new THREE.TorusGeometry(R, r, 8, 20)), mat(c, o));
export const cap = (r, len, c, o) => mesh(G(`p${r},${len}`, () => new THREE.CapsuleGeometry(r, len, 6, 14)), mat(c, o));
export const oct = (r, c, o) => mesh(G('o' + r, () => new THREE.OctahedronGeometry(r)), mat(c, o));
export const dod = (r, c, o) => mesh(G('d' + r, () => new THREE.DodecahedronGeometry(r)), mat(c, o));
export const pos = (o, x, y, z, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };
export const grp = (...kids) => { const g = new THREE.Group(); for (const k of kids) g.add(k); return g; };
export function outline(m, s = 1.07) { const o = new THREE.Mesh(m.geometry, OUTLINE); o.scale.setScalar(s); o.castShadow = false; m.add(o); return m; }

// Körperformen: bodyR/bodyLen = Kapsel, sc = Skalierung, headR, headBox, legs = Beinlänge (0 = schwebt/keine), arm = Armlänge
const BODIES = {
  bulk: { r: 0.4, len: 0.28, sc: [1.15, 1, 1.1], head: 0.3, legs: 0.22, arm: 0.34, armR: 0.13 },
  slim: { r: 0.25, len: 0.5, sc: [1, 1, 1], head: 0.26, legs: 0.3, arm: 0.34, armR: 0.08 },
  rnd: { r: 0.46, len: 0, sc: [1, 0.95, 1], head: 0.26, legs: 0.12, arm: 0.28, armR: 0.1, neckless: true },
  blob: { r: 0.46, len: 0, sc: [1.1, 0.82, 1.1], head: 0, legs: 0, arm: 0.26, armR: 0.1, face: 'body' },
  ghost: { r: 0.38, len: 0.35, sc: [1, 1, 1], head: 0, legs: 0, arm: 0.3, armR: 0.1, float: 0.3, face: 'body' },
  tall: { r: 0.28, len: 0.75, sc: [1, 1, 1], head: 0.27, legs: 0.34, arm: 0.4, armR: 0.09 },
  bot: { box: true, w: 0.72, h: 0.7, d: 0.6, head: 0.26, headBox: true, legs: 0.26, arm: 0.34, armR: 0.1 },
  dino: { r: 0.34, len: 0.4, sc: [1.1, 1, 1], head: 0.27, headSnout: true, legs: 0.28, arm: 0.2, armR: 0.08, tail: true },
};

function face(parent, r, white = 0xffffff) {
  // Gesicht auf +X: zwei Augen und ein Lächeln
  for (const s of [-1, 1]) {
    const eye = sph(r * 0.22, white); eye.castShadow = false; pos(eye, r * 0.82, r * 0.2, s * r * 0.36); eye.scale.set(0.6, 1, 0.8);
    const pu = sph(r * 0.12, 0x1a1030); pu.castShadow = false; pu.position.set(r * 0.1, 0, 0); pu.scale.set(0.8, 1, 1); eye.add(pu);
    parent.add(eye);
  }
  const mouth = tor(r * 0.2, r * 0.035, 0x2a1030); mouth.castShadow = false; pos(mouth, r * 0.92, -r * 0.22, 0, 0, Math.PI / 2, Math.PI * 1.02); mouth.scale.set(1, 1, 1);
  mouth.geometry = G('mouth' + r, () => new THREE.TorusGeometry(r * 0.2, r * 0.035, 6, 12, Math.PI));
  mouth.rotation.set(0, Math.PI / 2, Math.PI);
  parent.add(mouth);
}

// ---- Hüte ----------------------------------------------------------------------------------
function makeHat(code, r, c) {
  const g = new THREE.Group();
  const top = r * 0.9; // Oberkante des Kopfes
  switch (code) {
    case 'ant': { g.add(pos(cyl(0.015, 0.015, 0.3, 0x333333), 0, top + 0.15, 0)); g.add(pos(sph(0.06, c.c3, { e: 0.8 }), 0, top + 0.32, 0)); break; }
    case 'cow': { g.add(pos(cyl(r * 1.35, r * 1.35, 0.04, 0x8b5a2b), 0, top - 0.02, 0)); g.add(pos(cyl(r * 0.7, r * 0.8, 0.24, 0xa9713a), 0, top + 0.1, 0)); g.add(pos(cyl(r * 0.8, r * 0.8, 0.05, c.c3), 0, top + 0.03, 0)); break; }
    case 'chef': { g.add(pos(cyl(r * 0.75, r * 0.7, 0.14, 0xffffff), 0, top, 0)); g.add(pos(sph(r * 0.75, 0xffffff), 0, top + 0.2, 0)); break; }
    case 'spike': { for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; g.add(pos(cone(0.08, 0.3, c.c3), Math.cos(a) * r * 0.5, top + 0.05, Math.sin(a) * r * 0.5, Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3)); } g.add(pos(cone(0.1, 0.36, c.c3), 0, top + 0.1, 0)); break; }
    case 'cap': { g.add(pos(sph(r * 1.02, c.c2), 0, top - r * 0.35, 0)); g.children[0].scale.y = 0.55; g.add(pos(box(r * 0.8, 0.04, r * 1.4, c.c2), r * 1.0, top - r * 0.5, 0)); break; }
    case 'top': { g.add(pos(cyl(r * 1.0, r * 1.0, 0.04, 0x222222), 0, top, 0)); g.add(pos(cyl(r * 0.65, r * 0.65, 0.34, 0x222222), 0, top + 0.19, 0)); g.add(pos(cyl(r * 0.67, r * 0.67, 0.07, c.c3), 0, top + 0.08, 0)); break; }
    case 'mush': { g.add(pos(sph(r * 1.25, 0xe84a4a), 0, top - 0.02, 0)); g.children[0].scale.y = 0.5; for (const [x, z] of [[0.15, 0.2], [-0.1, -0.25], [0.2, -0.15]]) g.add(pos(sph(0.06, 0xffffff), x * 1.4, top + 0.12, z * 1.4)); break; }
    case 'hard': { g.add(pos(sph(r * 1.05, 0xffd23c), 0, top - r * 0.4, 0)); g.children[0].scale.y = 0.65; g.add(pos(box(r * 0.5, 0.03, r * 1.2, 0xffd23c), r * 0.9, top - r * 0.55, 0)); g.add(pos(box(0.1, 0.06, 0.1, 0xfff6a0, { e: 0.6 }), r * 0.5, top + 0.1, 0)); break; }
    case 'turb': { g.add(pos(sph(r * 1.1, 0xf4efe0), 0, top - r * 0.3, 0)); g.children[0].scale.y = 0.8; g.add(pos(sph(0.07, c.c3, { e: 0.6 }), r * 0.9, top - r * 0.2, 0)); break; }
    case 'flow': { for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; g.add(pos(sph(0.07, 0xff8ac4), Math.cos(a) * 0.1, top + 0.08, Math.sin(a) * 0.1)); } g.add(pos(sph(0.07, 0xffe14a), 0, top + 0.1, 0)); g.add(pos(cyl(0.015, 0.015, 0.1, 0x3a9a3a), 0, top + 0.02, 0)); break; }
    case 'nin': { g.add(pos(cyl(r * 1.04, r * 1.04, 0.1, 0x16161c), 0, top - r * 0.5, 0)); g.add(pos(box(0.04, 0.12, 0.3, c.c3, { e: 0.5 }), -r * 1.0, top - r * 0.5, 0, 0, 0, -0.3)); g.add(pos(box(0.02, 0.14, 0.18, 0xd0d0d8), r * 1.0, top - r * 0.5, 0)); break; }
    case 'helm': { g.add(pos(sph(r * 1.08, 0xaab4c4, { m: 0.6, r: 0.3 }), 0, top - r * 0.4, 0)); g.children[0].scale.y = 0.75; g.add(pos(box(0.06, 0.2, 0.04, c.c3), 0, top + 0.08, 0)); break; }
    case 'cat': { for (const s of [-1, 1]) g.add(pos(cone(0.11, 0.24, c.c2, {}, 4), 0, top + 0.06, s * r * 0.6, s * 0.2, Math.PI / 4, 0)); break; }
    case 'hood': { g.add(pos(sph(r * 1.12, c.c2), -0.03, 0.0, 0)); g.children[0].scale.set(1, 1.05, 1); g.add(pos(cone(0.14, 0.2, c.c2), -r * 0.9, top - 0.1, 0, 0, 0, 1.3)); break; }
    case 'bun': { for (const s of [-1, 1]) g.add(pos(cap(0.07, 0.3, c.c2), -0.02, top + 0.2, s * r * 0.45, s * 0.15, 0, -0.1)); break; }
    case 'crown': { g.add(pos(cyl(r * 0.8, r * 0.8, 0.12, 0xffd23c, { m: 0.7, r: 0.3 }), 0, top + 0.02, 0)); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; g.add(pos(cone(0.06, 0.16, 0xffd23c, { m: 0.7, r: 0.3 }), Math.cos(a) * r * 0.78, top + 0.14, Math.sin(a) * r * 0.78)); g.add(pos(sph(0.03, c.c3, { e: 0.8 }), Math.cos(a) * r * 0.78, top + 0.24, Math.sin(a) * r * 0.78)); } break; }
    case 'wiz': { g.add(pos(cyl(r * 1.35, r * 1.35, 0.04, c.c2), 0, top - 0.02, 0)); g.add(pos(cone(r * 0.9, 0.6, c.c2), 0, top + 0.3, 0, 0, 0, 0.12)); g.add(pos(sph(0.05, 0xffe14a, { e: 1 }), r * 0.5, top + 0.1, r * 0.4)); break; }
    case 'pir': { g.add(pos(box(r * 2.2, 0.08, r * 1.3, 0x1a1a22), 0, top - 0.05, 0)); g.children[0].rotation.y = Math.PI / 2; g.add(pos(sph(r * 0.8, 0x1a1a22), 0, top, 0)); g.children[1].scale.y = 0.6; g.add(pos(sph(0.07, 0xf0f0f0), r * 0.75, top + 0.05, 0)); break; }
    case 'horn': { for (const s of [-1, 1]) g.add(pos(cone(0.08, 0.34, 0xf0e6c8), -0.02, top - 0.02, s * r * 0.7, s * 0.6, 0, 0)); break; }
    case 'bee': { for (const s of [-1, 1]) { g.add(pos(cyl(0.012, 0.012, 0.3, 0x222222), 0.05, top + 0.12, s * 0.1, s * 0.4, 0, 0.2)); g.add(pos(sph(0.055, 0xffd23c, { e: 0.5 }), 0.1, top + 0.27, s * 0.2)); } break; }
    case 'ice': { for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; g.add(pos(oct(0.09, 0xc8f0ff, { t: 0.85, e: 0.3 }), Math.cos(a) * r * 0.65, top + 0.12 + (i % 2) * 0.08, Math.sin(a) * r * 0.65)); } break; }
    case 'leaf': { g.add(pos(cap(0.07, 0.2, 0x3ddc5c), 0, top + 0.12, 0, 0, 0, 0.5)); g.add(pos(cap(0.07, 0.2, 0x2fa84a), 0, top + 0.1, 0.05, 0.4, 0, -0.5)); break; }
    case 'fez': { g.add(pos(cyl(r * 0.5, r * 0.65, 0.22, 0xc0392b), 0, top + 0.06, 0)); g.add(pos(sph(0.045, 0xffd23c), -r * 0.3, top - 0.02, 0)); g.add(pos(cyl(0.01, 0.01, 0.16, 0xffd23c), -r * 0.3, top + 0.06, 0, 0, 0, 0.5)); break; }
    case 'moon': { g.add(pos(tor(0.18, 0.045, 0xfff2a8, { e: 0.7 }), 0, top + 0.22, 0, 0, Math.PI / 2, 0)); break; }
    case 'flame': { g.add(pos(cone(0.14, 0.34, 0xff7a1f, { e: 1 }), 0, top + 0.16, 0)); g.add(pos(cone(0.08, 0.24, 0xffd23c, { e: 1 }), 0, top + 0.14, 0)); break; }
    case 'fin': { g.add(pos(cone(0.14, 0.38, c.c2), -0.05, top + 0.12, 0, 0, 0, 0.35)); g.children[0].scale.z = 0.3; break; }
    case 'halo': { g.add(pos(tor(0.2, 0.03, 0xffe14a, { e: 1 }), 0, top + 0.28, 0, Math.PI / 2, 0, 0)); break; }
    default: break;
  }
  return g;
}

// ---- Rückenteile ---------------------------------------------------------------------------
function makeBack(code, c, bw) {
  const g = new THREE.Group();
  switch (code) {
    case 'pack': g.add(pos(box(0.22, 0.4, 0.5, c.c2), -bw - 0.08, 0, 0)); g.add(pos(box(0.06, 0.2, 0.4, c.c3), -bw - 0.2, 0, 0)); break;
    case 'tail': g.add(pos(cone(0.12, 0.7, c.c2), -bw - 0.3, -0.25, 0, 0, 0, Math.PI / 2 + 0.5)); break;
    case 'cape': g.add(pos(box(0.04, 0.9, 0.9, c.c3, { side: 1 }), -bw - 0.04, -0.1, 0, 0, 0, 0.12)); break;
    case 'wing': for (const s of [-1, 1]) { const w = pos(box(0.04, 0.5, 0.65, 0xffffff, { t: 0.92 }), -bw - 0.1, 0.1, s * 0.55, s * 0.4, 0, 0.2); g.add(w); } break;
    case 'jet': for (const s of [-1, 1]) { g.add(pos(cyl(0.09, 0.09, 0.5, 0x8a94a6, { m: 0.6 }), -bw - 0.1, 0, s * 0.18)); g.add(pos(cone(0.07, 0.2, 0xff7a1f, { e: 1 }), -bw - 0.1, -0.35, s * 0.18, 0, 0, Math.PI)); } break;
    case 'fin': g.add(pos(cone(0.18, 0.6, c.c3), -bw - 0.05, 0.15, 0, 0, 0, 0.15)); g.children[0].scale.z = 0.25; break;
    case 'spike': for (let i = 0; i < 4; i++) g.add(pos(cone(0.07, 0.22, c.c3), -bw - 0.02, 0.28 - i * 0.18, 0, 0, 0, Math.PI / 2 + 0.2)); break;
    default: break;
  }
  return g;
}

// ---- Werkzeuge: zeigen in +X, Ursprung in der Hand --------------------------------------------
function makeTool(code, c) {
  const g = new THREE.Group();
  switch (code) {
    case 'gun': g.add(pos(box(0.5, 0.12, 0.1, 0x3a3f4d, { m: 0.6 }), 0.28, 0, 0)); g.add(pos(box(0.1, 0.2, 0.09, 0x2a2e38), 0.02, -0.1, 0)); g.add(pos(cyl(0.035, 0.035, 0.1, c.c3, { e: 0.8 }), 0.58, 0, 0, 0, 0, Math.PI / 2)); break;
    case 'pan': g.add(pos(cyl(0.02, 0.02, 0.35, 0x6b4a2a), 0.15, 0, 0, 0, 0, Math.PI / 2)); g.add(pos(cyl(0.22, 0.22, 0.04, 0x30343c, { m: 0.7 }), 0.5, 0, 0)); break;
    case 'wand': g.add(pos(cyl(0.02, 0.02, 0.5, 0x6b4a2a), 0.22, 0, 0, 0, 0, Math.PI / 2)); g.add(pos(oct(0.07, c.c3, { e: 1 }), 0.52, 0, 0)); break;
    case 'wrench': g.add(pos(cyl(0.03, 0.03, 0.5, 0xb0b8c4, { m: 0.7 }), 0.22, 0, 0, 0, 0, Math.PI / 2)); g.add(pos(tor(0.09, 0.035, 0xb0b8c4, { m: 0.7 }), 0.52, 0, 0, 0, Math.PI / 2, 0)); break;
    case 'hose': g.add(pos(cyl(0.06, 0.06, 0.5, c.c2), 0.22, 0, 0, 0, 0, Math.PI / 2)); g.add(pos(cone(0.09, 0.16, 0x3a3f4d), 0.58, 0, 0, 0, 0, -Math.PI / 2)); break;
    case 'lamp': g.add(pos(cyl(0.015, 0.015, 0.3, 0x444444), 0.15, 0, 0, 0, 0, Math.PI / 2)); g.add(pos(sph(0.14, 0xfff2a8, { e: 1.2 }), 0.42, 0, 0)); g.add(pos(tor(0.14, 0.02, 0x555555), 0.42, 0, 0, 0, Math.PI / 2, 0)); break;
    case 'sword': g.add(pos(box(0.62, 0.06, 0.03, 0xe8eef8, { m: 0.8, r: 0.2 }), 0.42, 0, 0)); g.add(pos(box(0.05, 0.05, 0.22, 0xffd23c), 0.1, 0, 0)); g.add(pos(cyl(0.02, 0.02, 0.14, 0x6b4a2a), 0.02, 0, 0, 0, 0, Math.PI / 2)); break;
    case 'shield': g.add(pos(cyl(0.3, 0.3, 0.05, c.c2, { m: 0.4 }), 0.25, 0, 0, 0, 0, Math.PI / 2)); g.add(pos(cyl(0.12, 0.12, 0.07, c.c3), 0.27, 0, 0, 0, 0, Math.PI / 2)); g.children[0].rotation.set(0, 0, Math.PI / 2); g.children[1].rotation.set(0, 0, Math.PI / 2); break;
    case 'orb': g.add(pos(sph(0.16, c.c3, { e: 1, t: 0.9 }), 0.35, 0.08, 0)); g.add(pos(tor(0.22, 0.015, 0xffffff, { e: 0.8 }), 0.35, 0.08, 0, 1.2, 0, 0)); break;
    case 'book': g.add(pos(box(0.3, 0.06, 0.24, c.c2), 0.25, 0, 0)); g.add(pos(box(0.28, 0.04, 0.22, 0xfff6d8), 0.25, 0.04, 0)); break;
    case 'staff': g.add(pos(cyl(0.025, 0.025, 0.9, 0x6b4a2a), 0.1, 0.1, 0, 0, 0, Math.PI / 2 - 0.2)); g.add(pos(sph(0.09, c.c3, { e: 1 }), 0.55, 0.22, 0)); break;
    default: break;
  }
  return g;
}

// ---- Gesamtmodell ----------------------------------------------------------------------------
export function buildBrawlerModel(def, skin) {
  const c = { c1: skin?.c1 ?? def.colors.c1, c2: skin?.c2 ?? def.colors.c2, c3: skin?.c3 ?? def.colors.c3 };
  const B = BODIES[def.model.body] || BODIES.bulk;
  const root = new THREE.Group();
  const rig = new THREE.Group(); root.add(rig);
  const parts = { root, rig };
  const legH = B.legs || 0, float = B.float || 0;
  let bodyMid, bodyTop, bw;
  // Körper
  let body;
  if (B.box) { body = box(B.w, B.h, B.d, c.c1); bodyMid = legH + B.h / 2; bodyTop = legH + B.h; bw = B.d / 2; }
  else if (def.model.body === 'ghost') { body = grp(); const t = sph(B.r, c.c1, { t: 0.92 }); t.position.y = B.len; const cn = cone(B.r, B.len * 1.7, c.c1, { t: 0.92 }); cn.rotation.z = Math.PI; cn.position.y = B.len * 0.05; cn.scale.set(1, 1, 1); body.add(t, cn); bodyMid = float + B.len * 0.6; bodyTop = float + B.len + B.r; bw = B.r; body.position.y = float; }
  else { body = cap(B.r, B.len, c.c1); body.scale.set(...B.sc); bodyMid = legH + B.r + B.len / 2; bodyTop = legH + B.len + B.r * 2 * B.sc[1] - (B.neckless ? B.r * 0.4 : 0); bw = B.r * B.sc[2]; }
  if (def.model.body !== 'ghost') body.position.y = bodyMid;
  if (!B.box) outline(body.isMesh ? body : body.children[0]);
  rig.add(body);
  parts.body = body;
  // Bauchfleck
  if (!B.box && def.model.body !== 'ghost') { const belly = sph(B.r * 0.78, c.c3 === c.c1 ? 0xffffff : 0xfff2dc); belly.scale.set(0.5, 0.8, 0.88); belly.castShadow = false; pos(belly, B.r * B.sc[0] * 0.55, bodyMid - 0.03, 0); rig.add(belly); }
  // Kopf
  const head = new THREE.Group(); let headR = B.head;
  if (B.face === 'body') { headR = B.r * 0.95; head.position.set(0, def.model.body === 'ghost' ? float + B.len + B.r * 0.15 : bodyMid + B.r * 0.15, 0); face(head, headR); }
  else {
    const hy = bodyTop + headR * (B.neckless ? 0.5 : 0.78);
    head.position.set(0, hy, 0);
    let hm;
    if (B.headBox) { hm = box(headR * 1.8, headR * 1.5, headR * 1.7, 0xdfe6f0, { m: 0.5, r: 0.35 }); head.add(hm); const visor = box(0.04, headR * 0.7, headR * 1.4, 0x1a2a4a, { e: 0.5 }); visor.position.set(headR * 0.9, 0.02, 0); head.add(visor); for (const s of [-1, 1]) { const e = box(0.03, 0.08, 0.08, c.c3, { e: 1 }); e.position.set(headR * 0.93, 0.03, s * headR * 0.35); head.add(e); } head.add(pos(cyl(0.015, 0.015, 0.2, 0x555555), 0, headR * 0.85, 0)); head.add(pos(sph(0.05, c.c3, { e: 1 }), 0, headR * 0.85 + 0.12, 0)); }
    else { hm = sph(headR, c.c1); outline(hm); head.add(hm); if (B.headSnout) { const sn = box(headR * 1.0, headR * 0.7, headR * 1.0, c.c1); sn.position.set(headR * 0.9, -headR * 0.2, 0); head.add(sn); for (const s of [-1, 1]) { const e = sph(headR * 0.2, 0xffffff); e.position.set(headR * 0.6, headR * 0.45, s * headR * 0.5); e.add(pos(sph(headR * 0.1, 0x1a1030), headR * 0.15, 0, 0)); head.add(e); } } else face(head, headR); }
  }
  parts.head = head; parts.headY = head.position.y; parts.headR = headR;
  head.add(makeHat(def.model.hat, headR, c));
  rig.add(head);
  // Arme
  const armY = bodyMid + (B.box ? B.h * 0.25 : B.len * 0.4 + B.r * 0.25);
  const mkArm = (s) => { const a = new THREE.Group(); a.position.set(0.02, armY, s * (bw + 0.04)); const up = cap(B.armR, B.arm * 0.6, c.c2); up.rotation.z = Math.PI / 2; up.position.x = B.arm * 0.35; a.add(up); const hand = sph(B.armR * 1.25, def.model.body === 'bot' ? 0x9aa6bb : 0xffe0c0); hand.position.x = B.arm * 0.78; a.add(hand); a.userData.hand = hand; return a; };
  parts.armR = mkArm(1); parts.armL = mkArm(-1);
  if (def.model.body !== 'ghost' || true) { rig.add(parts.armR, parts.armL); }
  parts.armR.rotation.z = -0.05; parts.armR.rotation.y = 0.0;
  // Beine
  parts.legs = [];
  if (legH > 0) for (const s of [-1, 1]) {
    const l = new THREE.Group(); l.position.set(0, legH, s * bw * 0.45);
    const leg = cap(B.box ? 0.1 : 0.1, legH * 0.6, c.c2); leg.position.y = -legH * 0.45; l.add(leg);
    const foot = box(0.26, 0.09, 0.2, def.model.body === 'bot' ? 0x6b7587 : 0x30263f); foot.position.set(0.06, -legH + 0.045, 0); l.add(foot);
    rig.add(l); parts.legs.push(l);
  }
  // Schwanz (Dino)
  if (B.tail) { const t = cone(0.16, 0.7, c.c1); pos(t, -B.r * 1.2 - 0.25, legH + 0.2, 0, 0, 0, Math.PI / 2 + 0.3); rig.add(t); for (let i = 0; i < 3; i++) rig.add(pos(cone(0.05, 0.14, c.c3), -0.05 - i * 0.14, bodyTop - 0.05 + 0.04 * (2 - i), 0)); parts.tail = t; }
  rig.add(makeBack(def.model.back, c, bw));
  // Werkzeug
  const tool = makeTool(def.model.tool, c);
  tool.position.set(B.arm * 0.78, 0, 0); parts.armR.add(tool); parts.tool = tool;
  parts.float = float; parts.height = bodyTop + headR * 1.6 + (def.model.hat !== 'none' ? 0.2 : 0);
  // Bodenring wird vom View gesetzt
  return parts;
}

export function setModelFlash(parts, amt) {
  // Weißes Aufblitzen bei Treffern
  parts.root.traverse((o) => { if (o.isMesh && o.material !== OUTLINE) { if (!o.userData.base) o.userData.base = o.material; o.material = amt > 0 ? mat(0xffffff, { e: 0.9 }) : o.userData.base; } });
}
export function tintModel(parts, color, amt) {
  if (parts.tinted === color && parts.tintAmt === amt) return;
  parts.tinted = color; parts.tintAmt = amt;
  parts.root.traverse((o) => { if (o.isMesh && o.material !== OUTLINE) { if (!o.userData.base) o.userData.base = o.material; if (amt > 0 && !o.userData.tintMat) { o.userData.tintMat = {}; } o.material = amt > 0 ? tintMat(o.userData.base, color, amt) : o.userData.base; } });
}
const tintCache = new Map();
function tintMat(base, color, amt) {
  const k = base.uuid + color + amt;
  let m = tintCache.get(k);
  if (!m) { m = base.clone(); m.color = base.color.clone().lerp(new THREE.Color(color), amt); m.emissive = new THREE.Color(color); m.emissiveIntensity = 0.15; tintCache.set(k, m); }
  return m;
}
