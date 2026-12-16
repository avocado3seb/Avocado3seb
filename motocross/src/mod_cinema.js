// Kino-Kameras: Zieleinfahrt (TV-Perspektive, Tiefenschärfe) und Siegerehrung mit Podest, Konfetti und Orbit-Kamera.
// Nur in ruhigen Momenten (nach der Ziellinie) – im Rennen selbst behält der Spieler immer die volle Kamerakontrolle.
import * as THREE from 'three';
import { G } from './state.js';
import { h } from './ui.js';
import { W, groundHeight } from './world.js';
import { labelTex } from './props.js';
import { clamp, lerp, fmtTime } from './util.js';

const V3 = THREE.Vector3;
export function install() {
  const C = G.modules.cinema = {
    // Zieleinfahrt: feste Kamera hinter der Ziellinie, folgt dem Fahrer, enge Brennweite + Schärfe auf den Fahrer
    finishCam(sess, dt) {
      const T = sess.T, p = sess.player.bike; if (!sess._fc) { const q = T.at(22, (T.P.hw[0] + 5), {}); sess._fc = { pos: new V3(q.x, groundHeight(q.x, q.z) + 1.7, q.z), t: 0 }; G.R.setDof?.(true, 16, 0.0006); }
      const f = sess._fc; f.t += dt; const cam = G.camera; cam.position.lerp(f.pos, Math.min(1, dt * 5)); const tgt = new V3(p.p.x, p.p.y + 0.9, p.p.z); cam.lookAt(tgt); const d = cam.position.distanceTo(tgt); G.R.setDof?.(true, Math.max(4, d), 0.0005);
      const fov = clamp(70 - d * 1.1, 26, 55); if (Math.abs(cam.fov - fov) > 0.3) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 3); cam.updateProjectionMatrix(); } return true;
    },
    // Siegerehrung: Podest neben der Ziellinie, Top 3 stehen auf ihren Motorrädern
    podium(sess, done) {
      const T = sess.T; const res = sess.results.slice(0, 3); const side = -1; const q = T.at(62, side * (T.P.hw[0] + 11), {}); const base = new V3(q.x, groundHeight(q.x, q.z), q.z); const yaw = q.ang + (side > 0 ? -Math.PI / 2 : Math.PI / 2); // Front zur Strecke
      const grp = new THREE.Group(); G.scene.add(grp); const hs = [1.1, 0.8, 0.55], xs = [0, -2.6, 2.6]; const dir = new V3(Math.sin(yaw), 0, Math.cos(yaw)), right = new V3(dir.z, 0, -dir.x);
      const mat = new THREE.MeshStandardMaterial({ color: 0x8e939c, roughness: 0.7, metalness: 0.15 });
      const spots = res.map((e, i) => { const x = base.x + right.x * xs[i], z = base.z + right.z * xs[i]; const gy = groundHeight(x, z); const box = new THREE.Mesh(new THREE.BoxGeometry(2.4, hs[i], 3.4), mat); box.position.set(x, gy + hs[i] / 2, z); box.rotation.y = yaw; box.castShadow = box.receiveShadow = true; grp.add(box);
        const lab = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.6), new THREE.MeshStandardMaterial({ map: labelTex(String(i + 1), ['#e6b422', '#b8bcc4', '#b87333'][i], '#111', 128, 64), roughness: 0.5 })); lab.position.set(x + dir.x * 1.71, gy + hs[i] * 0.55, z + dir.z * 1.71); lab.rotation.y = yaw; grp.add(lab); return { x, z, y: gy + hs[i] }; });
      for (const e of G.ents) { if (e.isGhost) { e.visible = false; continue; } const k = res.indexOf(e); if (k < 0) { e.visible = false; if (e.rider) e.rider.root.visible = false; continue; } e.kind = 'remote'; e.ai = null; e.noAudio = true; if (e.engine) { G.audio.removeEngine(e.engine); e.engine = null; } const b = e.bike; b.place(spots[k].x, spots[k].z, yaw); b.p.y = spots[k].y + 0.34; b.v.set(0, 0, 0); b.speed = 0; b.c.thr = 0; b.c.brake = 1; b.crashed = false; b.alive = true; b.rpm = 1500; b.updateAxes(); e.visible = true; e.rider.root.visible = true; }
      const center = new V3(base.x, base.y ?? base.y, base.z); const cy = spots[0].y + 0.9; let t = 0, ended = false; const hud = h('div', { class: 'podiumhud' }, h('div', { class: 'ph1' }, '🏆 SIEGEREHRUNG'), ...res.map((e, i) => h('div', { class: 'ph2' }, `${['🥇', '🥈', '🥉'][i]} ${e.name}${e.finishT != null ? ' · ' + fmtTime(e.finishT) : ''}`)), h('div', { class: 'ph3' }, `Dein Platz: ${sess.reward?.pos ?? '–'} · Leertaste/Klick: weiter`)); G.ui.root.append(hud); G.ui.hud.style.display = 'none';
      const end = () => { if (ended) return; ended = true; G.R.setDof?.(false); G.ui.hud.style.display = ''; hud.remove(); G.scene.remove(grp); sess.podiumCam = null; removeEventListener('keydown', onKey); removeEventListener('pointerdown', end); for (const e of G.ents) { e.visible = true; if (e.rider) e.rider.root.visible = true; } done(); };
      const onKey = (ev) => { if (ev.code === 'Space' || ev.code === 'Enter' || ev.code === 'Escape') end(); }; addEventListener('keydown', onKey); setTimeout(() => addEventListener('pointerdown', end), 600);
      G.R.setDof?.(true, 8, 0.0007); const conf = [[1, 0.8, 0.1], [0.2, 0.7, 1], [1, 0.3, 0.5], [0.4, 1, 0.5], [1, 1, 1]];
      sess.podiumCam = (dt) => {
        t += dt; const cam = G.camera; const a = 0.5 + t * 0.32; const R = 8 + Math.sin(t * 0.4) * 1.2; cam.position.set(center.x + Math.cos(a) * R + dir.x * 2, cy + 1.1 + Math.sin(t * 0.6) * 0.5, center.z + Math.sin(a) * R + dir.z * 2); cam.lookAt(center.x, cy - 0.1, center.z); if (cam.fov !== 42) { cam.fov = 42; cam.updateProjectionMatrix(); } G.R.setDof?.(true, R, 0.0006);
        if (Math.floor(t * 18) !== Math.floor((t - dt) * 18) && G.fx?.spark) for (let i = 0; i < 6; i++) { const c = conf[(Math.random() * conf.length) | 0]; G.fx.spark.spawn(center.x + (Math.random() - 0.5) * 7, cy + 4 + Math.random() * 2, center.z + (Math.random() - 0.5) * 7, (Math.random() - 0.5) * 2, -1 - Math.random(), (Math.random() - 0.5) * 2, 3, 0.14, c[0], c[1], c[2], 1, 0, 0.99, 1.2); }
        if (t > 11) end(); return true;
      };
    },
  };
}
