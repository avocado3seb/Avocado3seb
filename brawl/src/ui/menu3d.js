// 3D-Bühne im Menü (Drehteller) + Portraits der Brawler als Bilder
import * as THREE from 'three';
import { buildBrawlerModel } from '../render/models.js';

function lights(scene) {
  scene.add(new THREE.HemisphereLight(0xffffff, 0x6a5aa8, 0.9));
  const d = new THREE.DirectionalLight(0xffffff, 1.5); d.position.set(3, 6, 5); scene.add(d);
  const r = new THREE.DirectionalLight(0xa070ff, 0.8); r.position.set(-4, 3, -3); scene.add(r);
}
function fitModel(model, parts) { const box = new THREE.Box3().setFromObject(model); const h = box.max.y - box.min.y; return { h, top: box.max.y }; }

export class Menu3D {
  constructor(root) {
    this.root = root; this.canvas = document.createElement('canvas'); this.canvas.className = 'menu3d'; root.appendChild(this.canvas);
    try { this.r = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true }); } catch { this.r = null; return; }
    this.r.setClearColor(0, 0); this.r.outputColorSpace = THREE.SRGBColorSpace; this.r.toneMapping = THREE.ACESFilmicToneMapping; this.r.toneMappingExposure = 0.95;
    this.scene = new THREE.Scene(); lights(this.scene);
    this.cam = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    const stage = new THREE.Group(); this.scene.add(stage); this.stage = stage;
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.7, 0.18, 40), new THREE.MeshStandardMaterial({ color: 0x3b2a86, roughness: 0.6, metalness: 0.2 })); disc.position.y = -0.09; stage.add(disc);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.05, 8, 48), new THREE.MeshBasicMaterial({ color: 0xffd23c })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.01; stage.add(ring); this.ring = ring;
    this.holder = new THREE.Group(); stage.add(this.holder);
    this.spark = this.makeSparks(); this.scene.add(this.spark);
    this.yaw = 0.5; this.drag = null; this.t = 0; this.active = false; this.size = { w: 0, h: 0 }; this.offX = 0; this.zoom = 1;
    this.onDown = (e) => { this.drag = { x: e.clientX, yaw: this.yaw }; }; this.onMove = (e) => { if (this.drag) this.yaw = this.drag.yaw + (e.clientX - this.drag.x) * 0.012; }; this.onUp = () => { this.drag = null; };
    this.canvas.addEventListener('pointerdown', this.onDown); window.addEventListener('pointermove', this.onMove); window.addEventListener('pointerup', this.onUp);
    this.loop = this.loop.bind(this);
  }
  makeSparks() {
    const n = 60, g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * 6; pos[i * 3 + 1] = Math.random() * 4; pos[i * 3 + 2] = (Math.random() - 0.5) * 4 - 1; }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); return new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffe9a8, size: 0.05, transparent: true, opacity: 0.7 }));
  }
  show(def, skin) {
    if (!this.r) return; this.key = def.id + ':' + (skin?.id || '');
    while (this.holder.children.length) { const o = this.holder.children.pop(); o.traverse((m) => { m.geometry?.dispose?.(); }); }
    this.parts = buildBrawlerModel(def, skin); this.holder.add(this.parts.root); const f = fitModel(this.parts.root); this.mh = f.h || 1.6;
    this.scale = 1.7 / Math.max(1.2, this.mh); this.holder.scale.setScalar(this.scale);
    this.parts.root.traverse((o) => { o.castShadow = false; });
    this.ring.material.color.setHex(def.colors.c3);
    this.bump = 1;
  }
  start() { if (!this.r || this.active) return; this.active = true; this.last = performance.now(); this.raf = requestAnimationFrame(this.loop); }
  stop() { this.active = false; cancelAnimationFrame(this.raf); }
  setOffset(x, yp = 0) { this.offX = x; this.offYp = yp; }
  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight; if (!w || !h) return; if (w === this.size.w && h === this.size.h) return; this.size = { w, h };
    this.r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
  }
  loop(now) {
    if (!this.active) return; this.raf = requestAnimationFrame(this.loop); const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now; this.t += dt; this.resize();
    if (!this.drag) this.yaw += dt * 0.35; this.stage.rotation.y = this.yaw;
    if (this.bump > 0) this.bump = Math.max(0, this.bump - dt * 3);
    const p = this.parts; if (p) { const b = Math.sin(this.t * 2.2) * 0.03; p.root.position.y = b + this.bump * 0.12; if (p.armL) p.armL.rotation.z = Math.sin(this.t * 2) * 0.12 + 0.1; if (p.armR) p.armR.rotation.z = -Math.sin(this.t * 2) * 0.12 - 0.1; }
    const asp = this.cam.aspect; const dist = (asp < 1 ? 9.2 : 4.6) / this.zoom; this.cam.position.set(0, 1.5, dist); this.cam.lookAt(0, 0.95, 0);
    if (asp >= 1) this.cam.setViewOffset(this.size.w, this.size.h, -this.offX * this.size.w, 0, this.size.w, this.size.h); else this.cam.setViewOffset(this.size.w, this.size.h, 0, (this.offYp || 0) * this.size.h, this.size.w, this.size.h);
    this.spark.rotation.y += dt * 0.1; this.r.render(this.scene, this.cam);
  }
  dispose() {
    this.stop(); if (!this.r) return; this.canvas.removeEventListener('pointerdown', this.onDown); window.removeEventListener('pointermove', this.onMove); window.removeEventListener('pointerup', this.onUp);
    this.scene.traverse((o) => { o.geometry?.dispose?.(); }); this.r.dispose(); this.r.forceContextLoss?.(); this.canvas.remove(); this.r = null;
  }
}

// ---------- Portraits ----------
let PR = null; const cache = new Map(); const queue = []; let busy = false;
function setup() {
  const canvas = document.createElement('canvas'); const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setSize(128, 128, false); r.setPixelRatio(1); r.setClearColor(0, 0); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.95;
  const scene = new THREE.Scene(); lights(scene); const cam = new THREE.PerspectiveCamera(28, 1, 0.1, 50); PR = { r, scene, cam, canvas, holder: new THREE.Group() }; scene.add(PR.holder);
}
function renderPortrait(def, skin) {
  if (!PR) setup(); const { r, scene, cam, holder } = PR;
  while (holder.children.length) holder.remove(holder.children[0]);
  const parts = buildBrawlerModel(def, skin); holder.add(parts.root); const b = new THREE.Box3().setFromObject(parts.root); const hgt = b.max.y - b.min.y; const topY = b.max.y;
  // Kopfbereich (obere 60 %) formatfüllend
  const focus = topY - hgt * 0.32; const span = Math.max(0.9, hgt * 0.7); const d = span / (2 * Math.tan((cam.fov * Math.PI) / 360));
  cam.position.set(d * 0.45, focus + span * 0.05, d); cam.lookAt(0, focus, 0); r.render(scene, cam);
  const url = PR.canvas.toDataURL('image/png'); parts.root.traverse((o) => { o.geometry?.dispose?.(); }); return url;
}
function pump() {
  if (busy) return; busy = true;
  const run = () => { const t0 = performance.now(); while (queue.length && performance.now() - t0 < 24) { const j = queue.shift(); try { const u = renderPortrait(j.def, j.skin); cache.set(j.key, u); j.cbs.forEach((cb) => cb(u)); } catch (e) { j.cbs.forEach((cb) => cb(null)); } } if (queue.length) setTimeout(run, 8); else busy = false; };
  setTimeout(run, 0);
}
export function portrait(def, skin, cb) {
  const key = def.id + ':' + (skin?.id || '') + (skin?.c1 || ''); if (cache.has(key)) { cb(cache.get(key)); return; }
  const ex = queue.find((q) => q.key === key); if (ex) { ex.cbs.push(cb); return; }
  queue.push({ key, def, skin, cbs: [cb] }); pump();
}
export function clearPortraitQueue() { queue.length = 0; busy = false; }
export function disposePortraits() { queue.length = 0; busy = false; if (PR) { PR.r.dispose(); PR.r.forceContextLoss?.(); PR = null; } }
