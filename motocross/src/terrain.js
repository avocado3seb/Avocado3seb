// Terrain-Streaming: LOD-Ringe aus Chunks (Worker), Splat-Material mit Spurverformung
import * as THREE from 'three';
import { LEVELS, chunkIndex, buildChunk, VEG } from './chunkgen.js';
import { buildVegMeshes } from './veg.js';
import { makeLayerTextures } from './textures.js';

const RING = [
  { r: 3, hole: -1 }, { r: 4, hole: 0 }, { r: 4, hole: 1 }, { r: 4, hole: 2 }, // Chunk-Radius je Ebene
];
import { COLL } from './colliders.js';
export { COLL };

export class Terrain {
  constructor(scene, opts = {}) {
    this.scene = scene; this.group = new THREE.Group(); scene.add(this.group); this.chunks = new Map(); this.pending = new Map(); this.gen = 0;
    this.q = opts.quality || { rings: [3, 4, 4, 4], workers: 3, veg: 1, aniso: 8 }; this.texScale = opts.texScale ?? 1;
    this.workers = []; this.free = []; this.queue = []; this.nextId = 1; this.fallback = false; this.ready = false; this.dynRev = 0;
    this.uniforms = {
      uDef: { value: null }, uDefInfo: { value: new THREE.Vector4(0, 0, 0, 0) }, uWet: { value: 0 }, uSnow: { value: 0 }, uTime: { value: 0 }, uLayers: { value: [] },
    };
    this.defTex = new THREE.DataTexture(new Uint8Array([128, 0, 0, 0]), 1, 1, THREE.RGBAFormat); this.defTex.needsUpdate = true; this.uniforms.uDef.value = this.defTex;
    this.center = new THREE.Vector3(1e9, 0, 1e9); this.idxAttr = [];
    this.cx = 0; this.cz = 0; this.stats = { chunks: 0, queued: 0, inflight: 0, tris: 0 };
  }
  async init(onProgress) {
    const layers = await makeLayerTextures((p) => onProgress && onProgress(p * 0.5), this.q.aniso, this.texScale);
    this.material = this.makeMaterial(layers);
    const n = this.q.workers;
    // Worker starten; wer innerhalb der Frist bereit ist, wird genutzt (langsame Handys: mind. einer reicht), sonst Hauptthread
    const all = [];
    await Promise.all(Array.from({ length: n }, (_, i) => new Promise((res) => {
      let w; try { w = new Worker(new URL('./terrainWorker.js', import.meta.url), { type: 'module' }); } catch (e) { console.warn('Worker-Start fehlgeschlagen', e); res(); return; }
      all.push(w); const to = setTimeout(() => res(), 45000);
      w.onmessage = (e) => { if (e.data.type === 'ready') { clearTimeout(to); w.onmessage = (ev) => this.onWorker(w, ev.data); w.onerror = (er) => console.warn('worker error', er); this.workers.push(w); this.free.push(w); onProgress && onProgress(0.5 + 0.25 * (this.workers.length / n)); res(); } };
      w.onerror = (er) => { clearTimeout(to); console.warn('Worker-Fehler', er?.message || er); res(); }; w.postMessage({ type: 'init' });
    })));
    for (const w of all) if (!this.workers.includes(w)) w.terminate();
    if (!this.workers.length) { console.warn('Keine Worker verfügbar → Gelände wird im Hauptthread erzeugt'); this.fallback = true; }
    onProgress && onProgress(0.75); this.ready = true;
  }
  makeMaterial(layers) {
    const U = this.uniforms; U.uLayers.value = layers;
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uDef: U.uDef, uDefInfo: U.uDefInfo, uWet: U.uWet, uSnow: U.uSnow, uTime: U.uTime });
      for (let i = 0; i < 7; i++) sh.uniforms['uL' + i] = { value: layers[i] };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
        attribute vec4 aS0; attribute vec4 aS1; varying vec4 vS0; varying vec4 vS1; varying vec3 vWP; varying vec3 vWN;
        uniform sampler2D uDef; uniform vec4 uDefInfo;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        vS0 = aS0; vS1 = aS1;
        vec3 wp0 = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vec2 duv = wp0.xz * uDefInfo.x;
        if (uDefInfo.w > 0.0 && abs(wp0.x - uDefInfo.y) < uDefInfo.w && abs(wp0.z - uDefInfo.z) < uDefInfo.w) {
          float dh = (texture2D(uDef, duv).r * 255.0 - 128.0) / 127.5; transformed.y += dh;
        }`)
        .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        vWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec4 vS0; varying vec4 vS1; varying vec3 vWP; varying vec3 vWN;
        uniform sampler2D uL0, uL1, uL2, uL3, uL4, uL5, uL6, uDef; uniform vec4 uDefInfo; uniform float uWet; uniform float uSnow;
        float gH; float gRough; float gDark;
        vec3 perturbT( vec3 sp, vec3 sn, vec2 dH, float fd ) {
          vec3 sX = normalize( dFdx( sp ) ); vec3 sY = normalize( dFdy( sp ) ); vec3 R1 = cross( sY, sn ); vec3 R2 = cross( sn, sX );
          float fDet = dot( sX, R1 ) * fd; vec3 vGrad = sign( fDet ) * ( dH.x * R1 + dH.y * R2 ); return normalize( abs( fDet ) * sn - vGrad );
        }
        vec4 lay(sampler2D t, vec2 p, float sc) { vec4 a = texture2D(t, p * sc); vec4 b = texture2D(t, p * sc * 0.173 + 0.31); return vec4(a.rgb * (0.65 + 0.7 * b.rgb), a.a * 0.7 + b.a * 0.3); }`)
        .replace('#include <map_fragment>', `
        vec2 wp2 = vWP.xz; vec4 acc = vec4(0.0); float wsum = 0.0; gRough = 0.0;
        float dist = length(vViewPosition);
        float w0 = vS0.x, w1 = vS0.y, w2 = vS0.z, w3 = vS0.w, w4 = vS1.x, w5 = vS1.y, w6 = vS1.z;
        float ws = w0 + w1 + w2 + w3 + w4 + w5 + w6 + 1e-4;
        if (w0 > 0.01) { acc += w0 * lay(uL0, wp2, 0.33); gRough += w0 * 0.93; }
        if (w1 > 0.01) { acc += w1 * lay(uL1, wp2, 0.28); gRough += w1 * 0.94; }
        if (w2 > 0.01) { acc += w2 * lay(uL2, wp2, 0.24); gRough += w2 * 0.96; }
        if (w3 > 0.01) { acc += w3 * lay(uL3, wp2, 0.27); gRough += w3 * 0.55; }
        if (w4 > 0.01) { vec2 pr = mix(wp2, vec2(vWP.x + vWP.z, vWP.y * 1.3), smoothstep(0.85, 0.55, vWN.y)); acc += w4 * lay(uL4, pr, 0.22); gRough += w4 * 0.86; }
        if (w5 > 0.01) { acc += w5 * lay(uL5, wp2, 0.2); gRough += w5 * 0.5; }
        if (w6 > 0.01) { acc += w6 * lay(uL6, wp2, 0.3); gRough += w6 * 0.8; }
        acc /= ws; gRough /= ws; gH = acc.a;
        { float mv1 = sin(wp2.x * 0.0123 + 1.7) * sin(wp2.y * 0.0097 + 0.4) + 0.5 * sin(wp2.x * 0.041 + wp2.y * 0.033); float mv2 = sin(wp2.x * 0.006 - wp2.y * 0.0075) + 0.6 * sin(wp2.x * 0.019 + wp2.y * 0.007);
          acc.rgb *= 1.0 + 0.16 * mv1; acc.rgb = mix(acc.rgb, acc.rgb * vec3(1.22, 1.06, 0.6), (w0 / ws) * smoothstep(-0.3, 0.9, mv2) * 0.75); }
        diffuseColor.rgb *= acc.rgb * 1.3;
        // Spurverformung
        gDark = 0.0; float defH = 0.0; float defD = 0.0;
        if (uDefInfo.w > 0.0 && abs(vWP.x - uDefInfo.y) < uDefInfo.w && abs(vWP.z - uDefInfo.z) < uDefInfo.w) {
          vec4 dv = texture2D(uDef, vWP.xz * uDefInfo.x); defH = (dv.r * 255.0 - 128.0) / 127.5; gDark = dv.g; defD = dv.b;
          diffuseColor.rgb *= 1.0 - 0.52 * gDark; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.2 + 0.03, defD * 0.45);
        }
        diffuseColor.rgb *= 1.0 - 0.28 * uWet;
        float snowM = uSnow * smoothstep(0.5, 0.85, vWN.y) * (1.0 - 0.8 * gDark); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.93, 0.98), snowM * 0.92);`)
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness * mix(gRough, gRough * 0.55, uWet) * (1.0 - 0.1 * gDark);`)
        .replace('#include <normal_fragment_maps>', `
        float bumpFade = 1.0 - smoothstep(25.0, 120.0, dist);
        float hh = gH * 0.9 + defH * 11.0;
        vec2 dHdxy = vec2(dFdx(hh), dFdy(hh)) * (0.75 * bumpFade);
        normal = perturbT( -vViewPosition, normal, dHdxy, faceDirection );`);
    };
    return m;
  }

  // Kamera-Position → benötigte Chunks
  wanted(px, pz) {
    const want = new Map();
    const rings = this.q.rings; let prev = null;
    for (let L = 0; L < 4; L++) {
      const { size } = LEVELS[L]; const R = rings[L]; const ccx = Math.floor(px / size), ccz = Math.floor(pz / size);
      for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
        const cx = ccx + dx, cz = ccz + dz;
        if (prev) { // vollständig innerhalb der feineren Ebene → auslassen
          const x0 = cx * size, z0 = cz * size, x1 = x0 + size, z1 = z0 + size;
          if (x0 >= prev.x0 && x1 <= prev.x1 && z0 >= prev.z0 && z1 <= prev.z1) continue;
        }
        const key = L + ':' + cx + ':' + cz; const d = Math.hypot((cx + 0.5) * size - px, (cz + 0.5) * size - pz);
        want.set(key, { L, cx, cz, d });
      }
      prev = { x0: (ccx - R) * size, x1: (ccx + R + 1) * size, z0: (ccz - R) * size, z1: (ccz + R + 1) * size };
    }
    return want;
  }
  update(px, pz, budgetMs = 4) {
    if (!this.ready) return;
    const want = this.wanted(px, pz);
    this.curWant = want;
    // Entladen
    for (const [k, c] of this.chunks) { if (!want.has(k)) this.dispose(k, c); }
    for (const [k, c] of this.chunks) c.mesh.visible = true;
    // Anfordern
    const need = [];
    for (const [k, w] of want) if (!this.chunks.has(k) && !this.pending.has(k)) need.push([k, w]);
    need.sort((a, b) => a[1].L * 40000 + a[1].d - (b[1].L * 40000 + b[1].d) + (a[1].L === b[1].L ? 0 : 0));
    need.sort((a, b) => (a[1].d + a[1].L * 120) - (b[1].d + b[1].L * 120));
    this.queue = need;
    if (!this.fallback) {
      while (this.free.length && this.queue.length) {
        const [k, w] = this.queue.shift(); const wk = this.free.pop(); this.pending.set(k, { w, worker: wk, t: performance.now() });
        wk.postMessage({ type: 'chunk', level: w.L, cx: w.cx, cz: w.cz, id: k, gen: this.gen });
      }
    } else {
      const t0 = performance.now();
      while (this.queue.length && performance.now() - t0 < budgetMs) { const [k, w] = this.queue.shift(); this.install(k, buildChunk(w.L, w.cx, w.cz)); }
    }
    this.stats.chunks = this.chunks.size; this.stats.queued = this.queue.length; this.stats.inflight = this.pending.size;
  }
  onWorker(w, m) {
    if (m.type === 'dynok') { this.dynAck = m.id; this.free.push(w); return; }
    if (m.type !== 'chunk') return;
    this.free.push(w); const key = m.id; this.pending.delete(key);
    if (m.gen !== this.gen || !this.curWant || !this.curWant.has(key)) return; // veraltet
    this.install(key, m);
  }
  install(key, res) {
    if (this.chunks.has(key)) return;
    const L = res.level, { size, segs } = LEVELS[L];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(res.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(res.nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(res.col, 3, true));
    g.setAttribute('aS0', new THREE.BufferAttribute(res.s0, 4, true)); g.setAttribute('aS1', new THREE.BufferAttribute(res.s1, 4, true));
    if (!this.idxAttr[L]) this.idxAttr[L] = new THREE.BufferAttribute(chunkIndex(L), 1);
    g.setIndex(this.idxAttr[L]);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(size / 2, (res.minY + res.maxY) / 2, size / 2), Math.hypot(size / 2, size / 2, (res.maxY - res.minY) / 2 + 3) * 1.03);
    g.boundingBox = new THREE.Box3(new THREE.Vector3(0, res.minY, 0), new THREE.Vector3(size, res.maxY + 2, size));
    const mesh = new THREE.Mesh(g, this.material); mesh.position.set(res.cx * size, 0, res.cz * size); mesh.castShadow = L === 0; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.updateMatrix(); mesh.frustumCulled = true;
    this.group.add(mesh);
    const c = { mesh, L, cx: res.cx, cz: res.cz, veg: [], coll: null };
    if (res.veg && this.q.veg > 0 && !(L === 2 && this.q.veg < 2)) {
      const ms = buildVegMeshes(res, L);
      for (const v of ms) { v.position.copy(mesh.position); v.updateMatrix(); v.matrixAutoUpdate = false; this.group.add(v); c.veg.push(v); }
    }
    if (res.coll && res.coll.length) {
      c.coll = []; const x0 = res.cx * size, z0 = res.cz * size;
      for (let i = 0; i < res.coll.length; i += 4) { const o = { x: res.coll[i], z: res.coll[i + 1], r: res.coll[i + 2], t: res.coll[i + 3] }; COLL.addRect(o.x - o.r, o.z - o.r, o.x + o.r, o.z + o.r, o); c.coll.push(o); }
    }
    this.chunks.set(key, c);
  }
  dispose(key, c) {
    this.group.remove(c.mesh); c.mesh.geometry.dispose();
    for (const v of c.veg) { this.group.remove(v); v.dispose(); }
    if (c.coll) for (const o of c.coll) COLL.removeItem(o);
    this.chunks.delete(key);
  }
  // Chunks im Bereich neu erzeugen (Editor-Änderungen)
  invalidate(x0, z0, x1, z1) {
    this.gen++;
    for (const [k, c] of [...this.chunks]) { const { size } = LEVELS[c.L]; const cx0 = c.cx * size, cz0 = c.cz * size; if (cx0 < x1 && cx0 + size > x0 && cz0 < z1 && cz0 + size > z0) this.dispose(k, c); }
    this.pending.clear();
  }
  syncDynamic(paths, feats) {
    const strip = (p) => ({ ...p, x: Array.from(p.x), z: Array.from(p.z), h: Array.from(p.h), hw: Array.from(p.hw), bank: Array.from(p.bank), curv: Array.from(p.curv), s: Array.from(p.s), ang: Array.from(p.ang), idx: undefined, meta: null, pi: undefined });
    const msg = { type: 'dyn', id: ++this.dynRev, paths: paths.map(strip), feats: feats.map((f) => ({ ...f })) };
    for (const w of this.workers) w.postMessage(msg);
  }
  // alles fertig geladen (für Ladebildschirm)
  // Anteil der geladenen Chunks direkt um den Startpunkt (nur feinste Stufe im Nahbereich – der Rest lädt im Hintergrund weiter)
  loadedFraction(px, pz, near = 110) {
    const want = this.wanted(px, pz); let have = 0, tot = 0;
    for (const [k, w] of want) { if (w.L > 0 || w.d > near) continue; tot++; if (this.chunks.has(k)) have++; }
    return tot ? have / tot : 1;
  }
}
