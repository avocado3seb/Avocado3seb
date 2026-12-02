// Fahrer: Segmente (Kapseln) mit IK an Lenker/Sitz/Fußrasten; Verlet-Ragdoll beim Sturz
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { clamp, lerp, damp, smoothstep } from './util.js';
import { heightWithDeform } from './world.js';
import { canvasTex } from './textures.js';

// ---- Ausrüstungs-Texturen (Trikot, Hose, Helm, Rückennummer) – Canvas, je Kit
function shade(hex, k) { const c = new THREE.Color(hex); c.multiplyScalar(k); return '#' + c.getHexString(); }
function jerseyTex(k) {
  return canvasTex(256, 256, (g, w, h) => {
    const base = k.jersey, ac = k.accent;
    const gr = g.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, shade(base, 0.72)); gr.addColorStop(0.45, base); gr.addColorStop(1, shade(base, 1.18)); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    // Gewebe / Mesh-Struktur
    g.globalAlpha = 0.07; g.fillStyle = '#000'; for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1); g.globalAlpha = 1;
    // Streifen & Chevrons in Akzentfarbe
    g.fillStyle = ac; for (let i = 0; i < 4; i++) { g.beginPath(); const x = (i / 4) * w; g.moveTo(x, h * 0.18); g.lineTo(x + w * 0.125, h * 0.34); g.lineTo(x + w * 0.25, h * 0.18); g.lineTo(x + w * 0.25, h * 0.26); g.lineTo(x + w * 0.125, h * 0.42); g.lineTo(x, h * 0.26); g.fill(); }
    g.fillStyle = shade(base, 0.45); g.fillRect(0, h * 0.0, w, h * 0.08); g.fillStyle = ac; g.fillRect(0, h * 0.08, w, h * 0.025); // Bund unten
    g.fillStyle = shade(base, 0.5); for (let i = 0; i < 2; i++) g.fillRect(w * (0.23 + i * 0.5), 0, w * 0.04, h); // Seitenpanels
    g.fillStyle = 'rgba(255,255,255,0.85)'; g.font = '900 22px system-ui, Arial'; g.textAlign = 'center'; g.save(); g.translate(w * 0.5, h * 0.62); g.fillText('ULTRA MX', 0, 0); g.restore();
  });
}
function pantsTex(k) {
  return canvasTex(128, 256, (g, w, h) => {
    g.fillStyle = k.pants; g.fillRect(0, 0, w, h); g.globalAlpha = 0.09; g.fillStyle = '#000'; for (let y = 0; y < h; y += 5) g.fillRect(0, y, w, 1); g.globalAlpha = 1;
    g.fillStyle = k.accent; for (const x of [0.2, 0.7]) g.fillRect(w * x, 0, w * 0.07, h); g.fillStyle = shade(k.pants, 0.55); g.fillRect(0, h * 0.58, w, h * 0.18); // Knieschutz-Zone
    g.fillStyle = 'rgba(255,255,255,0.8)'; g.font = '900 20px system-ui, Arial'; g.save(); g.translate(w * 0.5, h * 0.3); g.rotate(-Math.PI / 2); g.textAlign = 'center'; g.fillText('SIMULATOR', 0, 0); g.restore();
  });
}
function helmetTex(k) {
  return canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = k.helmet; g.fillRect(0, 0, w, h); const ac = k.accent;
    g.fillStyle = ac; for (let i = 0; i < 8; i++) { const x = (i / 8) * w; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + w / 16, h * 0.35); g.lineTo(x + w / 8, 0); g.fill(); }
    g.fillStyle = shade(k.jersey, 1); g.fillRect(0, h * 0.5, w, h * 0.06); g.fillStyle = ac; g.fillRect(0, h * 0.56, w, h * 0.03);
    g.globalAlpha = 0.25; const gl = g.createLinearGradient(0, 0, 0, h); gl.addColorStop(0, '#fff'); gl.addColorStop(0.5, 'rgba(255,255,255,0)'); g.fillStyle = gl; g.fillRect(0, 0, w, h); g.globalAlpha = 1;
  });
}
function numberDecal(k, num, name) {
  const t = canvasTex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.textAlign = 'center'; g.fillStyle = 'rgba(255,255,255,0.0)';
    g.fillStyle = k.accent === '#ffffff' || k.accent === '#f2f2f2' ? '#111' : '#fff'; g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 8; g.font = '900 150px system-ui, Arial'; g.textBaseline = 'middle'; g.strokeText(String(num || 1), w / 2, h * 0.45); g.fillText(String(num || 1), w / 2, h * 0.45);
    g.font = '800 30px system-ui, Arial'; g.strokeText((name || '').toUpperCase().slice(0, 12), w / 2, h * 0.84); g.fillText((name || '').toUpperCase().slice(0, 12), w / 2, h * 0.84);
  }); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}

const V3 = THREE.Vector3; const Y = new V3(0, 1, 0);
function ik2(root, target, l1, l2, pole, out) {
  const d = new V3().subVectors(target, root); let dist = d.length(); const maxD = l1 + l2 - 1e-3, minD = Math.abs(l1 - l2) + 1e-3; const dc = clamp(dist, minD, maxD); d.normalize();
  const a = (l1 * l1 - l2 * l2 + dc * dc) / (2 * dc); const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const pp = pole.clone().addScaledVector(d, -pole.dot(d)); if (pp.lengthSq() < 1e-6) pp.set(0, 0, 1); pp.normalize();
  out.copy(root).addScaledVector(d, a).addScaledVector(pp, h); return out;
}
const tq = new THREE.Quaternion();
function seg(mesh, a, b, rScale = 1) { const d = tq; const dir = new V3().subVectors(b, a); const len = dir.length(); mesh.position.copy(a).addScaledVector(dir, 0.5); mesh.quaternion.setFromUnitVectors(Y, dir.normalize()); mesh.scale.set(1, len / mesh.userData.len, 1); }

export class RiderModel {
  constructor(opts = {}) {
    const k = opts.kit || { jersey: '#ff6a00', pants: '#111111', helmet: '#ffffff', gloves: '#222222', boots: '#e8e8e8', accent: '#ffffff', skin: '#c9967a' };
    this.kit = k; this.root = new THREE.Group(); this.scaleK = opts.scale || 1;
    const M = (c, r = 0.7, m = 0) => new THREE.MeshStandardMaterial({ color: new THREE.Color(c), roughness: r, metalness: m });
    this.num = opts.num; this.pname = opts.name;
    this.mats = { jersey: new THREE.MeshStandardMaterial({ color: 0xffffff, map: jerseyTex(k), roughness: 0.82 }), pants: new THREE.MeshStandardMaterial({ color: 0xffffff, map: pantsTex(k), roughness: 0.78 }), helmet: new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: helmetTex(k), roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.06 }), gloves: M(k.gloves, 0.7), boots: M(k.boots, 0.5, 0.1), accent: M(k.accent, 0.5), skin: M(k.skin, 0.7), dark: M('#121212', 0.6), goggle: new THREE.MeshPhysicalMaterial({ color: 0x2a5a9a, roughness: 0.04, metalness: 0.85, clearcoat: 1 }), strap: M('#1a1a1a', 0.8), metal: M('#b9bcc2', 0.35, 0.9) };
    const cap = (r, l, mat, name) => { const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 6, 14), mat); m.userData.len = l + 2 * r; m.castShadow = true; m.name = name; this.root.add(m); return m; };
    this.m = {
      uArmL: cap(0.052, 0.2, this.mats.jersey), uArmR: cap(0.052, 0.2, this.mats.jersey), fArmL: cap(0.046, 0.2, this.mats.jersey), fArmR: cap(0.046, 0.2, this.mats.jersey),
      thighL: cap(0.085, 0.3, this.mats.pants), thighR: cap(0.085, 0.3, this.mats.pants), shinL: cap(0.068, 0.3, this.mats.boots), shinR: cap(0.068, 0.3, this.mats.boots),
      torso: cap(0.15, 0.22, this.mats.jersey), pelvis: cap(0.13, 0.06, this.mats.pants),
    };
    this.m.torso.userData.len = 0.22 + 0.3;
    const sph = (r, mat, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12), mat); m.scale.set(sx, sy, sz); m.castShadow = true; this.root.add(m); return m; };
    this.head = new THREE.Group(); this.root.add(this.head);
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.122, 20, 14), this.mats.helmet); helmet.scale.set(0.95, 1.0, 1.12); helmet.castShadow = true; this.head.add(helmet);
    const chin = new THREE.Mesh(new RoundedBoxGeometry(0.15, 0.07, 0.11, 2, 0.025), this.mats.helmet); chin.position.set(0, -0.085, 0.095); this.head.add(chin);
    const peak = new THREE.Mesh(new RoundedBoxGeometry(0.19, 0.012, 0.13, 2, 0.005), this.mats.accent); peak.position.set(0, 0.07, 0.15); peak.rotation.x = 0.24; this.head.add(peak);
    const vent = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.03, 0.05, 2, 0.01), this.mats.dark); vent.position.set(0, 0.1, 0.07); vent.rotation.x = -0.5; this.head.add(vent);
    const chinV = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.035, 0.03, 2, 0.01), this.mats.dark); chinV.position.set(0, -0.085, 0.155); this.head.add(chinV);
    this.neck = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.028, 8, 22), this.mats.accent); this.neck.rotation.x = Math.PI / 2.15; this.neck.position.set(0, -0.15, -0.01); this.neck.scale.set(1, 1.05, 0.8); this.neck.castShadow = true; this.head.add(this.neck);
    const gog = new THREE.Mesh(new RoundedBoxGeometry(0.155, 0.065, 0.045, 3, 0.02), this.mats.goggle); gog.position.set(0, 0.005, 0.127); this.head.add(gog); const gogF = new THREE.Mesh(new RoundedBoxGeometry(0.17, 0.08, 0.03, 2, 0.02), this.mats.dark); gogF.position.set(0, 0.005, 0.113); this.head.add(gogF);
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.127, 0.016, 6, 24), this.mats.strap); strap.rotation.x = Math.PI / 2; strap.position.set(0, 0.0, 0.0); strap.scale.set(1, 1.1, 1); this.head.add(strap);
    this.gloveL = sph(0.05, this.mats.gloves, 1, 0.9, 1.1); this.gloveR = sph(0.05, this.mats.gloves, 1, 0.9, 1.1);
    this.bootL = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.1, 0.3, 2, 0.03), this.mats.boots); this.bootR = this.bootL.clone(); this.bootL.castShadow = this.bootR.castShadow = true; this.root.add(this.bootL, this.bootR);
    this.kneeL = sph(0.07, this.mats.dark, 1, 1.1, 0.8); this.kneeR = sph(0.07, this.mats.dark, 1, 1.1, 0.8);
    this.chest = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.3, 0.2, 3, 0.07), this.mats.dark); this.chest.castShadow = true; this.root.add(this.chest); // Brustpanzer
    // Rückennummer + Name als Decal auf dem Trikot (Kamera sieht den Fahrer meist von hinten)
    this.decalMat = new THREE.MeshStandardMaterial({ map: numberDecal(k, opts.num, opts.name), transparent: true, roughness: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }); this.decal = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), this.decalMat); this.decal.position.set(0, 0.0, -0.106); this.decal.rotation.y = Math.PI; this.chest.add(this.decal);
    // Rückenpanzer-Wölbung (Protector) hinter dem Trikot, Schulterkappen
    const spine = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.34, 0.07, 3, 0.03), this.mats.jersey); spine.position.set(0, 0.0, -0.1); this.chest.add(spine);
    this.stand = 0; this.p = { pelvis: new V3(), shoulder: new V3(), head: new V3() }; this.tmp = [new V3(), new V3(), new V3(), new V3(), new V3(), new V3()];
    this.lookDir = 0; this.ragdoll = null; this.lean = 0; this.t = 0; this.fwdLean = 0;
  }
  setKit(k) { Object.assign(this.kit, k); const M = this.mats, kk = this.kit; for (const [m, t] of [[M.jersey, jerseyTex(kk)], [M.pants, pantsTex(kk)], [M.helmet, helmetTex(kk)]]) { m.map?.dispose(); m.map = t; m.needsUpdate = true; } this.decalMat.map?.dispose(); this.decalMat.map = numberDecal(kk, this.num, this.pname); this.decalMat.needsUpdate = true; M.gloves.color.set(kk.gloves); M.boots.color.set(kk.boots); M.accent.color.set(kk.accent); }
  // Pose in Bike-Koordinaten (lokal zu `body`, Skalierung folgt dem Parent)
  pose(bike, ctl, dt, gripL, gripR, parent) {
    this.t += dt;
    const sp = bike.speed, air = bike.grounded === 0;
    const wantStand = air || sp > 7 || bike.pitch > 0.25 ? 1 : 0; this.stand = damp(this.stand, wantStand * (ctl.crouch > 0.5 ? 0.82 : 1), 5, dt);
    const s = this.stand; const rz = ctl.riderZ || 0, steer = ctl.steer || 0;
    const pelvis = this.tmp[0].set(-steer * 0.03 * s, lerp(0.30, 0.50 - (ctl.crouch || 0) * 0.07, s), lerp(-0.18, -0.06, s) + rz * -0.07 * -1 + (air ? -0.04 : 0));
    pelvis.z += -rz * 0.0 + rz * 0.07; pelvis.x += bike.lean * -0.18 * (sp > 3 ? 1 : 0);
    const fwd = lerp(0.62, 0.9, s) + rz * 0.12 + (bike.pitch > 0.4 ? -0.25 : 0) + (bike.pitch < -0.3 ? 0.2 : 0); this.fwdLean = fwd;
    const shoulder = this.tmp[1].set(pelvis.x + bike.lean * -0.06, pelvis.y + Math.cos(fwd) * 0.46, pelvis.z + Math.sin(fwd) * 0.46);
    // Kopf
    const head = this.tmp[2].copy(shoulder).add(new V3(0, 0.16, 0.12));
    // Hände/Füße
    const gl = parent.worldToLocal(gripL.getWorldPosition(new V3())), gr = parent.worldToLocal(gripR.getWorldPosition(new V3()));
    const fl = new V3(0.16, -0.29 + 0.0, -0.04), fr = new V3(-0.16, -0.29, -0.04);
    const sL = new V3(shoulder.x + 0.19, shoulder.y - 0.02, shoulder.z), sR = new V3(shoulder.x - 0.19, shoulder.y - 0.02, shoulder.z);
    const hL = new V3(pelvis.x + 0.11, pelvis.y - 0.04, pelvis.z), hR = new V3(pelvis.x - 0.11, pelvis.y - 0.04, pelvis.z);
    const eL = ik2(sL, gl, 0.28, 0.27, new V3(0.7, 0.5, -0.2), new V3()), eR = ik2(sR, gr, 0.28, 0.27, new V3(-0.7, 0.5, -0.2), new V3());
    const kL = ik2(hL, fl.clone().add(new V3(0, 0.07, 0)), 0.42, 0.42, new V3(0.25, 0.1, 1), new V3()), kR = ik2(hR, fr.clone().add(new V3(0, 0.07, 0)), 0.42, 0.42, new V3(-0.25, 0.1, 1), new V3());
    const m = this.m;
    seg(m.uArmL, sL, eL); seg(m.uArmR, sR, eR); seg(m.fArmL, eL, gl); seg(m.fArmR, eR, gr); seg(m.thighL, hL, kL); seg(m.thighR, hR, kR); seg(m.shinL, kL, fl.clone().add(new V3(0, 0.07, 0))); seg(m.shinR, kR, fr.clone().add(new V3(0, 0.07, 0)));
    seg(m.torso, pelvis.clone().add(new V3(0, 0.05, 0)), shoulder); seg(m.pelvis, hL, hR);
    this.gloveL.position.copy(gl); this.gloveR.position.copy(gr); this.bootL.position.set(fl.x, fl.y, fl.z + 0.07); this.bootR.position.set(fr.x, fr.y, fr.z + 0.07); this.bootL.rotation.set(0.1, 0, 0); this.bootR.rotation.set(0.1, 0, 0);
    this.kneeL.position.copy(kL).add(new V3(0, 0, 0.05)); this.kneeR.position.copy(kR).add(new V3(0, 0, 0.05));
    this.chest.position.copy(pelvis).lerp(shoulder, 0.62).add(new V3(0, 0, 0.02)); tq.setFromUnitVectors(Y, shoulder.clone().sub(pelvis).normalize()); this.chest.quaternion.copy(tq);
    // Kopf: schaut in Kurvenrichtung
    this.head.position.copy(head); this.lookDir = damp(this.lookDir, steer * 0.5 - bike.lean * 0.25, 6, dt); this.head.rotation.set(-0.25 + (bike.pitch > 0.3 ? 0.25 : 0), this.lookDir, -bike.lean * 0.4);
  }
}

// -------------------------------------------------------------- Ragdoll (Verlet)
export class Ragdoll {
  constructor(rider, parentMatrixWorld, vel, angVel) {
    this.rider = rider; this.t = 0; this.pts = []; const names = ['head', 'neck', 'chest', 'pelvis', 'elL', 'elR', 'haL', 'haR', 'knL', 'knR', 'foL', 'foR', 'shL', 'shR', 'hiL', 'hiR'];
    this.idx = {}; names.forEach((n, i) => { this.idx[n] = i; this.pts.push({ p: new V3(), o: new V3(), r: n === 'head' ? 0.13 : n.startsWith('fo') ? 0.1 : 0.08 }); });
    this.cons = []; const c = (a, b, f = 1) => this.cons.push([this.idx[a], this.idx[b], 0, f]);
    c('head', 'neck'); c('neck', 'shL'); c('neck', 'shR'); c('shL', 'shR'); c('neck', 'chest'); c('chest', 'pelvis'); c('pelvis', 'hiL'); c('pelvis', 'hiR'); c('hiL', 'hiR'); c('shL', 'elL'); c('elL', 'haL'); c('shR', 'elR'); c('elR', 'haR');
    c('hiL', 'knL'); c('knL', 'foL'); c('hiR', 'knR'); c('knR', 'foR'); c('shL', 'hiL'); c('shR', 'hiR'); c('shL', 'hiR', 0.8); c('shR', 'hiL', 0.8); c('head', 'chest', 0.9);
    this.vel = vel.clone(); this.avel = angVel.clone(); this.settled = 0;
  }
  start(skeleton, vel, spinRng) {
    // Startpositionen aus der aktuellen Pose (Welt)
    const s = skeleton; const I = this.idx; const set = (n, v) => { this.pts[I[n]].p.copy(v); this.pts[I[n]].o.copy(v).addScaledVector(this.vel, -1 / 60); };
    for (const k of Object.keys(s)) set(k, s[k]);
    // Impulsstreuung
    for (const p of this.pts) p.o.add(new V3((spinRng() - 0.5) * 0.06, (spinRng() - 0.2) * 0.04, (spinRng() - 0.5) * 0.06));
    for (const k of this.cons) k[2] = this.pts[k[0]].p.distanceTo(this.pts[k[1]].p);
  }
  step(dt) {
    this.t += dt; const g = -9.81; const n = Math.max(1, Math.round(dt * 240)); const h = dt / n;
    for (let it = 0; it < n; it++) {
      for (const p of this.pts) { const vx = (p.p.x - p.o.x), vy = (p.p.y - p.o.y), vz = (p.p.z - p.o.z); p.o.copy(p.p); p.p.x += vx * 0.995; p.p.y += vy * 0.995 + g * h * h; p.p.z += vz * 0.995; }
      for (let k = 0; k < 4; k++) {
        for (const [a, b, len, f] of this.cons) { const A = this.pts[a].p, B = this.pts[b].p; const dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z; const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-5; const diff = ((d - len) / d) * 0.5 * f; A.x += dx * diff; A.y += dy * diff; A.z += dz * diff; B.x -= dx * diff; B.y -= dy * diff; B.z -= dz * diff; }
        for (const p of this.pts) { const gh = heightWithDeform(p.p.x, p.p.z) + p.r; if (p.p.y < gh) { p.p.y = gh; const vx = p.p.x - p.o.x, vz = p.p.z - p.o.z; p.o.x += vx * 0.25; p.o.z += vz * 0.25; if (p.o.y > p.p.y - 0.0) p.o.y = p.p.y; } }
      }
    }
  }
  // Segmente des Fahrers an Punkte binden (Welt-Koordinaten; Fahrer wird dafür aus dem Bike-Baum gelöst)
  apply(r) {
    const P = (n) => this.pts[this.idx[n]].p; const m = r.m;
    seg(m.uArmL, P('shL'), P('elL')); seg(m.uArmR, P('shR'), P('elR')); seg(m.fArmL, P('elL'), P('haL')); seg(m.fArmR, P('elR'), P('haR')); seg(m.thighL, P('hiL'), P('knL')); seg(m.thighR, P('hiR'), P('knR')); seg(m.shinL, P('knL'), P('foL')); seg(m.shinR, P('knR'), P('foR'));
    seg(m.torso, P('pelvis'), P('neck')); seg(m.pelvis, P('hiL'), P('hiR'));
    r.gloveL.position.copy(P('haL')); r.gloveR.position.copy(P('haR')); r.bootL.position.copy(P('foL')); r.bootR.position.copy(P('foR')); r.kneeL.position.copy(P('knL')); r.kneeR.position.copy(P('knR'));
    r.chest.position.copy(P('chest')); tq.setFromUnitVectors(Y, P('neck').clone().sub(P('pelvis')).normalize()); r.chest.quaternion.copy(tq);
    r.head.position.copy(P('head')); const hd = P('head').clone().sub(P('neck')); r.head.quaternion.setFromUnitVectors(Y, hd.normalize());
  }
}
