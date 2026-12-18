// Effekte: Partikel (additiv + normal), Ringe, Strahlen, Schwünge, Warnmarker, Blitzketten, schwebende Zahlen
import * as THREE from 'three';

export const VS = `
attribute float size; attribute vec4 color; attribute float rot;
varying vec4 vColor; uniform float scale;
void main(){ vColor = color; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * scale / -mv.z; gl_Position = projectionMatrix * mv; }`;
export const FS = `
varying vec4 vColor; uniform float soft;
void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d)*2.0; if(r>1.0) discard; float a = smoothstep(1.0, soft, r); gl_FragColor = vec4(vColor.rgb, vColor.a * a); }`;

export class Particles {
  constructor(max, additive, soft = 0.2) {
    this.max = max; this.n = 0; this.maxA = additive ? 1 : 0.5;
    this.pos = new Float32Array(max * 3); this.vel = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.siz = new Float32Array(max);
    this.life = new Float32Array(max); this.life0 = new Float32Array(max); this.grav = new Float32Array(max); this.drag = new Float32Array(max); this.grow = new Float32Array(max); this.siz0 = new Float32Array(max);
    this.rgb = new Float32Array(max * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.siz, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { scale: { value: 800 }, soft: { value: soft } }, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = additive ? 5 : 4;
  }
  add(x, y, z, vx, vy, vz, color, size, life, o = {}) {
    if (this.n >= this.max) return;
    const i = this.n++, c = new THREE.Color(color);
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.rgb[i * 3] = c.r; this.rgb[i * 3 + 1] = c.g; this.rgb[i * 3 + 2] = c.b;
    this.siz0[i] = size; this.siz[i] = size; this.life[i] = this.life0[i] = life; this.grav[i] = o.g ?? 0; this.drag[i] = o.d ?? 0; this.grow[i] = o.grow ?? 0;
  }
  update(dt) {
    let i = 0;
    while (i < this.n) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.n--; const j = this.n; if (i !== j) { for (let k = 0; k < 3; k++) { this.pos[i * 3 + k] = this.pos[j * 3 + k]; this.vel[i * 3 + k] = this.vel[j * 3 + k]; this.rgb[i * 3 + k] = this.rgb[j * 3 + k]; } this.siz0[i] = this.siz0[j]; this.life[i] = this.life[j]; this.life0[i] = this.life0[j]; this.grav[i] = this.grav[j]; this.drag[i] = this.drag[j]; this.grow[i] = this.grow[j]; } continue; }
      const dr = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[i * 3] *= dr; this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * dr - this.grav[i] * dt; this.vel[i * 3 + 2] *= dr;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      if (this.pos[i * 3 + 1] < 0.03 && this.grav[i] > 0) { this.pos[i * 3 + 1] = 0.03; this.vel[i * 3 + 1] *= -0.3; this.vel[i * 3] *= 0.7; this.vel[i * 3 + 2] *= 0.7; }
      const k = this.life[i] / this.life0[i];
      this.col[i * 4] = this.rgb[i * 3]; this.col[i * 4 + 1] = this.rgb[i * 3 + 1]; this.col[i * 4 + 2] = this.rgb[i * 3 + 2]; this.col[i * 4 + 3] = Math.min(1, k * 2) * this.maxA;
      this.siz[i] = this.siz0[i] * (1 + this.grow[i] * (1 - k)) * (k < 0.3 ? 0.5 + k * 1.6 : 1);
      i++;
    }
    this.geo.setDrawRange(0, this.n);
    for (const a of ['position', 'color', 'size']) this.geo.attributes[a].needsUpdate = true;
  }
}

const RING_GEO = new THREE.RingGeometry(0.92, 1, 48); RING_GEO.rotateX(-Math.PI / 2);
const DISC_GEO = new THREE.CircleGeometry(1, 40); DISC_GEO.rotateX(-Math.PI / 2);
const SECTOR = (arc) => { const g = new THREE.CircleGeometry(1, 24, -arc / 2, arc); g.rotateX(-Math.PI / 2); return g; };

export class FX {
  constructor(scene) {
    this.scene = scene;
    this.glow = new Particles(2500, true, 0.0); this.smoke = new Particles(1500, false, 0.35);
    scene.add(this.glow.points, this.smoke.points);
    this.items = []; // zeitgesteuerte Meshes
    this.floaters = []; this.shakeAmt = 0; this.flash = 0; this.flashColor = '#ffffff';
    this.pending = []; // verzögerte Effekte
  }
  setScale(h) { this.glow.mat.uniforms.scale.value = h; this.smoke.mat.uniforms.scale.value = h; }
  // --- Meshes ---
  _item(mesh, life, fn) { this.scene.add(mesh); this.items.push({ mesh, life, t: 0, fn }); return mesh; }
  ring(x, z, r, color, life = 0.45, y = 0.06) {
    const m = new THREE.Mesh(RING_GEO, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.renderOrder = 3;
    this._item(m, life, (k) => { const s = Math.max(0.01, r * (0.15 + 0.85 * (1 - (1 - k) ** 2))); m.scale.set(s, 1, s); m.material.opacity = 0.9 * (1 - k); });
  }
  disc(x, z, r, color, life = 0.35, op = 0.5) {
    const m = new THREE.Mesh(DISC_GEO, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false })); m.position.set(x, 0.05, z); m.scale.set(r, 1, r); m.renderOrder = 3;
    this._item(m, life, (k) => { m.material.opacity = op * (1 - k); m.scale.set(r * (0.6 + 0.4 * k), 1, r * (0.6 + 0.4 * k)); });
  }
  marker(x, z, r, life, color = 0xff4040) { // Warnkreis, der sich füllt
    const g = new THREE.Group(); g.position.set(x, 0.05, z);
    const o = new THREE.Mesh(RING_GEO, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false })); o.scale.set(r, 1, r);
    const i = new THREE.Mesh(DISC_GEO, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.25, depthWrite: false })); i.renderOrder = 3; o.renderOrder = 3;
    g.add(o, i); this._item(g, life, (k) => { const s = r * Math.max(0.05, k); i.scale.set(s, 1, s); g.visible = true; });
  }
  beam(x, z, x2, z2, w, color, life = 0.18) {
    const dx = x2 - x, dz = z2 - z, L = Math.hypot(dx, dz) || 0.01;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 10, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.rotation.set(0, 0, Math.PI / 2); const g = new THREE.Group(); g.add(m); g.position.set((x + x2) / 2, 0.75, (z + z2) / 2); g.rotation.y = -Math.atan2(dz, dx);
    m.scale.set(Math.max(0.12, w * 0.5), L, Math.max(0.12, w * 0.5));
    const core = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
    core.rotation.set(0, 0, Math.PI / 2); core.scale.set(Math.max(0.05, w * 0.18), L, Math.max(0.05, w * 0.18)); g.add(core);
    this._item(g, life, (k) => { m.material.opacity = 0.85 * (1 - k); core.material.opacity = 0.9 * (1 - k); const s = Math.max(0.12, w * 0.5) * (1 - k * 0.6); m.scale.x = s; m.scale.z = s; });
    for (let i = 0; i < Math.min(14, L * 1.4); i++) { const t = Math.random(); this.glow.add(x + dx * t, 0.75, z + dz * t, (Math.random() - 0.5) * 2, Math.random() * 2, (Math.random() - 0.5) * 2, color, 140, 0.3, { d: 2 }); }
  }
  swing(x, z, ang, range, arc, color, life = 0.22) {
    const m = new THREE.Mesh(SECTOR(arc), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    const g = new THREE.Group(); g.add(m); g.position.set(x, 0.7, z); g.rotation.y = -ang; m.scale.set(range, 1, range); m.renderOrder = 6;
    this._item(g, life, (k) => { m.material.opacity = 0.6 * (1 - k); const s = range * (0.7 + 0.3 * k); m.scale.set(s, 1, s); g.rotation.y = -ang + (k - 0.5) * 0.5 * arc * 0.4; });
    for (let i = 0; i < 8; i++) { const a = ang + (Math.random() - 0.5) * arc; this.glow.add(x + Math.cos(a) * range * 0.8, 0.7, z + Math.sin(a) * range * 0.8, Math.cos(a) * 3, 1, Math.sin(a) * 3, color, 130, 0.3, { d: 3 }); }
  }
  chain(pts, color) {
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1]; const n = 8; const geo = new THREE.BufferGeometry(); const arr = new Float32Array((n + 1) * 3);
      for (let k = 0; k <= n; k++) { const t = k / n; const j = k === 0 || k === n ? 0 : (Math.random() - 0.5) * 0.5; arr[k * 3] = a.x + (b.x - a.x) * t + j; arr[k * 3 + 1] = 0.8 + (Math.random() - 0.5) * (k === 0 || k === n ? 0 : 0.3); arr[k * 3 + 2] = a.y + (b.y - a.y) * t + j; }
      geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      const l = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1, blending: THREE.AdditiveBlending }));
      this._item(l, 0.25, (k) => { l.material.opacity = 1 - k; });
      for (let k = 0; k < 6; k++) this.glow.add(a.x + (b.x - a.x) * Math.random(), 0.8, a.y + (b.y - a.y) * Math.random(), 0, 0, 0, color, 160, 0.3);
    }
  }
  // --- Partikel-Schnellfunktionen ---
  burst(x, y, z, color, n = 14, speed = 4, size = 150, life = 0.5, o = {}) {
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, e = (Math.random() - 0.2) * (o.up ?? 1), s = speed * (0.4 + Math.random() * 0.8); this.glow.add(x, y, z, Math.cos(a) * s * (1 - Math.abs(e) * 0.3), Math.max(0, e) * s * 1.1, Math.sin(a) * s * (1 - Math.abs(e) * 0.3), color, size * (0.6 + Math.random() * 0.8), life * (0.6 + Math.random() * 0.8), { g: o.g ?? 3, d: o.d ?? 1.2 }); }
  }
  debris(x, y, z, color, n = 10) {
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, s = 2 + Math.random() * 4; this.smoke.add(x, y, z, Math.cos(a) * s, 2 + Math.random() * 4, Math.sin(a) * s, color, 160 + Math.random() * 120, 0.8 + Math.random() * 0.5, { g: 14, d: 0.6 }); }
  }
  puff(x, y, z, color = 0xdddddd, n = 6, size = 240) {
    for (let i = 0; i < n; i++) this.smoke.add(x + (Math.random() - 0.5) * 0.6, y, z + (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 1.4, 0.5 + Math.random(), (Math.random() - 0.5) * 1.4, color, size * (0.7 + Math.random() * 0.6), 0.7 + Math.random() * 0.4, { grow: 1.6, d: 1.5 });
  }
  explosion(x, z, r, color, big) {
    this.ring(x, z, r * 1.1, color, 0.5); this.disc(x, z, r, color, 0.4, 0.45);
    this.burst(x, 0.6, z, color, Math.round(14 + r * 7), 3 + r * 1.6, 210, 0.55, { g: 2 });
    this.burst(x, 0.5, z, 0xffffff, 8, 2 + r, 140, 0.3);
    this.puff(x, 0.4, z, 0xa8a8b4, 3 + Math.round(r * 1.2), 260);
    this.shake(Math.min(0.5, 0.12 + r * 0.09 + (big ? 0.15 : 0)));
  }
  shake(a) { this.shakeAmt = Math.max(this.shakeAmt, a); }
  floater(x, y, z, text, color = '#fff', size = 1, kind = 'dmg') { this.floaters.push({ x: x + (Math.random() - 0.5) * 0.4, y, z, text, color, size, t: 0, life: kind === 'big' ? 1.4 : 0.9, kind, vx: (Math.random() - 0.5) * 0.7 }); if (this.floaters.length > 60) this.floaters.shift(); }
  update(dt) {
    this.glow.update(dt); this.smoke.update(dt);
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i]; it.t += dt; const k = it.t / it.life;
      if (k >= 1) { this.scene.remove(it.mesh); it.mesh.traverse((o) => { if (o.material) o.material.dispose?.(); if (o.geometry && o.geometry.isBufferGeometry && o.geometry.type !== 'RingGeometry' && o.geometry.type !== 'CircleGeometry') o.geometry.dispose(); }); this.items.splice(i, 1); }
      else it.fn(k);
    }
    for (let i = this.pending.length - 1; i >= 0; i--) { const p = this.pending[i]; p.t -= dt; if (p.t <= 0) { this.pending.splice(i, 1); p.fn(); } }
    for (let i = this.floaters.length - 1; i >= 0; i--) { const f = this.floaters[i]; f.t += dt; f.y += dt * (f.kind === 'heal' ? 1.4 : 1.8) * (1 - f.t / f.life * 0.6); f.x += f.vx * dt; if (f.t > f.life) this.floaters.splice(i, 1); }
    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 1.8); this.flash = Math.max(0, this.flash - dt * 2.5);
  }
  clear() { for (const it of this.items) this.scene.remove(it.mesh); this.items.length = 0; this.floaters.length = 0; this.glow.n = 0; this.smoke.n = 0; this.pending.length = 0; }
}
