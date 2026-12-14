// Gemeinsames Bewegungsmodell (Client, Bots) – Arena-Movement: Sprint, Rutschen, Springen, Stufen
import { clamp } from './util.js';

export const MOVE = {
  walk: 6.0, sprint: 8.4, crouch: 3.2, slideSpeed: 11.2, slideTime: 0.8, jump: 7.6, gravity: 22, airAccel: 14, airMax: 6.4,
  accel: 62, decel: 48, radius: 0.38, hStand: 1.8, hCrouch: 1.15, eyeStand: 1.62, eyeCrouch: 1.02, step: 0.56, terminal: 45,
};
const EPS = 1e-3;

export function newBody(x = 0, y = 0, z = 0, yaw = 0) {
  return { x, y, z, vx: 0, vy: 0, vz: 0, yaw, pitch: 0, onGround: false, crouch: false, slide: 0, slideCd: 0, sprint: false, coyote: 0, h: MOVE.hStand, landed: 0, fall: 0 };
}
export const eyeOf = (b) => b.y + (b.crouch ? MOVE.eyeCrouch : MOVE.eyeStand);

/**
 * Ein Bewegungsschritt.
 * inp: {mx (rechts+), mz (vor+), jump, crouch, sprint, ads}
 * mod: {speed (Waffe*Mutator), grav, frozen}
 */
export function stepBody(w, b, inp, dt, mod = {}) {
  const M = MOVE, r = M.radius, spMul = (mod.speed ?? 1), gMul = (mod.grav ?? 1);
  if (mod.frozen) { inp = { mx: 0, mz: 0 }; }
  b.landed = 0;
  // --- Ducken / Rutschen
  b.slideCd = Math.max(0, b.slideCd - dt);
  const hspd = Math.hypot(b.vx, b.vz);
  if (inp.crouch && !b.crouch) {
    if (b.onGround && b.sprint && hspd > 6.4 && b.slideCd <= 0) {
      b.slide = M.slideTime; b.slideCd = 1.1;
      const k = Math.max(hspd, M.slideSpeed * Math.min(spMul, 1.2)) / (hspd || 1);
      b.vx *= k; b.vz *= k;
    }
    b.crouch = true;
  } else if (!inp.crouch && b.crouch) {
    if (!w.overlaps(b.x, b.y, b.z, r, M.hStand)) { b.crouch = false; b.slide = 0; }
  }
  b.h = b.crouch ? M.hCrouch : M.hStand;
  // --- Wunschrichtung
  const sy = Math.sin(b.yaw), cy = Math.cos(b.yaw);
  let wx = inp.mx * cy + inp.mz * -sy, wz = inp.mx * -sy + inp.mz * -cy; // rechts=(cos,-sin) vor=(-sin,-cos)
  const wl = Math.hypot(wx, wz); if (wl > 1) { wx /= wl; wz /= wl; }
  b.sprint = !!inp.sprint && inp.mz > 0.2 && !b.crouch && !inp.ads;
  let target = b.crouch ? M.crouch : b.sprint ? M.sprint : M.walk;
  target *= spMul * (inp.ads ? 0.78 : 1);
  // --- Horizontal
  if (b.slide > 0) {
    b.slide -= dt;
    const f = Math.max(0, 1 - 1.25 * dt); b.vx *= f; b.vz *= f;
    // leichtes Lenken
    b.vx += wx * 6 * dt; b.vz += wz * 6 * dt;
    if (Math.hypot(b.vx, b.vz) < M.crouch * 1.1 || !b.onGround) b.slide = 0;
  } else if (b.onGround) {
    const tx = wx * target, tz = wz * target;
    const dx = tx - b.vx, dz = tz - b.vz, dl = Math.hypot(dx, dz);
    const a = (wl > 0.01 ? M.accel : M.decel) * dt;
    if (dl <= a || dl === 0) { b.vx = tx; b.vz = tz; } else { b.vx += (dx / dl) * a; b.vz += (dz / dl) * a; }
  } else if (wl > 0.01) {
    const cur = Math.hypot(b.vx, b.vz), cap = Math.max(cur, M.airMax * spMul);
    b.vx += wx * M.airAccel * dt; b.vz += wz * M.airAccel * dt;
    const n = Math.hypot(b.vx, b.vz); if (n > cap) { b.vx *= cap / n; b.vz *= cap / n; }
  }
  // --- Springen
  b.coyote = b.onGround ? 0.1 : Math.max(0, b.coyote - dt);
  if (inp.jump && (b.onGround || b.coyote > 0)) {
    b.vy = M.jump * (mod.jump ?? 1); b.onGround = false; b.coyote = 0;
    if (b.slide > 0) { b.slide = 0; const k = 1.08; b.vx *= k; b.vz *= k; }
  }
  b.vy = Math.max(-M.terminal, b.vy - M.gravity * gMul * dt);
  // --- Kollisionsbewegung
  const wasGround = b.onGround, py = b.y;
  let moved = false;
  if (b.vx) { b.x += b.vx * dt; resolveH(w, b, 1, wasGround); moved = true; }
  if (b.vz) { b.z += b.vz * dt; resolveH(w, b, 2, wasGround); moved = true; }
  b.onGround = false;
  b.y += b.vy * dt;
  const list = w.query(b.x - r, b.y + 0.002, b.z - r, b.x + r, b.y + b.h, b.z + r);
  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    if (b.vy <= 0 && s.maxy - b.y < 0.6 + (-b.vy * dt)) { b.y = s.maxy; if (b.vy < -8) b.landed = -b.vy; b.vy = 0; b.onGround = true; }
    else if (b.vy > 0 && s.miny < b.y + b.h) { b.y = s.miny - b.h - EPS; b.vy = 0; }
  }
  // am Boden halten (Treppen abwärts)
  if (!b.onGround && wasGround && b.vy <= 0) {
    const g = w.groundBelow(b.x, b.y, b.z, r * 0.9, M.step);
    if (g !== null) { b.y = g; b.vy = 0; b.onGround = true; }
  }
  if (b.onGround) b.fall = 0; else if (b.vy < 0) b.fall += -b.vy * dt;
  const bd = w.bounds;
  b.x = clamp(b.x, bd.minX + r, bd.maxX - r); b.z = clamp(b.z, bd.minZ + r, bd.maxZ - r);
  return moved;
}

function resolveH(w, b, axis, wasGround) {
  const r = MOVE.radius;
  const list = w.query(b.x - r, b.y + 0.002, b.z - r, b.x + r, b.y + b.h, b.z + r);
  if (!list.length) return;
  // Stufe?
  let top = -Infinity;
  for (const s of list) if (s.maxy > top) top = s.maxy;
  if ((wasGround || b.onGround || b.coyote > 0) && top - b.y <= MOVE.step && b.vy <= 0.5 && !w.overlaps(b.x, top + EPS, b.z, r, b.h)) { b.y = top; b.onGround = true; return; }
  const v = axis === 1 ? b.vx : b.vz;
  for (const s of list) {
    if (axis === 1) b.x = v > 0 ? Math.min(b.x, s.minx - r - EPS) : Math.max(b.x, s.maxx + r + EPS);
    else b.z = v > 0 ? Math.min(b.z, s.minz - r - EPS) : Math.max(b.z, s.maxz + r + EPS);
  }
  if (axis === 1) b.vx = 0; else b.vz = 0;
}
