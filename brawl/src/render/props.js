// Modelle für alles außer Brawler: Türme, Begleiter, Minions, Bosse, Tresore, Pickups, Ball, Flaggen, Tore
import * as THREE from 'three';
import { sph, box, cyl, cone, tor, cap, oct, dod, pos, grp, outline, mat } from './models.js';

const rim = (r, c, o = 0.9) => { const m = new THREE.Mesh(new THREE.RingGeometry(r * 0.88, r, 40), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, side: THREE.DoubleSide, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = 0.03; return m; };
export const groundRing = rim;
export const groundDisc = (r, c, o = 0.25) => { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = 0.025; return m; };
export const TEAM_COL = [0x3b8cff, 0xff4d4d, 0x35d07f, 0xffc233, 0xb25cff, 0xff8a3c, 0x2ee6d6, 0xff6fb1, 0xa0a8b8, 0xe0e0e0];

// ---- Türme / Begleiter / Minions -----------------------------------------------------------------
export function makeTurret(e) {
  const c = e.color || 0x8a94a6;
  const base = cyl(0.5, 0.62, 0.3, 0x4a5163, { m: 0.5 }); base.position.y = 0.15;
  const head = new THREE.Group(); head.position.y = 0.55;
  head.add(sph(0.38, c, { m: 0.3 }), pos(box(0.55, 0.14, 0.14, 0x30343c, { m: 0.6 }), 0.45, 0, 0), pos(cyl(0.05, 0.05, 0.1, 0xffe14a, { e: 1 }), 0.74, 0, 0, 0, 0, Math.PI / 2));
  const g = grp(base, head); g.userData.head = head;
  return { root: g, turn: head, scale: 1 };
}
export function makePet(e) {
  const c = e.color || 0xffc233;
  const body = sph(0.32, c); body.scale.set(1.1, 0.9, 1); body.position.y = 0.35; outline(body);
  const g = grp(body);
  for (const s of [-1, 1]) { g.add(pos(cone(0.09, 0.2, c, {}, 4), 0.1, 0.72, s * 0.2)); g.add(pos(sph(0.07, 0xffffff), 0.3, 0.45, s * 0.14)); g.add(pos(sph(0.035, 0x111111), 0.35, 0.45, s * 0.14)); }
  g.add(pos(sph(0.07, 0xff6f91), 0.36, 0.34, 0));
  return { root: g, bob: 0.06, scale: 1 };
}
const MINION_LOOK = {
  Rempler: (c) => { const b = box(0.7, 0.6, 0.6, c); b.position.y = 0.4; return [b, [-1, 1].map((s) => pos(cone(0.1, 0.25, 0xffffff), 0.3, 0.72, s * 0.22))]; },
  Schütze: (c) => { const b = cyl(0.3, 0.38, 0.7, c); b.position.y = 0.4; return [b, [pos(box(0.5, 0.1, 0.1, 0x2a2e38), 0.4, 0.5, 0.25)]]; },
  Koloss: (c) => { const b = sph(0.55, c); b.position.y = 0.6; b.scale.y = 1.1; return [b, [-1, 1].map((s) => pos(sph(0.25, c), 0, 0.5, s * 0.6))]; },
  Bomber: (c) => { const b = sph(0.38, c); b.position.y = 0.42; return [b, [pos(cyl(0.02, 0.02, 0.25, 0x333333), 0, 0.9, 0), pos(sph(0.07, 0xff4a2a, { e: 1 }), 0, 1.05, 0)]]; },
  Magier: (c) => { const b = cone(0.4, 0.95, c); b.position.y = 0.5; return [b, [pos(cone(0.25, 0.4, 0x3b1a66), 0, 1.15, 0), pos(sph(0.08, 0xffe14a, { e: 1 }), 0.4, 0.7, 0.2)]]; },
};
export function makeMinion(e) {
  const mk = MINION_LOOK[e.name] || MINION_LOOK.Rempler;
  const [body, extras] = mk(e.color || 0xd96b4a);
  const g = grp(body, ...extras);
  g.add(pos(sph(0.07, 0xffffff), 0.3, 0.6, 0.14), pos(sph(0.07, 0xffffff), 0.3, 0.6, -0.14), pos(sph(0.035, 0x111111), 0.36, 0.6, 0.14), pos(sph(0.035, 0x111111), 0.36, 0.6, -0.14));
  g.scale.setScalar(e.big || 1);
  return { root: g, bob: 0.05, scale: 1 };
}
export function makeSiegeBot(e) {
  const b = box(0.9, 0.6, 0.9, 0xffa030, { m: 0.3 }); b.position.y = 0.55; outline(b);
  const g = grp(b, pos(cyl(0.3, 0.3, 0.3, 0x5a6275), 0, 0.98, 0), pos(sph(0.18, 0xff3a2a, { e: 1 }), 0.3, 1.1, 0));
  for (const x of [-0.3, 0.3]) for (const z of [-0.4, 0.4]) g.add(pos(cyl(0.13, 0.13, 0.12, 0x2a2e38), x, 0.13, z, Math.PI / 2, 0, 0));
  g.scale.setScalar(e.big || 1);
  return { root: g, bob: 0.03, scale: 1 };
}

// ---- Tresor, Basis, Zielscheibe, Truhe -----------------------------------------------------------
export function makeSafe(e) {
  const c = TEAM_COL[e.team] ?? 0x888888;
  const b = box(1.7, 1.5, 1.7, 0x7d8596, { m: 0.7, r: 0.35 }); b.position.y = 0.75; outline(b, 1.04);
  const g = grp(b, pos(box(0.1, 1.1, 1.2, 0x5b6375, { m: 0.7 }), 0.88, 0.75, 0), pos(cyl(0.3, 0.3, 0.1, 0xffd23c, { m: 0.8 }), 0.93, 0.75, 0, 0, 0, Math.PI / 2), pos(box(1.8, 0.14, 1.8, c, { e: 0.5 }), 0, 1.55, 0));
  return { root: g, scale: 1 };
}
export function makeBase(e) {
  const c = TEAM_COL[e.team] ?? 0x888888;
  const g = grp(pos(cyl(1.1, 1.3, 0.5, 0x6b7280, { m: 0.4 }), 0, 0.25, 0), pos(cyl(0.7, 0.9, 0.9, c, { e: 0.2 }), 0, 0.95, 0), pos(sph(0.55, 0xffffff, { e: 0.7, t: 0.9 }), 0, 1.75, 0), pos(tor(0.95, 0.07, c, { e: 0.8 }), 0, 0.55, 0, Math.PI / 2, 0, 0));
  return { root: g, spin: 0.6, scale: 1 };
}
export function makeDummy(e) {
  const r = e.r;
  const g = grp(pos(cyl(r * 0.9, r, 0.2, 0x6b4a2a), 0, 0.1, 0), pos(cyl(r * 0.55, r * 0.65, r * 2.2, 0xe8d9b0), 0, r * 1.2, 0));
  for (const [rr, col] of [[0.5, 0xff4a4a], [0.33, 0xffffff], [0.16, 0xff4a4a]]) g.add(pos(cyl(r * rr * 1.2, r * rr * 1.2, 0.04, col), r * 0.6, r * 1.5, 0, 0, 0, Math.PI / 2));
  return { root: g, scale: 1 };
}
export function makeChest(e) {
  const g = grp(pos(box(1.0, 0.55, 0.7, 0x9a6a2a), 0, 0.3, 0), pos(cyl(0.35, 0.35, 1.0, 0xb27a30), 0, 0.62, 0, 0, 0, Math.PI / 2), pos(box(0.12, 0.3, 0.74, 0xffd23c, { m: 0.8 }), 0, 0.5, 0), pos(sph(0.08, 0xffd23c, { e: 0.8 }), 0.36, 0.55, 0));
  g.children[1].scale.z = 0.95;
  return { root: g, scale: 1 };
}

// ---- Bosse ---------------------------------------------------------------------------------------
export function makeBoss(e) {
  const B = e.boss, c = B.color, a = B.proj, r = e.r;
  const g = new THREE.Group(); let head = null;
  const eyes = (x, y, z, s = 1) => { for (const k of [-1, 1]) g.add(pos(sph(0.2 * s, 0xffffff), x, y, z * k), pos(sph(0.1 * s, 0x220000), x + 0.12 * s, y, z * k)); };
  const sc = r / 2.2;
  switch (B.key) {
    case 'robot': g.add(pos(box(2.4, 2.2, 2.2, c, { m: 0.6, r: 0.3 }), 0, 1.7, 0), pos(box(1.4, 1.0, 1.4, 0xdfe6f0, { m: 0.5 }), 0, 3.3, 0), pos(box(0.1, 0.5, 1.1, 0x00e5ff, { e: 1 }), 0.72, 3.3, 0), pos(cyl(0.05, 0.05, 0.9, 0x666666), 0, 4.2, 0), pos(sph(0.15, a, { e: 1 }), 0, 4.7, 0)); for (const s of [-1, 1]) g.add(pos(cyl(0.45, 0.45, 1.8, 0x4a5163, { m: 0.6 }), 0.2, 1.7, s * 1.7, Math.PI / 2 * 0 + 0.3, 0, 0), pos(box(1.0, 1.0, 1.0, 0x30343c), 0, 0.5, s * 0.8)); break;
    case 'dragon': g.add(pos(sph(1.6, c), 0, 1.7, 0), pos(sph(1.1, c), 1.7, 2.6, 0), pos(box(0.9, 0.5, 0.7, c), 2.7, 2.4, 0), pos(cone(0.35, 1.4, 0xffe9a0), -1.9, 1.3, 0, 0, 0, Math.PI / 2 + 0.2)); for (const s of [-1, 1]) g.add(pos(box(0.1, 1.8, 2.2, 0x8a2a1a, { side: 1 }), -0.3, 2.9, s * 2.2, s * 0.6, 0, 0), pos(cone(0.18, 0.9, 0xfff0c8), 1.9, 3.4, s * 0.5), pos(sph(0.16, 0xffe14a, { e: 1 }), 2.3, 2.9, s * 0.4)); for (let i = 0; i < 5; i++) g.add(pos(cone(0.15, 0.5, a), -1.2 + i * 0.6, 3.2 - Math.abs(i - 2) * 0.2, 0)); break;
    case 'giant': g.add(pos(sph(1.7, c, { t: 0.95 }), 0, 2.2, 0), pos(sph(1.0, c, { t: 0.95 }), 0.3, 4.1, 0)); for (const s of [-1, 1]) g.add(pos(cap(0.55, 1.6, c), 0, 0.9, s * 0.9), pos(cap(0.45, 2.0, c), 0.3, 2.6, s * 2.0, 0.4 * s, 0, 0)); g.add(pos(cone(0.25, 0.6, 0xffffff), 0, 5.2, 0.3), pos(cone(0.25, 0.6, 0xffffff), 0, 5.2, -0.3)); eyes(1.1, 4.3, 0.4, 1); break;
    case 'space': g.add(pos(sph(2.0, c, { m: 0.4 }), 0, 2.6, 0), pos(sph(1.0, 0xffffff), 1.5, 2.7, 0), pos(sph(0.55, a, { e: 1 }), 2.1, 2.7, 0), pos(tor(2.6, 0.14, a, { e: 0.8 }), 0, 2.6, 0, Math.PI / 2, 0, 0.3)); break;
    case 'plant': g.add(pos(cyl(0.8, 1.2, 2.4, 0x2a8a3a), 0, 1.2, 0), pos(sph(1.6, c), 0.2, 3.0, 0), pos(sph(1.1, 0xff5a9a), 1.2, 3.1, 0)); for (let i = 0; i < 8; i++) { const an = (i / 8) * Math.PI * 2; g.add(pos(cone(0.3, 1.1, 0xffd0e0), 1.5 + Math.cos(an) * 0.2, 3.1 + Math.sin(an) * 1.0, Math.cos(an + 1) * 1.0, 0, 0, an)); } for (const s of [-1, 1]) g.add(pos(cap(0.3, 2.4, 0x2fa04a), -0.2, 0.7, s * 1.8, 0.9 * s, 0, 0)); break;
    case 'pirate': g.add(pos(cyl(1.5, 1.2, 2.2, c), 0, 1.1, 0), pos(sph(1.0, 0xe8c9a0), 0, 3.0, 0), pos(box(2.8, 0.2, 1.6, 0x1a1a22), 0, 3.8, 0), pos(sph(0.8, 0x1a1a22), 0, 3.9, 0), pos(sph(0.12, 0xffffff), 0.9, 3.9, 0)); for (const s of [-1, 1]) g.add(pos(cyl(0.3, 0.4, 1.8, 0x2a2e38, { m: 0.7 }), 0.8, 1.9, s * 1.8, 0, 0, Math.PI / 2 - 0.3)); g.add(pos(cone(0.2, 0.5, 0xffd060), 1.1, 3.1, 0.6)); break;
    case 'mage': g.add(pos(cone(1.7, 3.4, c), 0, 1.7, 0), pos(sph(0.9, 0xe8c9a0), 0, 3.6, 0), pos(cone(1.1, 2.0, 0x5b2fc0), 0, 5.0, 0, 0, 0, 0.15), pos(cyl(0.1, 0.1, 4.2, 0x6b4a2a), 1.6, 2.1, 0.8), pos(sph(0.45, a, { e: 1 }), 1.6, 4.4, 0.8), pos(tor(0.9, 0.1, a, { e: 1 }), 0, 3.4, 0, Math.PI / 2, 0, 0)); break;
    case 'mech': g.add(pos(box(3.0, 1.8, 2.4, c, { m: 0.6, r: 0.4 }), 0, 3.3, 0), pos(box(1.2, 0.8, 1.2, 0xaab4c4, { m: 0.6 }), 0.4, 4.7, 0), pos(box(0.1, 0.3, 0.9, 0xff3a2a, { e: 1 }), 1.0, 4.7, 0)); for (const s of [-1, 1]) g.add(pos(box(0.9, 2.6, 0.9, 0x4a5163, { m: 0.6 }), 0, 1.3, s * 1.1), pos(box(1.4, 0.4, 1.2, 0x30343c), 0.3, 0.2, s * 1.1), pos(cyl(0.35, 0.35, 2.2, 0x30343c, { m: 0.7 }), 1.4, 3.4, s * 1.7, 0, 0, Math.PI / 2)); break;
    case 'mystery': g.add(pos(cone(1.9, 4.2, c, { t: 0.92 }), 0, 2.1, 0), pos(sph(1.0, 0x120a22), 0, 4.2, 0)); for (const s of [-1, 1]) g.add(pos(sph(0.2, a, { e: 1.2 }), 0.85, 4.3, s * 0.35)); for (let i = 0; i < 6; i++) g.add(pos(sph(0.25, a, { e: 1, t: 0.8 }), Math.cos(i) * 2.4, 2.6 + Math.sin(i * 1.7), Math.sin(i) * 2.4)); g.userData.orbit = true; break;
    default: /* golem */ g.add(pos(dod(1.7, c), 0, 2.4, 0), pos(dod(1.0, c), 0.5, 4.0, 0), pos(box(0.1, 0.25, 0.8, a, { e: 1 }), 1.35, 4.0, 0)); for (const s of [-1, 1]) g.add(pos(dod(0.9, c), 0, 1.0, s * 1.2), pos(dod(0.8, c), 0.4, 2.4, s * 2.3)); for (let i = 0; i < 5; i++) g.add(pos(sph(0.12, a, { e: 1 }), 1.35, 1.8 + i * 0.3, (i % 2 ? 0.3 : -0.3))); break;
  }
  g.scale.setScalar(sc);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { root: g, bob: 0.08, scale: 1 };
}

// ---- Pickups -------------------------------------------------------------------------------------
const PK = {
  cube: () => box(0.42, 0.42, 0.42, 0x3ddc5c, { e: 0.5 }), cube2: () => box(0.42, 0.42, 0.42, 0xffd23c, { e: 0.6 }),
  heal: () => grp(box(0.5, 0.16, 0.16, 0xff4a5a, { e: 0.6 }), box(0.16, 0.5, 0.16, 0xff4a5a, { e: 0.6 })),
  speed: () => cone(0.26, 0.5, 0x4ac8ff, { e: 0.7 }, 3), shield: () => oct(0.3, 0x66ccff, { e: 0.7, t: 0.9 }),
  power: () => oct(0.3, 0xff6a2a, { e: 0.8 }), ammo: () => cyl(0.14, 0.14, 0.5, 0xffd23c, { e: 0.6 }), super: () => oct(0.3, 0xffe14a, { e: 1 }),
  gem: () => oct(0.28, 0xb25cff, { e: 0.9, r: 0.2 }), star: () => oct(0.4, 0xffd23c, { e: 1 }), coin: () => cyl(0.22, 0.22, 0.06, 0xffd23c, { e: 0.6, m: 0.8 }), jewel: () => oct(0.3, 0xff5de0, { e: 0.9 }),
};
export function makePickup(kind) {
  const m = (PK[kind] || PK.cube)();
  if (kind === 'coin') m.rotation.x = Math.PI / 2;
  if (kind === 'speed') m.rotation.z = -Math.PI / 2;
  const g = grp(m); m.castShadow = false;
  g.add(groundDisc(0.35, 0xffffff, 0.2));
  return { root: g, inner: m };
}

// ---- Ball, Flaggen, Tore ---------------------------------------------------------------------------
export function makeBall(sport) {
  const col = sport === 'basket' ? 0xff8a2a : sport === 'volley' ? 0xfff2c0 : 0xffffff;
  const b = sph(sport === 'volley' ? 0.55 : 0.5, col, { r: 0.4 }); outline(b, 1.05);
  const g = grp(b);
  if (sport === 'soccer') for (const [x, y, z] of [[0.5, 0, 0], [-0.5, 0, 0], [0, 0.5, 0], [0, -0.5, 0], [0, 0, 0.5], [0, 0, -0.5]]) g.add(pos(sph(0.18, 0x222222), x, y, z));
  else g.add(pos(tor(0.5, 0.012, 0x3a2a1a), 0, 0, 0), pos(tor(0.5, 0.012, 0x3a2a1a), 0, 0, 0, Math.PI / 2, 0, 0));
  return { root: g, ball: b };
}
export function makeFlag(team) {
  const c = TEAM_COL[team];
  const g = grp(pos(cyl(0.05, 0.05, 2.2, 0xd0d4dc, { m: 0.6 }), 0, 1.1, 0), pos(box(0.04, 0.7, 1.0, c, { e: 0.3, side: 1 }), 0.02, 1.85, 0.5), pos(sph(0.1, 0xffd23c), 0, 2.25, 0));
  g.add(pos(cyl(0.5, 0.5, 0.08, c, { e: 0.3 }), 0, 0.04, 0));
  return { root: g, cloth: g.children[1] };
}
export function makeGoal(team, hw, side) {
  const c = TEAM_COL[team];
  const g = new THREE.Group();
  for (const s of [-1, 1]) g.add(pos(cyl(0.12, 0.12, 1.8, 0xffffff), 0, 0.9, s * hw));
  g.add(pos(cyl(0.12, 0.12, hw * 2, 0xffffff), 0, 1.8, 0, Math.PI / 2, 0, 0));
  const net = box(0.04, 1.7, hw * 2, 0xffffff, { t: 0.25 }); net.position.set(side * -1.1, 0.9, 0); g.add(net);
  g.add(pos(box(2.2, 0.05, hw * 2, c, { e: 0.5, t: 0.6 }), side * -1.0, 0.03, 0));
  return { root: g };
}
export function makeHoop(team) {
  const c = TEAM_COL[team];
  const g = grp(pos(cyl(0.1, 0.12, 3.0, 0xd0d4dc, { m: 0.5 }), 0, 1.5, 0), pos(box(0.08, 1.0, 1.5, 0xffffff, { t: 0.85 }), 0.2, 3.0, 0), pos(tor(0.55, 0.05, 0xff5a2a, { e: 0.6 }), 0.9, 2.7, 0, Math.PI / 2, 0, 0), pos(cyl(0.45, 0.3, 0.5, 0xffffff, { t: 0.4 }), 0.9, 2.4, 0), pos(cyl(1.1, 1.1, 0.05, c, { e: 0.4, t: 0.5 }), 0.0, 0.03, 0));
  return { root: g };
}
export function makeCheckpoint(finish) {
  const c = finish ? 0xffffff : 0xffd23c;
  const g = grp(pos(cyl(0.1, 0.1, 2.6, c, { e: 0.5 }), 0, 1.3, -1.6), pos(cyl(0.1, 0.1, 2.6, c, { e: 0.5 }), 0, 1.3, 1.6), pos(box(0.14, 0.4, 3.4, finish ? 0x222222 : c, { e: 0.5 }), 0, 2.7, 0));
  return { root: g };
}
