// GameView: three.js-Szene für ein laufendes Match. Liest den Zustand der Simulation und zeichnet ihn (kein Spiellogik-Code).
import * as THREE from 'three';
import { ArenaView } from './arena3d.js';
import { FX, Particles, VS, FS } from './fx.js';
import { buildBrawlerModel, setModelFlash, tintModel, sph, cyl, box, mat } from './models.js';
import * as P from './props.js';
import { T } from '../sim/arena.js';

const v3 = new THREE.Vector3();
const lerp = (a, b, k) => a + (b - a) * k;
const shortAng = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

const WEATHER = {
  snow: { c: 0xffffff, n: 300, size: 90, vy: -1.6, vx: 0.4, drift: 0.6, add: false }, sand: { c: 0xe8c88a, n: 260, size: 60, vy: -0.2, vx: 9, drift: 1.2, add: false },
  leaves: { c: 0x9ad04a, n: 120, size: 110, vy: -1.2, vx: 1.5, drift: 1.4, add: false }, ash: { c: 0xffa060, n: 200, size: 70, vy: -0.8, vx: 0.8, drift: 0.8, add: true },
  stars: { c: 0xffffff, n: 260, size: 90, vy: 0, vx: 0.3, drift: 0.2, add: true, twinkle: true }, fog: { c: 0xcfd6e8, n: 40, size: 1400, vy: 0, vx: 0.8, drift: 0.2, add: false, alpha: 0.12 },
  rain: { c: 0xaad0ff, n: 400, size: 50, vy: -16, vx: -2, drift: 0, add: false }, bubbles: { c: 0xcff6ff, n: 120, size: 100, vy: 1.4, vx: 0, drift: 0.5, add: true },
  smoke: { c: 0x9a9a9a, n: 60, size: 700, vy: 0.5, vx: 0.8, drift: 0.3, add: false, alpha: 0.18 }, dust: { c: 0xd09070, n: 220, size: 55, vy: -0.1, vx: 6, drift: 1, add: false },
};

class Weather {
  constructor(type) {
    const W = WEATHER[type]; this.W = W; this.n = W.n;
    this.pos = new Float32Array(W.n * 3); this.col = new Float32Array(W.n * 4); this.siz = new Float32Array(W.n).fill(W.size); this.ph = new Float32Array(W.n);
    const c = new THREE.Color(W.c);
    for (let i = 0; i < W.n; i++) { this.col.set([c.r, c.g, c.b, W.alpha ?? 0.9], i * 4); this.ph[i] = Math.random() * 6.28; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 4)); g.setAttribute('size', new THREE.BufferAttribute(this.siz, 1));
    this.mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { scale: { value: 800 }, soft: { value: 0.3 } }, transparent: true, depthWrite: false, blending: W.add ? THREE.AdditiveBlending : THREE.NormalBlending });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 7; this.geo = g; this.init = false;
  }
  update(dt, t, cx, cz) {
    const W = this.W, R = 22;
    for (let i = 0; i < this.n; i++) {
      let x = this.pos[i * 3], y = this.pos[i * 3 + 1], z = this.pos[i * 3 + 2];
      if (!this.init) { x = cx + (Math.random() - 0.5) * R * 2; z = cz + (Math.random() - 0.5) * R * 2; y = Math.random() * 12; }
      x += (W.vx + Math.sin(t * 0.8 + this.ph[i]) * W.drift) * dt; y += (W.vy + Math.cos(t * 0.6 + this.ph[i]) * W.drift * 0.3) * dt; z += Math.cos(t * 0.5 + this.ph[i]) * W.drift * 0.4 * dt;
      if (x < cx - R) x += R * 2; if (x > cx + R) x -= R * 2; if (z < cz - R) z += R * 2; if (z > cz + R) z -= R * 2;
      if (y < 0) y += 12; if (y > 12) y -= 12;
      this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
      if (W.twinkle) this.col[i * 4 + 3] = 0.4 + 0.6 * Math.abs(Math.sin(t * 2 + this.ph[i]));
    }
    this.init = true;
    this.geo.attributes.position.needsUpdate = true; if (W.twinkle) this.geo.attributes.color.needsUpdate = true;
  }
}

// Skin-Effekte (Geschoss-Spur und Aura)
const FXC = { sparkle: [0xffffff, 0xffe9a8], fire: [0xff7a1f, 0xffd23c], ice: [0x9ad8ff, 0xffffff], bubbles: [0xbff0ff, 0x8fd8ff], hearts: [0xff6fb1, 0xff3d7a], stars: [0xffd23c, 0xfff3a0], pixel: [0x35d07f, 0x4aa3ff, 0xff4d5e, 0xffd23c], leaf: [0x5fe39a, 0x2fa84f], bolt: [0x6ee7ff, 0xffffff], glow: [0xfff3a0], flames: [0xff7a1f, 0xff4d1a], snow: [0xffffff, 0xd8f0ff], petals: [0xffa8d0, 0xff7ab8], embers: [0xff9a3c, 0xffd23c], bolts: [0x6ee7ff, 0xb28cff], smoke: [0x8a7aa8, 0x5a4a78] };
function fxColor(k) { if (k === 'rainbow') return new THREE.Color().setHSL((performance.now() / 600) % 1, 0.9, 0.6).getHex(); const L = FXC[k] || [0xffffff]; return L[Math.floor(Math.random() * L.length)]; }
const AURA_FX = { glow: { c: 'glow', vy: 0.6, size: 140, life: 0.7 }, flames: { c: 'flames', vy: 2.0, size: 160, life: 0.55 }, snow: { c: 'snow', vy: -0.5, y: 2.0, size: 90, life: 1.2 }, petals: { c: 'petals', vy: -0.4, y: 1.8, size: 100, life: 1.2 }, embers: { c: 'embers', vy: 1.6, size: 80, life: 0.9 }, stars: { c: 'stars', vy: 1.0, size: 110, life: 0.8 }, bubbles: { c: 'bubbles', vy: 0.9, size: 100, life: 1 }, bolts: { c: 'bolts', vy: 0.4, size: 120, life: 0.35 }, smoke: { c: 'smoke', vy: 0.7, size: 170, life: 0.9 }, rainbow: { c: 'rainbow', vy: 0.9, size: 110, life: 0.8 } };
export class GameView {
  // Bei zu niedriger Bildrate Auflösung schrittweise senken, dann Schatten abschalten
  degrade() {
    const r = this.renderer; const pr = r.getPixelRatio(); if (pr > 0.7) { r.setPixelRatio(Math.max(0.6, pr * 0.78)); this.resize?.(); return true; }
    if (r.shadowMap.enabled) { r.shadowMap.enabled = false; this.scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); return true; }
    return false;
  }
  constructor(container, opts = {}) {
    this.container = container; this.opts = { quality: 'high', viewMode: 'angled', shake: 1, ...opts };
    const q = this.opts.quality;
    this.renderer = new THREE.WebGLRenderer({ antialias: q !== 'low', powerPreference: 'high-performance', alpha: false, preserveDrawingBuffer: !!opts.preserve });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q === 'low' ? 1 : q === 'medium' ? 1.5 : 2));
    this.renderer.shadowMap.enabled = q !== 'low'; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 0.95;
    this.canvas = this.renderer.domElement; this.canvas.className = 'game-canvas'; container.appendChild(this.canvas);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.5, 300);
    this.hemi = new THREE.HemisphereLight(0xcfe8ff, 0x8a7a5a, 0.6); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff0d8, 1.5); this.sun.castShadow = q !== 'low';
    this.sun.shadow.mapSize.set(q === 'high' ? 2048 : 1024, q === 'high' ? 2048 : 1024); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun, this.sun.target);
    this.fx = new FX(this.scene);
    this.recs = new Map(); this.prec = new Map(); this.arecs = new Map(); this.pkrecs = new Map(); this.orecs = new Map();
    this.cam = { x: 0, z: 0, init: false, zoom: 1 }; this.sim = null; this.arenaView = null; this.weather = null;
    this.aim = null; this.time = 0; this.night = 0; this.alpha = 1;
    this.aimGroup = this.makeAim(); this.scene.add(this.aimGroup);
    this.size = { w: 1, h: 1 };
    this._ro = new ResizeObserver(() => this.resize()); this._ro.observe(container); this.resize();
  }
  makeAim() {
    const g = new THREE.Group(); g.visible = false;
    const line = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false })); line.rotation.x = -Math.PI / 2; line.renderOrder = 2;
    const tip = new THREE.Mesh(new THREE.CircleGeometry(1, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, depthWrite: false })); tip.rotation.x = -Math.PI / 2; tip.renderOrder = 2;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.renderOrder = 2;
    g.add(line, tip, ring); g.userData = { line, tip, ring }; return g;
  }
  resize() {
    const w = Math.max(1, this.container.clientWidth), h = Math.max(1, this.container.clientHeight);
    this.size = { w, h }; this.renderer.setSize(w, h, false); this.canvas.style.width = '100%'; this.canvas.style.height = '100%';
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    const s = h * this.renderer.getPixelRatio() / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    this.fx.setScale(s * 0.004); if (this.weather) this.weather.mat.uniforms.scale.value = s * 0.004;
  }
  setOptions(o) { Object.assign(this.opts, o); this.applyView(); }
  applyView() { this.camera.fov = this.opts.viewMode === 'top' ? 30 : 38; this.camera.updateProjectionMatrix(); }

  // ---- Match laden -----------------------------------------------------------------------------------
  loadSim(sim, o = {}) {
    this.clear();
    this.sim = sim; const a = sim.arena, th = a.theme;
    this.arenaView = new ArenaView(a, { low: this.opts.quality === 'low' }); this.scene.add(this.arenaView.group);
    const sky = new THREE.Color(th.sky[0]), sky2 = new THREE.Color(th.sky[1]);
    this.scene.background = sky2.clone().lerp(sky, 0.5);
    this.scene.fog = new THREE.Fog(this.scene.background.clone().multiplyScalar(0.9), 50, 120);
    this.baseLight = Math.max(0.95, th.light || 1); this.night = th.night ? 0.8 : (o.night ?? 0);
    this.hemi.color.set(th.sky[0]).lerp(new THREE.Color(0xffffff), th.night ? 0.75 : 0.5); this.hemi.groundColor.set(th.floor[0]).lerp(new THREE.Color(0xffffff), th.night ? 0.35 : 0.0).multiplyScalar(0.8);
    this.applyLight();
    const cx = a.w / 2, cz = a.h / 2, span = Math.max(a.w, a.h);
    this.sun.position.set(cx - span * 0.35, span * 0.9, cz + span * 0.4); this.sun.target.position.set(cx, 0, cz);
    const sc = this.sun.shadow.camera; const R = span * 0.75; sc.left = -R; sc.right = R; sc.top = R; sc.bottom = -R; sc.near = 1; sc.far = span * 3; sc.updateProjectionMatrix();
    if (th.weather && th.weather !== 'none' && WEATHER[th.weather]) { this.weather = new Weather(th.weather); this.scene.add(this.weather.points); this.resize(); }
    this.cam.init = false; this.cam.zoom = 1; this.applyView();
    this.focusId = null; this.fx.clear();
  }
  applyLight() {
    const n = this.night, L = this.baseLight;
    this.hemi.intensity = (0.6 + n * 0.1) * L; this.sun.intensity = (1.5 - n * 0.7) * L;
    this.sun.color.set(0xfff0d8).lerp(new THREE.Color(0x7a8cff), n * 0.7);
    this.renderer.toneMappingExposure = 0.95 + n * 0.15;
  }
  clear() {
    for (const m of [this.recs, this.prec, this.arecs, this.pkrecs, this.orecs]) { for (const r of m.values()) this.scene.remove(r.root); m.clear(); }
    if (this.arenaView) { this.scene.remove(this.arenaView.group); this.arenaView.dispose(); this.arenaView = null; }
    if (this.weather) { this.scene.remove(this.weather.points); this.weather = null; }
    this.fx.clear();
  }
  dispose() { this.clear(); this._ro.disconnect(); this.renderer.dispose(); this.canvas.remove(); }

  // ---- Projektion ---------------------------------------------------------------------------------------
  worldToScreen(x, y, z = 0) {
    v3.set(x, z, y).project(this.camera);
    return { x: (v3.x * 0.5 + 0.5) * this.size.w, y: (-v3.y * 0.5 + 0.5) * this.size.h, vis: v3.z < 1 };
  }
  screenToWorld(px, py) {
    const ndc = new THREE.Vector2((px / this.size.w) * 2 - 1, -(py / this.size.h) * 2 + 1);
    const ray = new THREE.Raycaster(); ray.setFromCamera(ndc, this.camera);
    const t = -ray.ray.origin.y / ray.ray.direction.y; return { x: ray.ray.origin.x + ray.ray.direction.x * t, y: ray.ray.origin.z + ray.ray.direction.z * t };
  }
  pixelsPerUnit(x, y) { const a = this.worldToScreen(x, y), b = this.worldToScreen(x + 1, y); return Math.abs(b.x - a.x) || 30; }

  // ---- Entitäten ------------------------------------------------------------------------------------------
  makeEnt(e) {
    let r;
    const k = e.kind;
    if ((k === 'brawler' || k === 'decoy') && e.def) {
      const parts = buildBrawlerModel(e.def, e.skin);
      r = { root: parts.root, parts, brawler: true };
      if (k === 'decoy') { tintModel(parts, 0x66e0ff, 0.45); r.decoy = true; }
    } else if (k === 'pet') r = P.makePet(e);
    else if (k === 'turret') { r = P.makeTurret(e); }
    else if (k === 'minion') r = P.makeMinion(e);
    else if (k === 'siegebot') r = P.makeSiegeBot(e);
    else if (k === 'boss') r = P.makeBoss(e);
    else if (k === 'safe') r = P.makeSafe(e);
    else if (k === 'base') r = P.makeBase(e);
    else if (k === 'dummy') r = P.makeDummy(e);
    else if (k === 'chest') r = P.makeChest(e);
    else { const m = sph(0.3, e.color || 0xcccccc); m.position.y = 0.3; r = { root: new THREE.Group().add(m) }; }
    const root = new THREE.Group(); root.add(r.root); r.group = root;
    r.shadow = P.groundDisc(Math.max(0.5, e.r * 1.25) * (e.kind === 'boss' ? 1.3 : 1), 0x000000, 0.28); r.shadow.renderOrder = 1; root.add(r.shadow);
    r.ring = P.groundRing(Math.max(0.6, e.r * 1.35), 0xffffff, 0.95); r.ring.renderOrder = 2; r.ring.visible = !!(e.kind === 'brawler' || e.kind === 'pet' || e.kind === 'decoy' || e.kind === 'turret' || e.kind === 'siegebot' || e.kind === 'minion' || e.kind === 'boss' || e.kind === 'base' || e.kind === 'safe'); root.add(r.ring);
    r.x0 = r.x1 = e.x; r.y0 = r.y1 = e.y; r.tick = -1; r.faceA = e.face || 0; r.flash = 0; r.deadT = 0; r.wasAlive = e.alive; r.hp = e.hp; r.walk = 0; r.recoil = 0; r.lastShield = 0;
    root.visible = true; this.scene.add(root); this.recs.set(e.id, r);
    return r;
  }
  syncEnts(sim, dt, ctx) {
    const seen = new Set(); const vt = ctx.viewerTeam;
    const occupants = [];
    for (const e of sim.ents) {
      if (e.kind === 'pickup') continue;
      seen.add(e.id);
      let r = this.recs.get(e.id) || this.makeEnt(e);
      // Interpolation zwischen den Sim-Schritten
      if (r.tick !== sim.tick) { r.x0 = r.x1; r.y0 = r.y1; r.x1 = e.x; r.y1 = e.y; r.tick = sim.tick; if (Math.hypot(r.x1 - r.x0, r.y1 - r.y0) > 2.5) { r.x0 = r.x1; r.y0 = r.y1; } }
      const x = lerp(r.x0, r.x1, this.alpha), y = lerp(r.y0, r.y1, this.alpha);
      const vis = e.alive ? sim.visibleFor(vt >= 0 ? vt : e.team, e) || vt < 0 : true;
      if (e.alive && e.team === vt && (e.kind === 'brawler' || e.kind === 'pet')) occupants.push({ x, y });
      // Tod / Respawn
      if (r.wasAlive && !e.alive) { r.deadT = 0.5; r.wasAlive = false; }
      if (!r.wasAlive && e.alive) { r.wasAlive = true; r.deadT = 0; r.spawnT = 0.5; }
      if (!e.alive) { r.deadT -= dt; }
      const showDead = !e.alive && r.deadT > 0;
      r.group.visible = (e.alive && vis) || showDead;
      if (!r.group.visible) continue;
      let sc = 1;
      if (showDead) sc = Math.max(0.01, r.deadT / 0.5); if (r.spawnT > 0) { r.spawnT -= dt; sc = 1 - Math.pow(Math.max(0, r.spawnT) / 0.5, 2) * 0.7; }
      const hy = e.z || 0;
      r.group.position.set(x, 0, y);
      const dx = r.x1 - r.x0, dy = r.y1 - r.y0;
      const speedNow = Math.hypot(dx, dy) * 30;
      // Blickrichtung weich drehen
      const face = e.kind === 'turret' ? e.face : (e.face ?? 0);
      r.faceA += shortAng(r.faceA, face) * Math.min(1, dt * 18);
      if (r.brawler) this.animBrawler(r, e, dt, speedNow, hy, sc, ctx);
      else this.animProp(r, e, dt, speedNow, hy, sc);
      // Boden-Ring
      const rel = ctx.rel ? ctx.rel(e) : (e.team === vt ? 0 : 1);
      if (r.ring.visible) { r.ring.material.color.setHex(rel === 2 ? 0x37f0a0 : rel === 0 ? 0x3b8cff : rel === 3 ? 0xffd23c : 0xff4d4d); r.ring.scale.setScalar(sc); }
      r.shadow.scale.setScalar(sc * (1 - Math.min(0.5, hy * 0.12)));
      r.shadow.material.opacity = 0.28 * (1 - Math.min(0.6, hy * 0.15));
      r.shadow.position.y = 0.025; r.ring.position.y = 0.04;
      r.hp = e.hp;
    }
    for (const [id, r] of this.recs) if (!seen.has(id)) { this.scene.remove(r.group); this.recs.delete(id); }
    return occupants;
  }
  animBrawler(r, e, dt, speed, hy, sc, ctx) {
    const P_ = r.parts, t = this.time;
    const moving = speed > 0.8;
    r.walk += dt * (moving ? 9 + speed * 0.8 : 0);
    const bob = moving ? Math.abs(Math.sin(r.walk)) * 0.08 : Math.sin(t * 2.4 + e.id) * 0.02;
    r.recoil = Math.max(0, r.recoil - dt * 6);
    const atk = e.anim?.atk > 0 ? e.anim.atk / 0.28 : 0, sup = e.anim?.sup > 0 ? e.anim.sup / 0.5 : 0;
    let sx = 1, sy = 1, sz = 1;
    if (e.anim?.dashing) { sx = 1.25; sy = 0.85; sz = 0.9; }
    if (e.stunT > 0) { sx = sz = 1; }
    const hpScale = e.big && e.big !== 1 ? e.big : 1;
    P_.root.scale.set(sx * sc * hpScale, sy * sc * hpScale, sz * sc * hpScale);
    P_.root.position.y = hy + bob + (P_.float ? Math.sin(t * 2 + e.id) * 0.08 : 0);
    P_.root.rotation.y = -r.faceA;
    P_.rig.rotation.z = moving ? -0.1 : 0; P_.rig.rotation.x = moving ? Math.sin(r.walk) * 0.03 : 0;
    if (e.stunT > 0) { P_.rig.rotation.z = Math.sin(t * 14) * 0.12; }
    const sw = moving ? Math.sin(r.walk) * 0.7 : 0;
    P_.legs.forEach((l, i) => { l.rotation.z = (i ? -sw : sw); });
    P_.armL.rotation.z = moving ? sw * 0.8 : Math.sin(t * 2 + e.id) * 0.06;
    // Arm mit Werkzeug zeigt nach vorn beim Schießen, Rückstoß
    P_.armR.rotation.z = -0.05 + (atk > 0 ? Math.sin(atk * Math.PI) * -0.2 : 0) + (sup > 0 ? Math.sin(sup * Math.PI) * 0.6 : 0);
    P_.armR.position.x = 0.02 - atk * 0.12;
    P_.head.position.y = P_.headY + (moving ? Math.abs(Math.sin(r.walk)) * 0.03 : 0); P_.head.rotation.z = moving ? -0.05 : 0;
    if (P_.tail) P_.tail.rotation.y = Math.sin(t * 5 + e.id) * 0.4;
    // Statusfarben
    if (r.decoy) { /* bleibt getönt */ }
    else if (e.invisT > 0 && e.team === ctx.viewerTeam) tintModel(P_, 0x88ccff, 0.55);
    else if (e.slowT > 0) tintModel(P_, 0x66b8ff, 0.35);
    else if (e.rageT > 0) tintModel(P_, 0xff3030, 0.35);
    else if (e.burnT > 0) tintModel(P_, 0xff7a1f, 0.3);
    else if (e.spawnProt > 0) tintModel(P_, 0xffffff, 0.35 + 0.2 * Math.sin(t * 20));
    else tintModel(P_, 0xffffff, 0);
    // Treffer-Blitz
    const hit = e.lastDmgT != null && this.sim.t - e.lastDmgT < 0.09;
    if (hit !== r.flashOn) { r.flashOn = hit; if (hit) setModelFlash(P_, 1); else { setModelFlash(P_, 0); r.tintedReset = true; P_.tinted = null; } }
    this.statusFx(r, e, dt, hy);
    // Ball/Flagge in der Hand
    if (e.hasBall || e.flag) this.carryMark(r, e);
    else if (r.carry) { r.group.remove(r.carry); r.carry = null; }
  }
  carryMark(r, e) {
    if (r.carry) return;
    r.carry = e.flag ? P.makeFlag(e.team ^ 1).root : P.makeBall(this.sim.mode?.id === 'ball' ? (this.sim.ball?.sport || 'soccer') : 'soccer').root;
    r.carry.position.set(0, 2.4, 0); r.carry.scale.setScalar(e.flag ? 0.45 : 0.55); r.group.add(r.carry);
  }
  statusFx(r, e, dt, hy) {
    const x = r.group.position.x, z = r.group.position.z, t = this.time;
    // Schild
    if (e.shield > 0) {
      if (!r.shield) { r.shield = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ color: 0x66ccff, transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending })); r.shield.position.y = 0.8; r.group.add(r.shield); }
      r.shield.visible = true; const s = Math.max(0.7, e.r * 1.7) * (1 + Math.sin(t * 6) * 0.03); r.shield.scale.setScalar(s);
    } else if (r.shield) r.shield.visible = false;
    // Betäubung
    if (e.stunT > 0) {
      if (!r.stars) { r.stars = new THREE.Group(); for (let i = 0; i < 3; i++) r.stars.add(sph(0.08, 0xffe14a, { e: 1 })); r.group.add(r.stars); }
      r.stars.visible = true; r.stars.position.y = (r.parts?.height || 1.6) + 0.15;
      r.stars.children.forEach((c, i) => { const a = t * 6 + i * 2.1; c.position.set(Math.cos(a) * 0.35, Math.sin(a * 2) * 0.05, Math.sin(a) * 0.35); });
    } else if (r.stars) r.stars.visible = false;
    // Skin-Aura
    const aura = e.skin?.fx?.aura; if (aura && e.alive && Math.random() < dt * 14) { const A = AURA_FX[aura]; if (A) this.fx.glow.add(x + (Math.random() - 0.5) * 0.9, A.y ?? 0.2, z + (Math.random() - 0.5) * 0.9, 0, A.vy, 0, fxColor(A.c), A.size, A.life); }
    // Hypercharge-Aura
    if (e.hyperT > 0) {
      if (Math.random() < dt * 30) this.fx.glow.add(x + (Math.random() - 0.5) * 0.7, 0.2, z + (Math.random() - 0.5) * 0.7, 0, 2.2, 0, e.def?.hyper?.color ?? 0xff3df2, 140, 0.6);
    }
    if (e.burnT > 0 && Math.random() < dt * 25) this.fx.glow.add(x + (Math.random() - 0.5) * 0.5, 0.4 + hy, z + (Math.random() - 0.5) * 0.5, 0, 1.6, 0, Math.random() < 0.5 ? 0xff7a1f : 0xffd23c, 120, 0.45);
    if (e.hasteT > 0 && Math.random() < dt * 14) this.fx.glow.add(x, 0.3, z, 0, 0.3, 0, 0xffe14a, 90, 0.35);
    if (e.slowT > 0 && Math.random() < dt * 8) this.fx.glow.add(x + (Math.random() - 0.5) * 0.5, 0.3, z + (Math.random() - 0.5) * 0.5, 0, 0.8, 0, 0x9ad8ff, 90, 0.5);
    if (e.rageT > 0 && Math.random() < dt * 14) this.fx.glow.add(x + (Math.random() - 0.5) * 0.5, 0.4, z + (Math.random() - 0.5) * 0.5, 0, 1.5, 0, 0xff3030, 110, 0.5);
    // Staub beim Laufen
    if (!e.air && e.moving && Math.random() < dt * 6) this.fx.smoke.add(x, 0.1, z, 0, 0.3, 0, 0xcfc4b0, 160, 0.4, { grow: 1.2 });
  }
  animProp(r, e, dt, speed, hy, sc) {
    const t = this.time, root = r.root;
    root.scale.setScalar(sc);
    root.position.y = hy + (r.bob ? Math.sin(t * 3 + e.id) * r.bob : 0);
    root.rotation.y = -r.faceA;
    if (r.turn) r.turn.rotation.y = 0;
    if (r.spin) root.rotation.y = t * r.spin;
    if (e.kind === 'boss') { root.position.y += Math.sin(t * 1.5) * 0.05; if (root.userData.orbit) root.rotation.y = -r.faceA; if (e.anim?.atk > 0) root.scale.setScalar(sc * (1 + e.anim.atk * 0.12)); }
    if (e.kind === 'minion' && speed > 0.5) root.rotation.z = Math.sin(t * 14 + e.id) * 0.1; else if (e.kind === 'minion') root.rotation.z = 0;
    // Lebensdauer: Blinken kurz vor Ablauf
    if (e.life > 0 && e.life < 1.5) root.visible = Math.floor(t * 10) % 2 === 0; else root.visible = true;
    const hit = e.lastDmgT != null && this.sim.t - e.lastDmgT < 0.09;
    if (hit !== r.flashOn) { r.flashOn = hit; root.traverse((o) => { if (o.isMesh) { if (!o.userData.base) o.userData.base = o.material; o.material = hit ? mat(0xffffff, { e: 0.8 }) : o.userData.base; } }); }
    if (!e.alive || (e.hp / e.maxHp) < 0.35) if (e.kind === 'turret' && Math.random() < dt * 5) this.fx.smoke.add(e.x, 0.8, e.y, 0, 1, 0, 0x444444, 200, 0.8, { grow: 1 });
  }

  // ---- Projektile ------------------------------------------------------------------------------------------
  syncProjs(sim, dt) {
    const seen = new Set(); const t = this.time;
    for (const p of sim.projs) {
      seen.add(p.id);
      let r = this.prec.get(p.id);
      if (!r) {
        const col = p.color ?? 0xffffff; let root;
        const rad = Math.max(0.16, p.r);
        if (p.kind === 'boom') { root = new THREE.Group(); const d = cyl(rad * 1.6, rad * 1.6, 0.06, col, { e: 0.8 }); root.add(d); const d2 = cyl(rad * 0.7, rad * 0.7, 0.08, 0xffffff, { e: 1 }); root.add(d2); }
        else if (p.kind === 'lob') { root = new THREE.Group(); root.add(sph(0.3, col, { e: 0.8 })); root.add(sph(0.18, 0xffffff, { e: 1 })); }
        else if (p.kind === 'orb') { root = new THREE.Group(); root.add(sph(rad * 1.0, col, { e: 1, t: 0.85 })); root.add(sph(rad * 0.55, 0xffffff, { e: 1 })); }
        else if (p.kind === 'flame') { root = new THREE.Group(); }
        else { root = new THREE.Group(); const b = sph(rad, col, { e: 0.9 }); b.scale.set(1.8, 1, 1); root.add(b); const c2 = sph(rad * 0.55, 0xffffff, { e: 1 }); c2.scale.set(1.8, 1, 1); root.add(c2); }
        root.traverse((o) => { o.castShadow = false; });
        const sh = P.groundDisc(0.28, 0x000000, 0.25); root.userData.sh = sh; this.scene.add(sh);
        this.scene.add(root);
        r = { root, sh, x0: p.x, y0: p.y, x1: p.x, y1: p.y, tick: -1 }; this.prec.set(p.id, r);
      }
      if (r.tick !== sim.tick) { r.x0 = r.x1; r.y0 = r.y1; r.x1 = p.x; r.y1 = p.y; r.tick = sim.tick; }
      const x = lerp(r.x0, r.x1, this.alpha), y = lerp(r.y0, r.y1, this.alpha), z = p.z ?? 0.7;
      r.root.position.set(x, z, y); r.sh.position.set(x, 0.03, y);
      r.sh.visible = p.kind === 'lob'; if (p.kind === 'lob') r.sh.scale.setScalar(0.9 + (1 - Math.min(1, z / 3.5)) * 0.4);
      if (p.kind === 'boom') r.root.rotation.y = t * 16; else r.root.rotation.y = -Math.atan2(p.vy, p.vx);
      const col = p.color ?? 0xffffff;
      if (p.kind === 'flame') { for (let i = 0; i < 2; i++) this.fx.glow.add(x, 0.7, y, (Math.random() - 0.5) * 0.6, 0.4 + Math.random() * 0.8, (Math.random() - 0.5) * 0.6, Math.random() < 0.5 ? 0xff7a1f : 0xffd23c, 260 * Math.max(0.6, p.r * 1.8), 0.35, { grow: 1.0 }); }
      else if (Math.random() < 0.9) this.fx.glow.add(x, z, y, 0, 0, 0, col, 150 * Math.max(0.8, p.r * 3), 0.22, { d: 0 });
      if (p.fx && Math.random() < 0.85) this.fx.glow.add(x + (Math.random() - 0.5) * 0.3, z + 0.1, y + (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.5, 0.3 + Math.random() * 0.5, (Math.random() - 0.5) * 0.5, fxColor(p.fx), 130, 0.5);
      if (p.kind === 'lob' && Math.random() < 0.5) this.fx.smoke.add(x, z, y, 0, 0.2, 0, 0xdddddd, 120, 0.4);
    }
    for (const [id, r] of this.prec) if (!seen.has(id)) { this.scene.remove(r.root); this.scene.remove(r.sh); this.prec.delete(id); }
  }
  // ---- Flächen (Heilfelder, Rauch, Strudel …) ---------------------------------------------------------------------
  syncAreas(sim, dt) {
    const seen = new Set(); const t = this.time;
    for (const a of sim.areas) {
      seen.add(a.id);
      let r = this.arecs.get(a.id);
      if (!r) {
        const g = new THREE.Group(); const c = a.color ?? 0xffffff;
        const kindCol = a.kind === 'heal' ? 0x6cff8c : a.kind === 'freeze' || a.kind === 'slow' ? 0x9ad8ff : a.kind === 'vortex' ? 0x9a6bff : a.kind === 'smoke' ? 0xcfd8e6 : a.kind === 'mine' ? 0xff5a3a : c;
        if (a.kind === 'mine') { g.add(P.groundDisc(a.r, kindCol, 0.12)); g.add(P.groundRing(a.r, kindCol, 0.5)); const m = cyl(0.22, 0.26, 0.12, 0x3a3f4d, { m: 0.6 }); m.position.y = 0.06; const l = sph(0.07, 0xff2a2a, { e: 1 }); l.position.y = 0.16; g.add(m, l); g.userData.light = l; }
        else if (a.kind === 'smoke') { g.add(P.groundDisc(a.r, 0xcfd8e6, 0.12)); }
        else { g.add(P.groundDisc(a.r, kindCol, 0.2)); const ring = P.groundRing(a.r, kindCol, 0.9); g.add(ring); g.userData.ring = ring; }
        this.scene.add(g); r = { root: g, col: kindCol }; this.arecs.set(a.id, r);
      }
      r.root.position.set(a.x, 0, a.y);
      const k = a.dur ? a.t / a.dur : 1;
      if (r.root.userData.ring) { r.root.userData.ring.material.opacity = 0.5 + 0.4 * Math.sin(t * 5); if (a.kind === 'vortex') r.root.userData.ring.rotation.y = t * 3; }
      if (r.root.userData.light) r.root.userData.light.material.emissiveIntensity = a.armT > 0 ? 0.2 : (0.5 + 0.5 * Math.sin(t * 8));
      // Partikel je Art
      const rr = a.r, rnd = Math.random;
      if (a.kind === 'heal' && rnd() < dt * 20) this.fx.glow.add(a.x + (rnd() - 0.5) * rr * 1.6, 0.1, a.y + (rnd() - 0.5) * rr * 1.6, 0, 1.4, 0, 0x6cff8c, 130, 0.9);
      else if ((a.kind === 'freeze' || a.kind === 'slow') && rnd() < dt * 16) this.fx.glow.add(a.x + (rnd() - 0.5) * rr * 1.6, 0.1, a.y + (rnd() - 0.5) * rr * 1.6, 0, 0.8, 0, 0xbfe9ff, 120, 0.8);
      else if (a.kind === 'vortex') { for (let i = 0; i < 2; i++) { const an = rnd() * 6.28, d = rr * (0.4 + rnd() * 0.7); this.fx.glow.add(a.x + Math.cos(an) * d, 0.3 + rnd() * 0.6, a.y + Math.sin(an) * d, -Math.sin(an) * 4 - Math.cos(an) * 1.5, 0, Math.cos(an) * 4 - Math.sin(an) * 1.5, 0xc7a6ff, 150, 0.6); } }
      else if (a.kind === 'smoke' && rnd() < dt * 22) this.fx.smoke.add(a.x + (rnd() - 0.5) * rr * 1.5, 0.3 + rnd() * 0.8, a.y + (rnd() - 0.5) * rr * 1.5, (rnd() - 0.5) * 0.5, 0.2, (rnd() - 0.5) * 0.5, 0xd8dfe9, 700, 1.6 * Math.min(1, k * 2 + 0.2), { grow: 0.5 });
    }
    for (const [id, r] of this.arecs) if (!seen.has(id)) { this.scene.remove(r.root); this.arecs.delete(id); }
  }
  syncPickups(sim, dt) {
    const seen = new Set(); const t = this.time;
    for (const pk of sim.pickups) {
      seen.add(pk.id);
      let r = this.pkrecs.get(pk.id);
      if (!r) { r = P.makePickup(pk.kind); this.scene.add(r.root); this.pkrecs.set(pk.id, r); }
      r.root.position.set(pk.x, 0, pk.y);
      r.inner.position.y = 0.55 + Math.sin(t * 3 + pk.id) * 0.1; r.inner.rotation.y = t * 2 + pk.id;
      r.root.visible = !(pk.life && pk.life - pk.age < 3 && Math.floor(t * 8) % 2);
      if (Math.random() < dt * 2) this.fx.glow.add(pk.x, 0.4, pk.y, 0, 0.8, 0, 0xffffff, 70, 0.6);
    }
    for (const [id, r] of this.pkrecs) if (!seen.has(id)) { this.scene.remove(r.root); this.pkrecs.delete(id); }
  }
  syncObjs(sim, dt) {
    const t = this.time; const a = sim.arena;
    for (const o of sim.objs) {
      let r = this.orecs.get(o);
      if (!r) {
        let root = null;
        switch (o.type) {
          case 'ball': { const b = P.makeBall(o.sport); root = b.root; r = { root, ball: b.ball, sh: P.groundDisc(0.5, 0x000000, 0.3) }; this.scene.add(r.sh); break; }
          case 'goal': root = P.makeGoal(o.team, o.hw, o.team === 0 ? 1 : -1).root; break;
          case 'hoop': root = P.makeHoop(o.team).root; if (o.team === 1) root.rotation.y = Math.PI; break;
          case 'flag': { const f = P.makeFlag(o.team); root = f.root; r = { root, cloth: f.cloth }; const hb = P.groundRing(0.9, P.TEAM_COL[o.team], 0.7); hb.position.set(o.hx, 0.04, o.hy); this.scene.add(hb); r.base = hb; break; }
          case 'zone': { root = new THREE.Group(); const ring = P.groundRing(o.r, 0xffffff, 0.95), disc = P.groundDisc(o.r, 0xffffff, 0.18); root.add(ring, disc); r = { root, ring, disc }; break; }
          case 'cp': root = P.makeCheckpoint(o.finish).root; break;
          case 'mine': { root = new THREE.Group(); const m = box(1.6, 0.9, 1.6, 0x8a6a4a); m.position.y = 0.45; root.add(m, P.groundRing(o.r + 0.6, 0xb25cff, 0.6)); for (let i = 0; i < 6; i++) { const g = sph(0.14, 0xb25cff, { e: 1 }); g.position.set(Math.cos(i) * 0.5, 0.95, Math.sin(i) * 0.5); root.add(g); } break; }
          default: break;
        }
        if (!root) { this.orecs.set(o, { root: null }); continue; }
        if (!r) r = { root };
        if (o.type === 'goal' || o.type === 'hoop' || o.type === 'cp') root.position.set(o.x, 0, o.y);
        this.scene.add(root); this.orecs.set(o, r);
      }
      if (!r.root) continue;
      switch (o.type) {
        case 'ball': {
          const z = (o.z ?? 0.5) ; r.root.position.set(o.x, Math.max(0.5, z), o.y); r.sh.position.set(o.x, 0.03, o.y); r.sh.scale.setScalar(Math.max(0.5, 1.1 - (z - 0.5) * 0.15));
          const sp = Math.hypot(o.vx || 0, o.vy || 0); r.ball.rotation.z -= (o.vx || 0) * dt * 2; r.ball.rotation.x += (o.vy || 0) * dt * 2;
          if (sp > 6 && Math.random() < 0.6) this.fx.glow.add(o.x, 0.5, o.y, 0, 0, 0, 0xffffff, 120, 0.25);
          break;
        }
        case 'flag': {
          r.root.position.set(o.x ?? o.hx, 0, o.y ?? o.hy); r.root.visible = o.state !== 'carried' || !!o.x;
          r.cloth.rotation.y = Math.sin(t * 5) * 0.2; r.root.visible = o.state !== 'carried'; break;
        }
        case 'zone': {
          r.root.position.set(o.x, 0, o.y); const col = o.owner === 0 ? 0x3b8cff : o.owner === 1 ? 0xff4d4d : 0xffffff;
          r.ring.material.color.setHex(col); r.disc.material.color.setHex(col); r.disc.material.opacity = 0.14 + Math.min(0.3, (o.prog || 0) * 0.3) + Math.sin(t * 4) * 0.03;
          if ((o.cnt?.[0] || 0) && (o.cnt?.[1] || 0)) r.ring.material.color.setHex(0xffd23c);
          break;
        }
        default: break;
      }
    }
    // Showdown-Zone: gefährlicher Rand
    if (sim.zone) {
      if (!this.zoneMesh) { const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 5, 64, 1, true), new THREE.MeshBasicMaterial({ color: 0x40ff80, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })); m.position.y = 2.5; m.renderOrder = 6; this.scene.add(m); this.zoneMesh = m; }
      const z = sim.zone; this.zoneMesh.visible = true; this.zoneMesh.position.x = z.cx; this.zoneMesh.position.z = z.cy; this.zoneMesh.scale.set(z.r, 1, z.r); this.zoneMesh.material.opacity = 0.16 + 0.08 * Math.sin(t * 3);
    } else if (this.zoneMesh) this.zoneMesh.visible = false;
  }

  // ---- Ereignisse -> Effekte -----------------------------------------------------------------------------------
  handleEvents(events, ctx) {
    const fx = this.fx; const vt = ctx.viewerTeam;
    for (const ev of events) {
      switch (ev.k) {
        case 'hit': {
          const col = ev.crit ? '#ffe14a' : ev.team === vt ? '#ff8a8a' : '#ffffff';
          if (ev.a > 0) fx.floater(ev.x, 1.6, ev.y, String(Math.round(ev.a)), col, ev.crit ? 1.3 : 1, 'dmg');
          fx.burst(ev.x, 0.8, ev.y, ev.crit ? 0xffe14a : 0xffffff, 5, 3, 120, 0.3);
          break;
        }
        case 'heal': if (ev.a > 20) fx.floater(ev.x, 1.5, ev.y, '+' + Math.round(ev.a), '#6cff8c', 1, 'heal'); fx.burst(ev.x, 0.6, ev.y, 0x6cff8c, 3, 1.5, 120, 0.6, { g: -1 }); break;
        case 'explode': fx.explosion(ev.x, ev.y, ev.r, ev.c ?? 0xffa030, ev.big); break;
        case 'impact': fx.burst(ev.x, 0.7, ev.y, ev.c ?? 0xffffff, ev.wall ? 6 : 8, 3, 140, 0.3); if (ev.wall) fx.puff(ev.x, 0.5, ev.y, 0xb8b0a0, 2, 200); break;
        case 'spark': fx.burst(ev.x, 0.8, ev.y, ev.c ?? 0xffffff, 6, 3.5, 130, 0.25); break;
        case 'shoot': { const e = this.sim?.byId(ev.id); fx.burst(ev.x + Math.cos(ev.ang) * 0.6, 0.8, ev.y + Math.sin(ev.ang) * 0.6, e?.def?.colors?.c3 ?? 0xffffff, 3, 2, 110, 0.18, { up: 0.3 }); if (ev.id === ctx.focusId && ev.kind !== 'melee') fx.shake(0.03); break; }
        case 'swing': fx.swing(ev.x, ev.y, ev.ang, ev.range, ev.arc, ev.c ?? 0xffffff, 0.22); break;
        case 'beam': fx.beam(ev.x, ev.y, ev.x2, ev.y2, ev.w, ev.c ?? 0xffffff, ev.sup ? 0.35 : 0.18); if (ev.sup) fx.shake(0.25); break;
        case 'chain': fx.chain(ev.pts, ev.c ?? 0xffffff); break;
        case 'marker': fx.marker(ev.x, ev.y, ev.r, ev.t, ev.team === vt ? 0x40d0ff : 0xff4040); break;
        case 'meteor': fx.burst(ev.x, 3, ev.y, 0xff7a30, 10, 4, 220, 0.5); fx.shake(0.18); break;
        case 'ring': fx.ring(ev.x, ev.y, ev.r, ev.c ?? 0xffffff, 0.5); break;
        case 'vanish': fx.burst(ev.x, 0.6, ev.y, ev.c ?? 0xb080ff, ev.arrive ? 14 : 10, 3, 200, 0.5, { g: 0.5 }); fx.puff(ev.x, 0.4, ev.y, 0xb8a8e0, 3, 300); break;
        case 'spawn': fx.ring(ev.x, ev.y, 1.4, 0xffffff, 0.5); fx.burst(ev.x, 0.2, ev.y, 0xffffff, 12, 2.5, 160, 0.7, { g: -0.5, up: 2 }); break;
        case 'death': { const big = ev.big || 1; fx.burst(ev.x, 0.8, ev.y, 0xffffff, 16 * big, 5 * big, 180, 0.7, { g: 4 }); fx.puff(ev.x, 0.5, ev.y, 0xe8e8f0, 6, 420); if (ev.kind === 'brawler') fx.ring(ev.x, ev.y, 1.8, ev.team === vt ? 0x3b8cff : 0xff4d4d, 0.6); if (ev.boss) fx.shake(0.8); else fx.shake(0.12 * big); break; }
        case 'land': fx.ring(ev.x, ev.y, ev.soft ? 1.0 : 2.0, 0xffffff, 0.4); fx.puff(ev.x, 0.3, ev.y, 0xcfc4b0, ev.soft ? 3 : 8, 400); if (!ev.soft) fx.shake(0.25); break;
        case 'pad': fx.ring(ev.x, ev.y, 1.2, 0xffe14a, 0.5); fx.burst(ev.x, 0.2, ev.y, 0xffe14a, 8, 3, 150, 0.5, { up: 2 }); break;
        case 'tile': fx.debris(ev.x, 0.6, ev.y, ev.type === T.CRATE ? 0xd9a441 : ev.type === T.BUSH ? 0x4cbf56 : 0xb08a5a, 12); fx.puff(ev.x, 0.5, ev.y, 0xb8b0a0, 3, 300); break;
        case 'pickup': fx.burst(ev.x, 0.6, ev.y, 0xffffff, 8, 3, 130, 0.4); fx.ring(ev.x, ev.y, 0.8, 0xffffff, 0.3); break;
        case 'stars': fx.burst(ev.x, 1.0, ev.y, 0xffd23c, 14, 4, 200, 0.8); break;
        case 'super': { fx.ring(ev.x, ev.y, 2.4, 0xffd23c, 0.5); fx.burst(ev.x, 0.8, ev.y, 0xffd23c, 14, 4, 220, 0.6); if (ev.id === ctx.focusId) fx.shake(0.15); break; }
        case 'hyper': fx.ring(ev.x, ev.y, 3, ev.c ?? 0xff3df2, 0.7); fx.burst(ev.x, 0.6, ev.y, ev.c ?? 0xff3df2, 24, 6, 240, 0.8); fx.shake(0.3); break;
        case 'gadget': fx.ring(ev.x, ev.y, 1.8, 0x7dffb0, 0.45); fx.burst(ev.x, 0.8, ev.y, 0x7dffb0, 10, 3, 160, 0.5); break;
        case 'dodge': fx.floater(ev.x, 1.7, ev.y, 'AUSGEWICHEN', '#bfe9ff', 0.8, 'heal'); break;
        case 'burnfx': fx.burst(ev.x, 0.4, ev.y, ev.zone ? 0x60ff80 : ev.void ? 0x8a5cff : 0xff7a1f, 6, 2.5, 150, 0.5); break;
        case 'ballhit': fx.ring(ev.x, ev.y, 1.0, 0xffffff, 0.3); fx.burst(ev.x, 0.6, ev.y, 0xffffff, 6, 3, 130, 0.3); break;
        case 'goal': fx.shake(0.6); fx.flash = 1; fx.flashColor = ev.team === vt ? '#9ad0ff' : '#ff9a9a'; for (let i = 0; i < 6; i++) fx.pending.push({ t: i * 0.12, fn: () => fx.burst(ev.x + (Math.random() - 0.5) * 4, 1 + Math.random() * 3, ev.y + (Math.random() - 0.5) * 4, [0xffd23c, 0xff5de0, 0x5ad2ff, 0x6cff8c][i % 4], 24, 6, 240, 1.1, { g: 3 }) }); break;
        case 'checkpoint': fx.ring(ev.x, ev.y, 2, 0xffd23c, 0.5); break;
        case 'revive': fx.ring(ev.x, ev.y, 2, 0x6cff8c, 0.6); fx.burst(ev.x, 0.5, ev.y, 0x6cff8c, 18, 3, 200, 0.9, { up: 2, g: -1 }); break;
        case 'roar': fx.ring(ev.x, ev.y, 7, 0xffd0a0, 0.7); fx.shake(0.55); break;
        case 'bossdown': fx.shake(1); fx.flash = 1; fx.flashColor = '#ffffff'; for (let i = 0; i < 10; i++) fx.pending.push({ t: i * 0.1, fn: () => fx.explosion(ev.x + (Math.random() - 0.5) * 4, ev.y + (Math.random() - 0.5) * 4, 2.2, 0xffa030, true) }); break;
        case 'mineBurst': fx.burst(ev.x, 1, ev.y, 0xb25cff, 16, 5, 220, 0.8); fx.ring(ev.x, ev.y, 2.5, 0xb25cff, 0.6); break;
        case 'waveclear': fx.flash = 0.6; fx.flashColor = '#ffffff'; break;
        default: break;
      }
    }
  }

  // ---- Zielanzeige ---------------------------------------------------------------------------------------------
  // aim: { x, y, ang, kind: 'line'|'circle'|'arc'|'none', len, width, radius, color }
  setAim(aim) { this.aim = aim; }
  updateAim() {
    const g = this.aimGroup, a = this.aim;
    if (!a || a.kind === 'none') { g.visible = false; return; }
    g.visible = true; const { line, tip, ring } = g.userData;
    g.position.set(a.x, 0.07, a.y); g.rotation.y = 0;
    const col = a.color ?? 0xffffff;
    for (const m of [line, tip, ring]) m.material.color.setHex(col);
    if (a.kind === 'line') {
      line.visible = true; tip.visible = false; ring.visible = false;
      line.scale.set(a.len, a.width || 0.5, 1); line.rotation.set(-Math.PI / 2, 0, 0);
      line.position.set(Math.cos(a.ang) * a.len / 2, 0, Math.sin(a.ang) * a.len / 2);
      line.rotation.set(-Math.PI / 2, 0, 0); line.rotation.z = -a.ang; line.rotation.order = 'YXZ'; line.rotation.set(-Math.PI / 2, 0, -a.ang, 'ZYX');
      line.rotation.set(-Math.PI / 2, 0, 0); line.quaternion.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)); line.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a.ang));
    } else if (a.kind === 'circle') {
      line.visible = true; line.scale.set(Math.hypot(a.tx - a.x, a.ty - a.y), 0.12, 1); line.position.set((a.tx - a.x) / 2, 0, (a.ty - a.y) / 2);
      line.quaternion.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)); line.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.atan2(a.ty - a.y, a.tx - a.x)));
      tip.visible = true; tip.position.set(a.tx - a.x, 0, a.ty - a.y); tip.scale.set(a.radius, a.radius, 1); ring.visible = true; ring.position.copy(tip.position); ring.scale.set(a.radius, a.radius, 1);
    } else if (a.kind === 'arc') {
      line.visible = true; tip.visible = false; ring.visible = false; line.scale.set(a.len, a.len * 0.9, 1); line.position.set(Math.cos(a.ang) * a.len / 2, 0, Math.sin(a.ang) * a.len / 2);
      line.quaternion.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)); line.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a.ang));
    }
  }

  // ---- Kamera -------------------------------------------------------------------------------------------------------
  updateCamera(dt, ctx) {
    const sim = this.sim, a = sim.arena; const cam = this.camera; const top = this.opts.viewMode === 'top';
    const f = ctx.focus; let tx = a.w / 2, tz = a.h / 2;
    if (f) { tx = lerp(f.x1 ?? f.x, f.x, 1); tz = f.y; const rec = this.recs.get(f.id); if (rec) { tx = lerp(rec.x0, rec.x1, this.alpha); tz = lerp(rec.y0, rec.y1, this.alpha); } if (ctx.look) { tx += ctx.look.x * 2.2; tz += ctx.look.y * 2.2; } }
    // Sichtfeld so wählen, dass Breite ~ viewTiles Kacheln zeigt (Hochformat: Höhe mindestens 15)
    const aspect = this.size.w / this.size.h;
    const baseTiles = ctx.viewTiles || 17; const hTiles = Math.max(baseTiles / aspect, 9.5);
    const fovT = Math.tan((cam.fov * Math.PI) / 360);
    const pitch = top ? Math.PI / 2 - 0.0001 : 1.0; // Neigung der Kamera über dem Boden
    let dist = ((hTiles / 2) / fovT) * (top ? 1 : 1.05);
    if (ctx.zoom) dist *= ctx.zoom;
    // Begrenzen auf Arena (+ Rand)
    const mx = Math.max(0, a.w / 2 - 6), mz = Math.max(0, a.h / 2 - 4);
    const clampTo = (v, c, m) => Math.max(c - m - 2, Math.min(c + m + 2, v));
    const ww = hTiles * aspect / 2;
    if (a.w <= ww * 2 + 2) tx = a.w / 2; else tx = Math.max(ww - 2, Math.min(a.w - ww + 2, tx));
    if (a.h <= hTiles + 2) tz = a.h / 2 + (top ? 0 : 0.8); else tz = Math.max(hTiles / 2 - 1.5, Math.min(a.h - hTiles / 2 + 1.5, tz));
    if (!this.cam.init) { this.cam.x = tx; this.cam.z = tz; this.cam.init = true; }
    const k = ctx.snap ? 1 : Math.min(1, dt * 7);
    this.cam.x += (tx - this.cam.x) * k; this.cam.z += (tz - this.cam.z) * k;
    const sh = this.fx.shakeAmt * (this.opts.shake ?? 1);
    const ox = (Math.random() - 0.5) * sh, oz = (Math.random() - 0.5) * sh;
    cam.position.set(this.cam.x + ox, Math.sin(pitch) * dist, this.cam.z + Math.cos(pitch) * dist + oz);
    cam.up.set(0, 1, top ? -1 : 0); cam.up.set(0, 1, 0);
    if (top) { cam.up.set(0, 0, -1); }
    cam.lookAt(this.cam.x + ox, 0, this.cam.z + oz);
    this.sun.position.x = this.cam.x - 12; this.sun.position.z = this.cam.z + 14; this.sun.target.position.set(this.cam.x, 0, this.cam.z);
    this.sun.target.updateMatrixWorld();
  }

  // ---- Bild --------------------------------------------------------------------------------------------------------------
  // ctx: { viewerTeam, focus: entity|null, focusId, look:{x,y}, alpha (0..1 Zwischenbild), rel(e) }
  render(sim, dt, ctx) {
    if (!this.sim) return;
    this.time += dt; this.alpha = ctx.alpha ?? 1;
    const occupants = this.syncEnts(sim, dt, ctx);
    this.syncProjs(sim, dt); this.syncAreas(sim, dt); this.syncPickups(sim, dt); this.syncObjs(sim, dt);
    if (ctx.events?.length) this.handleEvents(ctx.events, ctx);
    this.arenaView.update(this.time, dt, occupants);
    if (this.weather) this.weather.update(dt, this.time, this.cam.x, this.cam.z);
    this.fx.update(dt);
    this.updateAim();
    this.updateCamera(dt, ctx);
    this.renderer.render(this.scene, this.camera);
  }
}
