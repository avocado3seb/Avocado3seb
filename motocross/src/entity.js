// Fahrer-Entität: Physik + Modell + Fahrer + Effekte + Verschleiß/Schmutz (Spieler, KI, Online-Gegner)
import * as THREE from 'three';
import { Bike, DT } from './physics.js';
import { createBikeModel } from './bikeModel.js';
import { RiderModel, Ragdoll } from './rider.js';
import { computeSpec, bikeById, newOwned } from './bikeData.js';
import { SURF, S } from './surfaces.js';
import { clamp, RNG } from './util.js';
import { W } from './world.js';

const V3 = THREE.Vector3;
let UID = 1;
export class Entity {
  constructor(G, own, o = {}) {
    this.G = G; this.id = o.id ?? UID++; this.kind = o.kind || 'ai'; this.name = o.name || 'Fahrer'; this.own = own; this.o = o;
    this.spec = computeSpec(own); this.bike = new Bike(this.spec, { detail: this.kind === 'player' || o.detail });
    this.model = createBikeModel(own, { low: o.low, livery: o.livery }); this.rider = new RiderModel({ kit: o.kit, scale: this.model.scale, num: own.look.num, name: o.name });
    this.model.body.add(this.rider.root); G.scene.add(this.model.root);
    this.bike.assist = { ...(o.assist || { traction: 0, wheelie: 0, brake: 0, stability: 0 }) };
    this.ragdoll = null; this.engine = null; this.rng = new RNG(this.id * 7919); this.lastCrashEnd = 0; this.visible = true; this.dist = 0; this.num = own.look.num; this.team = o.team || null; this.color = own.look.c1;
    this.respawnCb = null; this.lap = 0; this.progress = 0; this.finished = false; this.out = false; this.lights = false; this.brakeOn = false; this.sleepT = 0; this.smokeT = 0; this.noAudio = false;
    this.bike.place(o.x ?? 0, o.z ?? 0, o.yaw ?? 0); this.model.sync(this.bike, 0.016); this.tag = null;
  }
  spawnAt(x, z, yaw) { this.bike.place(x, z, yaw); this.bike.c.thr = 0; this.clearRagdoll(); }
  // Physikschritte (feste Zeitschritte) – Eingaben liegen in bike.c
  stepPhysics(dt, acc, maxSteps = 8) {
    const b = this.bike; acc.t += dt; let n = 0;
    while (acc.t >= DT && n < maxSteps) { b.step(DT); acc.t -= DT; n++; }
    if (acc.t > DT * maxSteps) acc.t = 0;
  }
  events(cb) { const ev = this.bike.events; for (const e of ev) cb(e, this); ev.length = 0; }
  clearRagdoll() { if (!this.ragdoll) return; this.ragdoll = null; this.model.body.add(this.rider.root); this.rider.root.position.set(0, 0, 0); this.rider.root.quaternion.identity(); this.rider.root.scale.set(1, 1, 1); this.model.root.visible = true; }
  startRagdoll() {
    const r = this.rider; const b = this.bike; this.model.root.updateMatrixWorld(true);
    const ends = (m) => { const l = m.userData.len * m.scale.y; const d = new V3(0, 1, 0).applyQuaternion(m.getWorldQuaternion(new THREE.Quaternion())).multiplyScalar(l / 2); const c = m.getWorldPosition(new V3()); return [c.clone().sub(d), c.clone().add(d)]; };
    const m = r.m; const [uaL0, uaL1] = ends(m.uArmL), [uaR0, uaR1] = ends(m.uArmR), [faL0, faL1] = ends(m.fArmL), [faR0, faR1] = ends(m.fArmR), [thL0, thL1] = ends(m.thighL), [thR0, thR1] = ends(m.thighR), [shL0, shL1] = ends(m.shinL), [shR0, shR1] = ends(m.shinR), [to0, to1] = ends(m.torso);
    const sk = { head: r.head.getWorldPosition(new V3()), neck: to1, chest: r.chest.getWorldPosition(new V3()), pelvis: to0, shL: uaL0, shR: uaR0, elL: uaL1, elR: uaR1, haL: faL1, haR: faR1, hiL: thL0, hiR: thR0, knL: thL1, knR: thR1, foL: shL1, foR: shR1 };
    const rd = new Ragdoll(r, null, b.v, new V3()); rd.start(sk, b.v, () => this.rng.next()); this.ragdoll = rd;
    this.G.scene.add(r.root); r.root.position.set(0, 0, 0); r.root.quaternion.identity(); r.root.scale.set(1, 1, 1);
  }
  // Visualisierung & Effekte pro Frame
  update(dt, camPos) {
    const G = this.G, b = this.bike; const m = this.model;
    this.dist = camPos ? b.p.distanceTo(camPos) : 0; const far = this.dist > 260 && this.kind !== 'player';
    m.root.visible = this.visible && !(this.ragdoll && false);
    m.sync(b, dt);
    if (b.crashed && !this.ragdoll) this.startRagdoll();
    if (!b.crashed && this.ragdoll) this.clearRagdoll();
    if (this.ragdoll) { this.ragdoll.step(dt); this.ragdoll.apply(this.rider); }
    else this.rider.pose(b, b.c, dt, m.gripL, m.gripR, m.body);
    this.rider.root.visible = this.visible && !far; // Entfernte Fahrer ausblenden
    m.root.visible = this.visible;
    // Licht / Bremse
    const night = G.env ? G.env.nightFactor > 0.4 : false; if (night !== this.lights && (this.kind === 'player' || this.dist < 80)) { this.lights = night; m.setLights(night); }
    const brk = b.c.brake > 0.2 || b.c.rbrake > 0.2; if (brk !== this.brakeOn) { this.brakeOn = brk; m.setBrake(brk); }
    if (this.kind === 'player') m.spot.visible = night;
    // Partikel/Spuren (nur nahe Fahrer)
    if (this.dist < 140 || this.kind === 'player') {
      const fx = G.fx; if (fx && !far) { fx.wheel(b.rear, b, dt, SURF); fx.wheel(b.front, b, dt, SURF); }
      if (G.deform && (this.dist < 220 || this.kind === 'player')) { G.deform.stampWheel(b.front, b, dt); G.deform.stampWheel(b.rear, b, dt); }
      // 2T-Qualm
      if (b.spec.kind === '2t' && b.alive && fx && !b.crashed) { this.smokeT -= dt; if (this.smokeT <= 0) { this.smokeT = 0.05; const p = new V3(-0.14, 0.2, -0.95).applyQuaternion(b.q).add(b.p); fx.smoke(p, new V3(-b.v.x * 0.05, 0.3, -b.v.z * 0.05), [0.75, 0.78, 0.85], 0.05 + b.thrS * 0.07); } }
    }
    this.wearDirt(dt);
  }
  wearDirt(dt) {
    const b = this.bike, o = this.own; if (!b.alive || b.crashed && b.crashT > 0.1) { }
    const sp = b.speed; if (sp < 0.5) return; const wet = W.wet; const rear = b.rear, front = b.front; const wr = o.wear, d = o.dirt;
    const mud = (w) => (w.contact ? w.sw[S.MUD] * 1.0 + w.sw[S.LOOSE] * 0.25 + w.sw[S.CLAY] * 0.3 + w.sw[S.GRASS] * wet * 0.7 + w.sw[S.SAND] * 0.1 + w.sw[S.ASH] * 0.2 + w.sw[S.SNOW] * 0.1 : 0);
    const kr = mud(rear), kf = mud(front);
    d.wheelR = clamp(d.wheelR + (kr * sp * 0.00055 - (b.inWater ? 0.2 : 0)) * dt, 0, 1); d.wheelF = clamp(d.wheelF + (kf * sp * 0.0005 - (b.inWater ? 0.2 : 0)) * dt, 0, 1);
    d.frame = clamp(d.frame + (kr * sp * 0.00028 + kf * sp * 0.0002 - (b.inWater ? 0.15 : 0)) * dt, 0, 1); d.plastic = clamp(d.plastic + (kf * sp * 0.00022 + kr * sp * 0.00012 - (b.inWater ? 0.1 : 0)) * dt, 0, 1);
    d.engine = clamp(d.engine + (kr * sp * 0.0002) * dt, 0, 1); d.chain = clamp(d.chain + (kr * sp * 0.0004) * dt, 0, 1);
    // leichter Staubbelag + Regen wäscht ab
    const dust = (rear.contact ? rear.dust : 0) * sp * 0.00005; for (const k of Object.keys(d)) d[k] = clamp(d[k] + dust * dt - wet * 0.0003 * dt * (k === 'plastic' ? 1 : 0.5), 0, 1);
    this.dirtT = (this.dirtT || 0) + dt; if (this.dirtT > 0.5) { this.dirtT = 0; this.model.setAllDirt(d); }
    // Verschleiß
    const slip = Math.abs(rear.slipK) + Math.abs(rear.slipA) * 0.5; wr.tire = clamp(wr.tire + sp * dt * 5e-6 * (1 + slip * 3) * (rear.sw[S.ROCK] + rear.sw[S.GRAVEL] + rear.sw[S.ASPHALT] > 0.5 ? 2 : 1), 0, 1);
    wr.brake = clamp(wr.brake + (b.c.brake + b.c.rbrake) * sp * dt * 1.2e-6, 0, 1); wr.engine = clamp(wr.engine + dt * (b.rpm / b.spec.redline) ** 2 * 1.1e-5 * (1 + wr.filter), 0, 1); wr.susp = clamp(wr.susp + (b.stats.bottomOuts * 0 + sp * dt * 1.2e-6), 0, 1);
    wr.chain = clamp(wr.chain + sp * dt * 1.6e-6 * (1 + d.chain), 0, 1); wr.filter = clamp(wr.filter + (rear.contact ? rear.dust : 0) * sp * dt * 1.5e-6, 0, 1);
    own: { o.km = (o.km || 0) + (sp * dt) / 1000; o.hours = (o.hours || 0) + dt / 3600; }
  }
  refreshSpec() { this.spec = computeSpec(this.own); this.bike.spec = { ...this.bike.spec, ...this.spec, wear: { ...this.own.wear } }; this.bike.spec.wear = { ...this.own.wear }; this.bike.m = this.bike.spec.mass + this.bike.spec.riderMass; this.bike.buildEngine(); }
  dispose() { this.G.scene.remove(this.model.root); this.G.scene.remove(this.rider.root); this.model.dispose(); if (this.engine) this.G.audio.removeEngine(this.engine); }
}
