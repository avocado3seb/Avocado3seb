// Prozedurale Bauwerke & Requisiten (Hallen, Läden, Häuser, Zelte, Lampen, Tribünen …) + Publikum
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { surfaceTex, canvasTex } from './textures.js';
import { RNG, clamp } from './util.js';

const V3 = THREE.Vector3;
const cache = {};
const mat = (k, f) => cache[k] || (cache[k] = f());
export const M = {
  concrete: () => mat('concrete', () => { const t = surfaceTex('concrete'); t.repeat.set(4, 4); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }); }),
  metal: () => mat('metal', () => new THREE.MeshStandardMaterial({ color: 0x8a9096, roughness: 0.45, metalness: 0.9 })),
  dark: () => mat('dark', () => new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.7, metalness: 0.3 })),
  wood: () => mat('wood', () => new THREE.MeshStandardMaterial({ map: surfaceTex('wood'), roughness: 0.85 })),
  tire: () => mat('tire', () => new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.9 })),
  glass: () => mat('glass', () => new THREE.MeshStandardMaterial({ color: 0x9fc4dc, roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.55 })),
  lampOn: () => mat('lampOn', () => new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff0c8, emissiveIntensity: 0.0 })),
};
const col = (c, r = 0.8, m = 0) => new THREE.MeshStandardMaterial({ color: new THREE.Color(c), roughness: r, metalness: m });
function wallMat(c) { const t = surfaceTex('wall'); return new THREE.MeshStandardMaterial({ color: new THREE.Color(c), map: t, roughness: 0.92 }); }
function windowTex() { return cache.win || (cache.win = canvasTex(256, 128, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#6f8fa8'; for (let i = 0; i < 4; i++) { g.fillRect(14 + i * 60, 26, 40, 56); g.fillStyle = '#4c6a80'; g.fillRect(14 + i * 60, 26, 40, 8); g.fillStyle = '#6f8fa8'; } })); }
export function labelTex(text, bg = '#111', fg = '#fff', w = 512, h = 128, font = 800) {
  return canvasTex(w, h, (g, W, H) => { g.fillStyle = bg; g.fillRect(0, 0, W, H); g.fillStyle = fg; g.font = `${font} ${Math.round(H * 0.56)}px system-ui, Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, W / 2, H / 2 + 3); });
}
function box(w, h, d, m, x = 0, y = 0, z = 0, cast = true) { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y + h / 2, z); o.castShadow = cast; o.receiveShadow = true; return o; }

export function makeObject(o) {
  const g = new THREE.Group(); const w = o.w || 8, d = o.d || 8, hh = o.h || 4; const c = o.c || '#d8d4cc';
  switch (o.t) {
    case 'hall': case 'shop': case 'office': case 'washbay': case 'house': {
      const wm = wallMat(c); const body = box(w, hh, d, wm); g.add(body);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 0.4, d + 0.8), col(o.roof || '#555', 0.7)); roof.position.y = hh + 0.2; roof.castShadow = true; g.add(roof);
      if (o.t === 'house') { const rf = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.78, hh * 0.45, 4), col(o.roof || '#7a4a30', 0.85)); rf.rotation.y = Math.PI / 4; rf.position.y = hh + hh * 0.22; rf.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d)); rf.castShadow = true; g.add(rf); }
      // Fenster/Tore
      const front = d / 2 + 0.02; const gl = M.glass();
      if (o.t === 'hall' || o.t === 'washbay') { const nd = Math.max(2, Math.floor(w / 9)); for (let i = 0; i < nd; i++) { const x = (i - (nd - 1) / 2) * (w / nd); const door = box(Math.min(5, w / nd - 1.5), hh * 0.65, 0.2, col('#9aa3ab', 0.5, 0.6), x, 0, front); g.add(door); const strip = box(Math.min(5, w / nd - 1.5), 0.12, 0.25, col('#ff6a00'), x, hh * 0.7, front); g.add(strip); } }
      else { const win = box(w * 0.7, hh * 0.5, 0.15, gl, 0, hh * 0.15, front, false); g.add(win); const door = box(1.6, hh * 0.55, 0.2, col('#333'), w * 0.38, 0, front); g.add(door); }
      if (o.n) { const sign = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(w * 0.8, 9), 1.1), new THREE.MeshStandardMaterial({ map: labelTex(o.n.slice(0, 22), o.roof || '#222', '#fff'), emissive: 0x222222, roughness: 0.5 })); sign.position.set(0, hh + 1.1, front + 0.35); g.add(sign); }
      break;
    }
    case 'tent': { const t = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.65, hh, 4), new THREE.MeshStandardMaterial({ color: new THREE.Color(c), roughness: 0.9, side: THREE.DoubleSide })); t.rotation.y = Math.PI / 4; t.position.y = hh / 2 + 1.2; t.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d)); t.castShadow = true; g.add(t); const base = box(w * 0.92, 1.2, d * 0.92, new THREE.MeshStandardMaterial({ color: new THREE.Color(c), roughness: 0.9 })); g.add(base); break; }
    case 'lamp': { const p = box(0.18, 7, 0.18, M.metal()); g.add(p); const head = box(1.2, 0.18, 0.5, M.dark(), 0.6, 7, 0); g.add(head); const l = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.35), M.lampOn()); l.position.set(0.65, 7.0, 0); l.userData.lamp = true; g.add(l); break; }
    case 'tower': { const m = M.metal(); for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { const leg = box(0.3, hh, 0.3, m, (x * w) / 2, 0, (z * d) / 2); g.add(leg); } for (let y = 0; y < hh; y += 4) { g.add(box(w, 0.2, 0.2, m, 0, y, d / 2), box(w, 0.2, 0.2, m, 0, y, -d / 2)); } const cab = box(w + 2, 3, d + 2, col(c, 0.6), 0, hh, 0); g.add(cab); const win = box(w + 2.1, 1.2, d + 2.1, M.glass(), 0, hh + 1, 0, false); g.add(win); break; }
    case 'sign': { g.add(box(0.2, 3, 0.2, M.wood())); const s = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.1), new THREE.MeshStandardMaterial({ map: labelTex(o.n || 'Camp', '#3a2a1a', '#ffd9a0') })); s.position.set(0, 3.2, 0.15); g.add(s); const s2 = s.clone(); s2.rotation.y = Math.PI; s2.position.z = -0.15; g.add(s2); break; }
    case 'cone': { const cm = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.55, 10), col('#ff6a00', 0.6)); cm.position.y = 0.28; cm.castShadow = true; g.add(cm); const base = box(0.45, 0.04, 0.45, col('#ff6a00')); g.add(base); break; }
    case 'foam': { const f = box(w, 1.6, d, col('#3a7bd5', 0.9), 0, -1.4, 0); g.add(f); break; }
    case 'gate': { const m = M.metal(); for (const x of [-w / 2, w / 2]) g.add(box(0.2, 2.6, 0.2, m, x, 0, 0)); const bar = box(w, 0.9, 0.12, col('#ff6a00', 0.5), 0, 0, 0); bar.userData.gateBar = true; g.add(bar); break; }
    case 'stand': { g.add(...makeStand(w, d, hh)); break; }
    default: g.add(box(w, hh, d, wallMat(c)));
  }
  g.position.set(o.x, o.y ?? 0, o.z); g.rotation.y = o.a || 0; return g;
}
export function makeStand(w = 30, d = 8, h = 6) {
  const out = []; const steps = 5; const sd = d / steps; const mc = M.concrete();
  for (let i = 0; i < steps; i++) { out.push(box(w, h * ((i + 1) / steps), sd, mc, 0, 0, -d / 2 + sd * i + sd / 2)); }
  const roof = box(w + 1, 0.3, d + 1.5, col('#d8dce0', 0.5, 0.4), 0, h + 3.4, -0.5); out.push(roof); for (const x of [-w / 2 + 0.3, w / 2 - 0.3]) out.push(box(0.25, h + 3.4, 0.25, M.metal(), x, 0, d / 2 - 0.4));
  const rail = box(w, 0.9, 0.06, M.metal(), 0, h * 0 + 0.0, d / 2 + 0.05); out.push(rail);
  return out;
}
// ---------------------------------------------------------------- Publikum (instanziert, animiert)
let crowdGeo = null;
function humanGeo() {
  if (crowdGeo) return crowdGeo; const parts = [];
  const body = new THREE.CapsuleGeometry(0.17, 0.5, 3, 7); body.translate(0, 0.82, 0); const head = new THREE.SphereGeometry(0.11, 8, 6); head.translate(0, 1.4, 0);
  const legL = new THREE.CapsuleGeometry(0.07, 0.4, 2, 5); legL.translate(0.09, 0.35, 0); const legR = legL.clone(); legR.translate(-0.18, 0, 0);
  const armL = new THREE.CapsuleGeometry(0.05, 0.36, 2, 5); armL.translate(0.24, 1.0, 0); const armR = armL.clone(); armR.translate(-0.48, 0, 0);
  const lst = [[body, 0], [head, 2], [legL, 0], [legR, 0], [armL, 1], [armR, 1]];
  for (const [g, part] of lst) { const n = g.toNonIndexed(); const p = new Float32Array(n.attributes.position.count); p.fill(part); n.setAttribute('aPart', new THREE.BufferAttribute(p, 1)); n.deleteAttribute('uv'); parts.push(n); }
  return (crowdGeo = mergeGeometries(parts, false));
}
let crowdMat = null; export const crowdUni = { uTime: { value: 0 } };
export function crowdMaterial() {
  if (crowdMat) return crowdMat; crowdMat = new THREE.MeshStandardMaterial({ roughness: 0.85, vertexColors: false });
  crowdMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = crowdUni.uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPart; attribute float aPh; attribute float aEx; uniform float uTime; varying float vPart;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vPart = aPart; float ex = aEx; float ph = aPh; float bob = abs(sin(uTime * (2.0 + ex * 6.0) + ph)) * (0.02 + ex * 0.12);
      transformed.y += bob; if (aPart > 0.5 && aPart < 1.5) { float up = ex * (0.5 + 0.5 * sin(uTime * 9.0 + ph * 2.0)); transformed.y += up * 0.42 * step(0.9, position.y); transformed.x *= 1.0 + up * 0.4; }
      if (aPart < 0.5 || aPart > 1.5) { transformed.x += sin(uTime * 1.3 + ph) * 0.01; }`);
  };
  return crowdMat;
}
export function makeCrowd(positions, rngSeed = 1) { // positions: [{x,y,z,yaw}]
  const n = positions.length; const g = humanGeo().clone(); const ph = new Float32Array(n), ex = new Float32Array(n); const rng = new RNG(rngSeed);
  const im = new THREE.InstancedMesh(g, crowdMaterial(), n); const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color(); const up = new V3(0, 1, 0);
  const pal = ['#d94a38', '#2f6fd0', '#f0c030', '#2fa860', '#e8e8e8', '#222222', '#9b59b6', '#e67e22', '#16a0a8'];
  for (let i = 0; i < n; i++) { const p = positions[i]; const s = rng.range(0.9, 1.12); q.setFromAxisAngle(up, p.yaw); m4.compose(new V3(p.x, p.y, p.z), q, new V3(s, s, s)); im.setMatrixAt(i, m4); c.set(rng.pick(pal)); im.setColorAt(i, c); ph[i] = rng.range(0, 6.28); ex[i] = 0; }
  g.setAttribute('aPh', new THREE.InstancedBufferAttribute(ph, 1)); const exAttr = new THREE.InstancedBufferAttribute(ex, 1); exAttr.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aEx', exAttr);
  im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.castShadow = false; im.frustumCulled = false; im.userData.exAttr = exAttr; im.userData.n = n; return im;
}
export function makeFlag(text, c1 = '#ff6a00', c2 = '#fff', w = 1.6, h = 1.0) {
  const g = new THREE.PlaneGeometry(w, h, 12, 4); const mt = new THREE.MeshStandardMaterial({ map: labelTex(text, c1, c2, 256, 160), side: THREE.DoubleSide, roughness: 0.8 });
  mt.onBeforeCompile = (sh) => { sh.uniforms.uTime = crowdUni.uTime; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat k = (position.x + 0.8) / 1.6; transformed.z += sin(uTime * 4.0 + position.x * 5.0 + position.y * 2.0) * 0.12 * k; transformed.y += sin(uTime * 3.0 + position.x * 4.0) * 0.03 * k;'); };
  const m = new THREE.Mesh(g, mt); m.castShadow = true; return m;
}
