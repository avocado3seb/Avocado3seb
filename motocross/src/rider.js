// Fahrer: Segmente (Kapseln) mit IK an Lenker/Sitz/Fußrasten; Verlet-Ragdoll beim Sturz
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { clamp, lerp, damp, smoothstep } from './util.js';
import { heightWithDeform } from './world.js';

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
    this.mats = { jersey: M(k.jersey, 0.8), pants: M(k.pants, 0.75), helmet: new THREE.MeshPhysicalMaterial({ color: new THREE.Color(k.helmet), roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08 }), gloves: M(k.gloves, 0.7), boots: M(k.boots, 0.6), accent: M(k.accent, 0.6), skin: M(k.skin, 0.7), dark: M('#121212', 0.6), goggle: new THREE.MeshStandardMaterial({ color: 0x1c2a40, roughness: 0.1, metalness: 0.6 }) };
    const cap = (r, l, mat, name) => { const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 4, 10), mat); m.userData.len = l + 2 * r; m.castShadow = true; m.name = name; this.root.add(m); return m; };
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
    const peak = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.008, 0.11), this.mats.accent); peak.position.set(0, 0.065, 0.14); peak.rotation.x = 0.22; this.head.add(peak);
    const gog = new THREE.Mesh(new RoundedBoxGeometry(0.15, 0.06, 0.04, 2, 0.015), this.mats.goggle); gog.position.set(0, 0.0, 0.125); this.head.add(gog);
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.012, 6, 20), this.mats.dark); strap.rotation.x = Math.PI / 2; strap.position.set(0, 0.0, 0.0); strap.scale.set(1, 1.1, 1); this.head.add(strap);
    this.gloveL = sph(0.05, this.mats.gloves, 1, 0.9, 1.1); this.gloveR = sph(0.05, this.mats.gloves, 1, 0.9, 1.1);
    this.bootL = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.1, 0.3, 2, 0.03), this.mats.boots); this.bootR = this.bootL.clone(); this.bootL.castShadow = this.bootR.castShadow = true; this.root.add(this.bootL, this.bootR);
    this.kneeL = sph(0.07, this.mats.dark, 1, 1.1, 0.8); this.kneeR = sph(0.07, this.mats.dark, 1, 1.1, 0.8);
    this.chest = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.3, 0.2, 3, 0.07), this.mats.dark); this.chest.castShadow = true; this.root.add(this.chest); // Brustpanzer
    this.stand = 0; this.p = { pelvis: new V3(), shoulder: new V3(), head: new V3() }; this.tmp = [new V3(), new V3(), new V3(), new V3(), new V3(), new V3()];
    this.lookDir = 0; this.ragdoll = null; this.lean = 0; this.t = 0; this.fwdLean = 0;
  }
  setKit(k) { Object.assign(this.kit, k); this.mats.jersey.color.set(this.kit.jersey); this.mats.pants.color.set(this.kit.pants); this.mats.helmet.color.set(this.kit.helmet); this.mats.gloves.color.set(this.kit.gloves); this.mats.boots.color.set(this.kit.boots); this.mats.accent.color.set(this.kit.accent); }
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
