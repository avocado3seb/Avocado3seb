// Vegetation: prozedurale Bäume, Felsen, Gras – als Instanzen pro Terrain-Chunk
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RNG, noise2 } from './util.js';
import { VEG } from './chunkgen.js';
import { canvasTex } from './textures.js';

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
const withUV = (g) => { if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; };
// Baum mit zwei Materialgruppen: 0 = Stamm/Äste (massiv), 1 = Blatt-/Nadelkarten (Alpha-Textur)
function finishTree(wood, leaves, H, kind, swayK = 1) {
  const gw = mergeGeometries(wood.map(withUV), false), gl = mergeGeometries(leaves, false); const g = mergeGeometries([gw, gl], true);
  const p = g.attributes.position, s = new Float32Array(p.count); for (let i = 0; i < p.count; i++) { const t = Math.max(0, p.getY(i) / H); s[i] = t * t * swayK * (i >= gw.attributes.position.count ? 1.25 : 1); }
  g.setAttribute('sway', new THREE.BufferAttribute(s, 1)); g.computeBoundingSphere(); g.userData.leaf = kind; return g;
}
// Blattkarte: Quad mit nach außen zeigenden Normalen (weiche, volumige Beleuchtung der Krone)
function leafCard(cx, cy, cz, ox, oy, oz, size, rng, colFn) {
  const g = new THREE.PlaneGeometry(size, size); const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rng.range(-1.2, 1.2), rng.range(0, 6.283), rng.range(-0.6, 0.6))); g.applyQuaternion(q); g.translate(ox, oy, oz);
  const p = g.attributes.position, n = g.attributes.normal; const col = new Float32Array(p.count * 3); const uv = g.attributes.uv; const u0 = rng.int(2) * 0.5, v0 = rng.int(2) * 0.5;
  for (let i = 0; i < p.count; i++) { const dx = p.getX(i) - cx, dy = (p.getY(i) - cy) * 0.8, dz = p.getZ(i) - cz; const l = Math.hypot(dx, dy, dz) || 1; n.setXYZ(i, dx / l * 0.75 + 0, dy / l * 0.75 + 0.35, dz / l * 0.75); const c = colFn(p.getX(i), p.getY(i), p.getZ(i), dy / l); col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2]; uv.setXY(i, u0 + uv.getX(i) * 0.48 + 0.01, v0 + uv.getY(i) * 0.48 + 0.01); }
  n.needsUpdate = true; g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g.toNonIndexed();
}
function finish(parts, H, swayK = 1) {
  const g = mergeGeometries(parts, false); const p = g.attributes.position, s = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) { const t = Math.max(0, p.getY(i) / H); s[i] = t * t * swayK; }
  g.setAttribute('sway', new THREE.BufferAttribute(s, 1)); g.computeBoundingSphere(); return g;
}
const BARK = '#4a372a', BARK2 = '#6b5a4a';
function conifer(lod, snow, seed) {
  const rng = new RNG(seed + 3); const wood = [], leaves = []; const H = 12; wood.push(cyl(0.14, 0.34, H * 0.92, lod ? 6 : 9, {}, (x, y) => hexc(BARK, 0.85 + 0.25 * noise2(x * 5, y * 3))));
  const tiers = lod ? 7 : 15; for (let t = 0; t < tiers; t++) { const k = t / (tiers - 1); const y = 1.4 + k * (H - 2.0); const R = 2.8 * (1 - k * 0.88) + 0.35; const nArm = lod ? 6 : 9;
    for (let a = 0; a < nArm * 2; a++) { const cross = a >= nArm; const ang = ((a % nArm) / nArm) * 6.283 + t * 0.7 + rng.range(-0.2, 0.2); const len = R * rng.range(0.85, 1.15); const g = new THREE.PlaneGeometry(len, len * 0.95); g.translate(len / 2, 0, 0); g.rotateX(cross ? rng.range(-0.3, 0.3) : Math.PI / 2 + rng.range(-0.15, 0.15)); g.rotateZ(-0.35 - 0.25 * k); g.rotateY(-ang); g.translate(0, y, 0);
      const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv; const col = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const dx = p.getX(i), dz = p.getZ(i); const l = Math.hypot(dx, dz) || 1; n.setXYZ(i, dx / l * 0.6, 0.75, dz / l * 0.6); const c = snow && rng.next() < 0.5 ? [0.85, 0.88, 0.92] : hexc(t % 2 ? '#2f5a34' : '#3a6a3c', 0.6 + 0.5 * (1 - k) * 0 + 0.35 + 0.15 * noise2(dx * 3, y)); col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2]; uv.setXY(i, uv.getX(i), uv.getY(i)); }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); leaves.push(g.toNonIndexed()); } }
  return finishTree(wood, leaves, H, snow ? 'needleSnow' : 'needle', 0.8);
}
function coniferOld(lod, snow, seed) {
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
  const rng = new RNG(seed); const wood = []; const leaves = []; const H = birch ? 9 : 8.5; const trunkH = birch ? 5.4 : 3.8;
  wood.push(cyl(birch ? 0.11 : 0.22, birch ? 0.17 : 0.4, trunkH + 0.6, lod ? 6 : 9, {}, (x, y) => (birch ? hexc((y * 7) % 1 < 0.12 ? '#2a2a2a' : '#dcd8cc', 1) : hexc(BARK, 0.85 + 0.25 * noise2(x * 6, y * 3)))));
  const nb = lod ? 3 : 6; for (let i = 0; i < nb; i++) { const a = (i / nb) * 6.283 + rng.range(-0.3, 0.3); const L = rng.range(1.3, 2.2); const y = trunkH * rng.range(0.7, 1.05); wood.push(cyl(0.03, birch ? 0.06 : 0.1, L, 5, { y, rz: Math.cos(a) * 0.95, rx: -Math.sin(a) * 0.95 }, () => hexc(birch ? '#cfcac0' : BARK, 0.9))); }
  const cy = trunkH + (birch ? 1.6 : 1.9), rx = birch ? 1.6 : 2.6, ry = birch ? 2.4 : 2.1; const nCards = lod ? 18 : 70; const base = birch ? ['#7fae45', '#93be52', '#6a9a3a'] : ['#4f8a2c', '#5f9a34', '#3f7426', '#6aa23c'];
  for (let i = 0; i < nCards; i++) { let x, y, z; do { x = rng.range(-1, 1); y = rng.range(-1, 1); z = rng.range(-1, 1); } while (x * x + y * y + z * z > 1); const r = 0.55 + 0.45 * Math.cbrt(rng.next()); x *= rx * r; y *= ry * r * 0.85; z *= rx * r;
    const pick = base[rng.int(base.length)]; leaves.push(leafCard(0, cy, 0, x, cy + y, z, (lod ? 2.2 : 1.55) * rng.range(0.8, 1.2), rng, (px, py, pz, up) => hexc(pick, 0.55 + 0.5 * (up * 0.5 + 0.5) + 0.12 * noise2(px * 2, pz * 2)))); }
  return finishTree(wood, leaves, H, 'broad', 1.1);
}
function oakOld(lod, seed, birch) {
  const parts = []; const H = birch ? 8 : 7.5;
  parts.push(cyl(birch ? 0.1 : 0.2, birch ? 0.16 : 0.36, birch ? 5 : 3.4, lod ? 5 : 7, {}, (x, y) => (birch ? hexc(y % 0.7 < 0.1 ? '#2a2a2a' : '#d7d4c8', 1) : hexc(BARK, 0.9 + 0.2 * noise2(x * 5, y * 3)))));
  const n = lod ? 5 : 16; const rr = new RNG(seed);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283, d = i === 0 ? 0 : (birch ? 0.7 : 1.3), y = (birch ? 5.2 : 3.9) + (i === 0 ? 1.0 : rr.range(-0.3, 0.6)); const rad = (birch ? 1.1 : 1.9) * rr.range(0.85, 1.15);
    const cl = i > 0; const ca = rr.range(0, 6.283), cd = cl ? rr.range(0.7, 1.9) : 0, ch = cl ? rr.range(-0.5, 1.5) : 1; parts.push(blob(cl ? rr.range(0.55, 0.95) : rad * 0.9, lod ? 0 : 1, seed + i, lod ? 0.22 : 0.45, { x: Math.cos(ca) * cd, y: y + ch, z: Math.sin(ca) * cd, flat: 0.82 }, (x, yy, z) => hexc(birch ? (noise2(x * 3, z * 3) > 0.1 ? '#79a83e' : '#5f8f30') : (noise2(x * 2.4, z * 2.4) > 0.05 ? '#5c9a30' : '#3f7a26'), 0.6 + 0.65 * (yy - y + rad) / (2 * rad) + 0.25 * noise2(x * 4, z * 4))));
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
  const rng = new RNG(seed + 11); const wood = [cyl(0.03, 0.06, 0.5, 4, {}, () => hexc(BARK, 0.9))]; const leaves = []; const n = lod ? 10 : 30; const pal = dry ? ['#9a8a52', '#8a7a44', '#a89a5c'] : ['#3f6e2a', '#4d7f30', '#5a8c36'];
  for (let i = 0; i < n; i++) { let x, y, z; do { x = rng.range(-1, 1); y = rng.range(0, 1); z = rng.range(-1, 1); } while (x * x + y * y + z * z > 1); const pick = pal[rng.int(pal.length)]; leaves.push(leafCard(0, 0.35, 0, x * 0.95, 0.25 + y * 0.9, z * 0.95, (lod ? 1.1 : 0.75) * rng.range(0.8, 1.2), rng, (px, py, pz, up) => hexc(pick, 0.55 + 0.5 * (up * 0.5 + 0.5)))); }
  return finishTree(wood, leaves, 1.4, 'broad', 0.8);
}
function bushOld(lod, seed, dry) {
  const parts = []; const rr = new RNG(seed); const n = lod ? 2 : 4;
  for (let i = 0; i < n; i++) parts.push(blob(0.7 + rr.next() * 0.3, lod ? 0 : 1, seed + i, 0.3, { x: rr.range(-0.5, 0.5), y: 0.45, z: rr.range(-0.5, 0.5), flat: 0.75 }, (x, y, z) => hexc(dry ? '#9a8a52' : '#3d6b2a', 0.7 + 0.5 * y + 0.2 * noise2(x * 3, z * 3))));
  return finish(parts, 1.4, 0.8);
}
function rock(big, seed) {
  let g = new THREE.IcosahedronGeometry(1, big ? 2 : 1); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const k = 1 + 0.32 * noise2(x * 1.6 + seed, z * 1.6 + y * 0.8) + 0.12 * noise2(x * 4, z * 4 + y); p.setXYZ(i, x * k * 1.15, y * k * 0.7, z * k); }
  g.computeVertexNormals(); const ng = ni(g); ng.computeVertexNormals();
  paint(ng, (x, y, z) => hexc(y > 0.35 ? '#7d786e' : '#6a665e', 0.62 + 0.3 * noise2(x * 3, z * 3) + 0.12 * y + 0.18 * noise2(x * 9, y * 9)));
  const gg = finish([ng], 2, 0); return gg;
}
function grass(tall, seed) {
  const parts = []; const rr = new RNG(seed); const n = tall ? 10 : 14;
  for (let i = 0; i < n; i++) {
    const g = new THREE.BufferGeometry(); const a = rr.range(0, 6.283), d = rr.range(0, 0.22), h = (tall ? 1.4 : 0.5) * rr.range(0.55, 1.25), w = tall ? 0.05 : 0.04, bend = rr.range(0.1, 0.35) * h;
    const cx = Math.cos(a) * d, cz = Math.sin(a) * d, dx = Math.cos(a + 1.5) * w, dz = Math.sin(a + 1.5) * w, bx = Math.cos(a) * bend, bz = Math.sin(a) * bend;
    const pos = new Float32Array([cx - dx, 0, cz - dz, cx + dx, 0, cz + dz, cx + bx * 0.4, h * 0.55, cz + bz * 0.4, cx + bx, h, cz + bz]);
    // zwei Dreiecke, beidseitig sichtbar durch zwei Windungen
    const idx = [0, 1, 2, 1, 3, 2, 0, 2, 1, 1, 2, 3];
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const base = tall ? '#6f6f36' : (rr.next() < 0.3 ? '#55702a' : '#46702a'), tip = tall ? '#b8a868' : (rr.next() < 0.35 ? '#c2b866' : '#8fb24a');
    parts.push(paint(ni(g), (x, y) => { const t = Math.min(1, y / h); const c0 = hexc(base, 0.6 + 0.3 * rr.next()), c1 = hexc(tip, 1); return [c0[0] + (c1[0] - c0[0]) * t, c0[1] + (c1[1] - c0[1]) * t, c0[2] + (c1[2] - c0[2]) * t]; }));
  }
  const gg = finish(parts, tall ? 1.4 : 0.6, 1.0); return gg;
}
// ---- Bodendetails: Blumen, Äste, Kiesel, Farn, Stumpf, Totholz
function flower(color, center, seed) {
  const parts = []; const rr = new RNG(seed);
  for (let i = 0; i < 5; i++) {
    const a = rr.range(0, 6.283), d = rr.range(0, 0.2), h = rr.range(0.28, 0.5); const x = Math.cos(a) * d, z = Math.sin(a) * d;
    parts.push(cyl(0.008, 0.012, h, 4, { x, z }, () => hexc('#4f7a2c', 0.9)));
    const pet = new THREE.CircleGeometry(0.055 + rr.next() * 0.02, 7); pet.deleteAttribute('uv'); tf(pet, { x, y: h + 0.01, z, rx: -Math.PI / 2 + rr.range(-0.4, 0.4), rz: rr.range(0, 6) }); parts.push(paint(ni(pet), () => hexc(color, 0.85 + 0.3 * rr.next())));
    const mid = new THREE.CircleGeometry(0.02, 5); mid.deleteAttribute('uv'); tf(mid, { x, y: h + 0.016, z, rx: -Math.PI / 2 }); parts.push(paint(ni(mid), () => hexc(center, 1)));
  }
  return finish(parts, 0.6, 1.4);
}
function stick(seed) { const rr = new RNG(seed); const parts = [cyl(0.018, 0.035, 1.4, 5, { rz: Math.PI / 2 - 0.08, y: 0.03 }, (x) => hexc('#5a4630', 0.8 + 0.3 * noise2(x * 9, 1)))]; parts.push(cyl(0.008, 0.016, 0.5, 4, { x: 0.3, y: 0.05, rz: Math.PI / 2 - 0.7, ry: 0.5 }, () => hexc('#6a5438', 1))); return finish(parts, 0.3, 0); }
function pebbles(seed) { const rr = new RNG(seed); const parts = []; for (let i = 0; i < 6; i++) parts.push(blob(rr.range(0.05, 0.13), 0, seed + i, 0.35, { x: rr.range(-0.35, 0.35), y: 0.03, z: rr.range(-0.35, 0.35), flat: 0.6 }, (x, y, z) => hexc(rr.next() > 0.5 ? '#8d887e' : '#6f6b63', 0.8 + 0.4 * noise2(x * 20, z * 20)))); return finish(parts, 0.2, 0); }
function fern(seed) {
  const parts = []; const rr = new RNG(seed); const n = 9;
  for (let i = 0; i < n; i++) { const g = new THREE.PlaneGeometry(0.22, 0.95, 1, 5); g.deleteAttribute('uv'); const p = g.attributes.position; for (let k = 0; k < p.count; k++) { const py = p.getY(k) + 0.475; const t = py / 0.95; p.setXYZ(k, p.getX(k) * (1 - t * 0.9) * (1 + 0.4 * Math.sin(t * 25)), py * (1 - 0.25 * t), -t * t * 0.55); } g.computeVertexNormals(); tf(g, { ry: (i / n) * 6.283 + rr.range(-0.2, 0.2), rx: -0.25 + rr.range(-0.15, 0.15) }); const gb = g.clone(); const ix = gb.index.array; for (let k = 0; k < ix.length; k += 3) { const t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; } gb.computeVertexNormals(); const pc = (x, y) => hexc('#3f7a2a', 0.7 + 0.5 * Math.min(1, y / 0.9)); parts.push(paint(ni(g), pc), paint(ni(gb), pc)); }
  return finish(parts, 0.9, 1.5);
}
function stump(seed) { const parts = [cyl(0.28, 0.4, 0.55, 9, {}, (x, y) => hexc('#4a372a', 0.8 + 0.3 * noise2(x * 8, y * 5)))]; const top = new THREE.CircleGeometry(0.28, 9); top.deleteAttribute('uv'); tf(top, { y: 0.552, rx: -Math.PI / 2 }); parts.push(paint(ni(top), (x, y, z) => hexc(Math.hypot(x, z) % 0.08 < 0.04 ? '#b58a58' : '#9b7345', 1))); for (let i = 0; i < 4; i++) parts.push(cyl(0.05, 0.1, 0.35, 5, { x: Math.cos(i * 1.6) * 0.33, z: Math.sin(i * 1.6) * 0.33, rz: Math.cos(i * 1.6) * 0.8, rx: -Math.sin(i * 1.6) * 0.8, y: -0.05 }, () => hexc('#4a372a', 0.85))); return finish(parts, 0.6, 0); }
function fallenLog(seed) { const parts = [cyl(0.2, 0.26, 3.4, 8, { rz: Math.PI / 2, y: 0.22 }, (x, y) => hexc('#4f3d2c', 0.8 + 0.3 * noise2(x * 5, y * 7))), cyl(0.05, 0.09, 1.0, 5, { x: 0.5, y: 0.5, rz: 0.9, ry: 1 }, () => hexc('#5a4630', 1))]; return finish(parts, 0.6, 0); }
const BUILD = {
  flowerY: () => flower('#ffd21f', '#d98a00', 11), flowerW: () => flower('#f4f4ef', '#e8c33a', 12), flowerP: () => flower('#b46bd8', '#ffe27a', 13), stick: () => stick(3), pebble: () => pebbles(5), fern: () => fern(7), stump: () => stump(2), log: () => fallenLog(4),
  pine: (l) => conifer(l, false, 1), spruce: (l) => conifer(l, true, 2), oak: (l) => oak(l, 5, false), birch: (l) => oak(l, 9, true), palm, cactus, dead,
  bush: (l) => bush(l, 3, false), dry: (l) => bush(l, 8, true), rock: () => rock(false, 3), boulder: () => rock(true, 7), grass: () => grass(false, 4), reed: () => grass(true, 6),
};
const geoCache = {};
export function vegGeo(name, lod) { const k = name + lod; return geoCache[k] || (geoCache[k] = BUILD[name](lod)); }

// Blatt-/Nadeltexturen (prozedural, mit Alpha); Ecke (0,0) bleibt deckend für Stamm-UVs
function leafTexture(kind) {
  return canvasTex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h); const rng = new RNG(kind.length * 31 + 7);
    if (kind === 'broad') { for (let q = 0; q < 4; q++) { const ox = (q % 2) * 128, oy = (q >> 1) * 128; for (let i = 0; i < 46; i++) { const x = ox + 64 + rng.range(-46, 46) * Math.sqrt(rng.next()), y = oy + 64 + rng.range(-46, 46) * Math.sqrt(rng.next()); const l = rng.range(9, 16); const a = rng.range(0, 6.283); const sh = rng.range(0.7, 1.15); g.fillStyle = `rgb(${(150 * sh) | 0},${(205 * sh) | 0},${(120 * sh) | 0})`; g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.ellipse(0, 0, l, l * 0.48, 0, 0, 6.283); g.fill(); g.strokeStyle = 'rgba(40,70,20,0.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-l, 0); g.lineTo(l, 0); g.stroke(); g.restore(); } } }
    else { g.fillStyle = 'rgba(0,0,0,0)'; for (let i = 0; i < 44; i++) { const y = rng.range(6, h - 6); const x0 = rng.range(0, w * 0.3), x1 = w - rng.range(0, w * 0.2); g.strokeStyle = 'rgb(90,70,50)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y + rng.range(-8, 8)); g.stroke(); for (let x = x0; x < x1; x += 3) { const sh = rng.range(0.75, 1.15); g.strokeStyle = kind === 'needleSnow' && rng.next() < 0.35 ? '#f2f6fa' : `rgb(${(110 * sh) | 0},${(170 * sh) | 0},${(120 * sh) | 0})`; g.lineWidth = 2.2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + rng.range(-3, 6), y + rng.range(-16, 16)); g.stroke(); } } }
    g.fillStyle = '#a0a0a0'; g.fillRect(0, h - 3, 3, 3); g.fillRect(0, 0, 3, 3);
  });
}
const leafMats = {};
function applySway(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = shared.uTime; sh.uniforms.uWind = shared.uWind;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float sway; uniform float uTime; uniform float uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 ip = instanceMatrix[3].xyz;
        #else
          vec3 ip = vec3(0.0);
        #endif
        float ph = ip.x * 0.11 + ip.z * 0.13 + position.y * 0.35;
        float sw = sin(uTime * 1.4 + ph) * 0.6 + sin(uTime * 2.3 + ph * 2.1) * 0.3 + sin(uTime * 6.1 + position.x * 3.0 + position.z * 2.0) * 0.12;
        transformed.x += sw * 0.28 * sway * uWind; transformed.z += cos(uTime * 1.1 + ph) * 0.18 * sway * uWind;`);
  };
  return mat;
}
export function leafMaterial(kind) {
  if (leafMats[kind]) return leafMats[kind]; const map = leafTexture(kind); map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
  const m = applySway(new THREE.MeshStandardMaterial({ map, alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true, roughness: 0.82, metalness: 0 })); m.userData.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.42 }); return (leafMats[kind] = m);
}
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
const SMALL = new Set(['grass', 'reed', 'flowerY', 'flowerW', 'flowerP', 'stick', 'pebble', 'fern']);
export const NEAR_TREES = new Set(['pine', 'spruce', 'oak', 'birch', 'palm', 'cactus', 'dead']);
// Instanzen eines Chunks
export function buildVegMeshes(res, lod) {
  const meshes = [];
  if (!res.veg) return meshes;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (const [t, arr] of res.veg) {
    const name = VEG[t]; const n = arr.length / 5; const g = vegGeo(name, lod >= 1 ? 1 : 0);
    const lm = g.userData.leaf ? leafMaterial(g.userData.leaf) : null; const im = new THREE.InstancedMesh(g, lm ? [vegMaterial(), lm] : vegMaterial(), n); if (lm) im.customDepthMaterial = lm.userData.depth;
    for (let i = 0; i < n; i++) {
      const s = arr[i * 5 + 3]; pos.set(arr[i * 5], arr[i * 5 + 1], arr[i * 5 + 2]); q.setFromAxisAngle(up, arr[i * 5 + 4]); sc.set(s, s * (SMALL.has(name) ? 1 : 0.92 + (i % 5) * 0.04), s);
      m4.compose(pos, q, sc); im.setMatrixAt(i, m4);
    }
    im.instanceMatrix.needsUpdate = true; im.castShadow = lod === 0 && !SMALL.has(name); im.receiveShadow = true; im.frustumCulled = true; im.userData.veg = name;
    // Bounding sphere für Chunk (Instanzen liegen relativ zum Chunk-Ursprung)
    im.computeBoundingSphere(); meshes.push(im);
  }
  return meshes;
}
