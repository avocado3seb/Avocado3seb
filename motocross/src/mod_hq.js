// Hauptquartier-Ausbau: sichtbare Gebäude je Garage-Stufe (Werkstatt, Showroom, Prüfstand, Fabrik, ULTRA-Turm)
import * as THREE from 'three';
import { G } from './state.js';
import { W, groundHeight } from './world.js';
import { COLL } from './colliders.js';
import { labelTex } from './props.js';
import { garageLevel } from './garagedata.js';

export function install() {
  let grp = null; let colls = []; let beacon = null; let t = 0;
  const HQ = G.modules.hq = {
    rebuild() {
      if (grp) { G.scene.remove(grp); grp.traverse((o) => o.geometry?.dispose()); grp = null; } for (const c of colls) COLL.removeItem(c); colls = []; beacon = null;
      if (!W.hq) return; const lvl = garageLevel(G.save); if (lvl < 1) return; grp = new THREE.Group(); G.scene.add(grp); const hx = W.hq.x, hz = W.hq.z;
      const mat = (c, r = 0.8, m = 0.1, e) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, emissive: e || 0x000000 });
      const box = (x, z, w, d, h, c, rot = 0, extra) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), extra || mat(c)); const y = groundHeight(hx + x, hz + z); m.position.set(hx + x, y + h / 2, hz + z); m.rotation.y = rot; m.castShadow = m.receiveShadow = true; grp.add(m);
        const r = Math.min(w, d) / 2; const n = Math.max(1, Math.ceil(Math.max(w, d) / (r * 1.6))); const L = Math.max(w, d) - r * 2; for (let i = 0; i < n; i++) { const u = n === 1 ? 0 : (i / (n - 1) - 0.5) * L; const cx = hx + x + (w > d ? u : 0), cz = hz + z + (w > d ? 0 : u); const c2 = { x: cx, z: cz, r, t: 2 }; COLL.addRect(cx - r, cz - r, cx + r, cz + r, c2); colls.push(c2); } return m; };
      const sign = (x, y, z, text, w = 10, bg = '#111', fg = '#ff6a00') => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 5), new THREE.MeshStandardMaterial({ map: labelTex(text, bg, fg, 1024, 200), emissive: 0x222222, roughness: 0.6 })); m.position.set(hx + x, y, hz + z); grp.add(m); return m; };
      const gy = (x, z) => groundHeight(hx + x, hz + z);
      // Stufe 1: Werkstatt-Anbau
      box(-30, -64, 22, 14, 7, 0xd8d4cc); box(-30, -64, 22.4, 14.4, 0.8, 0xb02b2b).position.y += 3.6; sign(-30, gy(-30, -64) + 5.2, -56.6, 'WERKSTATT', 11);
      if (lvl >= 2) { const glass = new THREE.MeshPhysicalMaterial({ color: 0x88aacc, roughness: 0.05, metalness: 0.1, transmission: 0.0, transparent: true, opacity: 0.45, clearcoat: 1 }); box(30, -66, 26, 16, 8, 0x99b0c8, 0, glass); box(30, -66, 26.4, 16.4, 0.7, 0x222831).position.y += 8.2; sign(30, gy(30, -66) + 9.6, -57.6, 'SHOWROOM', 12, '#0b1118', '#fff');
        for (let i = 0; i < 6; i++) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 9, 6), mat(0xcccccc, 0.4, 0.8)); p.position.set(hx - 15 + i * 6, gy(-15 + i * 6, -86) + 4.5, hz - 86); grp.add(p); const f = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.4), new THREE.MeshStandardMaterial({ color: ['#ff6a00', '#111', '#fff'][i % 3], side: THREE.DoubleSide })); f.position.set(p.position.x + 1.25, p.position.y + 3.2, p.position.z); grp.add(f); } }
      if (lvl >= 3) { box(0, -84, 32, 18, 10, 0xc4cad2); box(-8, -84, 3, 3, 16, 0x777c85).position.y -= 0; for (const x of [-60, 60]) for (const z of [-60, 60]) { const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 22, 8), mat(0x666b73, 0.5, 0.8)); mast.position.set(hx + x, gy(x, z) + 11, hz + z); mast.castShadow = true; grp.add(mast); const lamp = new THREE.Mesh(new THREE.BoxGeometry(3, 0.6, 1.2), mat(0xffffff, 0.3, 0, 0xfff0c8)); lamp.position.set(hx + x, gy(x, z) + 22.3, hz + z); grp.add(lamp); } sign(0, gy(0, -84) + 8.5, -74.6, 'PRÜFSTAND', 14, '#101418', '#4af'); }
      if (lvl >= 4) { box(-66, -92, 40, 24, 13, 0xb9bec6); for (const x of [-78, -70]) { const ch = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.8, 30, 12), mat(0x8a5a48, 0.9)); ch.position.set(hx + x, gy(x, -98) + 15, hz - 98); ch.castShadow = true; grp.add(ch); } sign(-66, gy(-66, -92) + 11, -79.6, 'FACTORY', 16, '#1a1d22', '#ff6a00');
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(15, 15, 0.4, 32), new THREE.MeshStandardMaterial({ map: labelTex('H', '#33383f', '#ffd400', 256, 256, 900), roughness: 0.9 })); pad.position.set(hx + 76, gy(76, -92) + 0.25, hz - 92); pad.receiveShadow = true; grp.add(pad); }
      if (lvl >= 5) { const tw = new THREE.Mesh(new THREE.CylinderGeometry(4, 6, 62, 16), mat(0x20252d, 0.35, 0.85)); const y0 = gy(0, -118); tw.position.set(hx, y0 + 31, hz - 118); tw.castShadow = true; grp.add(tw); const c2 = { x: hx, z: hz - 118, r: 6, t: 2 }; COLL.addRect(hx - 6, hz - 124, hx + 6, hz - 112, c2); colls.push(c2);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(7.5, 0.7, 10, 40), mat(0xff6a00, 0.3, 0.2, 0xff5a00)); ring.rotation.x = Math.PI / 2; ring.position.set(hx, y0 + 52, hz - 118); grp.add(ring); sign(0, y0 + 58, -118 + 6.5, 'ULTRA', 12, '#111', '#ff6a00').rotation.y = 0;
        beacon = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 6, 600, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); beacon.position.set(hx, y0 + 330, hz - 118); grp.add(beacon); }
    },
    update(dt) { t += dt; if (beacon) beacon.material.opacity = 0.14 + 0.05 * Math.sin(t * 1.6); },
  };
  G.hooks.frame.push((dt) => HQ.update(dt));
  G.modules.hqReady = true;
  // nach dem Laden bauen (HQ-Position ist durch initWorld gesetzt)
  const tryBuild = () => { if (G.save && W.ready) HQ.rebuild(); else setTimeout(tryBuild, 300); }; tryBuild();
}
