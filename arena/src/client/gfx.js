// Renderer-Wrapper: Qualitätsstufen, Bloom, Schatten, Umgebungslicht
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

export const QUALITY = {
  low: { name: 'Niedrig', pr: 0.8, shadow: 0, bloom: false, lights: 0, particles: 0.35, msaa: 0 },
  medium: { name: 'Mittel', pr: 1, shadow: 1024, bloom: false, lights: 3, particles: 0.7, msaa: 0 },
  high: { name: 'Hoch', pr: 1.25, shadow: 2048, bloom: true, lights: 6, particles: 1, msaa: 4 },
  ultra: { name: 'Ultra', pr: 2, shadow: 4096, bloom: true, lights: 8, particles: 1.6, msaa: 4 },
};
export const QUALITY_ORDER = ['low', 'medium', 'high', 'ultra'];

export class Gfx {
  constructor(canvas) {
    this.canvas = canvas;
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
    this.r.toneMapping = THREE.ACESFilmicToneMapping; this.r.toneMappingExposure = 1.05;
    this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFSoftShadowMap; this.r.autoClear = false;
    this.q = 'high'; this.qd = QUALITY.high; this.scale = 1; this.composer = null; this.envCache = new Map(); this.pmrem = new THREE.PMREMGenerator(this.r);
    this.fpsAvg = 60; this.lowTimer = 0; this.auto = true; this.onQuality = null;
    this.size = { w: 1, h: 1 };
    addEventListener('resize', () => this.resize());
  }
  setQuality(q, scale = 1, auto = false, over = {}) {
    this.q = q; this.qd = { ...QUALITY[q] }; if (over.shadows === false) this.qd.shadow = 0; if (over.bloom === false) this.qd.bloom = false; if (over.particles === false) this.qd.particles *= 0.25;
    this.scale = scale; this.auto = auto; this.r.shadowMap.enabled = this.qd.shadow > 0;
    this.composer = null; this.resize();
  }
  resize() {
    const dpr = Math.min(devicePixelRatio || 1, this.qd.pr) * this.scale; const w = innerWidth, h = innerHeight;
    this.r.setPixelRatio(dpr); this.r.setSize(w, h, false); this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px';
    this.size = { w, h, dpr }; if (this.composer) { this.composer.setPixelRatio(dpr); this.composer.setSize(w, h); }
    this.onResize && this.onResize(w, h);
  }
  buildComposer(main, view) {
    const { w, h, dpr } = this.size; const rt = new THREE.WebGLRenderTarget(w * dpr, h * dpr, { type: THREE.HalfFloatType, samples: this.qd.msaa });
    const c = new EffectComposer(this.r, rt); c.setPixelRatio(dpr); c.setSize(w, h);
    c.addPass(new RenderPass(main.scene, main.camera));
    if (view) { const vp = new RenderPass(view.scene, view.camera); vp.clear = false; vp.clearDepth = true; c.addPass(vp); this.viewPass = vp; }
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.55, 0.6, 0.85); c.addPass(this.bloom); c.addPass(new OutputPass());
    c.main = main; c.view = view; return c;
  }
  /** main: {scene,camera}, view: optionaler Vordergrund (Waffe) */
  render(main, view) {
    const r = this.r;
    if (this.qd.bloom) {
      if (!this.composer || this.composer.main.scene !== main.scene || this.composer.main.camera !== main.camera || this.composer.view?.scene !== view?.scene) this.composer = this.buildComposer(main, view);
      this.composer.render(); return;
    }
    r.setRenderTarget(null); r.clear(); r.render(main.scene, main.camera);
    if (view) { r.clearDepth(); r.render(view.scene, view.camera); }
  }
  /** Adaptive Qualität: bei dauerhaft niedriger Bildrate eine Stufe tiefer */
  perf(dt) {
    if (!this.auto) return; const f = 1 / Math.max(dt, 0.001); this.fpsAvg += (f - this.fpsAvg) * 0.05;
    if (this.fpsAvg < 38) { this.lowTimer += dt; if (this.lowTimer > 4) { this.lowTimer = 0; const i = QUALITY_ORDER.indexOf(this.q); if (i > 0) { this.setQuality(QUALITY_ORDER[i - 1], this.scale, true); this.fpsAvg = 60; this.onQuality && this.onQuality(this.q); } } } else this.lowTimer = 0;
  }
  /** Umgebungs-Reflexionskarte aus Himmelsverlauf */
  env(theme) {
    const key = theme.sky.join('-'); if (this.envCache.has(key)) return this.envCache.get(key);
    const s = new THREE.Scene(); const geo = new THREE.SphereGeometry(50, 24, 16);
    const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { top: { value: new THREE.Color(theme.sky[0]) }, bot: { value: new THREE.Color(theme.sky[1]) } }, vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 top;uniform vec3 bot;varying vec3 p;void main(){float h=clamp(p.y*.5+.5,0.,1.);gl_FragColor=vec4(mix(bot,top,pow(h,.8)),1.);}' });
    s.add(new THREE.Mesh(geo, mat));
    const sun = new THREE.Mesh(new THREE.SphereGeometry(6, 8, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(theme.sunC).multiplyScalar(4) })); sun.position.set(...theme.sunDir.map((v) => v * 30)); s.add(sun);
    const rt = this.pmrem.fromScene(s, 0.04); this.envCache.set(key, rt.texture); return rt.texture;
  }
}
