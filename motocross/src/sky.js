// Himmel, Sonne/Mond, Sterne, Wolken, Nebel, Wasser, Beleuchtung (Tag-Nacht-Zyklus & Wetter)
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { clamp, lerp, smoothstep, RNG } from './util.js';
import { normalFromHeightTex } from './textures.js';

// [Bewölkung, Niederschlag, Nebeldichte, Wind]
export const WEATHER_PRESETS = { clear: [0.5, 0, 1, 0.5], cloudy: [0.7, 0, 1.2, 0.8], rain: [0.95, 0.9, 2.6, 1.2], heavy: [1, 1, 5, 1.7], fog: [0.6, 0, 14, 0.3], storm: [1, 1, 4.5, 2.6], snow: [0.85, 0.7, 3.2, 0.4], dust: [0.45, 0, 26, 2.8] };

export class Environment {
  constructor(renderer, scene, camera, quality) {
    this.renderer = renderer; this.scene = scene; this.camera = camera; this.q = quality;
    this.time = 10.5; // Stunden
    this.dayLen = 1500; // Sekunden pro Tag
    this.paused = false; this.weather = { type: 'clear', t: 0, cloud: 0.35, rain: 0, fog: 1, target: 'clear', wind: 0.6 };
    this.wet = 0; this.sunDir = new THREE.Vector3(); this.nightFactor = 0; this.fogColor = new THREE.Color(0xaabbcc); this.regionFog = 1;
    this.lampBoost = 0; this.forceNight = false; this.snow = 0; this.flash = 0; this.indoor = false; this.dustK = 0; this.rainK = 0;
    // Himmelskuppel
    this.sky = new Sky(); this.sky.scale.setScalar(9000); scene.add(this.sky);
    this.sky.material.uniforms.uSkyK = { value: 0.5 };
    this.sky.material.fragmentShader = this.sky.material.fragmentShader.replace('varying float vSunE;', 'varying float vSunE; uniform float uSkyK;').replace('gl_FragColor = vec4( retColor, 1.0 );', 'gl_FragColor = vec4( retColor * uSkyK, 1.0 );');
    this.sky.material.needsUpdate = true;
    const u = this.sky.material.uniforms; u.turbidity.value = 4; u.rayleigh.value = 1.6; u.mieCoefficient.value = 0.005; u.mieDirectionalG.value = 0.8;
    // Licht
    this.sun = new THREE.DirectionalLight(0xfff1dc, 3.2); this.sun.castShadow = true; scene.add(this.sun); scene.add(this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xb8d4ff, 0x5a4a38, 0.55); scene.add(this.hemi);
    this.moon = new THREE.DirectionalLight(0x8fa8ff, 0.0); scene.add(this.moon);
    this.setShadowQuality(quality.shadow, quality.shadowDist);
    scene.fog = new THREE.FogExp2(0xaabbcc, 0.00035);
    // Sterne
    const rng = new RNG(5), N = 1800, pos = new Float32Array(N * 3), colr = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { const a = rng.range(0, 6.283), b = Math.acos(rng.range(0.02, 1)); const r = 8000; pos[i * 3] = Math.sin(b) * Math.cos(a) * r; pos[i * 3 + 1] = Math.cos(b) * r; pos[i * 3 + 2] = Math.sin(b) * Math.sin(a) * r; const k = rng.range(0.5, 1); colr[i * 3] = k; colr[i * 3 + 1] = k * rng.range(0.85, 1); colr[i * 3 + 2] = Math.min(1, k * rng.range(0.9, 1.2)); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sg.setAttribute('color', new THREE.BufferAttribute(colr, 3));
    this.starMat = new THREE.PointsMaterial({ size: 2.2, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0, fog: false, depthWrite: false }); this.stars = new THREE.Points(sg, this.starMat); this.stars.frustumCulled = false; scene.add(this.stars);
    // Mond
    this.moonMesh = new THREE.Mesh(new THREE.SphereGeometry(110, 24, 16), new THREE.MeshBasicMaterial({ color: 0xe8ecff, fog: false })); scene.add(this.moonMesh);
    this.sunDisc = new THREE.Mesh(new THREE.SphereGeometry(140, 20, 12), new THREE.MeshBasicMaterial({ color: 0xfff6e0, fog: false, transparent: true, opacity: 0.0 })); scene.add(this.sunDisc);
    // Wolken (Shader auf Kuppel)
    this.cloudMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.BackSide, fog: false,
      uniforms: { uTime: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uCover: { value: 0.4 }, uLight: { value: new THREE.Color(1, 1, 1) }, uDark: { value: new THREE.Color(0.55, 0.6, 0.7) }, uWind: { value: new THREE.Vector2(0.01, 0.004) } },
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w; }',
      fragmentShader: `varying vec3 vD; uniform float uTime; uniform vec3 uSun; uniform float uCover; uniform vec3 uLight; uniform vec3 uDark; uniform vec2 uWind;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float nz(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
        float fbm(vec2 p){ float a = 0.5, s = 0.0; for(int i=0;i<5;i++){ s += a*nz(p); p = p*2.03 + 7.1; a *= 0.5; } return s; }
        void main(){
          vec3 d = normalize(vD); if (d.y < 0.0) discard;
          vec2 p = d.xz / (d.y + 0.16) * 0.9 + uWind * uTime;
          float n = fbm(p * 0.55) * 0.75 + fbm(p * 2.3 + 3.1) * 0.35;
          float cov = 1.0 - uCover; float c = smoothstep(cov - 0.04, cov + 0.2, n);
          vec2 sdir = normalize(uSun.xz + vec2(1e-4)); vec2 sp = p + sdir * 0.14;
          float n2 = fbm(sp * 0.55) * 0.75 + fbm(sp * 2.3 + 3.1) * 0.35;
          float shade = clamp(0.55 + (n - n2) * 3.2, 0.0, 1.0); float thick = smoothstep(cov, cov + 0.5, n);
          vec3 col = mix(uLight, uDark, thick * 0.75); col = mix(col * 0.72, col * 1.18, shade);
          float sunAng = max(dot(d, normalize(uSun)), 0.0); col += uLight * pow(sunAng, 7.0) * (1.0 - thick) * 0.9;
          float edge = smoothstep(0.0, 0.2, d.y);
          gl_FragColor = vec4(col, c * edge * 0.97);
        }`,
    });
    this.clouds = new THREE.Mesh(new THREE.SphereGeometry(8500, 32, 16), this.cloudMat); this.clouds.frustumCulled = false; this.clouds.renderOrder = -1; scene.add(this.clouds);
    // Wasser
    const wn = normalFromHeightTex(256, 3, 8, 2.5); wn.colorSpace = THREE.NoColorSpace;
    this.waterMat = new THREE.MeshPhysicalMaterial({ color: 0x1d5a70, roughness: 0.08, metalness: 0.0, transparent: true, opacity: 0.82, normalMap: wn, normalScale: new THREE.Vector2(0.6, 0.6), clearcoat: 0.5, clearcoatRoughness: 0.1, depthWrite: false, envMapIntensity: 1.4 });
    this.waterMat.onBeforeCompile = (sh) => {
      sh.uniforms.uT = this.waterT = { value: 0 };
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <normal_fragment_maps>', `
        vec2 wuv = vNormalMapUv * 90.0; vec3 m1 = texture2D(normalMap, wuv + vec2(uT * 0.02, uT * 0.013)).xyz * 2.0 - 1.0; vec3 m2 = texture2D(normalMap, wuv * 0.37 - vec2(uT * 0.011, -uT * 0.017)).xyz * 2.0 - 1.0;
        vec3 mapN = normalize(vec3((m1.xy + m2.xy) * normalScale, m1.z * m2.z)); normal = normalize( tbn * mapN );`);
    };
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000), this.waterMat); this.water.rotation.x = -Math.PI / 2; this.water.position.y = -0.05; this.water.renderOrder = 3; this.water.receiveShadow = false; scene.add(this.water);
    // Regen / Schnee
    this.buildPrecip();
    // Umgebungs-Karte
    this.pmrem = new THREE.PMREMGenerator(renderer); this.envScene = new THREE.Scene(); this.envSky = new Sky(); this.envSky.scale.setScalar(9000); this.envScene.add(this.envSky);
    this.envT = 99; this.envRT = null; this.lights = [];
    this.update(0, new THREE.Vector3(), true);
  }
  setShadowQuality(size, dist) {
    const s = this.sun.shadow; s.mapSize.set(size, size); if (s.map) { s.map.dispose(); s.map = null; }
    this.shadowDist = dist; const c = s.camera; c.left = -dist; c.right = dist; c.top = dist; c.bottom = -dist; c.near = 1; c.far = dist * 6; c.updateProjectionMatrix();
    s.bias = -0.0004; s.normalBias = 0.04; s.radius = 2.2; this.sun.castShadow = size > 0;
  }
  buildPrecip() {
    const N = 6000, pos = new Float32Array(N * 2 * 3), tip = new Float32Array(N * 2); const rng = new RNG(31);
    for (let i = 0; i < N; i++) { const x = rng.next(), y = rng.next(), z = rng.next(); for (let k = 0; k < 2; k++) { pos.set([x, y, z], (i * 2 + k) * 3); tip[i * 2 + k] = k; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('tip', new THREE.BufferAttribute(tip, 1));
    this.rainMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      uniforms: { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uOp: { value: 0 }, uWind: { value: 4 }, uSpeed: { value: 28 }, uLen: { value: 0.9 }, uCol: { value: new THREE.Color(0.75, 0.82, 0.95) } },
      vertexShader: `attribute float tip; uniform float uTime, uWind, uSpeed, uLen; uniform vec3 uCam; varying float vA;
        void main(){ vec3 p = position; float box = 60.0; vec3 w;
          w.x = mod(p.x * box - uCam.x + uWind * uTime * 0.2, box) - box * 0.5; w.z = mod(p.z * box - uCam.z + uWind * uTime * 0.1, box) - box * 0.5;
          w.y = mod(p.y * 36.0 - uSpeed * uTime, 36.0) - 4.0;
          vec3 wp = uCam + vec3(w.x, w.y, w.z); wp.y += 2.0 + 0.0; if (tip > 0.5) { wp.y += uLen; wp.x -= uWind * 0.03; }
          vec4 mv = viewMatrix * vec4(wp, 1.0); gl_Position = projectionMatrix * mv; vA = 1.0 - smoothstep(18.0, 30.0, length(w.xz)); }`,
      fragmentShader: 'uniform vec3 uCol; uniform float uOp; varying float vA; void main(){ gl_FragColor = vec4(uCol, uOp * vA * 0.5); }',
    });
    this.precip = new THREE.LineSegments(g, this.rainMat); this.precip.frustumCulled = false; this.precip.visible = false; this.scene.add(this.precip);
  }
  setWeather(t) { this.weather.target = t; }
  // sofort (ohne Übergang) auf das Zielwetter springen; start = Anfangsnässe/-schnee je nach Wetter
  snapWeather(wet, snow) { const w = this.weather; const t = WEATHER_PRESETS[w.target] || WEATHER_PRESETS.clear; [w.cloud, w.rain, w.fog, w.wind] = t; this.dustK = w.target === 'dust' ? 1 : 0; if (wet != null) this.wet = wet; if (snow != null) this.snow = snow; }
  setTime(h) { this.time = ((h % 24) + 24) % 24; this.envT = 99; }
  sunPos() {
    const t = this.time; const ang = ((t - 6) / 24) * Math.PI * 2; // 6h: Aufgang, 12h: Zenit
    const el = Math.sin(ang) * 1.12 - 0.04; const az = Math.cos(ang);
    return { el, az };
  }
  update(dt, camPos, force = false, playerPos = null) {
    const w = this.weather; const timeScale = this.paused ? 0 : 24 / this.dayLen;
    this.time = (this.time + dt * timeScale) % 24;
    // Wetterwechsel
    const tgt = WEATHER_PRESETS[w.target] || [0.3, 0, 1, 0.5];
    const k = 1 - Math.exp(-dt * 0.25);
    w.cloud = lerp(w.cloud, tgt[0], k); w.rain = lerp(w.rain, tgt[1], k * 1.4); w.fog = lerp(w.fog, tgt[2], k); w.wind = lerp(w.wind, tgt[3], k);
    const rainRate = w.target === 'heavy' ? 1.9 : w.target === 'rain' || w.target === 'storm' ? 1 : 0; this.rainK = rainRate;
    this.wet = clamp(this.wet + (rainRate ? dt * 0.02 * rainRate : -dt * 0.004 * (1 - 0.5 * w.cloud)), 0, 1);
    if (w.target === 'snow') this.wet = Math.max(0, this.wet - dt * 0.01);
    this.snow = clamp(this.snow + (w.target === 'snow' ? dt * 0.012 : -dt * 0.004 * (rainRate ? 3 : 1)), 0, 1); this.dustK += ((w.target === 'dust' ? 1 : 0) - this.dustK) * k; this.flash = Math.max(0, this.flash - dt * 3.2);
    const { el, az } = this.sunPos();
    const sd = this.sunDir.set(az * 0.55, el, Math.sqrt(Math.max(0, 1 - az * az * 0.3)) * 0.8 - 0.0).normalize(); if (el < -0.4) sd.y = -0.4;
    const day = smoothstep(-0.06, 0.18, el); const night = this.forceNight ? 1 : 1 - smoothstep(-0.2, 0.06, el); this.nightFactor = night;
    const dusk = smoothstep(0.4, 0.0, Math.abs(el - 0.02)) ;
    const overcast = clamp(w.cloud * 0.9 + w.rain * 0.3, 0, 1);
    // Himmel
    const u = this.sky.material.uniforms; u.sunPosition.value.copy(sd).multiplyScalar(1); u.turbidity.value = lerp(2.2, 14, overcast); u.rayleigh.value = lerp(1.9, 0.5, overcast) + dusk * 1.2; u.mieCoefficient.value = lerp(0.004, 0.02, overcast);
    // Licht
    const sunI = day * lerp(3.6, 0.9, overcast); this.sun.intensity = Math.max(0, sunI);
    const gold = smoothstep(0.55, 0.12, Math.abs(el - 0.12)); const warm = new THREE.Color().setHSL(0.095 - Math.max(dusk, gold) * 0.04, lerp(0.45, 0.95, Math.max(dusk, gold)), lerp(0.93, 0.68, Math.max(dusk, gold))); this.sun.color.copy(warm); this.gold = gold * (1 - overcast);
    this.hemi.intensity = lerp(0.07, 0.34, day) + (this.gold || 0) * 0.14 + night * 0.05 + (this.lampBoost || 0) * 0.08; this.hemi.color.setHSL(0.6, 0.55, lerp(0.35, 0.78, day)); this.hemi.groundColor.setHSL(0.08, 0.3, lerp(0.1, 0.32, day));
    if (this.flash > 0.002) { this.hemi.intensity += this.flash * 2.6; this.sun.intensity += this.flash * 2; }
    this.sky.material.uniforms.uSkyK.value = 0.5 + this.flash * 1.6;
    const moonEl = Math.max(0.15, -el + 0.35);
    this.moon.intensity = night * 0.55; this.moon.color.set(0x9fb2ff);
    // Schattenkamera folgt dem Spieler
    const f = playerPos || camPos; const L = this.sunDir.clone(); if (L.y < 0.12) L.y = 0.12; L.normalize();
    const snap = 4; const fx = Math.round(f.x / snap) * snap, fy = Math.round(f.y / snap) * snap, fz = Math.round(f.z / snap) * snap;
    const lightDir = night > 0.5 ? new THREE.Vector3(-this.sunDir.x, Math.max(0.35, -this.sunDir.y + 0.3), -this.sunDir.z).normalize() : L;
    this.sun.position.set(fx + lightDir.x * this.shadowDist * 2.5, fy + lightDir.y * this.shadowDist * 2.5, fz + lightDir.z * this.shadowDist * 2.5); this.sun.target.position.set(fx, fy, fz);
    if (night > 0.5) { this.sun.intensity = night * 0.45; this.sun.color.set(0x8aa0e8); }
    this.moon.position.set(camPos.x - this.sunDir.x * 100, camPos.y - this.sunDir.y * 100 + 50, camPos.z - this.sunDir.z * 100); this.moon.intensity = 0;
    // Himmelskörper
    const R = 7600; this.moonMesh.position.set(camPos.x - this.sunDir.x * R, camPos.y - this.sunDir.y * R, camPos.z - this.sunDir.z * R); this.moonMesh.visible = night > 0.1;
    this.sunDisc.position.set(camPos.x + this.sunDir.x * R, camPos.y + this.sunDir.y * R, camPos.z + this.sunDir.z * R); this.sunDisc.material.opacity = day * (1 - overcast) * 0.0;
    this.sky.position.copy(camPos); this.clouds.position.copy(camPos); this.stars.position.copy(camPos); this.starMat.opacity = clamp(night * (1 - overcast * 0.9), 0, 1);
    // Wolken
    const cu = this.cloudMat.uniforms; cu.uTime.value += dt; cu.uCover.value = w.cloud; cu.uSun.value.copy(this.sunDir);
    cu.uLight.value.setRGB(lerp(0.12, 1, day) * (1 + dusk * 0.2), lerp(0.14, 0.97, day) * (1 - dusk * 0.1), lerp(0.2, 0.95, day) * (1 - dusk * 0.25)); cu.uDark.value.setRGB(lerp(0.05, 0.5, day) * lerp(1, 0.55, overcast), lerp(0.06, 0.56, day) * lerp(1, 0.55, overcast), lerp(0.1, 0.66, day) * lerp(1, 0.6, overcast));
    cu.uWind.value.set(0.004 * (1 + w.wind), 0.0016 * (1 + w.wind)); if (this.flash > 0.01) { cu.uLight.value.addScalar(this.flash * 0.9); cu.uDark.value.addScalar(this.flash * 0.5); }
    // Nebel
    const fogDay = new THREE.Color(0xa9bdd3).lerp(new THREE.Color(0x8b959e), overcast).lerp(new THREE.Color(0xd9b98c), (this.gold || 0) * 0.65); const fogDusk = new THREE.Color(0xe0a070); const fogNight = new THREE.Color(0x070b14);
    const fc = fogDay.lerp(fogDusk, dusk * 0.7).lerp(fogNight, night * 0.97); if (this.forceNight) fc.set(0x05080f); if (this.dustK > 0.01) fc.lerp(new THREE.Color(0xb98e55), this.dustK * (1 - night * 0.85)); if (this.flash > 0.01) fc.lerp(new THREE.Color(0xdde6ff), Math.min(0.6, this.flash * 0.5));
    this.fogColor.copy(fc); this.scene.fog.color.copy(fc);
    const base = 0.00013 * this.q.fogScale; this.scene.fog.density = base * w.fog * this.regionFog * (1 + night * 0.4);
    if (this.indoor) { fc.set(0x0b0d12); this.fogColor.copy(fc); this.scene.fog.color.copy(fc); this.scene.fog.density = 0.00035; }
    this.clouds.visible = !this.indoor; this.stars.visible = !this.indoor;
    // Umgebungslicht aus Himmel
    this.envT += dt; if (force || this.envT > 25) { this.envT = 0; this.updateEnv(); }
    this.scene.environmentIntensity = lerp(0.04, 1.05, day) * lerp(1, 0.55, overcast) + night * 0.05 + (this.gold || 0) * 0.25;
    this.scene.backgroundIntensity = 1;
    // Regen
    const dustOn = w.target === 'dust' && this.dustK > 0.05; const rainOn = !this.indoor && (w.rain > 0.04 || dustOn); this.precip.visible = rainOn; if (rainOn) { const m = this.rainMat.uniforms; m.uTime.value += dt; m.uCam.value.copy(camPos); m.uOp.value = clamp(w.rain, 0, 1) * lerp(0.9, 0.6, day); const snow = w.target === 'snow'; const dusty = dustOn && w.rain < 0.1; m.uSpeed.value = dusty ? 1.2 : snow ? 3.5 : w.target === 'heavy' || w.target === 'storm' ? 34 : 28; m.uLen.value = dusty ? 0.5 : snow ? 0.2 : w.target === 'heavy' ? 1.2 : 0.9; m.uWind.value = dusty ? 70 + w.wind * 12 : 2 + w.wind * 5; m.uCol.value.set(dusty ? 0xd9b277 : snow ? 0xffffff : 0xbfd0e8); if (dusty) m.uOp.value = clamp(this.dustK, 0, 1) * 0.9; this.precip.material.uniforms.uOp.value = m.uOp.value; }
    if (this.waterT) this.waterT.value += dt * (0.8 + w.wind * 0.9);
    this.water.position.x = camPos.x; this.water.position.z = camPos.z; this.waterMat.color.setRGB(lerp(0.01, 0.1, day), lerp(0.03, 0.34, day), lerp(0.05, 0.42, day)); this.waterMat.envMapIntensity = lerp(0.3, 1.6, day);
    if (this.waterT) { const wu = (this.water.position.x) ; }
    this.wetUniform && (this.wetUniform.value = this.wet);
    return { day, night, el };
  }
  updateEnv() {
    try {
      const u = this.envSky.material.uniforms; u.sunPosition.value.copy(this.sunDir.y < -0.05 ? new THREE.Vector3(0, -0.3, -1) : this.sunDir); const ov = this.weather.cloud;
      u.turbidity.value = lerp(3, 12, ov); u.rayleigh.value = lerp(1.4, 0.6, ov); u.mieCoefficient.value = 0.005; u.mieDirectionalG.value = 0.8;
      const rt = this.pmrem.fromScene(this.envScene, 0, 1, 20000); if (this.envRT) this.envRT.dispose(); this.envRT = rt; this.scene.environment = rt.texture;
    } catch (e) { console.warn('env', e); }
  }
}
