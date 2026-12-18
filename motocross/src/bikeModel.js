// Prozedurales Motorrad-Modell (Rahmen, Motor, Verkleidung mit Livery, Gabel, Schwinge, Federbein, Räder mit Stollenreifen)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { canvasTex, noiseTex, surfaceTex, normalFromHeightTex } from './textures.js';
import { BIKES, PATTERNS, CLASSES } from './bikeData.js';
import { RNG, clamp, TAU } from './util.js';

const V3 = THREE.Vector3;
const Y = new V3(0, 1, 0);
const DIRT_COL = new THREE.Color(0x5a4630);

// -------------------------------------------------------------- Livery (Canvas)
export function drawLivery(g, w, h, look, extra = {}) {
  const c1 = look.c1, c2 = look.c2, c3 = look.c3; const rng = new RNG((look.num || 1) * 977 + (look.pat || 0) * 31);
  g.fillStyle = c1; g.fillRect(0, 0, w, h);
  const P = PATTERNS[look.pat % PATTERNS.length];
  g.save();
  switch (P) {
    case 'stripes': g.fillStyle = c2; for (let i = 0; i < 4; i++) { g.save(); g.translate(w * (0.1 + i * 0.22), 0); g.rotate(0.35); g.fillRect(0, -h, w * 0.07, h * 3); g.restore(); } g.fillStyle = c3; g.save(); g.translate(w * 0.45, 0); g.rotate(0.35); g.fillRect(0, -h, w * 0.025, h * 3); g.restore(); break;
    case 'chevron': for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? c2 : c3; g.beginPath(); const x = w * (0.05 + i * 0.16); g.moveTo(x, 0); g.lineTo(x + w * 0.12, h * 0.5); g.lineTo(x, h); g.lineTo(x + w * 0.05, h); g.lineTo(x + w * 0.17, h * 0.5); g.lineTo(x + w * 0.05, 0); g.fill(); } break;
    case 'splatter': g.fillStyle = c2; for (let i = 0; i < 60; i++) { g.beginPath(); g.arc(rng.range(0, w), rng.range(0, h), rng.range(4, 34), 0, TAU); g.fill(); } g.fillStyle = c3; for (let i = 0; i < 40; i++) { g.beginPath(); g.arc(rng.range(0, w), rng.range(0, h), rng.range(2, 14), 0, TAU); g.fill(); } break;
    case 'gradient': { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, c1); gr.addColorStop(0.55, c2); gr.addColorStop(1, c3); g.fillStyle = gr; g.fillRect(0, 0, w, h); break; }
    case 'flames': g.fillStyle = c2; for (let r = 0; r < 3; r++) { g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += w / 14) g.quadraticCurveTo(x + w / 28, h * (0.45 + rng.range(-0.12, 0.2) - r * 0.12), x + w / 14, h); g.fill(); g.fillStyle = r ? c3 : c2; } break;
    case 'camo': for (let i = 0; i < 40; i++) { g.fillStyle = i % 3 ? c2 : c3; g.beginPath(); g.ellipse(rng.range(0, w), rng.range(0, h), rng.range(20, 70), rng.range(10, 40), rng.range(0, 3), 0, TAU); g.fill(); } break;
    case 'geo': for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? c2 : c3; g.beginPath(); const x = rng.range(0, w), y = rng.range(0, h); g.moveTo(x, y); g.lineTo(x + rng.range(40, 140), y + rng.range(-60, 60)); g.lineTo(x + rng.range(-30, 90), y + rng.range(40, 140)); g.fill(); } break;
    case 'checker': { const s = w / 24; for (let y = 0; y < h; y += s) for (let x = 0; x < w * 0.35; x += s) { g.fillStyle = ((x / s + y / s) | 0) % 2 ? c2 : c3; g.fillRect(x, y, s, s); } break; }
    case 'wave': g.fillStyle = c2; for (let r = 0; r < 4; r++) { g.beginPath(); g.moveTo(0, h * (0.2 + r * 0.2)); for (let x = 0; x <= w; x += 8) g.lineTo(x, h * (0.2 + r * 0.2) + Math.sin(x * 0.02 + r) * 26); g.lineTo(w, h); g.lineTo(0, h); g.fill(); g.fillStyle = r % 2 ? c2 : c3; } break;
    default: break;
  }
  g.restore();
  // Marken-Schriftzug und Sponsoren
  g.fillStyle = 'rgba(255,255,255,0.92)'; g.font = `900 ${Math.round(h * 0.13)}px system-ui, Arial`; g.textAlign = 'left'; g.fillText((look.brand || 'ULTRA MX').toUpperCase(), w * 0.06, h * 0.82);
  if (extra.sponsors) { let x = w * 0.5; for (const s of extra.sponsors.slice(0, 4)) { g.fillStyle = s.bg || '#fff'; g.fillRect(x, h * 0.62, w * 0.11, h * 0.14); g.fillStyle = s.fg || '#000'; g.font = `800 ${Math.round(h * 0.07)}px system-ui`; g.textAlign = 'center'; g.fillText(s.short || s.name.slice(0, 6), x + w * 0.055, h * 0.72); x += w * 0.115; } g.textAlign = 'left'; }
}
export function liveryTexture(look, extra) { const t = canvasTex(1024, 512, (g, w, h) => drawLivery(g, w, h, look, extra)); t.flipY = false; return t; }
function numberTexture(look, bg) {
  return canvasTex(256, 256, (g, w, h) => { g.fillStyle = bg || '#f5f5f5'; g.fillRect(0, 0, w, h); g.fillStyle = '#0b0b0b'; g.font = '900 170px system-ui, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(look.num || 1), w / 2, h / 2 + 8); });
}

// -------------------------------------------------------------- Materialien mit Schmutz
let dirtTex = null, grainN = null, rubberN = null, seatTex = null, sideTex = null;
const grainNormal = () => grainN || (grainN = normalFromHeightTex(128, 30, 4, 0.5));
const rubberNormal = () => rubberN || (rubberN = (() => { const t = normalFromHeightTex(256, 60, 5, 1.4); t.repeat.set(3, 1); return t; })());
const seatMap = () => seatTex || (seatTex = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#e8e8e8'; g.fillRect(0, 0, w, h); g.fillStyle = '#9c9c9c'; for (let y = 4; y < h; y += 8) for (let x = ((y / 8) % 2) * 4; x < w; x += 8) { g.beginPath(); g.arc(x + 2, y, 1.7, 0, 6.3); g.fill(); } g.globalAlpha = 0.25; g.fillStyle = '#000'; for (let i = 0; i < 9; i++) g.fillRect(0, i * 14 + 6, w, 1.2); g.globalAlpha = 1; }));
const sidewallMap = () => sideTex || (sideTex = canvasTex(512, 64, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.fillStyle = '#c9c9c9'; g.font = '900 30px system-ui'; g.fillText('ULTRA MX  ·  MX-PRO  ·  TUBELESS  ·  ULTRA MX  ·  MX-PRO  ·  SOFT', 4, 42); }));
function dirtify(mat, uni) {
  mat.userData.dirtUni = uni;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uDirt = uni; sh.uniforms.uDirtNoise = { value: dirtTex || (dirtTex = noiseTex(128, 9, 6)) }; sh.uniforms.uDirtCol = { value: DIRT_COL };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP; uniform float uDirt; uniform sampler2D uDirtNoise; uniform vec3 uDirtCol; float gDm;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        { float dn = texture2D(uDirtNoise, vOP.xz * 1.7 + vOP.y * 1.1).r * 0.55 + texture2D(uDirtNoise, vOP.yz * 3.9 + 0.3).r * 0.45;
          float lowBias = smoothstep(0.55, -0.35, vOP.y * 1.2); gDm = uDirt > 0.002 ? smoothstep(1.0 - uDirt * 1.15 - lowBias * 0.4, 1.0 - uDirt * 1.15 - lowBias * 0.4 + 0.18, dn + uDirt * 0.3) : 0.0;
          diffuseColor.rgb = mix(diffuseColor.rgb, uDirtCol * (0.55 + 0.6 * dn), gDm * 0.93); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.97, gDm);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= (1.0 - gDm);');
  };
  return mat;
}

// -------------------------------------------------------------- Geometrie-Helfer
const Mx = (m) => new THREE.Matrix4().compose(m.p || new V3(), new THREE.Quaternion().setFromEuler(new THREE.Euler(m.rx || 0, m.ry || 0, m.rz || 0)), new V3(m.sx ?? 1, m.sy ?? 1, m.sz ?? 1));
function place(g, o) { g.applyMatrix4(Mx(o)); return g; }
function tubeGeo(a, b, r, seg = 8, r2) { const d = new V3().subVectors(b, a); const len = d.length(); const g = new THREE.CylinderGeometry(r2 ?? r, r, len, seg, 1); const q = new THREE.Quaternion().setFromUnitVectors(Y, d.normalize()); g.applyQuaternion(q); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); return g; }
const v = (x, y, z) => new V3(x, y, z);
function merge(list) { const l = list.map((g) => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k); if (!n.attributes.uv) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2)); return n; }); return mergeGeometries(l, false); }
function extrudeSide(points, depth, bevel = 0.012) { // points: [z,y] (Seitenansicht) → Extrusion in X
  const sh = new THREE.Shape(); points.forEach((p, i) => (i ? sh.lineTo(-p[0], p[1]) : sh.moveTo(-p[0], p[1])));
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 4 }); g.translate(0, 0, -depth / 2);
  g.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1)); return g; // (x,y,z)→(z,y,−x)
}
function planarUV(g) { // Livery-Projektion
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)); let u, vv; if (ax >= ay) { u = (-p.getZ(i) * 0.8 + 0.55); vv = 0.62 - p.getY(i) * 0.9; } else { u = (-p.getZ(i) * 0.8 + 0.55); vv = 0.2 + p.getX(i) * 1.2; } uv.setXY(i, u, vv); }
}
const BODY_STYLES = [
  { tank: 0.30, shroudF: 0.60, seatY: 0.22, seatL: 0.66, fender: 0.2, nose: 0.42 }, { tank: 0.32, shroudF: 0.62, seatY: 0.23, seatL: 0.7, fender: 0.28, nose: 0.46 }, { tank: 0.28, shroudF: 0.58, seatY: 0.21, seatL: 0.62, fender: 0.14, nose: 0.4 },
  { tank: 0.31, shroudF: 0.64, seatY: 0.235, seatL: 0.72, fender: 0.24, nose: 0.44 }, { tank: 0.29, shroudF: 0.57, seatY: 0.22, seatL: 0.64, fender: 0.3, nose: 0.43 }, { tank: 0.33, shroudF: 0.61, seatY: 0.225, seatL: 0.68, fender: 0.18, nose: 0.45 },
];
function tireGeometry(R, w, rt, knob, rows = 2) {
  const N = 96, M = 20; const pos = [], idx = [], uvs = []; const major = R - rt; const blocks = 24;
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * TAU; const ca = Math.cos(a), sa = Math.sin(a);
    for (let j = 0; j <= M; j++) {
      const b = -Math.PI * 0.5 + (j / M) * Math.PI; // Querschnittswinkel (Lauffläche = 0)
      const crown = Math.cos(b); const lat = Math.sin(b) * w * 0.5; // seitlich
      let rad = rt * (0.55 + 0.45 * crown) + (1 - Math.abs(b) / (Math.PI * 0.5)) * 0; let r = major + rt * Math.cos(b) * 0.9 + 0;
      // Stollen
      let k = 0; const ab = Math.abs(b); if (ab < 1.15) { const row = b < 0 ? 0 : 0.5; const t = (i / N) * blocks + row; const f = t - Math.floor(t); const p = smooth(0.12, 0.28, f) * (1 - smooth(0.7, 0.86, f)); const edge = 1 - smooth(0.85, 1.15, ab); k = p * knob * (0.6 + 0.4 * edge) * (1 - smooth(0.0, 0.1, 0.02 - ab) * 0); const mid = smooth(0.0, 0.12, ab); k *= 0.5 + 0.5 * mid; }
      const rr = r + k; pos.push(ca * rr, sa * rr, lat); uvs.push(i / N, j / M);
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); g.computeVertexNormals();
  g.rotateY(Math.PI / 2); // Achse = X (Wheel-Spin um X)
  return g;
}
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// -------------------------------------------------------------- Hauptfunktion
export function createBikeModel(own, opts = {}) {
  const model = BIKES[own.model]; const look = { ...own.look, brand: model.brandName }; const cls = CLASSES[model.cls]; const sc = cls.scale; const kind = cls.kind;
  const cc = cls.cc || 300; const lodLow = !!opts.low;
  const root = new THREE.Group(); root.name = 'bike';
  const body = new THREE.Group(); root.add(body); // skalierte Karosserie
  body.scale.setScalar(sc);
  const dirt = { plastic: { value: own.dirt?.plastic || 0 }, frame: { value: own.dirt?.frame || 0 }, engine: { value: own.dirt?.engine || 0 }, wheelF: { value: own.dirt?.wheelF || 0 }, wheelR: { value: own.dirt?.wheelR || 0 }, chain: { value: own.dirt?.chain || 0 } };
  const livMap = liveryTexture(look, opts.livery); const metalTex = surfaceTex('metal');
  const mPlastic = dirtify(new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: livMap, roughness: 0.4, metalness: 0.0, clearcoat: 0.9, clearcoatRoughness: 0.1, normalMap: grainNormal(), normalScale: new THREE.Vector2(0.12, 0.12), envMapIntensity: 1.3 }), dirt.plastic);
  const mFrame = dirtify(new THREE.MeshPhysicalMaterial({ color: kind === 'ev' ? 0x2a2e33 : 0x2d3036, roughness: 0.42, metalness: 0.85, clearcoat: 0.35, clearcoatRoughness: 0.3, envMapIntensity: 1.2 }), dirt.frame);
  const mAlu = dirtify(new THREE.MeshPhysicalMaterial({ color: 0xc9ccd1, roughness: 0.34, metalness: 1.0, map: metalTex, anisotropy: 0.65, envMapIntensity: 1.5 }), dirt.engine);
  const mBlack = dirtify(new THREE.MeshStandardMaterial({ color: 0x141517, roughness: 0.65, metalness: 0.3 }), dirt.frame);
  const mSeat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(look.seat), map: seatMap(), roughness: 0.92, metalness: 0, sheen: 0.4, sheenRoughness: 0.7, normalMap: grainNormal(), normalScale: new THREE.Vector2(0.5, 0.5) });
  const mAnod = dirtify(new THREE.MeshStandardMaterial({ color: new THREE.Color(look.rim), roughness: 0.3, metalness: 0.9 }), dirt.wheelF);
  const mForkLow = dirtify(new THREE.MeshStandardMaterial({ color: kind === 'ev' ? 0x1a1a1a : 0xd7a21a, roughness: 0.3, metalness: 0.95 }), dirt.frame);
  const mRimF = dirtify(new THREE.MeshPhysicalMaterial({ color: new THREE.Color(look.rim), roughness: 0.28, metalness: 1.0, clearcoat: 0.5, envMapIntensity: 1.6 }), dirt.wheelF);
  const mRimR = dirtify(new THREE.MeshPhysicalMaterial({ color: new THREE.Color(look.rim), roughness: 0.28, metalness: 1.0, clearcoat: 0.5, envMapIntensity: 1.6 }), dirt.wheelR);
  const mTireF = dirtify(new THREE.MeshPhysicalMaterial({ color: 0x1a1a1a, roughness: 0.88, metalness: 0, sheen: 0.5, sheenRoughness: 0.5, sheenColor: new THREE.Color(0x5a5a5a), normalMap: rubberNormal(), normalScale: new THREE.Vector2(0.6, 0.6) }), dirt.wheelF);
  const mTireR = dirtify(new THREE.MeshPhysicalMaterial({ color: 0x1a1a1a, roughness: 0.88, metalness: 0, sheen: 0.5, sheenRoughness: 0.5, sheenColor: new THREE.Color(0x5a5a5a), normalMap: rubberNormal(), normalScale: new THREE.Vector2(0.6, 0.6) }), dirt.wheelR);
  const mChain = dirtify(new THREE.MeshStandardMaterial({ color: 0x8a7a50, roughness: 0.5, metalness: 0.9 }), dirt.chain);
  const mSpring = new THREE.MeshStandardMaterial({ color: look.c3 && look.c3 !== '#ffffff' ? new THREE.Color(look.c3) : 0xffb300, roughness: 0.4, metalness: 0.7 });
  const mDisc = new THREE.MeshStandardMaterial({ color: 0xb8bcc2, roughness: 0.4, metalness: 1 });
  const mLight = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2d0, emissiveIntensity: 0.0, roughness: 0.2 });
  const mRedLight = new THREE.MeshStandardMaterial({ color: 0x550000, emissive: 0xff1010, emissiveIntensity: 0.0, roughness: 0.3 });
  const mats = { mPlastic, mFrame, mAlu, mBlack, mSeat, mAnod, mForkLow, mRimF, mRimR, mTireF, mTireR, mChain, mSpring, mDisc, mLight, mRedLight };
  const add = (parent, geo, mat, cast = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast && !lodLow; m.receiveShadow = true; parent.add(m); return m; };
  const BS = BODY_STYLES[look.body % BODY_STYLES.length];

  // ---- Geometrie-Konstanten (wie Physik)
  const Rf = 0.34, Rr = 0.325; const rake = 0.47; const af = new V3(0, -Math.cos(rake), Math.sin(rake)); const ar = new V3(0, -0.99, -0.14).normalize();
  const Lnom_f = 0.62, Lnom_r = 0.60; const axF = new V3(0, -(0.72 - Rf), 0.72), axR = new V3(0, -(0.72 - Rr), -0.76); const Mf = axF.clone().addScaledVector(af, -Lnom_f), Mr = axR.clone().addScaledVector(ar, -Lnom_r);
  const pivot = new V3(0, -0.30, -0.18);

  // ---- Rahmen/Verkleidung (statisch, gemergt)
  const frame = [], alu = [], black = [], plastic = [], seat = [], chain = [];
  const head = v(0, 0.26, 0.40);
  const spar = (x) => { const a = v(x * 0.9, 0.22, 0.40), b = v(x * 1.2, 0.10, 0.0), c = v(x * 1.35, -0.02, -0.34), d = v(x * 1.3, -0.30, -0.18); frame.push(tubeGeo(a, b, 0.022, 8), tubeGeo(b, c, 0.022, 8), tubeGeo(b, d, 0.02, 8), tubeGeo(v(x * 1.3, 0.12, -0.34), v(x * 1.55, 0.25, -0.78), 0.016, 6)); };
  spar(0.055); spar(-0.055);
  frame.push(tubeGeo(v(0, 0.25, 0.40), v(0, -0.08, 0.36), 0.026, 8), tubeGeo(v(0, -0.08, 0.36), v(0, -0.30, 0.1), 0.022, 8), tubeGeo(v(0, -0.30, 0.1), v(0, -0.30, -0.2), 0.022, 8));
  // Motor
  const engGroup = [];
  const crank = place(new RoundedBoxGeometry(0.2, 0.2, 0.3, 3, 0.03), { p: v(0, -0.17, 0.0) }); alu.push(crank);
  const cylR = 0.05 + (cc / 450) * 0.028; const cyl = place(new THREE.CylinderGeometry(cylR, cylR * 1.1, 0.2, 14), { p: v(0, 0.04, 0.12), rx: 0.22 }); alu.push(cyl);
  alu.push(place(new RoundedBoxGeometry(cylR * 2.2, 0.1, cylR * 2.4, 2, 0.02), { p: v(0, 0.17, 0.15), rx: 0.22 }));
  if (kind !== 'ev') {
    black.push(place(new THREE.CylinderGeometry(0.095, 0.095, 0.04, 20), { p: v(0.115, -0.17, -0.06), rz: Math.PI / 2 })); // Kupplungsdeckel
    alu.push(place(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 16), { p: v(-0.115, -0.15, 0.04), rz: Math.PI / 2 })); // Zündungsdeckel
    // Auspuff
    const path = new THREE.CatmullRomCurve3(kind === '2t' ? [v(0.0, 0.1, 0.24), v(-0.06, 0.12, 0.34), v(-0.15, 0.0, 0.26), v(-0.15, -0.08, 0.05), v(-0.13, 0.05, -0.2), v(-0.13, 0.17, -0.55), v(-0.12, 0.2, -0.86)] : [v(0.0, 0.08, 0.26), v(0.06, 0.0, 0.32), v(0.16, -0.05, 0.2), v(0.17, 0.0, -0.1), v(0.15, 0.18, -0.4), v(0.14, 0.23, -0.82)]);
    const pipe = new THREE.TubeGeometry(path, 28, kind === '2t' ? 0.03 : 0.022, 8); (kind === '2t' ? alu : alu).push(pipe);
    const endPt = path.getPoint(1), dirEnd = path.getTangent(0.98);
    if (kind === '2t') { const ch = new THREE.LatheGeometry([[0.03, 0], [0.07, 0.1], [0.09, 0.22], [0.05, 0.36], [0.03, 0.46]].map((p) => new THREE.Vector2(p[0], p[1])), 14); ch.rotateX(Math.PI / 2); ch.translate(-0.15, -0.0, -0.08); alu.push(ch); }
    const mu = new THREE.CapsuleGeometry(0.045, 0.3, 4, 12); mu.rotateX(Math.PI / 2); mu.translate(endPt.x * (kind === '2t' ? 1 : 1), endPt.y + 0.02, endPt.z + 0.1); black.push(mu);
  } else {
    const bat = place(new RoundedBoxGeometry(0.24, 0.3, 0.36, 3, 0.03), { p: v(0, -0.04, 0.12) }); black.push(bat);
    alu.push(place(new RoundedBoxGeometry(0.16, 0.12, 0.2, 2, 0.02), { p: v(0.0, -0.28, -0.04) }));
    alu.push(place(new THREE.CylinderGeometry(0.07, 0.07, 0.26, 18), { p: v(0.0, -0.3, -0.1), rz: Math.PI / 2 }));
  }
  // Kettenrad + Kette (Seite links = +X)
  const spF = place(new THREE.CylinderGeometry(0.04, 0.04, 0.012, 14), { p: v(0.1, -0.3, -0.26), rz: Math.PI / 2 }); alu.push(spF);
  chain.push(tubeGeo(v(0.11, -0.26, -0.26), v(0.11, -0.34 + 0.1, -0.76 + 0.02), 0.006, 4), tubeGeo(v(0.11, -0.34, -0.26), v(0.11, -0.43 - 0.05, -0.76), 0.006, 4));
  // Verkleidung: Kühlerschürzen links/rechts (Seitenprofil)
  const side = [[BS.shroudF, 0.07], [BS.shroudF + 0.02, 0.2], [0.45, 0.3], [0.2, BS.tank], [-0.05, BS.seatY + 0.07], [-0.2, BS.seatY + 0.02], [-0.08, 0.0], [0.15, -0.02], [0.4, -0.02], [0.55, 0.0]];
  const shL = extrudeSide(side, 0.07); const shR = shL.clone(); shL.translate(0.12, 0, 0); shR.translate(-0.12, 0, 0); plastic.push(shL, shR);
  // Tank
  const tank = new THREE.SphereGeometry(0.15, 18, 12); tank.scale(0.85, 0.62, 1.85); tank.translate(0, BS.tank - 0.03, 0.2); plastic.push(tank);
  // Heckverkleidung / Seitenteile
  const rear = [[0.0, 0.1], [-0.18, BS.seatY + 0.0], [-0.55, BS.seatY + 0.02], [-0.82, 0.24 + BS.fender * 0.2], [-0.92, 0.32 + BS.fender * 0.25], [-0.86, 0.22], [-0.5, 0.06], [-0.2, 0.02]];
  const rrL = extrudeSide(rear, 0.05, 0.01); const rrR = rrL.clone(); rrL.translate(0.095, 0, 0); rrR.translate(-0.095, 0, 0); plastic.push(rrL, rrR);
  const fenderR = place(new RoundedBoxGeometry(0.16, 0.012, 0.42, 2, 0.006), { p: v(0, 0.33 + BS.fender * 0.1, -0.88), rx: 0.28 }); plastic.push(fenderR);
  // Sitzbank
  const seatG = place(new RoundedBoxGeometry(0.2, 0.07, BS.seatL, 4, 0.032), { p: v(0, BS.seatY + 0.012, -0.28), rx: -0.03 }); seat.push(seatG);
  // Pedale, Fußrasten, Bremspedal
  black.push(place(new THREE.BoxGeometry(0.3, 0.014, 0.05), { p: v(0, -0.32, -0.06) }));
  alu.push(tubeGeo(v(-0.17, -0.32, -0.06), v(-0.2, -0.17, -0.04), 0.01), tubeGeo(v(0.17, -0.32, -0.06), v(0.2, -0.17, -0.04), 0.01));
  black.push(place(new THREE.BoxGeometry(0.01, 0.01, 0.3), { p: v(-0.2, -0.27, -0.2) }));
  const bodyMesh = (list, mat, cast = true, uv = false) => { const g = merge(list); if (uv) planarUV(g); return add(body, g, mat, cast); };
  const frameMesh = bodyMesh(frame, mFrame); bodyMesh(alu, mAlu); bodyMesh(black, mBlack); const plasticMesh = bodyMesh(plastic, mPlastic, true, true); bodyMesh(seat, mSeat); bodyMesh(chain, mChain, false);
  // Rücklicht
  add(body, place(new THREE.BoxGeometry(0.1, 0.04, 0.02), { p: v(0, 0.28 + BS.fender * 0.08, -1.08), rx: 0.3 }), mRedLight, false);
  // Startnummer hinten (Plate)
  const numTex = numberTexture(look, '#f6f3e8'); const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.18), new THREE.MeshStandardMaterial({ map: numTex, roughness: 0.6 })); plate.position.set(0.0, 0.3, -0.95); plate.rotation.set(0, Math.PI, 0); plate.rotation.x = 0.1; body.add(plate);
  const plate2 = plate.clone(); plate2.position.set(0.158, 0.27, -0.88); plate2.rotation.set(0, Math.PI / 2, 0.1); plate2.scale.set(0.9, 0.9, 1); body.add(plate2); const plate3 = plate.clone(); plate3.position.set(-0.158, 0.27, -0.88); plate3.rotation.set(0, -Math.PI / 2, 0.1); plate3.scale.set(0.9, 0.9, 1); body.add(plate3);

  // ---- Gabel/Lenkung (headFrame richtet Y entlang der Gabelachse aus)
  const headFrame = new THREE.Group(); headFrame.position.copy(Mf); headFrame.quaternion.setFromUnitVectors(Y, af.clone().negate()); body.add(headFrame);
  const steer = new THREE.Group(); headFrame.add(steer);
  const topClamp = [], stan = [], lowers = [], bar = [], grips = [];
  topClamp.push(place(new RoundedBoxGeometry(0.17, 0.035, 0.07, 2, 0.01), { p: v(0, 0.02, 0) }), place(new RoundedBoxGeometry(0.17, 0.03, 0.065, 2, 0.01), { p: v(0, -0.1, 0) }));
  for (const x of [-0.06, 0.06]) { stan.push(tubeGeo(v(x, 0.02, 0.0), v(x, -0.42, 0.0), 0.0165, 12)); }
  black.length = 0; const barPath = new THREE.CatmullRomCurve3([v(-0.4, 0.16, -0.015), v(-0.36, 0.14, 0.01), v(-0.2, 0.118, 0.02), v(0, 0.11, 0.02), v(0.2, 0.118, 0.02), v(0.36, 0.14, 0.01), v(0.4, 0.16, -0.015)]);
  bar.push(new THREE.TubeGeometry(barPath, 20, 0.011, 8)); bar.push(tubeGeo(v(-0.1, 0.115, 0.02), v(0.1, 0.115, 0.02), 0.009, 6)); bar.push(place(new RoundedBoxGeometry(0.09, 0.02, 0.05, 2, 0.008), { p: v(0, 0.098, 0.02) }));
  const gripL = tubeGeo(v(0.28, 0.133, 0.012), v(0.43, 0.165, -0.015), 0.016, 8), gripR = tubeGeo(v(-0.28, 0.133, 0.012), v(-0.43, 0.165, -0.015), 0.016, 8); grips.push(gripL, gripR);
  bar.push(tubeGeo(v(0.22, 0.126, 0.04), v(0.3, 0.14, 0.15), 0.006, 4), tubeGeo(v(-0.22, 0.126, 0.04), v(-0.3, 0.14, 0.15), 0.006, 4)); // Hebel
  add(steer, merge(topClamp), mAlu); add(steer, merge(stan), mAlu); add(steer, merge(bar), mFrame); add(steer, merge(grips), mBlack);
  // Frontplate + Scheinwerfer
  const fplate = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.2), new THREE.MeshStandardMaterial({ map: numTex, roughness: 0.6, side: THREE.DoubleSide })); fplate.position.set(0, 0.0, 0.07); fplate.rotation.x = -0.12 - 0.0; fplate.position.y = 0.14; steer.add(fplate);
  const hl = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), mLight); hl.position.set(0, 0.06, 0.1); hl.scale.set(1.2, 0.8, 0.6); steer.add(hl);
  // untere Gabel (folgt Rad)
  const lowerG = new THREE.Group(); steer.add(lowerG);
  for (const x of [-0.06, 0.06]) { lowers.push(tubeGeo(v(x, 0.34, 0), v(x, 0.0, 0), 0.0235, 12)); }
  add(lowerG, merge(lowers), mForkLow); const ax1 = place(new THREE.CylinderGeometry(0.014, 0.014, 0.16, 8), { rz: Math.PI / 2 }); add(lowerG, ax1, mAlu);
  // Bremsscheibe + Sattel vorn
  const wheelFGrp = new THREE.Group(); lowerG.add(wheelFGrp);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.004, 28), mDisc); disc.rotation.z = Math.PI / 2; disc.position.x = 0.04; wheelFGrp.add(disc);
  const caliperF = new THREE.Mesh(new RoundedBoxGeometry(0.03, 0.05, 0.08, 2, 0.01), mBlack); caliperF.position.set(0.06, 0.0, 0.11); lowerG.add(caliperF);
  // Kotflügel vorn (folgt dem Rad)
  const fend = new THREE.CylinderGeometry(Rf + 0.04, Rf + 0.04, 0.12, 20, 1, true, Math.PI / 2 - 0.9, 1.5); fend.rotateZ(Math.PI / 2); const fendM = new THREE.Mesh(fend, null); fendM.castShadow = true; lowerG.add(fendM);
  fendM.material = dirtify(new THREE.MeshPhysicalMaterial({ color: new THREE.Color(look.c1), roughness: 0.4, clearcoat: 0.7, side: THREE.DoubleSide }), dirt.plastic);
  // Räder
  function makeWheel(R, w, rt, mRim, mTire, front) {
    const g = new THREE.Group();
    const tire = add(g, tireGeometry(R, w, rt, 0.014 * (kind === 'ev' ? 0.8 : 1)), mTire);
    const rimR = R - rt * 1.55; const rimG = new THREE.LatheGeometry([[rimR, -0.032], [rimR + 0.012, -0.034], [rimR + 0.014, 0.0], [rimR + 0.012, 0.034], [rimR, 0.032], [rimR - 0.018, 0.026], [rimR - 0.02, -0.026]].map((p) => new THREE.Vector2(p[0], p[1])), 40); rimG.rotateZ(Math.PI / 2);
    add(g, rimG, mRim, false);
    const hub = new THREE.CylinderGeometry(0.035, 0.035, 0.1, 14); hub.rotateZ(Math.PI / 2); add(g, hub, mAlu, false);
    const sp = []; const n = lodLow ? 12 : 32; for (let i = 0; i < n; i++) { const a = (i / n) * TAU, side = i % 2 ? 1 : -1; sp.push(tubeGeo(v(side * 0.03, Math.cos(a) * 0.03, Math.sin(a) * 0.03), v(side * 0.01, Math.cos(a + 0.12 * side) * (rimR - 0.01), Math.sin(a + 0.12 * side) * (rimR - 0.01)), 0.0016, 3)); }
    add(g, merge(sp), mAlu, false); return g;
  }
  const wF = makeWheel(Rf, 0.09, 0.048, mRimF, mTireF, true); wheelFGrp.add(wF);
  // ---- Schwinge & Hinterrad
  const swing = new THREE.Group(); swing.position.copy(pivot); body.add(swing);
  const swArm = []; const armLen = Math.hypot(axR.z - pivot.z, axR.y - pivot.y);
  for (const x of [-0.075, 0.075]) swArm.push(tubeGeo(v(x, 0, 0), v(x, axR.y - pivot.y, axR.z - pivot.z), 0.022, 8, 0.016));
  swArm.push(tubeGeo(v(-0.075, -0.02, -0.26), v(0.075, -0.02, -0.26), 0.016, 6));
  const swMesh = add(swing, merge(swArm), mAlu);
  const wheelRGrp = new THREE.Group(); wheelRGrp.position.set(0, axR.y - pivot.y, axR.z - pivot.z); swing.add(wheelRGrp);
  const wR = makeWheel(Rr, 0.12, 0.058, mRimR, mTireR, false); wheelRGrp.add(wR);
  const discR = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.004, 24), mDisc); discR.rotation.z = Math.PI / 2; discR.position.x = -0.045; wheelRGrp.add(discR);
  const sprR = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.01, 30), mAlu); sprR.rotation.z = Math.PI / 2; sprR.position.x = 0.1; wheelRGrp.add(sprR);
  // Rückseite: hinterer Kotflügel ist Teil von plastic
  // ---- Federbein (Dämpfer + Feder)
  const shock = new THREE.Group(); body.add(shock); const shockTop = v(0, 0.26, -0.34); shock.position.copy(shockTop);
  const sp1 = new THREE.CylinderGeometry(0.02, 0.02, 0.3, 10); sp1.translate(0, -0.15, 0); add(shock, sp1, mAlu, false);
  const helix = []; { const pts = []; const turns = 9; for (let i = 0; i <= 90; i++) { const t = i / 90; const a = t * turns * TAU; pts.push(v(Math.cos(a) * 0.04, -0.03 - t * 0.28, Math.sin(a) * 0.04)); } helix.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, 0.0065, 5)); }
  const springMesh = add(shock, merge(helix), mSpring, false);
  // ---- Dummys für Fahrer-Anker
  const gripLObj = new THREE.Object3D(), gripRObj = new THREE.Object3D(); gripLObj.position.set(0.36, 0.155, 0.0); gripRObj.position.set(-0.36, 0.155, 0.0); steer.add(gripLObj, gripRObj);
  // Licht (Spot) für Nachtfahrten
  const spot = new THREE.SpotLight(0xfff2d8, 0, 60, 0.45, 0.5, 1.4); spot.position.set(0, 0.0, 0.1); spot.target.position.set(0, -0.2, 6); steer.add(spot); steer.add(spot.target); spot.castShadow = false;

  const tmpV = new V3(), tmpQ = new THREE.Quaternion();
  const api = {
    root, body, dirt, mats, own, model, scale: sc, gripL: gripLObj, gripR: gripRObj, spot, hl, plasticMesh, livMap,
    // Pose aus Physik
    sync(bike, dt) {
      root.position.copy(bike.nominal(tmpV)); root.quaternion.copy(bike.q);
      const f = bike.front, r = bike.rear;
      steer.rotation.y = bike.delta * 1.0; lowerG.position.y = -(f.L / sc); // L ist bereits skaliert → zurück ins Basismaß
      wF.rotation.x += f.omega * dt; wR.rotation.x += r.omega * dt;
      // Schwinge: Winkel zum Radmittelpunkt
      const wp = tmpV.copy(Mr).addScaledVector(ar, r.L / sc); const dy = wp.y - pivot.y, dz = wp.z - pivot.z; const ang0 = Math.atan2(axR.y - pivot.y, axR.z - pivot.z); swing.rotation.x = -(Math.atan2(dy, dz) - ang0) * 1;
      const len = Math.hypot(dy, dz); wheelRGrp.position.set(0, 0, 0); wheelRGrp.position.set(0, axR.y - pivot.y, axR.z - pivot.z);
      // Federbein: Unterkante folgt der Schwinge
      const lower = new V3(0, -0.12, -0.42).sub(pivot).applyAxisAngle(new V3(1, 0, 0), swing.rotation.x).add(pivot); const d = lower.clone().sub(shockTop); const dl = d.length(); shock.quaternion.setFromUnitVectors(new V3(0, -1, 0), d.normalize()); springMesh.scale.y = clamp(dl / 0.4, 0.55, 1.2);
    },
    setDirt(z, v) { if (dirt[z]) dirt[z].value = v; },
    setAllDirt(d) { for (const k of Object.keys(d)) if (dirt[k]) dirt[k].value = d[k]; },
    setLights(on) { mLight.emissiveIntensity = on ? 4 : 0; mRedLight.emissiveIntensity = on ? 2.5 : 0.3; spot.intensity = on ? 38 : 0; },
    setBrake(on) { mRedLight.emissiveIntensity = on ? 4 : mRedLight.emissiveIntensity; },
    setLivery(l) { Object.assign(look, l); const nt = liveryTexture(look, opts.livery); mPlastic.map = nt; mPlastic.needsUpdate = true; fendM.material.color.set(look.c1); mRimF.color.set(look.rim); mRimR.color.set(look.rim); const nn = numberTexture(look, '#f6f3e8'); plate.material.map = nn; plate2.material.map = nn; plate3.material.map = nn; fplate.material.map = nn; },
    dispose() { root.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); for (const m of Object.values(mats)) { m.map?.dispose?.(); m.dispose(); } },
  };
  return api;
}
