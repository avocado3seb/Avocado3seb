// Dynamische Streckenverformung: Spurrinnen, Bermen, Bremswellen, Verdichtung & Staub (toroidales Raster um das Spielfeld)
import * as THREE from 'three';
import { W } from './world.js';
import { clamp, smoothstep } from './util.js';

export class Deform {
  constructor(N = 1024) {
    this.N = N; this.cell = 0.5; this.h = new Float32Array(N * N); this.dk = new Uint8Array(N * N); this.du = new Uint8Array(N * N);
    this.data = new Uint8Array(N * N * 4); for (let i = 0; i < N * N; i++) this.data[i * 4] = 128;
    this.tex = new THREE.DataTexture(this.data, N, N, THREE.RGBAFormat); this.tex.wrapS = this.tex.wrapT = THREE.RepeatWrapping; this.tex.minFilter = THREE.LinearFilter; this.tex.magFilter = THREE.LinearFilter; this.tex.generateMipmaps = false; this.tex.needsUpdate = true;
    this.ox = 0; this.oz = 0; // Zellindex der Fensterecke (min)
    this.info = new THREE.Vector4(1 / (N * this.cell), 0, 0, 0); this.mode = 'follow'; this.fixedCenter = null; this.dirty = false; this.upT = 0; this.minX = 1e9; this.maxX = -1; this.minZ = 1e9; this.maxZ = -1; this.enabled = true; this.stampCount = 0;
    this.carry = new Map();
  }
  attach(terrain) { terrain.uniforms.uDef.value = this.tex; terrain.uniforms.uDefInfo.value = this.info; this.terrain = terrain; W.deformH = (x, z) => this.height(x, z); }
  configure(cell, cx, cz, mode = 'fixed') { this.cell = cell; this.mode = mode; this.clearAll(); const hx = Math.floor(cx / cell) - this.N / 2, hz = Math.floor(cz / cell) - this.N / 2; this.ox = hx; this.oz = hz; this.updateInfo(); }
  updateInfo() { const half = (this.N * this.cell) / 2 - 8; this.info.set(1 / (this.N * this.cell), (this.ox + this.N / 2) * this.cell, (this.oz + this.N / 2) * this.cell, this.enabled ? half : 0); }
  clearAll() { this.h.fill(0); this.dk.fill(0); this.du.fill(0); for (let i = 0; i < this.N * this.N; i++) { this.data[i * 4] = 128; this.data[i * 4 + 1] = 0; this.data[i * 4 + 2] = 0; } this.tex.needsUpdate = true; this.dirty = false; this.minX = 1e9; this.maxX = -1; this.minZ = 1e9; this.maxZ = -1; }
  // Fenster folgt dem Spieler (leere Zellen beim Einlaufen)
  follow(x, z) {
    if (this.mode !== 'follow') return;
    const N = this.N, cx = Math.floor(x / this.cell), cz = Math.floor(z / this.cell); const tx = cx - N / 2, tz = cz - N / 2;
    if (Math.abs(tx - this.ox) > N || Math.abs(tz - this.oz) > N) { this.clearAll(); this.ox = tx; this.oz = tz; this.updateInfo(); return; }
    while (this.ox < tx) { this.clearCol(this.ox); this.ox++; } while (this.ox > tx) { this.ox--; this.clearCol(this.ox + N); }
    while (this.oz < tz) { this.clearRow(this.oz); this.oz++; } while (this.oz > tz) { this.oz--; this.clearRow(this.oz + N); }
    this.updateInfo();
  }
  clearCol(c) { const N = this.N, ix = ((c % N) + N) % N; for (let j = 0; j < N; j++) { const i = j * N + ix; this.h[i] = 0; this.dk[i] = 0; this.du[i] = 0; const o = i * 4; this.data[o] = 128; this.data[o + 1] = 0; this.data[o + 2] = 0; } this.dirty = true; this.minX = 0; this.maxX = N - 1; this.minZ = 0; this.maxZ = N - 1; }
  clearRow(r) { const N = this.N, iz = ((r % N) + N) % N; for (let ix = 0; ix < N; ix++) { const i = iz * N + ix; this.h[i] = 0; this.dk[i] = 0; this.du[i] = 0; const o = i * 4; this.data[o] = 128; this.data[o + 1] = 0; this.data[o + 2] = 0; } this.dirty = true; this.minX = 0; this.maxX = this.N - 1; this.minZ = 0; this.maxZ = this.N - 1; }
  inside(x, z) { const c = this.cell; const fx = x / c - this.ox, fz = z / c - this.oz; return fx >= 1 && fz >= 1 && fx < this.N - 2 && fz < this.N - 2; }
  height(x, z) {
    if (!this.enabled) return 0; const c = this.cell, N = this.N; const fx = x / c - this.ox - 0.5, fz = z / c - this.oz - 0.5; if (fx < 0 || fz < 0 || fx >= N - 2 || fz >= N - 2) return 0;
    const ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz; const a = (((iz + this.oz) % N) + N) % N, b = (((iz + 1 + this.oz) % N) + N) % N, p = (((ix + this.ox) % N) + N) % N, q = (((ix + 1 + this.ox) % N) + N) % N;
    const h = this.h; return (h[a * N + p] * (1 - tx) + h[a * N + q] * tx) * (1 - tz) + (h[b * N + p] * (1 - tx) + h[b * N + q] * tx) * tz;
  }
  _cell(ix, iz) { const N = this.N; return ((((iz) % N) + N) % N) * N + ((((ix) % N) + N) % N); }
  _add(wx, wz, dh, dark, dust, minH, maxH) {
    const c = this.cell; const fx = wx / c - 0.5, fz = wz / c - 0.5; const ix = Math.floor(fx), iz = Math.floor(fz); if (ix - this.ox < 1 || iz - this.oz < 1 || ix - this.ox >= this.N - 2 || iz - this.oz >= this.N - 2) return; const tx = fx - ix, tz = fz - iz;
    const ws = [(1 - tx) * (1 - tz), tx * (1 - tz), (1 - tx) * tz, tx * tz]; const cs = [[ix, iz], [ix + 1, iz], [ix, iz + 1], [ix + 1, iz + 1]];
    for (let k = 0; k < 4; k++) {
      const w = ws[k]; if (w < 0.02) continue; const i = this._cell(cs[k][0], cs[k][1]);
      if (dh !== 0) { let nh = this.h[i] + dh * w * 1.6; nh = dh < 0 ? Math.max(nh, minH) : Math.min(nh, maxH); if (dh < 0 && nh > this.h[i]) nh = this.h[i]; this.h[i] = nh; }
      if (dark > 0) this.dk[i] = Math.min(255, this.dk[i] + dark * w * 255); if (dust > 0) this.du[i] = Math.min(255, this.du[i] + dust * w * 255);
      const o = i * 4; this.data[o] = clamp(128 + this.h[i] * 127.5, 0, 255); this.data[o + 1] = this.dk[i]; this.data[o + 2] = this.du[i];
      const lx = cs[k][0] - this.ox, lz = cs[k][1] - this.oz; if (lx < this.minX) this.minX = lx; if (lx > this.maxX) this.maxX = lx; if (lz < this.minZ) this.minZ = lz; if (lz > this.maxZ) this.maxZ = lz;
    }
    this.dirty = true;
  }
  // Reifenkontakt eintragen
  stampWheel(w, bike, dt) {
    if (!this.enabled || !w.contact || w.deform <= 0.02) return;
    const P = w.P; if (!this.inside(P.x, P.z)) return; const v = Math.abs(w.vlong || 0); if (v < 0.2 && Math.abs(w.omega) < 3) return;
    const load = clamp(w.N / 1100, 0.2, 3); const slip = clamp(Math.abs(w.slipK) * 1.2 + Math.abs(w.slipA) * 1.5, 0, 1.5); const wet = W.wet;
    const maxD = 0.3 * clamp(w.deform, 0, 1.2) * (1 + wet * 0.5); const track = clamp(v * dt / this.cell, 0, 1.2) + (v < 2 ? Math.abs(w.omega * w.R) * dt / this.cell * 0.6 : 0);
    const press = 0.05 * w.deform * load * (0.6 + slip * 1.1) * track * (1 + wet * 0.8);
    const dirx = w.dirX ?? 0, dirz = w.dirZ ?? 1; const lx = -dirz, lz = dirx;
    this._add(P.x, P.z, -press, 0.25 * track * (0.4 + w.deform), 0, -maxD, 0);
    // Seitliche Aufwürfe (außen stärker)
    const sd = Math.sign(w.vlat || 0) || 1; const ridge = press * (0.25 + slip * 0.5);
    this._add(P.x + lx * this.cell * 0.9 * sd, P.z + lz * this.cell * 0.9 * sd, ridge * 0.9, 0.05, 0.1 * track, -1, 0.28 * w.deform);
    this._add(P.x - lx * this.cell * 0.9 * sd, P.z - lz * this.cell * 0.9 * sd, ridge * 0.35, 0.05, 0.05 * track, -1, 0.2 * w.deform);
    // Bremswellen / Beschleunigungswellen
    const brk = clamp(-w.slipK - 0.12, 0, 1) * (v > 4 ? 1 : 0), acc = clamp(w.slipK - 0.25, 0, 1);
    if ((brk > 0 || acc > 0) && w.deform > 0.25) { w.wavePh = (w.wavePh || 0) + v * dt; const amp = (brk + acc * 0.8) * 0.016 * w.deform; const s = Math.sin(w.wavePh * (brk > 0 ? 6.4 : 8.6)); this._add(P.x, P.z, s * amp, 0, 0.05, -maxD, 0.12 * w.deform); }
    // Staub/Lockerung beim Durchdrehen
    if (slip > 0.35) this._add(P.x, P.z, 0, 0, 0.2 * (slip - 0.2), 0, 0);
  }
  update(dt) {
    if (!this.enabled) return; this.upT += dt;
    // langsames Heilen (Wind/Zeit)
    const k = dt * 0.0016; if (this.dirty && this.upT > 0.12) {
      this.upT = 0; const N = this.N; const x0 = clamp(this.minX - 1, 0, N - 1), x1 = clamp(this.maxX + 1, 0, N - 1), z0 = clamp(this.minZ - 1, 0, N - 1), z1 = clamp(this.maxZ + 1, 0, N - 1);
      this.tex.needsUpdate = true; this.dirty = false; this.minX = 1e9; this.maxX = -1; this.minZ = 1e9; this.maxZ = -1;
    }
    // Heilung: zufällige Teilmenge pro Frame
    this.heal = (this.heal || 0) + 1; const N = this.N; const start = (this.heal * 4099) % (N * N); const n = 6000;
    for (let j = 0; j < n; j++) { const i = (start + j * 3) % (N * N); const hv = this.h[i]; if (hv !== 0 || this.dk[i] || this.du[i]) { const nh = Math.abs(hv) < 0.0006 ? 0 : hv * (1 - 0.02); this.h[i] = nh; this.dk[i] = this.dk[i] > 0 ? this.dk[i] - (Math.random() < 0.01 ? 1 : 0) : 0; this.du[i] = this.du[i] > 0 ? this.du[i] - (Math.random() < 0.5 ? 1 : 0) : 0; const o = i * 4; this.data[o] = clamp(128 + nh * 127.5, 0, 255); this.data[o + 1] = this.dk[i]; this.data[o + 2] = this.du[i]; this.dirty = true; this.minX = 0; this.maxX = N - 1; this.minZ = 0; this.maxZ = N - 1; } }
  }
  // Spuren im Rennen: Kennzahl für Anzeige (mittlere Tiefe in Streckennähe)
  sampleDepth(x, z) { return -this.height(x, z); }
}
