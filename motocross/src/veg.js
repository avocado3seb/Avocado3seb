// Vegetation: prozedurale Bäume, Felsen, Gras – als Instanzen pro Terrain-Chunk
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RNG, noise2 } from './util.js';
import { VEG } from './chunkgen.js';

const shared = { uTime: { value: 0 }, uWind: { value: 1 } };
export const vegUniforms = shared;
const tmpC = new THREE.Color();

function paint(g, fn) {
  const p = g.attributes.position, n = p.count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const c = fn(p.getX(i), p.getY(i), p.getZ(i), i); col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2]; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
}
const hexc = (h, k = 1) => { tmpC.set(h); return [tmpC.r * k, tmpC.g * k, tmpC.b * k]; };
function tf(g, o = {}) { const m = new THREE.Matrix4(); m.compose(new THREE.Vector3(o.x || 0, o.y || 0, o.z || 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0)), new THREE.Vector3(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1)); g.applyMatrix4(m); return g; }
const ni = (g) => (g.index ? g.toNonIndexed() : g);
function blob(r, detail, seed, jit, o = {}, col) {
  let g = new THREE.IcosahedronGeometry(r, detail); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g);
  const p = g.attributes.position; const rr = new RNG(seed);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const k = 1 + jit * noise2(x * 1.3 + seed, z * 1.3 + y) ; p.setXYZ(i, x * k, y * k * (o.flat || 1), z * k); }
  g.computeVertexNormals(); tf(g, o); return paint(ni(g), col);
}
function cyl(rt, rb, h, seg, o, col) { const g = new THREE.CylinderGeometry(rt, rb, h, seg, 1, false); g.deleteAttribute('uv'); tf(g, { ...o, y: (o.y || 0) + h / 2 }); return paint(ni(g), col); }
function cone(r, h, seg, o, col) { const g = new THREE.ConeGeometry(r, h, seg, 1, false); g.deleteAttribute('uv'); tf(g, { ...o, y: (o.y || 0) + h / 2 }); return paint(ni(g), col); }
function finish(parts, H, swayK = 1) {
  const g = mergeGeometries(parts, false); const p = g.attributes.position, s = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) { const t = Math.max(0, p.getY(i) / H); s[i] = t * t * swayK; }
  g.setAttribute('sway', new THREE.BufferAttribute(s, 1)); g.computeBoundingSphere(); return g;
}
const BARK = '#4a372a', BARK2 = '#6b5a4a';
function conifer(lod, snow, seed) {
  const parts = []; const tiers = lod ? 5 : 8, H = 11;
  parts.push(cyl(0.16, 0.32, 5.5, lod ? 5 : 7, {}, (x, y) => hexc(BARK, 0.9 + 0.2 * noise2(x * 5, y * 3))));
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1); const r = 2.3 * (1 - t * 0.78) + 0.25, h = 3.4 - t * 0.6, y = 2.0 + t * 6.2;
    parts.push(cone(r, h, lod ? 7 : 12, { y, ry: i * 0.7 }, (x, yy, z) => {
      const k = (yy - y) / h; const base = snow ? (k > 0.35 ? [0.9, 0.93, 0.96] : hexc('#2c4a3a', 0.9 + 0.3 * noise2(x * 2, z * 2))) : hexc(i % 2 ? '#2d5a30' : '#386b38', 0.75 + 0.45 * (1 - k) + 0.15 * noise2(x * 2.5, z * 2.5)); return base;
    }));
  }
  return finish(parts, H, 1);
}
function oak(lod, seed, birch) {
  const parts = []; const H = birch ? 8 : 7.5;
  parts.push(cyl(birch ? 0.1 : 0.2, birch ? 0.16 : 0.36, birch ? 5 : 3.4, lod ? 5 : 7, {}, (x, y) => (birch ? hexc(y % 0.7 < 0.1 ? '#2a2a2a' : '#d7d4c8', 1) : hexc(BARK, 0.9 + 0.2 * noise2(x * 5, y * 3)))));
  const n = lod ? 4 : 8; const rr = new RNG(seed);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283, d = i === 0 ? 0 : (birch ? 0.7 : 1.3), y = (birch ? 5.2 : 3.9) + (i === 0 ? 1.0 : rr.range(-0.3, 0.6)); const rad = (birch ? 1.1 : 1.9) * rr.range(0.85, 1.15);
    parts.push(blob(rad * (i === 0 ? 1 : rr.range(0.7, 1)), lod ? 0 : 2, seed + i, lod ? 0.22 : 0.42, { x: Math.cos(a * 1.7) * d * (i > 4 ? 1.4 : 1), y: y + (i > 4 ? 0.8 : 0), z: Math.sin(a * 1.7) * d * (i > 4 ? 1.4 : 1), flat: 0.8 }, (x, yy, z) => hexc(birch ? (noise2(x * 3, z * 3) > 0.1 ? '#79a83e' : '#5f8f30') : (noise2(x * 2.4, z * 2.4) > 0.05 ? '#5c9a30' : '#3f7a26'), 0.6 + 0.65 * (yy - y + rad) / (2 * rad) + 0.25 * noise2(x * 4, z * 4))));
  }
  return finish(parts, H, 1.1);
}
function palm(lod) {
  const parts = []; const segs = lod ? 4 : 7; let x = 0, y = 0;
  for (let i = 0; i < segs; i++) { const h = 6.2 / segs, a = i * 0.045; parts.push(cyl(0.16 - i * 0.008, 0.19 - i * 0.008, h + 0.05, 6, { x, y, rz: -a }, (px, py) => hexc('#8a6e50', 0.85 + 0.25 * noise2(px * 5, py * 6)))); x += Math.sin(a) * h * 0.9; y += Math.cos(a) * h; }
  const nf = lod ? 5 : 8;
  for (let i = 0; i < nf; i++) {
    const g = new THREE.PlaneGeometry(0.9, 4.2, 1, 6); g.deleteAttribute('uv'); const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) { const py = p.getY(k) + 2.1; const t = py / 4.2; p.setXYZ(k, p.getX(k) * (1 - t * 0.85), py, -t * t * 1.5); }
    g.computeVertexNormals(); tf(g, { x, y, ry: (i / nf) * 6.283, rx: -0.35 + (i % 2) * 0.2 });
    // doppelseitig: Rückseite
    const gb = g.clone(); gb.scale(1, 1, 1); const idx = gb.index.array; for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; } gb.computeVertexNormals();
    const pc = (xx, yy) => hexc('#4f8c33', 0.7 + 0.4 * Math.min(1, (yy - y) / 4));
    parts.push(paint(ni(g), pc), paint(ni(gb), pc));
  }
  return finish(parts, 9, 1.6);
}
function cactus(lod) {
  const parts = []; const col = (x, y) => hexc('#4f7a3f', 0.8 + 0.3 * noise2(x * 6, y * 2));
  parts.push(cyl(0.38, 0.42, 3.2, lod ? 6 : 10, {}, col)); parts.push(blob(0.4, 0, 3, 0.05, { y: 3.2 }, col));
  for (const [s, y] of [[1, 1.4], [-1, 1.9]]) { parts.push(cyl(0.2, 0.2, 0.9, 6, { x: s * 0.6, y, rz: Math.PI / 2 }, col)); parts.push(cyl(0.2, 0.22, 1.2, 6, { x: s * 1.05, y }, col)); parts.push(blob(0.2, 0, 4, 0.05, { x: s * 1.05, y: y + 1.2 }, col)); }
  return finish(parts, 4, 0.2);
}
function dead(lod) {
  const parts = []; const col = (x, y) => hexc('#6e6659', 0.75 + 0.3 * noise2(x * 4, y * 4));
  parts.push(cyl(0.08, 0.28, 4.4, 6, { rz: 0.04 }, col));
  const br = [[0.5, 2.0, 0.9], [-0.5, 2.8, -1.1], [0.2, 3.6, 0.6], [0.0, 1.4, 2.1]]; br.forEach(([a, y, s], i) => parts.push(cyl(0.02, 0.09, 1.7, 5, { y, rz: s, ry: a * 4 + i }, col)));
  return finish(parts, 5, 0.6);
}
function bush(lod, seed, dry) {
  const parts = []; const rr = new RNG(seed); const n = lod ? 2 : 4;
  for (let i = 0; i < n; i++) parts.push(blob(0.7 + rr.next() * 0.3, lod ? 0 : 1, seed + i, 0.3, { x: rr.range(-0.5, 0.5), y: 0.45, z: rr.range(-0.5, 0.5), flat: 0.75 }, (x, y, z) => hexc(dry ? '#9a8a52' : '#3d6b2a', 0.7 + 0.5 * y + 0.2 * noise2(x * 3, z * 3))));
  return finish(parts, 1.4, 0.8);
}
function rock(big, seed) {
  let g = new THREE.IcosahedronGeometry(1, big ? 2 : 1); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const k = 1 + 0.32 * noise2(x * 1.6 + seed, z * 1.6 + y * 0.8) + 0.12 * noise2(x * 4, z * 4 + y); p.setXYZ(i, x * k * 1.15, y * k * 0.7, z * k); }
  g.computeVertexNormals(); const ng = ni(g); ng.computeVertexNormals();
  paint(ng, (x, y, z) => hexc('#8a857b', 0.7 + 0.35 * noise2(x * 3, z * 3) + 0.15 * y));
  const gg = finish([ng], 2, 0); return gg;
}
function grass(tall, seed) {
  const parts = []; const rr = new RNG(seed); const n = tall ? 9 : 7;
  for (let i = 0; i < n; i++) {
    const g = new THREE.BufferGeometry(); const a = rr.range(0, 6.283), d = rr.range(0, 0.22), h = (tall ? 1.4 : 0.55) * rr.range(0.7, 1.2), w = tall ? 0.06 : 0.05, bend = rr.range(0.1, 0.35) * h;
    const cx = Math.cos(a) * d, cz = Math.sin(a) * d, dx = Math.cos(a + 1.5) * w, dz = Math.sin(a + 1.5) * w, bx = Math.cos(a) * bend, bz = Math.sin(a) * bend;
    const pos = new Float32Array([cx - dx, 0, cz - dz, cx + dx, 0, cz + dz, cx + bx * 0.4, h * 0.55, cz + bz * 0.4, cx + bx, h, cz + bz]);
    // zwei Dreiecke, beidseitig sichtbar durch zwei Windungen
    const idx = [0, 1, 2, 1, 3, 2, 0, 2, 1, 1, 2, 3];
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const base = tall ? '#7a7a3a' : '#5c8a2c', tip = tall ? '#b0a060' : '#9bbf4a';
    parts.push(paint(ni(g), (x, y) => { const t = Math.min(1, y / h); const c0 = hexc(base, 0.6 + 0.3 * rr.next()), c1 = hexc(tip, 1); return [c0[0] + (c1[0] - c0[0]) * t, c0[1] + (c1[1] - c0[1]) * t, c0[2] + (c1[2] - c0[2]) * t]; }));
  }
  const gg = finish(parts, tall ? 1.4 : 0.6, 1.0); return gg;
}
const BUILD = {
  pine: (l) => conifer(l, false, 1), spruce: (l) => conifer(l, true, 2), oak: (l) => oak(l, 5, false), birch: (l) => oak(l, 9, true), palm, cactus, dead,
  bush: (l) => bush(l, 3, false), dry: (l) => bush(l, 8, true), rock: () => rock(false, 3), boulder: () => rock(true, 7), grass: () => grass(false, 4), reed: () => grass(true, 6),
};
const geoCache = {};
export function vegGeo(name, lod) { const k = name + lod; return geoCache[k] || (geoCache[k] = BUILD[name](lod)); }

let vegMat = null;
export function vegMaterial() {
  if (vegMat) return vegMat;
  vegMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
  vegMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = shared.uTime; sh.uniforms.uWind = shared.uWind;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float sway; uniform float uTime; uniform float uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 ip = instanceMatrix[3].xyz;
        #else
          vec3 ip = vec3(0.0);
        #endif
        float ph = ip.x * 0.11 + ip.z * 0.13;
        float sw = sin(uTime * 1.4 + ph) * 0.6 + sin(uTime * 2.3 + ph * 2.1) * 0.3;
        transformed.x += sw * 0.28 * sway * uWind; transformed.z += cos(uTime * 1.1 + ph) * 0.18 * sway * uWind;`);
  };
  return vegMat;
}
export const NEAR_TREES = new Set(['pine', 'spruce', 'oak', 'birch', 'palm', 'cactus', 'dead']);
// Instanzen eines Chunks
export function buildVegMeshes(res, lod) {
  const meshes = [];
  if (!res.veg) return meshes;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (const [t, arr] of res.veg) {
    const name = VEG[t]; const n = arr.length / 5; const g = vegGeo(name, lod >= 1 ? 1 : 0);
    const im = new THREE.InstancedMesh(g, vegMaterial(), n);
    for (let i = 0; i < n; i++) {
      const s = arr[i * 5 + 3]; pos.set(arr[i * 5], arr[i * 5 + 1], arr[i * 5 + 2]); q.setFromAxisAngle(up, arr[i * 5 + 4]); sc.set(s, s * (name === 'grass' || name === 'reed' ? 1 : 0.92 + (i % 5) * 0.04), s);
      m4.compose(pos, q, sc); im.setMatrixAt(i, m4);
    }
    im.instanceMatrix.needsUpdate = true; im.castShadow = lod === 0 && name !== 'grass' && name !== 'reed'; im.receiveShadow = true; im.frustumCulled = true; im.userData.veg = name;
    // Bounding sphere für Chunk (Instanzen liegen relativ zum Chunk-Ursprung)
    im.computeBoundingSphere(); meshes.push(im);
  }
  return meshes;
}
