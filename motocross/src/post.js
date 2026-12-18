// Renderer, Qualitätsstufen und Nachbearbeitung (Bloom, AO, Farbgebung, Tempo-Unschärfe, Tiefenunschärfe im Fotomodus)
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';

export const QUALITY = {
  low: { name: 'Niedrig', pr: 0.85, shadow: 1024, shadowDist: 45, post: false, bloom: false, ao: false, grade: false, rings: [2, 3, 3, 3], workers: 2, veg: 1, fogScale: 1.1, aniso: 4, samples: 0, particles: 0.4, npc: 6 },
  medium: { name: 'Mittel', pr: 1, shadow: 2048, shadowDist: 60, post: true, bloom: true, ao: false, grade: true, rings: [3, 3, 4, 3], workers: 3, veg: 1, fogScale: 1.0, aniso: 8, samples: 0, particles: 0.7, npc: 10 },
  high: { name: 'Hoch', pr: 1.25, shadow: 4096, shadowDist: 75, post: true, bloom: true, ao: false, grade: true, rings: [3, 4, 4, 4], workers: 4, veg: 2, fogScale: 1.0, aniso: 12, samples: 4, particles: 1, npc: 16 },
  ultra: { name: 'Ultra', pr: 1.6, shadow: 4096, shadowDist: 90, post: true, bloom: true, ao: true, grade: true, rings: [4, 4, 5, 4], workers: 4, veg: 2, fogScale: 0.95, aniso: 16, samples: 4, particles: 1.3, npc: 24 },
};

const GRADE = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uSpeed: { value: 0 }, uVig: { value: 0.4 }, uSat: { value: 1.2 }, uCA: { value: 0.0006 }, uNight: { value: 0 }, uFlash: { value: 0 }, uHurt: { value: 0 }, uFilter: { value: new THREE.Vector3(1, 1, 1) }, uContrast: { value: 1.14 }, uSunUV: { value: new THREE.Vector2(0.5, 2) }, uSunI: { value: 0 }, uAspect: { value: 1.78 }, uWarm: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uSpeed, uVig, uSat, uCA, uNight, uFlash, uHurt, uContrast, uSunI, uAspect, uWarm; uniform vec3 uFilter; uniform vec2 uSunUV; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec2 d = vUv - 0.5; float r = length(d);
      vec3 c;
      if (uSpeed > 0.01) { vec3 acc = vec3(0.0); float tot = 0.0; for (int i = 0; i < 7; i++) { float t = float(i) / 6.0; float w = 1.0 - t * 0.6; vec2 uv = vUv - d * t * uSpeed * 0.07 * smoothstep(0.1, 0.7, r + 0.15); acc += texture2D(tDiffuse, uv).rgb * w; tot += w; } c = acc / tot; }
      else c = texture2D(tDiffuse, vUv).rgb;
      float ca = uCA * (0.5 + r * 2.0); c.r = mix(c.r, texture2D(tDiffuse, vUv + d * ca * 4.0).r, 0.6); c.b = mix(c.b, texture2D(tDiffuse, vUv - d * ca * 4.0).b, 0.6);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, uSat + uNight * 0.1);
      // Split-Toning: kühle Schatten, warme Lichter (Filmlook)
      float lm = dot(c, vec3(0.2126, 0.7152, 0.0722)); c *= mix(vec3(0.90, 0.98, 1.08), mix(vec3(1.0), vec3(1.12, 1.0, 0.84), uWarm), smoothstep(0.04, 0.8, lm));
      // Sonnenglanz / Streulicht um die Sonne
      if (uSunI > 0.001) { vec2 sd = (vUv - uSunUV) * vec2(uAspect, 1.0); float dd = length(sd); float glow = exp(-dd * 3.2) * 0.55 + exp(-dd * 11.0) * 0.8 + exp(-abs(sd.y) * 38.0) * exp(-abs(sd.x) * 2.2) * 0.35; c += vec3(1.0, 0.82, 0.55) * glow * uSunI * 0.34; }
      c = (c - 0.18) * uContrast + 0.18; c *= uFilter;
      c *= 1.0 - uVig * smoothstep(0.35, 0.95, r * 1.25);
      c += (h(vUv * vec2(1920.0, 1080.0) + uTime) - 0.5) * 0.014;
      c += vec3(uFlash); c = mix(c, c * vec3(1.0, 0.4, 0.4), uHurt * smoothstep(0.2, 0.9, r));
      gl_FragColor = vec4(max(c, 0.0), 1.0);
    }`,
};

export class Renderer {
  constructor(canvas, qname = 'high') {
    this.canvas = canvas; this.qname = qname; this.q = QUALITY[qname];
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: this.q.samples === 0, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    const r = this.renderer; r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.95;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(65, 1, 0.12, 14000);
    this.scale = 1; this.dof = false; this.composer = null; this.exposure = 1; this.shake = 0;
  }
  buildComposer() {
    const r = this.renderer, size = r.getSize(new THREE.Vector2()), q = this.q; if (this.composer) { this.composer.dispose?.(); this.composer = null; }
    if (!q.post) return;
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: q.samples });
    const c = new EffectComposer(r, rt); this.composer = c; this.renderPass = new RenderPass(this.scene, this.camera); c.addPass(this.renderPass);
    this.gtao = null;
    if (q.ao) { this.gtao = new GTAOPass(this.scene, this.camera, size.x, size.y); this.gtao.output = GTAOPass.OUTPUT.Default; this.gtao.updateGtaoMaterial({ radius: 0.7, distanceExponent: 1.4, thickness: 1.5, scale: 1.0, samples: 10 }); c.addPass(this.gtao); }
    this.bokeh = new BokehPass(this.scene, this.camera, { focus: 8, aperture: 0.0002, maxblur: 0.012 }); this.bokeh.enabled = false; c.addPass(this.bokeh);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.34, 0.62, 0.82); this.bloom.enabled = q.bloom; c.addPass(this.bloom);
    this.grade = new ShaderPass(GRADE); this.grade.enabled = q.grade; c.addPass(this.grade);
    c.addPass(new OutputPass());
  }
  setQuality(name) {
    this.qname = name; this.q = QUALITY[name]; this.applySize(); this.buildComposer();
  }
  applySize() {
    const r = this.renderer, w = window.innerWidth, h = window.innerHeight; r.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.q.pr) * this.scale); r.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); if (this.composer) { this.composer.setPixelRatio(r.getPixelRatio()); this.composer.setSize(w, h); }
  }
  setDof(on, focus = 8, aperture = 0.0004) { this.dof = on; if (this.bokeh) { this.bokeh.enabled = on; this.bokeh.uniforms.focus.value = focus; this.bokeh.uniforms.aperture.value = aperture; } }
  render(dt, speedFx = 0, night = 0) {
    if (this.composer) {
      const u = this.grade.uniforms; u.uTime.value += dt; this.updateSun(u); u.uSpeed.value += (speedFx - u.uSpeed.value) * Math.min(1, dt * 4); u.uNight.value = night;
      this.renderer.toneMappingExposure = this.exposure; this.composer.render(dt);
    } else { this.renderer.toneMappingExposure = this.exposure; this.renderer.render(this.scene, this.camera); }
  }
  // Sonnenposition im Bild (für Glanz); this.sun = { dir, vis } wird vom Spiel gesetzt
  updateSun(u) {
    const s = this.sun; if (!s || s.vis <= 0.001) { u.uSunI.value = 0; return; }
    const cam = this.camera; const v = new THREE.Vector3().copy(s.dir).multiplyScalar(1000).add(cam.position).project(cam);
    const behind = v.z > 1 || Math.abs(v.x) > 1.6 || Math.abs(v.y) > 1.6; u.uSunUV.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5); u.uAspect.value = cam.aspect;
    const edge = 1 - Math.min(1, Math.max(Math.abs(v.x), Math.abs(v.y)) / 1.6); u.uSunI.value = behind ? 0 : s.vis * Math.max(0, edge) ** 0.7;
  }
  // adaptive Auflösung anhand der Bildrate
  adapt(fps) {
    this.fpsAvg = (this.fpsAvg ?? 60) * 0.95 + fps * 0.05; this.adaptT = (this.adaptT || 0) + 1;
    if (this.adaptT % 90 !== 0 || !this.auto) return;
    if (this.fpsAvg < 38 && this.scale > 0.6) { this.scale = Math.max(0.6, this.scale - 0.1); this.applySize(); }
    else if (this.fpsAvg > 58 && this.scale < 1) { this.scale = Math.min(1, this.scale + 0.05); this.applySize(); }
  }
}
