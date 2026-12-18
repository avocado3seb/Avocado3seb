// Baut aus dem Arena-Raster eine 3D-Szene: Boden-Textur, instanzierte Wände je Welt, Büsche, Wasser/Lava, Pads, Plattformen
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { T, platPos } from '../sim/arena.js';
import { RNG, hashStr } from '../util.js';

const col = (c) => new THREE.Color(c);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

// ---- Geometrie-Bausteine mit Vertexfarben ------------------------------------------------------------
function part(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const g = geo.clone();
  g.applyMatrix4(_m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz)));
  const c = col(color), n = g.attributes.position.count, arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  if (g.index) g.toNonIndexed && (void 0);
  return g;
}
const unindex = (g) => (g.index ? g.toNonIndexed() : g);
const BX = new THREE.BoxGeometry(1, 1, 1), CY = new THREE.CylinderGeometry(0.5, 0.5, 1, 12), CO = new THREE.ConeGeometry(0.5, 1, 10), SP = new THREE.SphereGeometry(0.5, 10, 8), OC = new THREE.OctahedronGeometry(0.5), DO = new THREE.DodecahedronGeometry(0.5), TO = new THREE.TorusGeometry(0.5, 0.12, 6, 14);
const B = (c, x, y, z, w, h, d, ry = 0) => part(BX, c, x, y, z, 0, ry, 0, w, h, d);
const C = (c, x, y, z, w, h, d) => part(CY, c, x, y, z, 0, 0, 0, w, h, d);
const K = (c, x, y, z, w, h, d, rz = 0) => part(CO, c, x, y, z, 0, 0, rz, w, h, d);
const S = (c, x, y, z, w, h, d) => part(SP, c, x, y, z, 0, 0, 0, w, h, d);

const shade = (c, k) => { const o = col(c); o.multiplyScalar(k); return '#' + o.getHexString(); };
const lite = (c, k) => { const o = col(c); o.lerp(col('#ffffff'), k); return '#' + o.getHexString(); };

// Ein Wandstück mit der Grundfläche 1×1 (Mitte bei 0,0). h = Höhenfaktor
export function wallGeo(kind, c, v = 0) {
  const d = shade(c, 0.78), l = lite(c, 0.25);
  let parts;
  switch (kind) {
    case 'cactus': parts = [C('#4fa34a', 0, 0.5, 0, 0.42, 1.0, 0.42), S('#5fb85a', 0, 1.0, 0, 0.46, 0.34, 0.46), C('#4fa34a', 0.3, 0.55, 0, 0.2, 0.5, 0.2), S('#5fb85a', 0.3, 0.8, 0, 0.22, 0.22, 0.22), C('#4fa34a', -0.28, 0.4, 0, 0.18, 0.4, 0.18), B('#d9a066', 0, 0.1, 0, 0.9, 0.2, 0.9)]; break;
    case 'tree': parts = [C('#6b4a2a', 0, 0.45, 0, 0.26, 0.9, 0.26), S(c, 0, 1.15, 0, 0.95, 0.85, 0.95), S(l, 0.12, 1.4, 0.1, 0.6, 0.5, 0.6), S(d, -0.2, 1.0, -0.1, 0.5, 0.5, 0.5)]; break;
    case 'pine': parts = [C('#5b3a1f', 0, 0.2, 0, 0.16, 0.4, 0.16), K(c, 0, 0.7, 0, 0.9, 0.7, 0.9), K(l, 0, 1.15, 0, 0.7, 0.6, 0.7), K('#ffffff', 0, 1.55, 0, 0.4, 0.45, 0.4)]; break;
    case 'palm': parts = [C('#a9713a', 0.05, 0.6, 0, 0.14, 1.2, 0.14), ...[0, 1, 2, 3, 4].map((i) => part(SP, i % 2 ? '#3fae4a' : '#58c85a', Math.cos(i * 1.26) * 0.35 + 0.05, 1.25, Math.sin(i * 1.26) * 0.35, 0, 0, 0, 0.6, 0.12, 0.28)), S('#7a5230', 0.05, 1.18, 0, 0.18, 0.18, 0.18)]; break;
    case 'rock': parts = [part(DO, c, 0, 0.42, 0, 0, v * 1.7, 0, 1.0, 0.9, 0.95), part(DO, d, 0.22, 0.2, -0.2, 0.3, 0, 0, 0.55, 0.45, 0.5), part(OC, l, -0.2, 0.65, 0.1, 0, 0.4, 0, 0.4, 0.3, 0.4)]; break;
    case 'ice': parts = [part(OC, c, 0, 0.55, 0, 0, v, 0, 0.9, 1.5, 0.9), part(OC, l, 0.25, 0.3, 0.2, 0, 0.7, 0, 0.5, 0.9, 0.5), part(OC, d, -0.25, 0.25, -0.2, 0, 0.2, 0, 0.45, 0.7, 0.45)]; break;
    case 'crystal': parts = [K(c, 0, 0.65, 0, 0.55, 1.3, 0.55), K(l, 0.28, 0.4, 0.15, 0.35, 0.8, 0.35, -0.2), K(d, -0.26, 0.35, -0.12, 0.3, 0.7, 0.3, 0.2), B(d, 0, 0.06, 0, 0.9, 0.12, 0.9)]; break;
    case 'house': parts = [B(c, 0, 0.45, 0, 0.92, 0.9, 0.92), part(CO, d, 0, 1.12, 0, 0, Math.PI / 4, 0, 1.25, 0.5, 1.25), B(l, 0.2, 0.55, 0.47, 0.22, 0.26, 0.04), B('#ffe9a0', -0.2, 0.55, 0.47, 0.2, 0.24, 0.04)]; break;
    case 'metal': parts = [B(c, 0, 0.5, 0, 0.96, 1.0, 0.96), B(l, 0, 1.01, 0, 0.8, 0.06, 0.8), B(d, 0, 0.5, 0.49, 0.9, 0.12, 0.02), B(d, 0, 0.8, 0.49, 0.9, 0.12, 0.02), S('#ffffff', 0.35, 0.3, 0.49, 0.1, 0.1, 0.05)]; break;
    case 'brick': parts = [B(c, 0, 0.5, 0, 0.98, 1.0, 0.98), ...[-0.33, 0, 0.33].map((x) => B(l, x, 1.08, 0.38, 0.22, 0.16, 0.2)), ...[-0.33, 0, 0.33].map((x) => B(l, x, 1.08, -0.38, 0.22, 0.16, 0.2)), B(d, 0, 0.3, 0.5, 0.98, 0.02, 0.02), B(d, 0, 0.7, 0.5, 0.98, 0.02, 0.02)]; break;
    case 'barrel': parts = [C(c, 0, 0.45, 0, 0.8, 0.9, 0.8), C(d, 0, 0.22, 0, 0.84, 0.08, 0.84), C(d, 0, 0.68, 0, 0.84, 0.08, 0.84), C(l, 0, 0.91, 0, 0.7, 0.03, 0.7)]; break;
    case 'coral': parts = [K(c, 0, 0.6, 0, 0.35, 1.2, 0.35), K(l, 0.3, 0.45, 0.1, 0.25, 0.9, 0.25, -0.35), K(d, -0.3, 0.4, 0, 0.25, 0.8, 0.25, 0.35), S(l, 0, 1.25, 0, 0.25, 0.25, 0.25)]; break;
    case 'toy': parts = [B(c, 0, 0.45, 0, 0.9, 0.9, 0.9, v * 0.5), C(l, 0.2, 1.0, 0.2, 0.22, 0.14, 0.22), C(l, -0.2, 1.0, -0.2, 0.22, 0.14, 0.22), C(l, 0.2, 1.0, -0.2, 0.22, 0.14, 0.22), C(l, -0.2, 1.0, 0.2, 0.22, 0.14, 0.22)]; break;
    case 'candy': parts = [C(c, 0, 0.55, 0, 0.7, 1.1, 0.7), C('#ffffff', 0, 0.3, 0, 0.72, 0.16, 0.72), C('#ffffff', 0, 0.6, 0, 0.72, 0.16, 0.72), C('#ffffff', 0, 0.9, 0, 0.72, 0.16, 0.72), S(l, 0, 1.12, 0, 0.7, 0.3, 0.7)]; break;
    case 'pillar': parts = [B(d, 0, 0.07, 0, 0.9, 0.14, 0.9), C(c, 0, 0.65, 0, 0.62, 1.0, 0.62), B(l, 0, 1.22, 0, 0.86, 0.14, 0.86)]; break;
    case 'tomb': parts = [B(c, 0, 0.35, 0, 0.8, 0.7, 0.35), C(c, 0, 0.7, 0, 0.8, 0.35, 0.35), B(d, 0, 0.12, 0, 0.9, 0.12, 0.6)]; parts[1].rotateX(Math.PI / 2); break;
    case 'pipe': parts = [C(c, 0, 0.5, 0, 0.6, 1.0, 0.6), C(d, 0, 0.2, 0, 0.74, 0.12, 0.74), C(d, 0, 0.8, 0, 0.74, 0.12, 0.74), C(l, 0, 1.02, 0, 0.45, 0.06, 0.45)]; break;
    case 'dome': parts = [part(SP, c, 0, 0.1, 0, 0, 0, 0, 1.4, 1.5, 1.4), B(d, 0, 0.08, 0, 0.98, 0.16, 0.98), S('#bfe8ff', 0.15, 0.55, 0.3, 0.3, 0.3, 0.2)]; break;
    case 'wood': parts = [B(c, 0, 0.5, 0, 0.95, 1.0, 0.95), B(d, 0, 0.5, 0.48, 0.95, 0.08, 0.02), B(d, 0, 0.25, 0.48, 0.95, 0.08, 0.02), B(d, 0, 0.75, 0.48, 0.95, 0.08, 0.02), part(CO, d, 0, 1.15, 0, 0, Math.PI / 4, 0, 1.2, 0.35, 1.2)]; break;
    case 'crate': parts = [B(c, 0, 0.45, 0, 0.86, 0.9, 0.86), B(d, 0, 0.45, 0, 0.92, 0.1, 0.92), B(d, 0, 0.45, 0, 0.1, 0.92, 0.92), B(l, 0, 0.91, 0, 0.7, 0.03, 0.7)]; break;
    default: parts = [B(c, 0, 0.5, 0, 0.98, 1.0, 0.98), B(l, 0, 1.01, 0, 0.88, 0.05, 0.88), B(d, 0, 0.06, 0, 1.0, 0.12, 1.0)];
  }
  return mergeGeometries(parts.map(unindex), false);
}

const BUSH_GEO = (() => {
  const w = '#d8d8d8', l = '#ffffff', d = '#a8a8a8';
  return mergeGeometries([S(d, 0, 0.3, 0, 0.95, 0.7, 0.95), S(w, 0.2, 0.55, 0.15, 0.6, 0.55, 0.6), S(l, -0.2, 0.62, -0.1, 0.55, 0.5, 0.55), S(w, 0.0, 0.8, 0.0, 0.45, 0.4, 0.45), S(l, -0.25, 0.4, 0.28, 0.4, 0.36, 0.4), S(w, 0.28, 0.35, -0.26, 0.42, 0.38, 0.42)].map(unindex), false);
})();

// ---- Texturen -------------------------------------------------------------------------------------
function ripple(c1, c2) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d');
  g.fillStyle = c1; g.fillRect(0, 0, 128, 128); g.strokeStyle = c2; g.lineWidth = 3; g.globalAlpha = 0.5;
  for (let i = 0; i < 6; i++) { g.beginPath(); for (let x = 0; x <= 128; x += 8) { const y = i * 22 + 8 + Math.sin((x / 128) * Math.PI * 2 + i) * 5; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
const HAZ = new Set([T.WATER, T.LAVA, T.VOID]);

function floorTexture(arena, th) {
  const PX = 32, W = arena.w * PX, H = arena.h * PX;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  const rng = new RNG(hashStr(arena.name + arena.w));
  const [f1, f2] = th.night ? th.floor.map((c) => shade(c, 2.1)) : th.floor;
  for (let y = 0; y < arena.h; y++) for (let x = 0; x < arena.w; x++) {
    const t = arena.t[y * arena.w + x];
    if (HAZ.has(t)) { g.clearRect(x * PX, y * PX, PX, PX); continue; }
    g.fillStyle = (x + y) % 2 ? f1 : f2; g.fillRect(x * PX, y * PX, PX, PX);
    if (t === T.ICE) { g.fillStyle = 'rgba(190,235,255,0.75)'; g.fillRect(x * PX, y * PX, PX, PX); g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x * PX + 5, y * PX + 25); g.lineTo(x * PX + 24, y * PX + 6); g.stroke(); }
    // Körnung & Deko
    for (let i = 0; i < 3; i++) { g.fillStyle = `rgba(${rng.next() < 0.5 ? '255,255,255' : '0,0,0'},0.06)`; g.beginPath(); g.arc(x * PX + rng.next() * PX, y * PX + rng.next() * PX, 1 + rng.next() * 3, 0, 6.3); g.fill(); }
    if (rng.next() < 0.05 && t === T.FLOOR) { const dx = x * PX + 6 + rng.next() * 20, dy = y * PX + 6 + rng.next() * 20; g.fillStyle = th.deco[0] === 'flower' ? ['#ffffff', '#ffd23c', '#ff8ac4'][rng.int(3)] : 'rgba(0,0,0,0.18)'; g.beginPath(); g.arc(dx, dy, 2.5, 0, 6.3); g.fill(); }
    if (t === T.RAISED) { g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x * PX, y * PX, PX, PX); }
    if (t === T.BUSH || t === T.SECRET) { g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(x * PX, y * PX, PX, PX); }
  }
  // Ränder an Gefahrenfeldern abdunkeln
  g.fillStyle = 'rgba(0,0,0,0.22)';
  for (let y = 0; y < arena.h; y++) for (let x = 0; x < arena.w; x++) if (!HAZ.has(arena.t[y * arena.w + x])) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = arena.get(x + dx, y + dy); if (HAZ.has(n)) { const rx = dx > 0 ? x * PX + PX - 5 : x * PX, ry = dy > 0 ? y * PX + PX - 5 : y * PX; g.fillRect(dx ? rx : x * PX, dy ? ry : y * PX, dx ? 5 : PX, dy ? 5 : PX); } }
  }
  // Mittellinie / Spielfeldmarkierungen für Teammodi
  if (arena.sym !== 'none' && arena.kind === 'team') { g.strokeStyle = 'rgba(255,255,255,0.09)'; g.lineWidth = 4; g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, H); g.stroke(); g.beginPath(); g.arc(W / 2, H / 2, 3.2 * PX, 0, 6.3); g.stroke(); }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.generateMipmaps = true;
  return tex;
}

export class ArenaView {
  constructor(arena, opts = {}) {
    this.arena = arena; this.th = arena.theme; this.group = new THREE.Group(); this.ver = -1; this.low = !!opts.low;
    this.dyn = {}; this.statics = new THREE.Group(); this.group.add(this.statics);
    this.mats = {};
    this.buildOnce();
    this.rebuild();
  }
  buildOnce() {
    const { arena: a, th } = this;
    const water = th.hazardColor || (th.hazard === 'lava' || a.themeId === 'candy' ? null : null);
    this.waterTex = ripple('#2f8fe0', '#bfe6ff'); this.lavaTex = ripple('#d8400a', '#ffc040'); this.voidTex = ripple('#0a0620', '#6a4cff');
    this.waterTex.repeat.set(1, 1); this.lavaTex.repeat.set(1, 1);
    // Boden
    this.floorMat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, alphaTest: 0.5 });
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(a.w, a.h), this.floorMat);
    this.floor.rotation.x = -Math.PI / 2; this.floor.position.set(a.w / 2, 0, a.h / 2); this.floor.receiveShadow = true;
    this.group.add(this.floor);
    // Umgebung außerhalb
    const outer = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: shade(th.floor[0], 0.62), roughness: 1 }));
    outer.rotation.x = -Math.PI / 2; outer.position.set(a.w / 2, -0.04, a.h / 2); outer.receiveShadow = true; this.group.add(outer);
    // Wasser/Lava/Leere (Unterböden)
    const hz = (tex, base, emis, y) => { const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.25, metalness: 0.1, emissive: emis, emissiveIntensity: emis ? 0.55 : 0, color: base }); return m; };
    this.mats.water = hz(this.waterTex, 0xffffff, 0x000000); this.mats.lava = hz(this.lavaTex, 0xffffff, 0xff4a10); this.mats.void = hz(this.voidTex, 0xffffff, 0x2a1a8a);
    this.mats.wall = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.08 });
    this.mats.glow = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, emissive: new THREE.Color(th.wallC[0]), emissiveIntensity: 0.55 });
    this.mats.bush = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
    this.mats.bushTr = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, transparent: true, opacity: 0.55 });
    this.mats.pad = new THREE.MeshStandardMaterial({ color: 0xffe14a, emissive: 0xffa000, emissiveIntensity: 0.8, roughness: 0.3 });
    this.mats.boost = new THREE.MeshStandardMaterial({ color: 0x5ad2ff, emissive: 0x1a8cff, emissiveIntensity: 0.9, roughness: 0.3 });
    this.mats.tele = new THREE.MeshStandardMaterial({ color: 0xc77dff, emissive: 0x8a2cff, emissiveIntensity: 1.0, roughness: 0.25, transparent: true, opacity: 0.9 });
    this.mats.net = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, transparent: true, opacity: 0.8 });
    this.plats = [];
    for (const p of a.plats) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(p.w, 0.3, p.h), new THREE.MeshStandardMaterial({ color: shade(th.floor[0], 1.05), roughness: 0.6 }));
      m.position.y = -0.1; m.castShadow = m.receiveShadow = true;
      const edge = new THREE.Mesh(new THREE.BoxGeometry(p.w + 0.1, 0.08, p.h + 0.1), new THREE.MeshStandardMaterial({ color: 0xffd23c, emissive: 0xff9a00, emissiveIntensity: 0.5 }));
      edge.position.y = 0.06; m.add(edge); this.group.add(m); this.plats.push({ p, m });
    }
    this.scenery = null;
  }
  disposeStatics() { this.statics.traverse((o) => { if (o.isInstancedMesh) { o.geometry.dispose(); o.dispose(); } }); this.statics.clear(); }
  rebuild() {
    const { arena: a, th } = this;
    this.ver = a.ver;
    const old = this.floorMat.map; this.floorMat.map = floorTexture(a, th); this.floorMat.needsUpdate = true; if (old) old.dispose();
    this.disposeStatics();
    this.dyn = {};
    const rng = new RNG(hashStr(a.name) + 7);
    const wallCols = th.wallC, kinds = th.wallKinds, nK = kinds.length;
    const buckets = new Map(); // key -> {geo, mat, list}
    const addTo = (key, geo, mat, x, y, z, ry, sy = 1, sc = 1) => { let b = buckets.get(key); if (!b) { b = { geo, mat, list: [] }; buckets.set(key, b); } b.list.push([x, y, z, ry, sy, sc]); };
    const geoFor = (kind, c, v) => { const k = `${kind}${c}${v}`; this._g = this._g || {}; return (this._g[k] = this._g[k] || wallGeo(kind, c, v)); };
    const glowing = th.glow === 'neon' || th.glow === 'crystal' || th.glow === 'panel' || th.glow === 'windows';
    const dyn = { bush: [], secret: [], water: [], lava: [], void: [], pad: [], boost: [], tele: [] };
    for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) {
      const t = a.t[y * a.w + x]; const h = hashStr(x + ',' + y + a.name);
      const cx = x + 0.5, cz = y + 0.5;
      const border = x === 0 || y === 0 || x === a.w - 1 || y === a.h - 1;
      switch (t) {
        case T.WALL: {
          const kind = border && nK > 1 && (h & 3) ? kinds[0] : kinds[h % nK]; const c = wallCols[(h >> 3) % wallCols.length]; const v = (h >> 6) & 3;
          addTo(`w${kind}${c}${v}`, geoFor(kind, c, v), glowing && (kind === 'house' || kind === 'metal' || kind === 'crystal') ? this.mats.glow : this.mats.wall, cx, 0, cz, (kind === 'rock' || kind === 'ice' || kind === 'tree' || kind === 'cactus' || kind === 'pine' || kind === 'palm' || kind === 'coral' || kind === 'crystal') ? (h % 628) / 100 : ((h >> 4) % 4) * Math.PI / 2, border ? 1.0 + ((h >> 9) % 4) * 0.12 : 1, 1);
          break;
        }
        case T.BREAK: addTo('brk', geoFor('crate', th.crate === 'barrel' ? '#9a6a2a' : '#c98a4b', 0), this.mats.wall, cx, 0, cz, ((h >> 2) % 4) * Math.PI / 2); break;
        case T.CRATE: addTo('crt', geoFor('barrel', '#d9a441', 0), this.mats.wall, cx, 0, cz, 0); break;
        case T.RAISED: addTo('rai', geoFor('box', shade(th.floor[0], 1.1), 0), this.mats.wall, cx, 0, cz, 0, 0.25); break;
        case T.NET: addTo('net', new THREE.BoxGeometry(0.12, 1.6, 1), this.mats.net, cx, 0.8, cz, 0); break;
        case T.BUSH: dyn.bush.push([cx, cz, h]); break;
        case T.SECRET: dyn.secret.push([cx, cz, h]); break;
        case T.WATER: dyn.water.push([cx, cz]); break;
        case T.LAVA: dyn.lava.push([cx, cz]); break;
        case T.VOID: dyn.void.push([cx, cz]); break;
        case T.PAD: dyn.pad.push([cx, cz]); break;
        case T.BOOST: dyn.boost.push([cx, cz]); break;
        case T.TELE: dyn.tele.push([cx, cz]); break;
        default: break;
      }
    }
    const mkInst = (geo, mat, list, setup, shadow = true) => {
      const im = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length)); im.count = list.length; im.castShadow = shadow; im.receiveShadow = true;
      list.forEach((it, i) => setup(im, it, i)); im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.frustumCulled = false; this.statics.add(im); return im;
    };
    for (const [, b] of buckets) mkInst(b.geo, b.mat, b.list, (im, [x, y, z, ry, sy, sc], i) => { _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(0, ry, 0)), _s.set(sc, sy, sc)); im.setMatrixAt(i, _m); });
    // Wasser, Lava, Leere: flache Becken
    const pool = new THREE.PlaneGeometry(1, 1); pool.rotateX(-Math.PI / 2);
    for (const [k, y0] of [['water', -0.18], ['lava', -0.2], ['void', -0.5]]) if (dyn[k].length) mkInst(pool, this.mats[k], dyn[k], (im, [x, z], i) => { _m.compose(_p.set(x, y0, z), _q.identity(), _s.set(1.001, 1, 1.001)); im.setMatrixAt(i, _m); }, false);
    // Pads
    const padG = new THREE.CylinderGeometry(0.4, 0.45, 0.08, 20);
    if (dyn.pad.length) this.dyn.pad = mkInst(padG, this.mats.pad, dyn.pad, (im, [x, z], i) => { _m.compose(_p.set(x, 0.04, z), _q.identity(), _s.set(1, 1, 1)); im.setMatrixAt(i, _m); }, false);
    const bG = new THREE.BoxGeometry(0.9, 0.05, 0.9);
    if (dyn.boost.length) this.dyn.boost = mkInst(bG, this.mats.boost, dyn.boost, (im, [x, z], i) => { _m.compose(_p.set(x, 0.03, z), _q.identity(), _s.set(1, 1, 1)); im.setMatrixAt(i, _m); }, false);
    const tG = new THREE.TorusGeometry(0.38, 0.1, 8, 20); tG.rotateX(Math.PI / 2);
    if (dyn.tele.length) this.dyn.tele = mkInst(tG, this.mats.tele, dyn.tele, (im, [x, z], i) => { _m.compose(_p.set(x, 0.2, z), _q.identity(), _s.set(1, 1, 1)); im.setMatrixAt(i, _m); }, false);
    // Büsche (dynamisch, wiegen und ducken sich)
    const bushC = th.bushKind === 'ballpit' ? null : th.bushC;
    this.bushPos = dyn.bush;
    this.secretPos = dyn.secret;
    this.bush = dyn.bush.length ? mkInst(BUSH_GEO, this.mats.bush, dyn.bush, (im, [x, z, h], i) => {
      _m.compose(_p.set(x, 0, z), _q.identity(), _s.set(1, 1, 1)); im.setMatrixAt(i, _m);
      _c.set(bushC || ['#ef476f', '#ffd166', '#06d6a0', '#118ab2'][h % 4]); _c.offsetHSL(0, 0, ((h >> 3) % 10 - 5) / 100); im.setColorAt(i, _c);
    }) : null;
    this.secret = dyn.secret.length ? mkInst(geoFor('brick', shade(wallCols[0], 0.9), 0), this.mats.bushTr, dyn.secret, (im, [x, z, h], i) => { _m.compose(_p.set(x, 0, z), _q.identity(), _s.set(1, 1, 1)); im.setMatrixAt(i, _m); }) : null;
    // Kulisse außerhalb der Arena
    this.buildScenery(rng);
  }
  buildScenery(rng) {
    if (this.scenery) { this.group.remove(this.scenery); this.scenery.traverse((o) => { if (o.isInstancedMesh) { o.dispose(); } }); }
    const { arena: a, th } = this;
    const sc = new THREE.Group(); this.scenery = sc; this.group.add(sc);
    const kinds = th.wallKinds, cols = th.wallC;
    const buckets = new Map();
    const R = 9;
    for (let y = -R; y < a.h + R; y++) for (let x = -R; x < a.w + R; x++) {
      if (x >= 0 && y >= 0 && x < a.w && y < a.h) continue;
      const d = Math.max(-x, x - a.w + 1, -y, y - a.h + 1);
      if (d < 1) continue;
      if (rng.next() > (d < 3 ? 0.85 : 0.35)) continue;
      const kind = kinds[rng.int(kinds.length)], c = cols[rng.int(cols.length)], v = rng.int(4);
      const key = kind + c + v; let b = buckets.get(key); if (!b) { b = { g: wallGeo(kind, c, v), l: [] }; buckets.set(key, b); }
      b.l.push([x + 0.5 + (rng.next() - 0.5) * 0.6, y + 0.5 + (rng.next() - 0.5) * 0.6, rng.next() * 6.28, 1 + rng.next() * 1.2 + d * 0.05]);
    }
    for (const [, b] of buckets) {
      const im = new THREE.InstancedMesh(b.g, this.mats.wall, b.l.length); im.castShadow = false; im.receiveShadow = true;
      b.l.forEach(([x, z, ry, s], i) => { _m.compose(_p.set(x, 0, z), _q.setFromEuler(_e.set(0, ry, 0)), _s.set(s, s, s)); im.setMatrixAt(i, _m); });
      im.frustumCulled = false; sc.add(im);
    }
  }
  // Pro Bild: Animationen; occupants = Einheiten, die Büsche/Geheimgänge auslösen (nur eigene Seite)
  update(t, dt, occupants) {
    const a = this.arena;
    if (a.ver !== this.ver) this.rebuild();
    this.waterTex.offset.set(t * 0.03, t * 0.02); this.lavaTex.offset.set(-t * 0.02, t * 0.035); this.voidTex.offset.set(t * 0.01, -t * 0.01);
    this.mats.lava.emissiveIntensity = 0.5 + Math.sin(t * 2.2) * 0.15;
    if (this.bush) {
      for (let i = 0; i < this.bushPos.length; i++) {
        const [x, z, h] = this.bushPos[i];
        let near = 0;
        for (const o of occupants) { const d = Math.hypot(o.x - x, o.y - z); if (d < 1.0) { near = 1; break; } }
        const cur = this._bs?.[i] ?? 0; this._bs = this._bs || new Float32Array(this.bushPos.length);
        const nv = cur + (near - cur) * Math.min(1, dt * 10); this._bs[i] = nv;
        const sway = Math.sin(t * 1.6 + h) * 0.04;
        _m.compose(_p.set(x, 0, z), _q.setFromEuler(_e.set(sway, 0, sway * 0.7)), _s.set(1 + nv * 0.05, 1 - nv * 0.32, 1 + nv * 0.05)); this.bush.setMatrixAt(i, _m);
      }
      this.bush.instanceMatrix.needsUpdate = true;
    }
    if (this.secret) {
      for (let i = 0; i < this.secretPos.length; i++) {
        const [x, z] = this.secretPos[i];
        let near = 0; for (const o of occupants) if (Math.hypot(o.x - x, o.y - z) < 1.3) { near = 1; break; }
        const cur = this._ss?.[i] ?? 1; this._ss = this._ss || new Float32Array(this.secretPos.length).fill(1);
        const nv = cur + ((near ? 0.25 : 1) - cur) * Math.min(1, dt * 8); this._ss[i] = nv;
        _m.compose(_p.set(x, 0, z), _q.identity(), _s.set(1, nv, 1)); this.secret.setMatrixAt(i, _m);
      }
      this.secret.instanceMatrix.needsUpdate = true;
    }
    if (this.dyn.tele) { this.mats.tele.emissiveIntensity = 0.8 + Math.sin(t * 4) * 0.35; }
    if (this.dyn.pad) { this.mats.pad.emissiveIntensity = 0.7 + Math.sin(t * 5) * 0.3; }
    if (this.dyn.boost) { this.mats.boost.emissiveIntensity = 0.7 + Math.sin(t * 7) * 0.3; }
    for (const { p, m } of this.plats) { const q = platPos(p, t); m.position.x = q.x; m.position.z = q.y; }
  }
  dispose() { this.disposeStatics(); this.group.traverse((o) => { if (o.geometry && !o.isInstancedMesh) o.geometry.dispose?.(); }); this.floorMat.map?.dispose(); }
}
