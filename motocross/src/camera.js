// Kamera-System: Verfolger, weit, Helm, Lenker, TV (Streckenrand), Hubschrauber; Schütteln, dynamisches FOV
import * as THREE from 'three';
import { clamp, damp, dampAngle, lerp, smoothstep, angDiff } from './util.js';
import { heightWithDeform } from './world.js';

const V3 = THREE.Vector3;
export const CAM_MODES = ['chase', 'far', 'helmet', 'bar', 'tv', 'heli'];
export const CAM_NAMES = { chase: 'Verfolger', far: 'Weit', helmet: 'Helm', bar: 'Lenker', tv: 'TV-Regie', heli: 'Hubschrauber', free: 'Frei' };
export class CamRig {
  constructor(camera) {
    this.cam = camera; this.mode = 'chase'; this.pos = new V3(); this.tgt = new V3(); this.yaw = 0; this.fov = 65; this.shake = 0; this.t = 0; this.init = false; this.lookBack = false; this.tvPos = new V3(); this.tvT = 0; this.heliA = 0; this.roll = 0; this.pitch = 0.0; this.look = new V3(); this.night = false; this.fovBase = 65; this.fovMul = 1; this.lastMode = ''; this.trauma = 0; this.tvInit = false;
  }
  setMode(m) { this.mode = m; this.init = false; }
  cycle() { const i = CAM_MODES.indexOf(this.mode); this.setMode(CAM_MODES[(i + 1) % CAM_MODES.length]); return this.mode; }
  addShake(a) { this.trauma = Math.min(1, this.trauma + a); }
  update(dt, bike, ctx = {}) {
    const cam = this.cam, sp = bike.speed; this.t += dt; const lb = this.lookBack;
    const rider = ctx.rider; const bp = ctx.pos || bike.p;
    // Gewünschte Blickrichtung
    const vel = bike.v; let hd = Math.atan2(vel.x, vel.z); const yawB = bike.yaw; const useV = sp > 3.5 && !bike.crashed; const target = useV ? hd : yawB;
    if (!this.init) { this.yaw = target; this.init = true; this.pos.copy(bp).add(new V3(-Math.sin(this.yaw) * 5, 2.4, -Math.cos(this.yaw) * 5)); this.look.copy(bp); }
    // Kamera folgt weicher in der Luft (kein Wackeln beim Sprung)
    const k = bike.grounded > 0 ? 3.6 : 1.6; if (!bike.crashed || bike.crashT < 0.6) this.yaw = dampAngle(this.yaw, lb ? target + Math.PI : target, k * (this.mode === 'far' ? 0.8 : 1), dt);
    let desired = new V3(), lookAt = new V3(), fov = this.fovBase + clamp(sp * 0.45, 0, 24);
    const fwd = new V3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    switch (this.mode) {
      case 'chase': case 'far': {
        const far = this.mode === 'far'; const dist = (far ? 8.5 : 4.4) + sp * (far ? 0.05 : 0.028); const hgt = (far ? 3.8 : 1.75) + sp * 0.006; desired.copy(bp).addScaledVector(fwd, -dist); desired.y += hgt;
        const air = bike.grounded === 0 ? bike.v.y * 0.1 : 0; desired.y += clamp(air, -1, 1);
        lookAt.copy(bp).addScaledVector(fwd, 5 + sp * 0.12); lookAt.y += 0.85 + (far ? 0.4 : 0); const c = 1 - Math.exp(-(far ? 6 : 8.5) * dt); this.pos.lerp(desired, c); this.look.lerp(lookAt, 1 - Math.exp(-9 * dt)); break;
      }
      case 'helmet': {
        const hp = rider ? rider.head.getWorldPosition(new V3()) : bp.clone().add(new V3(0, 0.7, 0)); const q = bike.q; const f = new V3(0, 0, 1).applyQuaternion(q);
        desired.copy(hp).addScaledVector(f, 0.12); desired.y += 0.04; this.pos.copy(desired); const la = fwd.clone().multiplyScalar(0.7).add(f.multiplyScalar(0.3)).normalize(); lookAt.copy(desired).addScaledVector(la, 10); lookAt.y -= 0.35; this.look.lerp(lookAt, 1 - Math.exp(-14 * dt)); fov += 6; break;
      }
      case 'bar': {
        const q = bike.q; const p = new V3(0, 0.44, 0.35).applyQuaternion(q).add(bike.nominal(new V3())); this.pos.copy(p); const f = new V3(0, -0.04, 1).applyQuaternion(q); lookAt.copy(p).addScaledVector(f, 10); this.look.lerp(lookAt, 1 - Math.exp(-16 * dt)); fov += 14; break;
      }
      case 'tv': {
        // Kamerastandorte am Streckenrand, wechseln wenn das Rad zu weit weg ist
        const d = this.tvPos.distanceTo(bp); if (!this.tvInit || d > 85 || this.tvT <= 0) { this.pickTV(bike, ctx); }
        this.tvT -= dt; this.pos.copy(this.tvPos); lookAt.copy(bp).addScaledVector(bike.v, 0.15); this.look.lerp(lookAt, 1 - Math.exp(-6 * dt)); const dd = clamp(d, 8, 120); fov = clamp(70 - dd * 0.5, 14, 55); break;
      }
      case 'heli': {
        this.heliA += dt * 0.2; const R = 16; desired.copy(bp).add(new V3(Math.cos(this.heliA) * R - fwd.x * 8, 20, Math.sin(this.heliA) * R - fwd.z * 8)); this.pos.lerp(desired, 1 - Math.exp(-2.5 * dt)); lookAt.copy(bp); this.look.lerp(lookAt, 1 - Math.exp(-5 * dt)); fov = 52; break;
      }
    }
    // Schutz vor Bodenkontakt
    const gh = heightWithDeform(this.pos.x, this.pos.z); if (this.mode !== 'helmet' && this.mode !== 'bar' && this.pos.y < gh + 0.55) this.pos.y = gh + 0.55;
    // Schütteln
    this.trauma = Math.max(0, this.trauma - dt * 1.8); const tr = this.trauma * this.trauma + (this.mode === 'helmet' || this.mode === 'bar' ? clamp(sp / 40, 0, 1) * 0.02 * (bike.grounded ? 1 : 0.2) : sp > 20 && bike.grounded ? 0.0015 * sp / 20 : 0);
    const sx = (Math.sin(this.t * 41) + Math.sin(this.t * 63)) * tr * 0.12, sy = (Math.sin(this.t * 37 + 1) + Math.sin(this.t * 57)) * tr * 0.12;
    cam.position.copy(this.pos); cam.position.x += sx * 0.5; cam.position.y += sy * 0.5; cam.lookAt(this.look);
    const bank = this.mode === 'helmet' || this.mode === 'bar' ? -bike.lean * 0.5 : -bike.lean * 0.08; this.roll = damp(this.roll, bank, 5, dt); cam.rotateZ(this.roll + sx * 0.1);
    this.fov = damp(this.fov, fov * this.fovMul, 4, dt); if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
  }
  pickTV(bike, ctx) {
    const bp = bike.p; const v = new V3(bike.v.x, 0, bike.v.z); if (v.lengthSq() < 4) v.set(Math.sin(bike.yaw), 0, Math.cos(bike.yaw)); v.normalize();
    const ahead = 30 + Math.random() * 25, lat = (Math.random() < 0.5 ? -1 : 1) * (10 + Math.random() * 10);
    const p = bp.clone().addScaledVector(v, ahead); p.x += -v.z * lat; p.z += v.x * lat; p.y = heightWithDeform(p.x, p.z) + 1.2 + Math.random() * 3; this.tvPos.copy(p); this.tvT = 5 + Math.random() * 4; this.tvInit = true;
  }
}
