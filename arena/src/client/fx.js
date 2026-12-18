// Effekte: Partikel, Leuchtspuren, Einschläge, Abschlusseffekte
import * as THREE from 'three';
import { FX_BY_ID } from '../data/cosmetics.js';

class Particles {
  constructor(max, additive, scene) {
    this.max = max; this.n = 0; this.P = new Float32Array(max * 3); this.V = new Float32Array(max * 3); this.C = new Float32Array(max * 3); this.S = new Float32Array(max); this.A = new Float32Array(max); this.L = new Float32Array(max); this.L0 = new Float32Array(max); this.G = new Float32Array(max); this.D = new Float32Array(max); this.S0 = new Float32Array(max); this.grow = new Float32Array(max);
    this.geo = new THREE.BufferGeometry(); this.geo.setAttribute('position', new THREE.BufferAttribute(this.P, 3)); this.geo.setAttribute('color', new THREE.BufferAttribute(this.C, 3)); this.geo.setAttribute('size', new THREE.BufferAttribute(this.S, 1)); this.geo.setAttribute('alpha', new THREE.BufferAttribute(this.A, 1));
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { scale: { value: 500 } },
      vertexShader: 'attribute float size;attribute float alpha;attribute vec3 color;varying float a;varying vec3 c;uniform float scale;void main(){a=alpha;c=color;vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=size*scale/-mv.z;gl_Position=projectionMatrix*mv;}',
      fragmentShader: 'varying float a;varying vec3 c;void main(){float d=length(gl_PointCoord-.5);float k=smoothstep(.5,.15,d);if(k<=0.01)discard;gl_FragColor=vec4(c,a*k);}' });
    this.pts = new THREE.Points(this.geo, this.mat); this.pts.frustumCulled = false; this.pts.renderOrder = 5; scene.add(this.pts); this.geo.setDrawRange(0, 0);
  }
  add(x, y, z, vx, vy, vz, life, size, color, grav = 0, drag = 0, grow = 0) {
    if (this.n >= this.max) return; const i = this.n++, c = color;
    this.P[i * 3] = x; this.P[i * 3 + 1] = y; this.P[i * 3 + 2] = z; this.V[i * 3] = vx; this.V[i * 3 + 1] = vy; this.V[i * 3 + 2] = vz;
    this.C[i * 3] = ((c >> 16) & 255) / 255; this.C[i * 3 + 1] = ((c >> 8) & 255) / 255; this.C[i * 3 + 2] = (c & 255) / 255; this.S[i] = size; this.S0[i] = size; this.L[i] = life; this.L0[i] = life; this.G[i] = grav; this.D[i] = drag; this.A[i] = 1; this.grow[i] = grow;
  }
  update(dt) {
    for (let i = 0; i < this.n;) {
      this.L[i] -= dt;
      if (this.L[i] <= 0) { const j = --this.n; if (i !== j) this.copy(j, i); continue; }
      const k = Math.max(0, 1 - this.D[i] * dt); this.V[i * 3] *= k; this.V[i * 3 + 1] = this.V[i * 3 + 1] * k - this.G[i] * dt; this.V[i * 3 + 2] *= k;
      this.P[i * 3] += this.V[i * 3] * dt; this.P[i * 3 + 1] += this.V[i * 3 + 1] * dt; this.P[i * 3 + 2] += this.V[i * 3 + 2] * dt;
      const f = this.L[i] / this.L0[i]; this.A[i] = Math.min(1, f * 2); this.S[i] = this.S0[i] * (1 + this.grow[i] * (1 - f)); i++;
    }
    this.geo.setDrawRange(0, this.n); for (const a of ['position', 'color', 'size', 'alpha']) this.geo.attributes[a].needsUpdate = true;
  }
  copy(a, b) { for (let k = 0; k < 3; k++) { this.P[b * 3 + k] = this.P[a * 3 + k]; this.V[b * 3 + k] = this.V[a * 3 + k]; this.C[b * 3 + k] = this.C[a * 3 + k]; } for (const arr of [this.S, this.A, this.L, this.L0, this.G, this.D, this.S0, this.grow]) arr[b] = arr[a]; }
}

export class FX {
  constructor(scene, quality) {
    this.scene = scene; this.q = quality.particles || 1; this.add = new Particles(Math.floor(900 * this.q) + 100, true, scene); this.norm = new Particles(Math.floor(700 * this.q) + 100, false, scene);
    this.tracers = []; this.tMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
    this.tGeo = new THREE.BoxGeometry(1, 1, 1); this.decals = []; this.decalI = 0; this.rings = [];
    const cv = document.createElement('canvas'); cv.width = cv.height = 32; const g = cv.getContext('2d'); const gr = g.createRadialGradient(16, 16, 1, 16, 16, 15); gr.addColorStop(0, 'rgba(0,0,0,.9)'); gr.addColorStop(0.5, 'rgba(0,0,0,.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    this.decalMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    this.decalGeo = new THREE.PlaneGeometry(0.14, 0.14);
    this.ringGeo = new THREE.RingGeometry(0.85, 1, 40);
  }
  resize(h) { this.add.mat.uniforms.scale.value = h * 0.6; this.norm.mat.uniforms.scale.value = h * 0.6; }
  tracer(a, b, color = 0xffd9a0, width = 0.012, life = 0.07) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, len = Math.hypot(dx, dz, dy); if (len < 0.3) return;
    let t = this.tracers.find((x) => !x.mesh.visible); if (!t) { if (this.tracers.length > 40) return; const m = new THREE.Mesh(this.tGeo, this.tMat.clone()); m.frustumCulled = false; this.scene.add(m); t = { mesh: m, life: 0, max: 1 }; this.tracers.push(t); }
    const m = t.mesh; m.visible = true; m.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); m.scale.set(width, width, len); m.lookAt(b.x, b.y, b.z); m.material.color.set(color); t.life = t.max = life;
  }
  impact(p, n, kind = 'wall') {
    const c = kind === 'energy' ? 0x7ae8ff : 0xffc27a; const cnt = Math.ceil(5 * this.q);
    for (let i = 0; i < cnt; i++) this.add.add(p.x, p.y, p.z, n.x * 3 + (Math.random() - 0.5) * 4, n.y * 3 + Math.random() * 3 + (Math.random() - 0.5) * 3, n.z * 3 + (Math.random() - 0.5) * 4, 0.25 + Math.random() * 0.2, 0.05, c, 12, 1);
    this.norm.add(p.x, p.y, p.z, n.x * 0.6, n.y * 0.6 + 0.3, n.z * 0.6, 0.6, 0.22, 0x8a8478, -0.5, 1.5, 1.2);
    // Einschussloch
    let d = this.decals[this.decalI]; if (!d) { d = { mesh: new THREE.Mesh(this.decalGeo, this.decalMat), t: 0 }; this.scene.add(d.mesh); this.decals[this.decalI] = d; } this.decalI = (this.decalI + 1) % 70;
    d.mesh.position.set(p.x + n.x * 0.01, p.y + n.y * 0.01, p.z + n.z * 0.01); d.mesh.lookAt(p.x + n.x, p.y + n.y, p.z + n.z); d.mesh.rotateZ(Math.random() * 6); d.mesh.visible = true; d.t = 18;
  }
  hit(p, head, color = 0xff4a3a) { const n = head ? 16 : 9; for (let i = 0; i < Math.ceil(n * this.q); i++) this.norm.add(p.x, p.y, p.z, (Math.random() - 0.5) * 3.2, Math.random() * 2.5, (Math.random() - 0.5) * 3.2, 0.5 + Math.random() * 0.3, head ? 0.1 : 0.07, color, 9, 1.5); if (head) this.add.add(p.x, p.y, p.z, 0, 0, 0, 0.18, 0.7, 0xffffff, 0, 0, 2); }
  muzzle(p, color = 0xffd9a0, size = 0.35) { this.add.add(p.x, p.y, p.z, 0, 0, 0, 0.05, size, color, 0, 0, 0.3); }
  ring(p, color, max = 3, life = 0.6) {
    const m = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false })); m.position.set(p.x, p.y, p.z); m.rotation.x = -Math.PI / 2; this.scene.add(m); this.rings.push({ m, t: life, max: life, size: max });
  }
  killFx(id, p) {
    const f = FX_BY_ID[id] || FX_BY_ID.none, c = f.c, q = this.q; const R = () => Math.random() - 0.5;
    switch (id) {
      case 'confetti': for (let i = 0; i < 70 * q; i++) this.norm.add(p.x, p.y + 1, p.z, R() * 5, 3 + Math.random() * 4, R() * 5, 1.6 + Math.random(), 0.09, [0xff4a6a, 0xffd23a, 0x4aa3e0, 0x9bbf3c, 0xd97757][i % 5], 9, 1.2); break;
      case 'embers': for (let i = 0; i < 50 * q; i++) this.add.add(p.x + R(), p.y + Math.random() * 1.6, p.z + R(), R() * 1.5, 1 + Math.random() * 3, R() * 1.5, 1.2 + Math.random(), 0.1, i % 3 ? 0xff6a1a : 0xffc23a, -1, 0.5); break;
      case 'frost': for (let i = 0; i < 40 * q; i++) this.add.add(p.x, p.y + 1, p.z, R() * 6, Math.random() * 5, R() * 6, 0.9, 0.1, 0xbff0ff, 10, 0.5); this.ring(p, 0x9ae8ff, 2.5, 0.5); break;
      case 'neon': this.ring(p, 0xff2bd6, 3.5, 0.7); setTimeout(() => this.ring({ x: p.x, y: p.y + 0.5, z: p.z }, 0x00e5ff, 3, 0.7), 120); for (let i = 0; i < 30 * q; i++) this.add.add(p.x, p.y + 1, p.z, R() * 7, Math.random() * 4, R() * 7, 0.8, 0.09, i % 2 ? 0xff2bd6 : 0x00e5ff, 6, 1); break;
      case 'coins': for (let i = 0; i < 28 * q; i++) this.add.add(p.x, p.y + 1, p.z, R() * 4, 4 + Math.random() * 4, R() * 4, 1.4, 0.13, 0xffc23a, 14, 0.2); break;
      case 'galaxy': for (let i = 0; i < 60 * q; i++) { const a = Math.random() * 6.28, r = Math.random() * 2.5; this.add.add(p.x, p.y + 1, p.z, Math.cos(a) * r, Math.random() * 2, Math.sin(a) * r, 1.4, 0.08 + Math.random() * 0.06, i % 3 ? 0x9a7aff : 0xffffff, -0.5, 1); } this.ring(p, 0x9a7aff, 2.5, 0.8); break;
      default: for (let i = 0; i < 24 * q; i++) this.add.add(p.x, p.y + 1, p.z, R() * 5, Math.random() * 4, R() * 5, 0.6, 0.09, c, 8, 1);
    }
  }
  update(dt) {
    this.add.update(dt); this.norm.update(dt);
    for (const t of this.tracers) if (t.mesh.visible) { t.life -= dt; t.mesh.material.opacity = Math.max(0, t.life / t.max); if (t.life <= 0) t.mesh.visible = false; }
    for (const d of this.decals) if (d && d.mesh.visible) { d.t -= dt; if (d.t < 2) d.mesh.scale.setScalar(Math.max(0.01, d.t / 2)); else d.mesh.scale.setScalar(1); if (d.t <= 0) d.mesh.visible = false; }
    for (let i = this.rings.length - 1; i >= 0; i--) { const r = this.rings[i]; r.t -= dt; const k = 1 - r.t / r.max; r.m.scale.setScalar(0.2 + k * r.size); r.m.material.opacity = Math.max(0, 1 - k); if (r.t <= 0) { this.scene.remove(r.m); r.m.material.dispose(); this.rings.splice(i, 1); } }
  }
}
