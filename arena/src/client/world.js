// Karten-Darstellung: Boxen (zusammengeführt), Himmel, Sonne, Props, Lichter, Wetter
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getTex, glowSprite } from './textures.js';
import { THEMES } from '../shared/themes.js';
import { mulberry32 } from '../shared/util.js';

const TILE = { floor: 4, ground: 6, wall: 4, wall2: 4, metal: 3, crate: 1.6, trim: 2, rock: 5, hazard: 2, sand: 6, ice: 4, glass: 4 };
const col = (c) => new THREE.Color(c);

export function applyTod(theme, tod) {
  if (!tod || tod === 'default') return theme;
  const t = { ...theme, mats: theme.mats, sky: [...theme.sky], fog: [...theme.fog] };
  if (tod === 'night') { t.night = true; t.stars = true; t.sky = [0x040612, 0x14204a]; t.sunC = 0x8fa8ff; t.sunI = 0.55; t.ambSky = 0x4a5aa0; t.ambGround = 0x0a0c18; t.ambI = 0.55; t.fog = [0x0a1020, theme.fog[1] * 0.7, theme.fog[2] * 0.8]; t.sunDir = [-0.4, 0.9, 0.3]; t.glow = 1.4; }
  else if (tod === 'dusk') { t.sky = [0x2a1a5a, 0xff9060]; t.sunC = 0xff8a50; t.sunI = 1.7; t.sunDir = [-0.85, 0.35, 0.4]; t.ambSky = 0xffa070; t.ambGround = 0x302030; t.ambI = 0.75; t.fog = [0xe89a70, theme.fog[1], theme.fog[2]]; t.night = false; }
  else if (tod === 'day') { t.sky = [0x4b8fe0, 0xcfe6ff]; t.sunC = 0xfff2dd; t.sunI = 2.6; t.sunDir = [0.5, 1, 0.35]; t.ambI = 0.95; t.fog = [0xc8dcf0, Math.max(theme.fog[1], 50), Math.max(theme.fog[2], 200)]; t.night = false; t.stars = false; }
  return t;
}

function skyDome(theme) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: col(theme.sky[0]) }, bot: { value: col(theme.sky[1]) }, sun: { value: new THREE.Vector3(...theme.sunDir).normalize() }, sunC: { value: col(theme.sunC) } },
    vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 top;uniform vec3 bot;uniform vec3 sun;uniform vec3 sunC;varying vec3 p;void main(){float h=clamp(p.y*1.15+.08,0.,1.);vec3 c=mix(bot,top,pow(h,.7));float s=max(dot(normalize(p),sun),0.);c+=sunC*(pow(s,600.)*3.+pow(s,10.)*.22);gl_FragColor=vec4(c,1.);}',
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 16), mat); m.renderOrder = -10; m.frustumCulled = false; return m;
}
function stars() {
  const n = 700, pos = new Float32Array(n * 3), r = mulberry32(42);
  for (let i = 0; i < n; i++) { const a = r() * 6.28, y = r() * 0.95 + 0.04, rr = Math.sqrt(1 - y * y); pos[i * 3] = Math.cos(a) * rr * 400; pos[i * 3 + 1] = y * 400; pos[i * 3 + 2] = Math.sin(a) * rr * 400; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false, depthWrite: false })); p.frustumCulled = false; return p;
}

function boxGeo(b, tile) {
  const g = new THREE.BoxGeometry(b.w, b.h, b.d); const uv = g.attributes.uv, n = uv.count;
  // Flächen: +x,-x (d×h), +y,-y (w×d), +z,-z (w×h)
  const dims = [[b.d, b.h], [b.d, b.h], [b.w, b.d], [b.w, b.d], [b.w, b.h], [b.w, b.h]];
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) { const i = f * 4 + v; uv.setXY(i, uv.getX(i) * dims[f][0] / tile + (b.x * 0.37), uv.getY(i) * dims[f][1] / tile + (b.y * 0.21 + b.z * 0.13)); }
  uv.needsUpdate = true; g.translate(b.x, b.y + b.h / 2, b.z); return g;
}

export class WorldView {
  constructor(map, gfx, opts = {}) {
    this.map = map; this.gfx = gfx; this.scene = new THREE.Scene(); this.q = gfx.qd; this.mats = {}; this.t = 0; this.lights = [];
    const theme = this.theme = applyTod(map.theme, opts.tod); const s = this.scene;
    s.background = col(theme.fog[0]); s.fog = new THREE.Fog(theme.fog[0], theme.fog[1], theme.fog[2]); s.environment = gfx.env(theme); s.environmentIntensity = theme.night ? 0.45 : 0.75;
    // Himmel
    this.sky = skyDome(theme); s.add(this.sky); if (theme.stars || theme.night) { this.stars = stars(); s.add(this.stars); }
    // Licht
    s.add(new THREE.HemisphereLight(theme.ambSky, theme.ambGround, theme.ambI));
    const sun = this.sun = new THREE.DirectionalLight(theme.sunC, theme.sunI);
    const R = Math.max(map.W, map.D) / 2 + 12; sun.position.set(theme.sunDir[0] * 90, theme.sunDir[1] * 90, theme.sunDir[2] * 90); sun.target.position.set(0, 0, 0);
    if (this.q.shadow) { sun.castShadow = true; sun.shadow.mapSize.set(this.q.shadow, this.q.shadow); const c = sun.shadow.camera; c.left = -R; c.right = R; c.top = R; c.bottom = -R; c.near = 5; c.far = 240; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05; }
    s.add(sun, sun.target);
    this.buildBoxes(); this.buildProps(); this.buildBackdrop(); this.buildLights(); this.weather = opts.weather === false ? null : new Weather(theme, this.q, map);
    if (this.weather) s.add(this.weather.obj);
  }
  mat(kind) {
    if (this.mats[kind]) return this.mats[kind];
    const m = this.theme.mats[kind] || this.theme.mats.wall; let mt;
    if (kind === 'neon' || kind === 'neon2' || kind === 'lava') mt = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: col(m.c), emissiveIntensity: m.e * (this.theme.glow || 1), roughness: 0.4 });
    else if (kind === 'glass') mt = new THREE.MeshStandardMaterial({ color: col(m.c), transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0.3, emissive: col(m.c), emissiveIntensity: 0.15 });
    else { const t = getTex(m.t, m.c); mt = new THREE.MeshStandardMaterial({ color: 0xffffff, map: t.map, bumpMap: t.bump, bumpScale: 0.6, roughness: m.r, metalness: m.m, envMapIntensity: 1 }); if (m.t === 'ice') { mt.roughness = 0.12; mt.metalness = 0.15; } }
    return (this.mats[kind] = mt);
  }
  buildBoxes() {
    const groups = {};
    for (const b of this.map.boxes) { if (b.k === 'inv') continue; (groups[b.k + (b.s === 0 ? '|d' : '')] ||= []).push(b); }
    for (const [key, list] of Object.entries(groups)) {
      const kind = key.split('|')[0]; const geo = mergeGeometries(list.map((b) => boxGeo(b, TILE[kind] || 4)), false);
      const mesh = new THREE.Mesh(geo, this.mat(kind)); const emissive = kind === 'neon' || kind === 'neon2' || kind === 'lava';
      mesh.castShadow = !emissive && !key.includes('|d') && kind !== 'glass'; mesh.receiveShadow = !emissive; this.scene.add(mesh);
    }
  }
  buildProps() {
    const r = mulberry32(this.map.def.seed + 7);
    const trunk = new THREE.MeshStandardMaterial({ color: 0x6a4a2a, roughness: 0.9 }); const leaf = new THREE.MeshStandardMaterial({ color: this.theme.mats.foliage.c, roughness: 0.85, side: THREE.DoubleSide });
    for (const p of this.map.props) {
      const g = new THREE.Group(); g.position.set(p.x, 0, p.z); g.rotation.y = p.ry; g.scale.setScalar(p.s);
      if (p.t === 'palm') {
        const t = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.3, 5, 7), trunk); t.position.y = 2.5; t.rotation.z = 0.08; g.add(t);
        for (let i = 0; i < 7; i++) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.5, 3.4, 4), leaf); f.scale.set(1, 1, 0.12); f.position.set(0.3, 5, 0); f.rotation.set(0, (i / 7) * 6.28, 1.2); f.translateY(1.4); g.add(f); }
      } else if (p.t === 'pine') {
        const t = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 2, 6), trunk); t.position.y = 1; g.add(t);
        for (let i = 0; i < 4; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(2 - i * 0.4, 2.4, 7), new THREE.MeshStandardMaterial({ color: this.theme.night ? 0x1f3a2a : 0x2a5a3a, roughness: 0.9 })); c.position.y = 2.2 + i * 1.2; g.add(c); if (this.theme.weather === 'snow') { const sc = new THREE.Mesh(new THREE.ConeGeometry(1.4 - i * 0.3, 0.8, 7), new THREE.MeshStandardMaterial({ color: 0xf2f6fa })); sc.position.y = 2.7 + i * 1.2; g.add(sc); } }
      } else if (p.t === 'tree') {
        const t = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.4, 3, 7), trunk); t.position.y = 1.5; g.add(t);
        for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(new THREE.IcosahedronGeometry(1.6 - i * 0.25, 1), leaf); c.position.set((r() - 0.5) * 1.2, 3.4 + i * 0.8, (r() - 0.5) * 1.2); g.add(c); }
      } else if (p.t === 'cactus') {
        const m = new THREE.MeshStandardMaterial({ color: 0x4a7a3a, roughness: 0.8 }); const t = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 3, 4, 8), m); t.position.y = 1.9; g.add(t);
        for (const s of [-1, 1]) { const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 1.1, 4, 8), m); a.position.set(s * 0.6, 2.2 + s * 0.2, 0); g.add(a); const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.5, 4, 8), m); b.position.set(s * 0.8, 2.9 + s * 0.2, 0); g.add(b); }
      } else if (p.t === 'iceSpike') {
        const m = new THREE.MeshStandardMaterial({ color: 0xa8dcff, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.85 });
        for (let i = 0; i < 4; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.4 + r() * 0.3, 1.5 + r() * 2.2, 5), m); c.position.set((r() - 0.5) * 1.2, 1, (r() - 0.5) * 1.2); c.rotation.set((r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3); g.add(c); }
      }
      g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); this.scene.add(g);
    }
  }
  buildBackdrop() {
    const r = mulberry32(this.map.def.seed + 99), th = this.theme, rad = Math.max(this.map.W, this.map.D) * 0.75 + 60;
    const fogc = col(th.fog[0]); const mountain = ['snow', 'ice', 'desert', 'volcano', 'jungle', 'tropical', 'castle', 'avocado'].includes(this.map.themeId);
    const g = new THREE.Group();
    if (mountain) {
      const base = col(th.mats.rock.c).lerp(fogc, 0.55);
      for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.28 + r() * 0.2, h = 40 + r() * 90, w = 50 + r() * 60; const m = new THREE.Mesh(new THREE.ConeGeometry(w, h, 5 + (r() * 3 | 0)), new THREE.MeshStandardMaterial({ color: base.clone().multiplyScalar(0.8 + r() * 0.4), roughness: 1, flatShading: true, fog: true })); m.position.set(Math.cos(a) * (rad + 70 + r() * 80), h / 2 - 10, Math.sin(a) * (rad + 70 + r() * 80)); g.add(m);
        if (['snow', 'ice'].includes(this.map.themeId)) { const cap = new THREE.Mesh(new THREE.ConeGeometry(w * 0.35, h * 0.3, 5), new THREE.MeshStandardMaterial({ color: 0xf4f8fc, roughness: 1, flatShading: true })); cap.position.set(m.position.x, m.position.y + h * 0.36, m.position.z); g.add(cap); } }
    } else {
      const n = 64, cv = document.createElement('canvas'); cv.width = cv.height = n; const c = cv.getContext('2d'); c.fillStyle = '#000'; c.fillRect(0, 0, n, n); for (let i = 0; i < 90; i++) { c.fillStyle = r() > 0.5 ? '#ffd9a0' : '#9ae8ff'; c.fillRect((r() * 16 | 0) * 4, (r() * 16 | 0) * 4, 2, 3); }
      const wt = new THREE.CanvasTexture(cv); wt.wrapS = wt.wrapT = THREE.RepeatWrapping; wt.magFilter = THREE.NearestFilter;
      const base = col(th.mats.wall.c).lerp(fogc, 0.6).multiplyScalar(th.night ? 0.35 : 0.9);
      for (let i = 0; i < 70; i++) {
        const a = (i / 70) * 6.28 + r() * 0.1, h = 25 + r() * 90, w = 14 + r() * 22, d = 14 + r() * 22; const dist = rad + 30 + r() * 90;
        const mt = new THREE.MeshStandardMaterial({ color: base.clone().multiplyScalar(0.8 + r() * 0.4), roughness: 0.8, metalness: 0.2 });
        if (th.night) { mt.emissive = col(0xffffff); mt.emissiveMap = wt; mt.emissiveIntensity = 1.4; }
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mt); m.position.set(Math.cos(a) * dist, h / 2 - 8, Math.sin(a) * dist); m.rotation.y = r() * 3; g.add(m);
        if (th.night && r() > 0.7) { const l = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 1, d + 0.4), new THREE.MeshBasicMaterial({ color: r() > 0.5 ? th.accent : th.accent2 })); l.position.set(m.position.x, h - 10, m.position.z); l.rotation.y = m.rotation.y; g.add(l); }
      }
    }
    this.scene.add(g);
  }
  buildLights() {
    const n = this.q.lights; if (!n) return;
    for (const l of this.map.lights.slice(0, n)) { const p = new THREE.PointLight(l.c, l.i * (this.theme.night ? 1.6 : 0.8), l.d, 2); p.position.set(l.x, l.y, l.z); this.scene.add(p); this.lights.push(p); }
  }
  update(dt, cam) {
    this.t += dt; this.sky.position.copy(cam.position); if (this.stars) this.stars.position.copy(cam.position);
    if (this.weather) this.weather.update(dt, cam.position);
  }
  dispose() {
    this.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); for (const m of Object.values(this.mats)) m.dispose();
  }
}

class Weather {
  constructor(theme, q, map) {
    this.type = theme.weather; this.obj = new THREE.Group(); this.n = 0; if (!this.type || this.type === 'mist') return;
    const k = this.type === 'rain' ? 1400 : this.type === 'snow' ? 1100 : 450; this.n = Math.floor(k * q.particles); this.R = 38; this.H = 24;
    const pos = new Float32Array(this.n * (this.type === 'rain' ? 6 : 3)), r = mulberry32(5); this.base = [];
    for (let i = 0; i < this.n; i++) this.base.push([r() * this.R * 2 - this.R, r() * this.H, r() * this.R * 2 - this.R, 0.6 + r() * 0.8]);
    this.geo = new THREE.BufferGeometry(); this.geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    if (this.type === 'rain') this.mesh = new THREE.LineSegments(this.geo, new THREE.LineBasicMaterial({ color: 0xaac8ff, transparent: true, opacity: 0.35, fog: true }));
    else { const c = this.type === 'embers' ? 0xff7a2a : this.type === 'dust' ? 0xd8b078 : 0xffffff; this.mesh = new THREE.Points(this.geo, new THREE.PointsMaterial({ color: c, size: this.type === 'snow' ? 0.14 : 0.1, map: glowSprite(), transparent: true, opacity: this.type === 'dust' ? 0.35 : 0.85, depthWrite: false, blending: this.type === 'embers' ? THREE.AdditiveBlending : THREE.NormalBlending })); }
    this.mesh.frustumCulled = false; this.obj.add(this.mesh); this.t = 0;
  }
  update(dt, cp) {
    if (!this.n || !this.mesh) return; this.t += dt; const p = this.geo.attributes.position.array, R = this.R, H = this.H, type = this.type;
    for (let i = 0; i < this.n; i++) {
      const b = this.base[i];
      if (type === 'rain') { b[1] -= 26 * b[3] * dt; if (b[1] < 0) b[1] += H; } else if (type === 'snow') { b[1] -= 1.6 * b[3] * dt; b[0] += Math.sin(this.t + i) * 0.4 * dt; if (b[1] < 0) b[1] += H; } else if (type === 'embers') { b[1] += 1.2 * b[3] * dt; b[0] += Math.sin(this.t * 2 + i) * 0.6 * dt; if (b[1] > H) b[1] -= H; } else { b[0] += 1.6 * b[3] * dt; if (b[0] > R) b[0] -= R * 2; }
      const wx = cp.x + (((b[0]) % (R * 2)) + R * 3) % (R * 2) - R, wz = cp.z + (((b[2]) % (R * 2)) + R * 3) % (R * 2) - R, wy = b[1];
      if (type === 'rain') { const k = i * 6; p[k] = wx; p[k + 1] = wy; p[k + 2] = wz; p[k + 3] = wx - 0.05; p[k + 4] = wy + 0.9; p[k + 5] = wz; } else { const k = i * 3; p[k] = wx; p[k + 1] = wy; p[k + 2] = wz; }
      void x; void z;
    }
    this.geo.attributes.position.needsUpdate = true;
  }
}
export { THEMES };
