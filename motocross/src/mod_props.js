// Strecken-Ausstattung: Startgatter, Ziellinie, Reifenwälle, Banner, Flutlicht, Tribünen, Publikum, Flaggen
import * as THREE from 'three';
import { G } from './state.js';
import { makeStand, makeCrowd, makeFlag, crowdUni, labelTex, M } from './props.js';
import { SPONSORS } from './careerdata.js';
import { groundHeight, sampleHeight } from './world.js';
import { canvasTex, softSprite } from './textures.js';
import { clamp, lerp, RNG } from './util.js';

const V3 = THREE.Vector3;
export function install() {
  const crowds = []; let lamps = [], lights = [], poolMeshes = [], lampMeshes = [], indoorMode = false;
  const API = G.modules.props = {
    buildCircuit(P, o = {}) {
      const g = new THREE.Group(); G.scene.add(g); const T = o.T || new (G.TrackRefCls)(P); const rng = new RNG(P.circuitId * 31 + 7); const h = { group: g, gate: null, P, T };
      const at = (s, lat) => { const q = T.at(s, lat, {}); q.y = sampleHeight(q.x, q.z); return q; };
      const hw0 = P.hw[0];
      // Ziellinie (Schachbrett)
      { const w = hw0 * 2, d = 1.4; const geo = new THREE.PlaneGeometry(w, d, 16, 2); const pos = geo.attributes.position; const q0 = at(0, 0); const fx = Math.sin(q0.ang), fz = Math.cos(q0.ang), lx = Math.cos(q0.ang), lz = -Math.sin(q0.ang);
        for (let i = 0; i < pos.count; i++) { const u = pos.getX(i), v = pos.getY(i); const x = q0.x + lx * u + fx * v, z = q0.z + lz * u + fz * v; pos.setXYZ(i, x, sampleHeight(x, z) + 0.025, z); } geo.computeVertexNormals(); geo.rotateX(0);
        const t = canvasTex(128, 16, (c, W, H) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { c.fillStyle = (i + j) % 2 ? '#fff' : '#111'; c.fillRect((i * W) / 16, (j * H) / 2, W / 16, H / 2); } }); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
        const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 })); m.receiveShadow = true; g.add(m); }
      // Startgatter hinter der Linie
      { const q = at(-3.6, 0); const gate = new THREE.Group(); const m = M.metal(); const w = hw0 * 2 + 2; const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.9, 0.1), new THREE.MeshStandardMaterial({ color: 0xff6a00, roughness: 0.5, metalness: 0.3 })); bar.position.set(0, 0.6, 0); bar.castShadow = true;
        const pivot = new THREE.Group(); pivot.position.set(0, 0.15, 0); pivot.add(bar); bar.position.y = 0.45; gate.add(pivot); for (const x of [-w / 2, w / 2]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.6, 0.2), m); p.position.set(x, 0.8, 0); gate.add(p); }
        gate.position.set(q.x, q.y, q.z); gate.rotation.y = q.ang; g.add(gate); let dropping = 0; h.gate = { drop() { dropping = 0.001; }, update(dt) { if (dropping > 0) { dropping += dt; pivot.rotation.x = -Math.min(Math.PI / 2, dropping * 3.4); } } }; h.gateAnim = h.gate; }
      // Bogen über der Ziellinie
      { const q = at(0, 0); const arch = new THREE.Group(); const w = hw0 * 2 + 5; for (const x of [-w / 2, w / 2]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.45, 7, 0.45), M.metal()); p.position.set(x, 3.5, 0); p.castShadow = true; arch.add(p); }
        const bn = new THREE.Mesh(new THREE.BoxGeometry(w, 1.6, 0.3), new THREE.MeshStandardMaterial({ map: labelTex(`${P.name.toUpperCase()} · START / ZIEL`, '#111', '#ff6a00', 1024, 128), roughness: 0.6, emissive: 0x111111 })); bn.position.set(0, 6.6, 0); bn.castShadow = true; arch.add(bn); arch.position.set(q.x, q.y, q.z); arch.rotation.y = q.ang; g.add(arch); }
      // Reifenwälle & Banner an Kurven/Geraden
      const tireMeshes = []; const tgeo = new THREE.CylinderGeometry(0.42, 0.42, 0.62, 12); const tireMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.9 }); const tireMatR = new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.8 });
      const tp = [], tpr = []; const bannerPos = [];
      for (let s = 20; s < T.len - 20; s += 3.6) {
        const q = T.at(s, 0, {}); const k = q.curv; const hw = q.hw;
        if (Math.abs(k) > 0.014) { const side = k > 0 ? -1 : 1; const p = at(s, side * (hw + 2.6)); const rowR = rng.next() < 0.18; (rowR ? tpr : tp).push([p.x, p.y, p.z, rng.range(0, 6.28)]); if (Math.abs(k) > 0.03) { const p2 = at(s, side * (hw + 3.4)); tp.push([p2.x, p2.y + 0.6, p2.z, rng.range(0, 6.28)]); } }
        else if (s % 18 < 3.6 && s > 60) bannerPos.push([s, rng.next() < 0.5 ? -1 : 1]);
      }
      for (const [list, mt] of [[tp, tireMat], [tpr, tireMatR]]) { if (!list.length) continue; const im = new THREE.InstancedMesh(tgeo, mt, list.length); const m4 = new THREE.Matrix4(); list.forEach((t, i) => { m4.makeTranslation(t[0], t[1] + 0.3, t[2]); m4.multiply(new THREE.Matrix4().makeRotationY(t[3])); im.setMatrixAt(i, m4); }); im.castShadow = true; im.receiveShadow = true; g.add(im); }
      // Sponsorenbanner
      { const spons = (o.sponsors && o.sponsors.length ? o.sponsors : SPONSORS.slice(0, 10)); const mats = spons.slice(0, 6).map((sp) => new THREE.MeshStandardMaterial({ map: labelTex(sp.name.toUpperCase(), sp.bg, sp.fg, 512, 128), roughness: 0.7, emissive: 0x151515 })); const geo = new THREE.PlaneGeometry(4.2, 1.05);
        bannerPos.forEach(([s, side], i) => { const q = T.at(s, 0, {}); const p = at(s, side * (q.hw + 3.2)); const m = new THREE.Mesh(geo, mats[i % mats.length]); m.position.set(p.x, p.y + 0.9, p.z); m.rotation.y = q.ang + (side > 0 ? Math.PI / 2 : -Math.PI / 2) * 1 + Math.PI * (side > 0 ? 1 : 0) * 0; m.rotation.y = Math.atan2(-Math.cos(q.ang) * side, Math.sin(q.ang) * side) ; m.castShadow = false; g.add(m); }); }
      // Marshals mit gelben Flaggen an Sprüngen
      for (const j of P.meta.jumps || []) { if (j.k === 'whoops' || j.k === 'rollers') continue; const q = T.at(j.s0 - 12, 0, {}); const p = at(j.s0 - 12, (q.hw + 4)); const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 3.2, 6), M.metal()); pole.position.set(p.x, p.y + 1.6, p.z); g.add(pole); const f = makeFlag('', '#ffd400', '#ffd400', 1.1, 0.7); f.position.set(p.x + 0.55, p.y + 2.9, p.z); g.add(f); }
      // Tribünen + Publikum
      const stands = P.ultra ? Array.from({ length: 14 }, (_, i) => ({ s: 40 + (i * P.len) / 14, side: i % 2 ? 1 : -1 })) : [{ s: 40, side: 1 }, { s: P.len * 0.4, side: -1 }, { s: P.len * 0.72, side: 1 }];
      for (const st of stands) {
        const q = T.at(st.s, 0, {}); const lat = st.side * (q.hw + 13); const p = at(st.s, lat); const parts = makeStand(26, 8, 5.4); const sg = new THREE.Group(); parts.forEach((m) => sg.add(m)); const yaw = q.ang + (st.side > 0 ? Math.PI / 2 : -Math.PI / 2); sg.position.set(p.x, groundHeight(p.x, p.z) - 0.1, p.z); sg.rotation.y = yaw; g.add(sg);
        const pos = []; const steps = 5, sd = 8 / steps; for (let r = 0; r < steps; r++) for (let c = 0; c < 20; c++) { if (rng.next() < 0.18) continue; const lx = (c - 9.5) * 1.2 + rng.range(-0.2, 0.2), lz = -4 + sd * r + sd / 2 + 0.1; const ly = 5.4 * ((r + 1) / steps); const cs = Math.cos(yaw), sn = Math.sin(yaw); const wx = sg.position.x + lx * cs + lz * sn, wz = sg.position.z - lx * sn + lz * cs; pos.push({ x: wx, y: sg.position.y + ly + 0.1, z: wz, yaw: yaw + Math.PI + rng.range(-0.3, 0.3) }); }
        const cm = makeCrowd(pos, st.s | 0); g.add(cm); crowds.push({ mesh: cm, c: new V3(p.x, p.y, p.z), ex: 0, n: pos.length, tick: 0 });
        // Flaggen auf dem Dach
        for (const x of [-12, -4, 4, 12]) { const f = makeFlag(['ULTRA MX', 'SIM', 'GP', 'LIVE'][((x + 12) / 8) | 0], ['#c0392b', '#2980b9', '#27ae60', '#f39c12'][((x + 12) / 8) | 0], '#fff'); const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3, 6), M.metal()); const cs = Math.cos(yaw), sn = Math.sin(yaw); pole.position.set(sg.position.x + x * cs, sg.position.y + 8.9 + 1.5, sg.position.z - x * sn); g.add(pole); f.position.set(pole.position.x, pole.position.y + 1.1, pole.position.z); f.rotation.y = yaw; g.add(f); }
      }
      // Zuschauergruppen hinter Reifenwällen (Kurven)
      { const pos = []; for (let s = 30; s < T.len - 30; s += 11) { const q = T.at(s, 0, {}); if (Math.abs(q.curv) < 0.018 || rng.next() < 0.45) continue; const side = q.curv > 0 ? -1 : 1; for (let k = 0; k < 4; k++) { const p = at(s + rng.range(-3, 3), side * (q.hw + 5.4 + rng.range(0, 2))); pos.push({ x: p.x, y: p.y, z: p.z, yaw: Math.atan2(-Math.cos(q.ang) * side * -1, 0) + rng.range(0, 6.28) }); } }
        if (pos.length) { const cm = makeCrowd(pos, 99); g.add(cm); crowds.push({ mesh: cm, c: new V3(pos[0].x, pos[0].y, pos[0].z), ex: 0, n: pos.length, tick: 0, spread: true, pts: pos }); } }
      // Flutlicht
      lamps = []; lampMeshes = []; indoorMode = !!P.indoor; G.env.lampBoost = indoorMode ? 5 : 0;
      if (o.night) {
        const lm = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff0c8, emissiveIntensity: 3.2 }); const pole = new THREE.CylinderGeometry(0.15, 0.22, 14, 8); const head = new THREE.BoxGeometry(2.2, 0.5, 0.9);
        for (let s = 10; s < T.len; s += 85) { const q = T.at(s, 0, {}); const side = (Math.floor(s / 85) % 2 ? 1 : -1); const p = at(s, side * (q.hw + 7)); const pm = new THREE.Mesh(pole, M.metal()); pm.position.set(p.x, p.y + 7, p.z); pm.castShadow = true; g.add(pm); const hm = new THREE.Mesh(head, lm); hm.position.set(p.x, p.y + 14, p.z); hm.rotation.y = q.ang; g.add(hm); lampMeshes.push(hm);
          const tgt = at(s, -side * 2); lamps.push({ pos: new V3(p.x, p.y + 14, p.z), tgt: new V3(tgt.x, tgt.y, tgt.z) });
          const pool = new THREE.Mesh(new THREE.PlaneGeometry(46, 46), new THREE.MeshBasicMaterial({ map: softSprite(0), transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, color: 0xffe2b0, polygonOffset: true, polygonOffsetFactor: -3 })); pool.rotation.x = -Math.PI / 2; pool.position.set(tgt.x, tgt.y + 0.12, tgt.z); pool.renderOrder = 4; g.add(pool); poolMeshes.push(pool); }
        for (let i = 0; i < 5; i++) { const sl = new THREE.SpotLight(0xffe8c0, 0, 90, 1.15, 0.7, 1.6); sl.castShadow = false; G.scene.add(sl, sl.target); lights.push(sl); }
        G.env.forceNight = true; G.env.setTime(22.5);
      }
      // Indoor-Arena: Halle mit Wand, Dach, Lichtband und Werbebanden (kein Himmel, kein Wetter)
      if (P.indoor && P.center) {
        const cx = P.center[0], cz = P.center[1], R = P.radius + 4, fy = groundHeight(cx, cz); const wallH = 16, domeH = 24;
        const hallMat = new THREE.MeshStandardMaterial({ color: 0x4a5260, roughness: 0.8, metalness: 0.25, emissive: 0x161b24, side: THREE.DoubleSide });
        const wall = new THREE.Mesh(new THREE.CylinderGeometry(R, R, wallH, 72, 1, true), hallMat); wall.position.set(cx, fy + wallH / 2 - 0.2, cz); g.add(wall);
        const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 72, 22, 0, Math.PI * 2, 0, Math.PI / 2), hallMat); dome.scale.set(R, domeH, R); dome.position.set(cx, fy + wallH - 0.4, cz); g.add(dome);
        const stripMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xdfe8ff, emissiveIntensity: 2.4 }); lampMeshes.push({ material: stripMat, isStrip: true });
        for (const [k, rr] of [[0.3, 0.55], [0.62, 0.32]]) { const yy = fy + wallH + domeH * Math.sqrt(1 - k * k) * 0.98 - 0.2; const t = new THREE.Mesh(new THREE.TorusGeometry(R * k, 0.45, 8, 72), stripMat); t.rotation.x = Math.PI / 2; t.position.set(cx, yy - 0.4, cz); g.add(t); }
        // Werbebanden an der Hallenwand + Stützpfeiler
        const spons = (o.sponsors && o.sponsors.length ? o.sponsors : SPONSORS.slice(0, 10)); const bm = spons.slice(0, 8).map((sp) => new THREE.MeshStandardMaterial({ map: labelTex(sp.name.toUpperCase(), sp.bg, sp.fg, 512, 128), roughness: 0.6, emissive: 0x222222 })); const bg = new THREE.PlaneGeometry(R * 0.2, R * 0.05 + 1.2);
        const nb = 28; for (let i = 0; i < nb; i++) { const a = (i / nb) * Math.PI * 2; const bx = cx + Math.cos(a) * (R - 0.4), bz = cz + Math.sin(a) * (R - 0.4); const m = new THREE.Mesh(bg, bm[i % bm.length]); m.position.set(bx, fy + 3.6, bz); m.rotation.y = -a - Math.PI / 2; g.add(m); }
        const pil = new THREE.CylinderGeometry(0.7, 0.9, wallH + 6, 10); for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2 + 0.08; const m = new THREE.Mesh(pil, M.metal()); m.position.set(cx + Math.cos(a) * (R - 0.8), fy + (wallH + 6) / 2 - 0.2, cz + Math.sin(a) * (R - 0.8)); g.add(m); }
        h.arena = { cx, cz, R, fy };
      }
      h.crowds = crowds; return h;
    },
    update(dt) {
      crowdUni.uTime.value += dt; const s = G.session; const gate = G.session?.propsH?.gate; gate?.update?.(dt);
      if (!lamps.length) return; const cp = G.camera.position; const night = G.env.nightFactor > 0.3; const sorted = lamps.map((l, i) => [l.pos.distanceToSquared(cp), i]).sort((a, b) => a[0] - b[0]);
      for (let i = 0; i < lights.length; i++) { const sl = lights[i]; const e = sorted[i]; if (!e || !night) { sl.intensity = 0; continue; } const l = lamps[e[1]]; sl.position.copy(l.pos); sl.target.position.copy(l.tgt); sl.intensity = indoorMode ? 2300 : 3600; }
      for (const m of poolMeshes) m.material.opacity = night ? (indoorMode ? 0.12 : 0.22) : 0;
      for (const m of lampMeshes) m.material.emissiveIntensity = m.isStrip ? 2.6 : night ? 3.2 : 0.2;
    },
    dispose(h) {
      if (!h) return; G.scene.remove(h.group); h.group.traverse((o) => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); });
      for (const l of lights) { G.scene.remove(l, l.target); l.dispose?.(); } lights = []; lamps = []; poolMeshes = []; lampMeshes = []; crowds.length = 0; G.env.forceNight = false; G.env.lampBoost = 0; indoorMode = false;
    },
  };
  G.modules.spectators = {
    setup() { }, clear() { }, update(dt) {
      for (const c of crowds) { c.ex = Math.max(0, c.ex - dt * 0.22); c.tick -= dt; if (c.tick <= 0) { c.tick = 0.12; const a = c.mesh.userData.exAttr; const n = c.n; const base = c.ex; for (let i = 0; i < n; i += 1) a.array[i] = base * (0.45 + 0.55 * ((i * 7919) % 13) / 13); a.needsUpdate = true; } }
      const p = G.player; if (p && G.session) { let best = 0; for (const c of crowds) { const d = c.c.distanceTo(p.bike.p); if (d < 90) best = Math.max(best, c.ex * (1 - d / 90)); } G.session.crowd = clamp(0.15 + best * 1.3, 0, 1); }
    },
    cheerAt(pos, k) { for (const c of crowds) { const d = c.c.distanceTo(pos); if (d < 110) c.ex = Math.max(c.ex, k * (1 - d / 140)); } G.audio.cheer(k * 0.2); },
    react(sess) {
      for (const e of sess.ents) { const sp = e.bike.speed; if (sp < 8) continue; for (const c of crowds) { const d = c.c.distanceTo(e.bike.p); if (d < 28) c.ex = Math.max(c.ex, (e.pos === 1 ? 0.5 : 0.28) + (e.bike.grounded === 0 ? 0.25 : 0) + (e.isPlayer ? 0.12 : 0)); } }
    },
  };
}
