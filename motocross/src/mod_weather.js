// Wetter-Gameplay: Wind, Gewitter (Blitz/Donner), Pfützen auf der Strecke, dynamischer Wetterwechsel, Wetter in der offenen Welt
import * as THREE from 'three';
import { G } from './state.js';
import { W, sampleHeight, regionAt } from './world.js';
import { clamp, lerp, smoothstep, RNG } from './util.js';
import { climateWeather } from './tracks.js';

const NAMES = { clear: 'Sonnig', cloudy: 'Bewölkt', rain: 'Regen', heavy: 'Starkregen', fog: 'Nebel', storm: 'Gewitter', snow: 'Schnee', dust: 'Sandsturm' };
const NEWS = { clear: '☀ Die Sonne kommt heraus', cloudy: '☁ Wolken ziehen auf', rain: '🌧 Regen setzt ein', heavy: '🌧 Starkregen!', fog: '🌫 Nebel zieht auf', storm: '⛈ Gewitter!', snow: '❄ Es beginnt zu schneien', dust: '🌪 Sandsturm!' };
// Anfangsnässe und -schnee beim sofortigen Wettersprung (Rennstart)
const START = { clear: [0, 0], cloudy: [0.05, 0], rain: [0.7, 0], heavy: [0.95, 0], fog: [0.25, 0], storm: [0.85, 0], snow: [0, 0.9], dust: [0, 0] };

export function install() {
  const st = { dyn: false, next: 60, rng: new RNG(1), puddles: [], grp: null, mat: null, P: null, seed: 1, t: 0, wdir: 0.9, lightT: 6, flick: 0, thunderQ: [], worldT: 120, puddleBuilt: false, gust: 0, race: false };
  const WX = G.modules.weather = {
    st,
    // Rennstart: Wetter sofort setzen (mit passender Anfangsnässe), Hallen sind immer trocken
    begin(P, o = {}) {
      WX.end(); st.P = P; st.seed = o.seed || 1; st.rng = new RNG(st.seed * 31 + 5); st.dyn = !!o.dynWeather && !P.indoor; st.next = 75 + st.rng.range(0, 70); st.t = 0; st.race = true; st.puddleBuilt = false; st.lightT = 4 + st.rng.range(0, 6);
      G.env.indoor = !!P.indoor; const w = P.indoor ? 'clear' : (o.weather || 'clear'); G.env.setWeather(w); const [wet, sn] = START[w] || [0, 0]; G.env.snapWeather(P.indoor ? 0 : wet, P.indoor ? 0 : (P.styleKey === 'snow' ? Math.max(sn, 0.6) : sn));
      if (!P.indoor && ['rain', 'heavy', 'storm', 'fog'].includes(w) || (G.env.wet > 0.4)) WX.buildPuddles(P);
      st.wdir = st.rng.range(0, 6.28); G.ui?.setWeatherLabel?.(w);
    },
    end() { WX.clearPuddles(); W.windV = null; W.puddleAt = null; G.env.indoor = false; st.dyn = false; st.race = false; st.P = null; st.thunderQ.length = 0; },
    // Wetter wechseln (mit Hinweis)
    change(w, quiet) { if (G.env.indoor) return; G.env.setWeather(w); if (!quiet) { G.toast?.(NEWS[w] || NAMES[w], 'good', 4200); G.modules.announcer?.say?.(NEWS[w]?.replace(/^\S+\s/, '') || NAMES[w]); } },
    name: (w) => NAMES[w] || w,
    clearPuddles() { if (st.grp) { G.scene.remove(st.grp); st.grp.traverse((o) => o.geometry?.dispose()); st.grp = null; } st.puddles.length = 0; st.puddleBuilt = false; W.puddleAt = null; },
    buildPuddles(P) {
      WX.clearPuddles(); st.puddleBuilt = true; const T = new G.TrackRefCls(P); const rng = new RNG(st.seed * 7 + 3); const grp = st.grp = new THREE.Group(); G.scene.add(grp);
      st.mat ||= new THREE.MeshStandardMaterial({ color: 0x1d2c36, roughness: 0.04, metalness: 0.15, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, envMapIntensity: 1.8 });
      const n = Math.round(clamp(P.len / 55, 10, 26)); let guard = 0;
      while (st.puddles.length < n && guard++ < n * 8) {
        const s = rng.range(60, P.len - 30); if (T.inJump(s) || T.jumpNear(s, 6)) continue; const q = T.at(s, 0, {}); const lat = rng.range(-0.6, 0.6) * q.hw; const c = T.at(s, lat, {}); const a = rng.range(1.6, 3.4) * clamp(q.hw / 5, 0.8, 1.4), b = a * rng.range(0.55, 0.9);
        let mn = 1e9, mx = -1e9; for (let k = 0; k < 8; k++) { const th = (k / 8) * 6.283; const h = sampleHeight(c.x + Math.cos(th) * a, c.z + Math.sin(th) * a); mn = Math.min(mn, h); mx = Math.max(mx, h); } if (mx - mn > 0.45) continue;
        const geo = new THREE.CircleGeometry(1, 28); geo.rotateX(-Math.PI / 2); const m = new THREE.Mesh(geo, st.mat); m.position.set(c.x, (mn + mx) / 2 + 0.035, c.z); m.rotation.y = q.ang; m.scale.set(b, 1, a); m.renderOrder = 3; m.receiveShadow = false; grp.add(m);
        st.puddles.push({ x: c.x, z: c.z, a, b, ca: Math.cos(q.ang), sa: Math.sin(q.ang) });
      }
      W.puddleAt = (x, z) => { const k = st.mat.opacity; if (k < 0.08) return 0; for (const p of st.puddles) { const dx = x - p.x, dz = z - p.z; if (Math.abs(dx) > p.a || Math.abs(dz) > p.a) continue; const u = (dx * p.sa + dz * p.ca) / p.a, v = (dx * p.ca - dz * p.sa) / p.b; const d = u * u + v * v; if (d < 1) return clamp((1 - d) * 2.2, 0, 1) * clamp(k / 0.7, 0, 1); } return 0; };
    },
    update(dt) {
      const env = G.env; if (!env || dt <= 0) return; st.t += dt; const w = env.weather; const mode = G.mode;
      // ---- Wind (Richtung driftet, Böen)
      if (env.indoor) W.windV = null; else {
        st.wdir += Math.sin(st.t * 0.05) * dt * 0.05; const base = w.wind * 4.4; const gust = 0.55 + 0.45 * Math.sin(st.t * 0.43) * Math.sin(st.t * 1.13 + 1.7); st.gust = gust; const sp = base * gust;
        W.windV = (W.windV || { x: 0, z: 0 }); W.windV.x = Math.cos(st.wdir) * sp; W.windV.z = Math.sin(st.wdir) * sp; if (G.fx) { G.fx.wind.x = W.windV.x; G.fx.wind.z = W.windV.z; } W.windSpeed = sp;
      }
      // ---- Gewitter
      if (w.target === 'storm' && !env.indoor) { st.lightT -= dt; if (st.lightT <= 0) { st.lightT = st.rng.range(5, 17); env.flash = 1; st.flick = 0.11; const d = st.rng.range(0.15, 1); st.thunderQ.push({ t: 0.25 + d * 3.8, k: 1.2 - d }); } }
      if (st.flick > 0) { st.flick -= dt; if (st.flick <= 0) env.flash = Math.max(env.flash, 0.8); }
      for (let i = st.thunderQ.length - 1; i >= 0; i--) { const q = st.thunderQ[i]; q.t -= dt; if (q.t <= 0) { G.audio?.thunder?.(q.k); st.thunderQ.splice(i, 1); } }
      // ---- Pfützen: erscheinen mit Nässe
      if (st.race && st.P && !st.puddleBuilt && env.wet > 0.4 && !env.indoor) WX.buildPuddles(st.P);
      if (st.mat) st.mat.opacity = clamp(smoothstep(0.35, 0.78, env.wet) * 0.82, 0, 0.82);
      // ---- Dynamischer Wetterwechsel im Rennen
      if (st.race && st.dyn && G.session?.state === 'race') { st.next -= dt; if (st.next <= 0) { st.next = 90 + st.rng.range(0, 90); const P = st.P; const cur = w.target; let nw = climateWeather(P, Math.floor(st.rng.next() * 1e6)); if (nw === cur) nw = cur === 'clear' ? 'cloudy' : cur === 'cloudy' ? 'rain' : cur === 'rain' ? 'cloudy' : 'clear'; WX.change(nw); } }
      // ---- Offene Welt: langsame Wetterwechsel nach Region
      if (!st.race && mode === 'ride' && G.player && G.save?.settings?.worldWeather !== false) { st.worldT -= dt; if (st.worldT <= 0) { st.worldT = 240 + st.rng.range(0, 240); const p = G.player.bike.p; const reg = regionAt(p.x, p.z); const nw = climateWeather({ reg, circuitId: Math.floor(st.t) }, Math.floor(st.t * 13)); if (nw !== w.target) WX.change(nw); } }
    },
  };
  G.hooks.frame.push((dt) => WX.update(dt));
}
