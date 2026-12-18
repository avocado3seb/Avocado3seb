// Partikel: Staub, Dreck-Brocken, Funken, Wasser, Rauch (CPU-Pool, ein Points-Objekt je Typ)
import * as THREE from 'three';
import { softSprite } from './textures.js';
import { RNG, clamp, lerp } from './util.js';

class Pool {
  constructor(scene, n, opts) {
    this.n = n; this.pos = new Float32Array(n * 3); this.vel = new Float32Array(n * 3); this.life = new Float32Array(n); this.max = new Float32Array(n); this.size = new Float32Array(n); this.col = new Float32Array(n * 3); this.alpha = new Float32Array(n); this.grow = new Float32Array(n); this.drag = new Float32Array(n); this.grav = new Float32Array(n);
    this.next = 0; this.opts = opts;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1)); g.setAttribute('aCol', new THREE.BufferAttribute(this.col, 3)); g.setAttribute('aA', new THREE.BufferAttribute(this.alpha, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending, fog: false,
      uniforms: { uTex: { value: softSprite(opts.hard ? 0.35 : 0) }, uScale: { value: 1 }, uFogC: { value: new THREE.Color(0xaabbcc) }, uFogD: { value: 0.0003 }, uLight: { value: 1 } },
      vertexShader: `attribute float aSize; attribute vec3 aCol; attribute float aA; varying vec3 vC; varying float vA; varying float vD; uniform float uScale;
        void main(){ vC = aCol; vA = aA; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; vD = -mv.z; gl_PointSize = aSize * uScale / max(0.5, -mv.z) ; }`,
      fragmentShader: `uniform sampler2D uTex; uniform vec3 uFogC; uniform float uFogD; uniform float uLight; varying vec3 vC; varying float vA; varying float vD;
        void main(){ vec4 t = texture2D(uTex, gl_PointCoord); float f = 1.0 - exp(-uFogD * uFogD * vD * vD); gl_FragColor = vec4(mix(vC * uLight, uFogC, f * 0.7), t.a * vA); if (gl_FragColor.a < 0.01) discard; }`,
    });
    this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; this.pts.renderOrder = opts.additive ? 6 : 5; scene.add(this.pts); this.g = g;
  }
  spawn(x, y, z, vx, vy, vz, life, size, r, gc, b, alpha, grow = 0, drag = 1, grav = 0) {
    const i = this.next; this.next = (this.next + 1) % this.n; const k = i * 3;
    this.pos[k] = x; this.pos[k + 1] = y; this.pos[k + 2] = z; this.vel[k] = vx; this.vel[k + 1] = vy; this.vel[k + 2] = vz; this.life[i] = life; this.max[i] = life; this.size[i] = size; this.col[k] = r; this.col[k + 1] = gc; this.col[k + 2] = b; this.alpha[i] = alpha; this.grow[i] = grow; this.drag[i] = drag; this.grav[i] = grav; this.a0 = alpha; this.base ||= new Float32Array(this.n); this.base[i] = alpha; this.size0 ||= new Float32Array(this.n); this.size0[i] = size;
  }
  update(dt, wind) {
    const n = this.n; const wx = wind ? wind.x : 0, wz = wind ? wind.z : 0;
    for (let i = 0; i < n; i++) {
      if (this.life[i] <= 0) { if (this.alpha[i] !== 0) { this.alpha[i] = 0; this.size[i] = 0; } continue; }
      this.life[i] -= dt; const t = this.life[i] / this.max[i]; const k = i * 3; const d = Math.pow(this.drag[i], dt * 60);
      this.vel[k] = this.vel[k] * d + wx * dt * 0.5; this.vel[k + 1] = this.vel[k + 1] * d - this.grav[i] * dt; this.vel[k + 2] = this.vel[k + 2] * d + wz * dt * 0.5;
      this.pos[k] += this.vel[k] * dt; this.pos[k + 1] += this.vel[k + 1] * dt; this.pos[k + 2] += this.vel[k + 2] * dt;
      if (this.groundFn && this.grav[i] > 0) { const gh = this.groundFn(this.pos[k], this.pos[k + 2]); if (this.pos[k + 1] < gh) { this.pos[k + 1] = gh; this.vel[k + 1] *= -0.25; this.vel[k] *= 0.6; this.vel[k + 2] *= 0.6; } }
      this.size[i] = this.size0[i] * (1 + this.grow[i] * (1 - t)); this.alpha[i] = this.base[i] * (t < 0.7 ? t / 0.7 : 1) * (t > 0.92 ? (1 - t) / 0.08 : 1);
      if (this.life[i] <= 0) { this.alpha[i] = 0; this.size[i] = 0; }
    }
    this.g.attributes.position.needsUpdate = true; this.g.attributes.aSize.needsUpdate = true; this.g.attributes.aA.needsUpdate = true; this.g.attributes.aCol.needsUpdate = true;
  }
}
export class FX {
  constructor(scene, quality, groundFn) {
    this.q = quality.particles ?? 1; this.rng = new RNG(77); this.wind = { x: 0, z: 0 }; this.mul = 1;
    this.dust = new Pool(scene, 2600, { }); this.clods = new Pool(scene, 1200, { hard: true }); this.spark = new Pool(scene, 500, { additive: true }); this.water = new Pool(scene, 900, { });
    this.clods.groundFn = groundFn; this.water.groundFn = null;
    this.setRes(1);
  }
  setRes(pr) { for (const p of [this.dust, this.clods, this.spark, this.water]) p.mat.uniforms.uScale.value = 380 * pr; }
  setFog(color, density, light) { for (const p of [this.dust, this.clods, this.water]) { p.mat.uniforms.uFogC.value.copy(color); p.mat.uniforms.uFogD.value = density; p.mat.uniforms.uLight.value = light; } }
  hex(c) { return [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255]; }
  // Hinterrad-Wurf & Staub
  wheel(w, bike, dt, surfList) {
    if (!w.contact) return; const dust = w.dust, speed = bike.speed; const slip = Math.abs(w.slipK) + Math.abs(w.slipA) * 0.8; const surf = w.surf;
    const rate = (dust * (0.15 + slip * 2.2 + speed * 0.012) + (surf === 11 ? 1.4 * speed * 0.05 : 0) + (w.puddle || 0) * speed * 0.09) * this.q * dt * 60 * (w.front ? 0.5 : 1);
    let n = rate; const P = w.P; const rn = this.rng;
    const sf = surfList[surf]; const [r, g, b] = this.hex(sf.pcol);
    while (n > 0) {
      if (n < 1 && rn.next() > n) break; n -= 1;
      if (surf === 11 || ((w.puddle || 0) > 0.15 && rn.next() < 0.7)) { // Wasser / Pfütze
        this.water.spawn(P.x + rn.range(-0.1, 0.1), P.y + 0.1, P.z + rn.range(-0.1, 0.1), -bike.v.x * 0.15 + rn.range(-1.2, 1.2), rn.range(1.5, 4), -bike.v.z * 0.15 + rn.range(-1.2, 1.2), rn.range(0.5, 1), rn.range(0.12, 0.3), 0.85, 0.92, 1, 0.55, 1.2, 0.98, 12); continue;
      }
      const back = new THREE.Vector3(-bike.v.x, 0, -bike.v.z).normalize();
      if (rn.next() < (slip > 0.18 || dust > 0.5 ? 0.75 : 0.45) && (!w.front)) { // Brocken: vom Hinterrad hoch nach hinten
        const sp = clamp(speed * 0.35 + Math.abs(w.omega) * w.R * 0.12 * slip, 1.5, 10);
        this.clods.spawn(P.x, P.y + 0.1, P.z, back.x * sp * rn.range(0.4, 1) + rn.range(-1, 1), rn.range(1.5, 5) * (0.5 + slip), back.z * sp * rn.range(0.4, 1) + rn.range(-1, 1), rn.range(0.6, 1.4), rn.range(0.06, 0.15), r * 0.7, g * 0.7, b * 0.7, 0.95, 0, 0.99, 14);
      }
      this.dust.spawn(P.x + rn.range(-0.15, 0.15), P.y + 0.1, P.z + rn.range(-0.15, 0.15), back.x * speed * 0.1 + rn.range(-0.6, 0.6), rn.range(0.4, 1.6), back.z * speed * 0.1 + rn.range(-0.6, 0.6), rn.range(0.8, 2.2) * (0.6 + dust), rn.range(0.4, 1.0) * (0.7 + dust * 0.5) * clamp(speed / 16, 0.3, 1.25), r * 1.0, g * 0.97, b * 0.92, 0.2 * Math.min(1, dust * 1.2) * clamp(speed / 10, 0.35, 1), 2.6, 0.965, -0.4);
    }
  }
  landing(bike, v) {
    const n = Math.min(60, 12 + v * 4) * this.q; const P = bike.rear.contact ? bike.rear.P : bike.front.P; const sf = bike.rear.surf; const [r, g, b] = this.hex(bike.rear.mu > 0 ? (this.surfRef?.[sf]?.pcol ?? 0x9a7a58) : 0x9a7a58);
    for (let i = 0; i < n; i++) { const a = this.rng.range(0, 6.28), s = this.rng.range(0.5, 3.5); this.dust.spawn(P.x, P.y + 0.1, P.z, Math.cos(a) * s, this.rng.range(0.3, 1.6), Math.sin(a) * s, this.rng.range(0.8, 2), this.rng.range(0.7, 1.6), r, g, b, 0.3, 3, 0.95, -0.3); }
  }
  sparks(p, n, v) { for (let i = 0; i < n * this.q; i++) this.spark.spawn(p.x, p.y, p.z, v.x * 0.3 + this.rng.range(-3, 3), this.rng.range(1, 4), v.z * 0.3 + this.rng.range(-3, 3), this.rng.range(0.2, 0.5), this.rng.range(0.05, 0.1), 1, 0.7 + this.rng.next() * 0.2, 0.2, 1, 0, 0.98, 9); }
  smoke(p, vel, col = [0.7, 0.7, 0.75], a = 0.18) { this.dust.spawn(p.x, p.y, p.z, vel.x, vel.y, vel.z, this.rng.range(0.6, 1.4), this.rng.range(0.15, 0.3), col[0], col[1], col[2], a, 4, 0.97, -0.1); }
  update(dt) { this.dust.update(dt, this.wind); this.clods.update(dt, null); this.spark.update(dt, null); this.water.update(dt, null); }
}
