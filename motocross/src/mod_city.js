// Städte: Gebäude mit Fensterfassaden (nachts beleuchtet), Glas-Hochhäuser mit Spiegelungen, Satteldächer, Gehwege,
// Laternen, Alleebäume, Ladenschilder, Brunnenplatz. Wird in der Nähe des Spielers aufgebaut und wieder entladen.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G } from './state.js';
import { W, groundHeight } from './world.js';
import { COLL } from './colliders.js';
import { canvasTex, surfaceTex, softSprite } from './textures.js';
import { labelTex } from './props.js';
import { vegGeo, vegMaterial, leafMaterial } from './veg.js';
import { RNG, clamp } from './util.js';

const TILE = 6.4; // eine Texturkachel = 2 Fensterachsen × 2 Geschosse
// ---- Fassadentexturen (Farbe + Leuchtkarte für Fenster bei Nacht)
function facade(style, lit) {
  return canvasTex(256, 256, (g, w, h) => {
    const rng = new RNG(style.length * 97 + (lit ? 7 : 1)); const bay = w / 2, fl = h / 2;
    if (lit) { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); }
    else if (style === 'glass') { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#7fa6c4'); gr.addColorStop(0.5, '#3d5f7c'); gr.addColorStop(1, '#8db3cf'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
    else if (style === 'brick') { g.fillStyle = '#9a4a36'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,0.18)'; for (let y = 0; y < h; y += 8) { g.fillRect(0, y, w, 1.5); for (let x = (y / 8) % 2 ? 0 : 8; x < w; x += 16) g.fillRect(x, y, 1.5, 8); } }
    else if (style === 'wood') { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(60,40,20,0.35)'; for (let y = 0; y < h; y += 10) g.fillRect(0, y, w, 2); }
    else { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,0.05)'; for (let i = 0; i < 400; i++) g.fillRect(rng.next() * w, rng.next() * h, 2, 2); }
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const x = i * bay, y = j * fl;
      if (style === 'glass' || style === 'office') {
        const pad = style === 'glass' ? 3 : 10; const on = rng.next() < 0.4;
        if (lit) { g.fillStyle = on ? (rng.next() < 0.5 ? '#ffe7b0' : '#d8ecff') : '#000'; g.fillRect(x + pad, y + pad, bay - pad * 2, fl - pad * 2); }
        else { g.fillStyle = style === 'glass' ? 'rgba(20,40,60,0.35)' : '#2d4256'; g.fillRect(x + pad, y + pad, bay - pad * 2, fl - pad * 2); g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x + pad, y + pad, (bay - pad * 2) * 0.35, fl - pad * 2); g.fillStyle = style === 'glass' ? '#26313b' : '#c9ccd0'; g.fillRect(x, y, bay, 3); g.fillRect(x, y, 3, fl); }
      } else {
        const ww = bay * 0.42, wh = fl * 0.52, wx = x + (bay - ww) / 2, wy = y + fl * 0.22; const on = rng.next() < 0.45;
        if (lit) { g.fillStyle = on ? '#ffd28a' : '#000'; g.fillRect(wx, wy, ww, wh); continue; }
        g.fillStyle = style === 'timber' ? '#5a3a24' : '#dcd6cc'; g.fillRect(wx - 5, wy - 5, ww + 10, wh + 12); // Rahmen/Sims
        g.fillStyle = '#34495a'; g.fillRect(wx, wy, ww, wh); g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(wx + 3, wy + 3, ww * 0.3, wh - 6); g.fillStyle = '#e8e2d8'; g.fillRect(wx + ww / 2 - 1.5, wy, 3, wh); g.fillRect(wx, wy + wh / 2 - 1.5, ww, 3);
        if (style === 'res' && rng.next() < 0.6) { g.fillStyle = ['#2f6b3a', '#7a2f2a', '#2f4b7a'][j % 3]; g.fillRect(wx - 14, wy, 10, wh); g.fillRect(wx + ww + 4, wy, 10, wh); } // Fensterläden
        if (style === 'timber') { g.fillStyle = '#4a2e1c'; g.fillRect(x, y, bay, 6); g.fillRect(x, y, 6, fl); g.save(); g.translate(x, y + fl); g.rotate(-0.78); g.fillRect(0, 0, fl * 0.55, 5); g.restore(); }
      }
    }
    if (!lit && style === 'res') { g.fillStyle = 'rgba(0,0,0,0.08)'; g.fillRect(0, 0, w, 4); }
  });
}
// Box mit Kachel-UVs (Fenster wiederholen sich passend zur Gebäudegröße) + Farbtönung als Vertexfarbe
function bldGeo(b, tint) {
  const g = new THREE.BoxGeometry(b.w, b.h, b.d); const n = g.attributes.normal, uv = g.attributes.uv; const c = new THREE.Color(tint); const col = new Float32Array(n.count * 3);
  for (let i = 0; i < n.count; i++) { const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)); const su = nx > 0.5 ? b.d / TILE : b.w / TILE, sv = b.h / TILE; if (ny > 0.5) uv.setXY(i, 0.02, 0.02); else uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.rotateY(b.rot); g.translate(b.x, b.y + b.h / 2, b.z); return g;
}
function colored(g, hex) { const c = new THREE.Color(hex); const n = g.attributes.position.count; const col = new Float32Array(n * 3); for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g.index ? g.toNonIndexed() : g; }
function strip(g) { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g.index ? g.toNonIndexed() : g; }

export function install() {
  const live = new Map(); let mats = null; let frame = 0;
  const M = () => mats || (mats = (() => {
    const mk = (style, extra = {}) => new THREE.MeshStandardMaterial({ map: facade(style, false), emissiveMap: facade(style, true), emissive: 0xffd9a8, emissiveIntensity: 0, vertexColors: true, roughness: style === 'glass' ? 0.08 : style === 'office' ? 0.35 : 0.85, metalness: style === 'glass' ? 0.6 : style === 'office' ? 0.25 : 0, envMapIntensity: style === 'glass' ? 2.2 : 1, ...extra });
    const pave = surfaceTex('concrete'); pave.repeat.set(6, 6);
    return { res: mk('res'), brick: mk('brick'), timber: mk('timber'), wood: mk('wood'), office: mk('office'), glass: mk('glass'), roof: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), pave: new THREE.MeshStandardMaterial({ map: pave, color: 0xc9c6c0, roughness: 0.92 }), pole: new THREE.MeshStandardMaterial({ color: 0x2b2f35, roughness: 0.5, metalness: 0.7 }), lamp: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffe0a8, emissiveIntensity: 0.2 }), water: new THREE.MeshStandardMaterial({ color: 0x2a5a74, roughness: 0.05, metalness: 0.2, envMapIntensity: 2 }), stone: new THREE.MeshStandardMaterial({ color: 0xbdb6aa, roughness: 0.85 }), red: new THREE.MeshStandardMaterial({ color: 0x550000, emissive: 0xff2010, emissiveIntensity: 1.5 }), pool: new THREE.MeshBasicMaterial({ map: softSprite(0), color: 0xffc880, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }) };
  })());
  function build(city) {
    const grp = new THREE.Group(); grp.name = 'city:' + city.id; const m = M(); const groups = {}; const roofs = []; const colls = []; const H = city.h; const rng = new RNG(city.x * 7 + city.z);
    for (const b0 of city.buildings) {
      const b = { ...b0, y: H - 2.2, h: b0.h + 2.2 }; // Fundament reicht in den Boden
      (groups[b.style] ||= []).push(bldGeo(b, b.style === 'glass' || b.style === 'office' || b.style === 'brick' ? '#ffffff' : b.col));
      const top = H + b0.h;
      if (b.roof === 'gable') { const sh = new THREE.Shape(); const hw = (b.rot ? b.d : b.w) / 2 + 0.5, rh = Math.min(5.5, hw * 0.75); sh.moveTo(-hw, 0); sh.lineTo(0, rh); sh.lineTo(hw, 0); sh.lineTo(-hw, 0); const L = (b.rot ? b.w : b.d) + 0.8; const rg = new THREE.ExtrudeGeometry(sh, { depth: L, bevelEnabled: false }); rg.translate(0, 0, -L / 2); rg.rotateY(b.rot); rg.translate(b.x, top, b.z); roofs.push(colored(strip(rg), b.roofCol)); }
      else if (b.roof === 'false') { const fw = new THREE.BoxGeometry(b.w + 0.4, 2.2, 0.35); fw.rotateY(b.rot); fw.translate(b.x + Math.sin(b.rot) * 0, top + 1.1, b.z + (b.rot ? 0 : b.d / 2)); roofs.push(colored(strip(fw), '#7a5534')); }
      else { const rf = new THREE.BoxGeometry(b.w + 0.5, 0.6, b.d + 0.5); rf.translate(b.x, top + 0.3, b.z); roofs.push(colored(strip(rf), '#4a4e55')); if (b0.h > 25) { for (let k = 0; k < 3; k++) { const ac = new THREE.BoxGeometry(rng.range(2, 4), rng.range(1.2, 2.6), rng.range(2, 4)); ac.translate(b.x + rng.range(-b.w / 3, b.w / 3), top + 1.4, b.z + rng.range(-b.d / 3, b.d / 3)); roofs.push(colored(strip(ac), '#8a8f96')); } const bl = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6), m.red); bl.position.set(b.x, top + 2.8, b.z); grp.add(bl); } }
      // Kollider entlang der Grundfläche
      const r = Math.min(b.w, b.d) / 2; const long = Math.max(b.w, b.d), alongX = (b.w >= b.d) === !b.rot; const nC = Math.max(1, Math.ceil(long / (r * 1.6))); for (let i = 0; i < nC; i++) { const u = nC === 1 ? 0 : (i / (nC - 1) - 0.5) * (long - 2 * r); const cx = b.x + (alongX ? u : 0), cz = b.z + (alongX ? 0 : u); const c = { x: cx, z: cz, r, t: 2 }; COLL.addRect(cx - r, cz - r, cx + r, cz + r, c); colls.push(c); }
    }
    for (const [st, list] of Object.entries(groups)) { const mesh = new THREE.Mesh(mergeGeometries(list.map(strip), false), m[st] || m.res); mesh.castShadow = mesh.receiveShadow = true; grp.add(mesh); }
    if (roofs.length) { const rm = new THREE.Mesh(mergeGeometries(roofs, false), m.roof); rm.castShadow = rm.receiveShadow = true; grp.add(rm); }
    // Gehwege / Pflaster je Block
    const pv = city.blocks.map(([x0, z0, s]) => { const g = new THREE.BoxGeometry(s + 4.6, 0.22, s + 4.6); g.translate(x0 + s / 2, H + 0.1, z0 + s / 2); return strip(g); }); if (pv.length) { const pm = new THREE.Mesh(mergeGeometries(pv, false), m.pave); pm.receiveShadow = true; grp.add(pm); }
    // Laternen (instanziert)
    if (city.lamps.length) { const pole = new THREE.CylinderGeometry(0.08, 0.12, 6, 6); pole.translate(0, 3, 0); const arm = new THREE.BoxGeometry(0.1, 0.1, 1.3); arm.translate(0, 5.9, 0.6); const head = new THREE.BoxGeometry(0.5, 0.18, 0.7); head.translate(0, 5.8, 1.2); const pm = new THREE.InstancedMesh(mergeGeometries([strip(pole), strip(arm)], false), m.pole, city.lamps.length); const hm = new THREE.InstancedMesh(head, m.lamp, city.lamps.length); const mt = new THREE.Matrix4(), q = new THREE.Quaternion(), s1 = new THREE.Vector3(1, 1, 1);
      city.lamps.forEach(([x, z, a], i) => { mt.compose(new THREE.Vector3(x, H + 0.2, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), a), s1); pm.setMatrixAt(i, mt); hm.setMatrixAt(i, mt); }); pm.castShadow = true; grp.add(pm, hm);
      // Lichtkegel der Laternen auf dem Boden (additiv, nur nachts sichtbar)
      const pool = new THREE.InstancedMesh(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), m.pool, city.lamps.length); city.lamps.forEach(([x, z, a], i) => { mt.compose(new THREE.Vector3(x + Math.sin(a) * 1.2, H + 0.26, z + Math.cos(a) * 1.2), q.identity(), s1); pool.setMatrixAt(i, mt); }); pool.renderOrder = 4; grp.add(pool); }
    // Alleebäume
    if (city.trees.length) { const tg = vegGeo('oak', 0); const lm = leafMaterial(tg.userData.leaf || 'broad'); const tm = new THREE.InstancedMesh(tg, [vegMaterial(), lm], city.trees.length); tm.customDepthMaterial = lm.userData.depth; const mt = new THREE.Matrix4(), q = new THREE.Quaternion(); city.trees.forEach(([x, z, s], i) => { mt.compose(new THREE.Vector3(x, H + 0.15, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), i * 1.7), new THREE.Vector3(s * 0.75, s * 0.8, s * 0.75)); tm.setMatrixAt(i, mt); }); tm.castShadow = true; grp.add(tm); }
    // Ladenschilder + Markisen an der Straßenseite
    for (const sg of city.signs) { const b = city.buildings[sg.b]; const fx = b.rot ? b.w / 2 + 0.25 : 0, fz = b.rot ? 0 : b.d / 2 + 0.25; const sign = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(4.5, (b.rot ? b.d : b.w) * 0.6), 0.9), new THREE.MeshStandardMaterial({ map: labelTex(sg.text, ['#1d3557', '#8d0801', '#2a9d8f', '#3a0ca3', '#bc6c25'][sg.b % 5], '#fff', 512, 112), emissive: 0xffffff, emissiveIntensity: 0.15 })); sign.position.set(b.x + fx, H + 3.4, b.z + fz); sign.rotation.y = b.rot ? Math.PI / 2 : 0; grp.add(sign);
      const aw = new THREE.Mesh(new THREE.BoxGeometry(Math.min(5, (b.rot ? b.d : b.w) * 0.7), 0.12, 1.4), new THREE.MeshStandardMaterial({ color: ['#c0392b', '#27ae60', '#2980b9', '#f39c12'][sg.b % 4], roughness: 0.8 })); aw.position.set(b.x + fx * 1.0 + (b.rot ? 0.7 : 0), H + 2.7, b.z + fz + (b.rot ? 0 : 0.7)); aw.rotation.y = b.rot ? Math.PI / 2 : 0; aw.rotation.x = b.rot ? 0 : 0.25; aw.rotation.z = b.rot ? -0.25 : 0; grp.add(aw); }
    // Platz mit Brunnen und Denkmal
    if (city.plaza) { const [px, pz, s] = city.plaza; const base = new THREE.Mesh(new THREE.CylinderGeometry(5, 5.4, 0.7, 32), m.stone); base.position.set(px, H + 0.35, pz); const water = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.5, 0.1, 32), m.water); water.position.set(px, H + 0.62, pz); const col = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.8, 4, 12), m.stone); col.position.set(px, H + 2.6, pz); const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 0.6, 0.6, 20), m.stone); bowl.position.set(px, H + 4.4, pz); grp.add(base, water, col, bowl); const c = { x: px, z: pz, r: 5.2, t: 2 }; COLL.addRect(px - 5.2, pz - 5.2, px + 5.2, pz + 5.2, c); colls.push(c); }
    G.scene.add(grp); live.set(city.id, { grp, colls });
  }
  function dispose(id) { const L = live.get(id); if (!L) return; G.scene.remove(L.grp); L.grp.traverse((o) => { if (o.geometry && !o.geometry.userData?.keep && !o.isInstancedMesh) o.geometry.dispose(); }); for (const c of L.colls) COLL.removeItem(c); live.delete(id); }
  G.modules.city = { build, dispose, live };
  G.hooks.frame.push(() => {
    if (!W.cities || !G.camera) return; frame++; if (frame % 20 !== 0) return; const cp = G.camera.position;
    for (const c of W.cities) { const d = Math.hypot(cp.x - c.x, cp.z - c.z); if (d < c.R + 1000 && !live.has(c.id)) build(c); else if (d > c.R + 1400 && live.has(c.id)) dispose(c.id); }
    if (mats) { const night = G.env?.nightFactor || 0; const k = clamp((night - 0.25) / 0.5, 0, 1); for (const s of ['res', 'brick', 'timber', 'wood', 'office', 'glass']) mats[s].emissiveIntensity = k * (s === 'glass' || s === 'office' ? 0.55 : 0.45); mats.lamp.emissiveIntensity = 0.2 + k * 3; mats.pool.opacity = k * 0.42; }
  });
}
