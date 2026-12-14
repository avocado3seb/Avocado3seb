// Waffendaten (gemeinsam für Client, Bots und Server)
import { Rng, DEG } from './util.js';

const base = {
  head: 2.0, legs: 0.85, pellets: 1, burst: 0, burstGap: 0, spreadMove: 1.2, spreadAir: 3, bloom: 0.25, bloomMax: 2,
  recoilP: 1, recoilY: 0.3, recoilRec: 8, fo: [20, 50], minMul: 0.65, zoom: 0.8, adsTime: 0.18, speed: 1, equip: 0.4,
  range: 200, energy: false, price: 0, unlock: 1, tracer: 0xffd9a0, pump: false, scope: false,
};
function W(o) { return Object.freeze({ ...base, ...o, rate: 60 / o.rpm }); }

export const WEAPONS = {
  // --- Sturmgewehre ---
  vx7: W({ id: 'vx7', name: 'VX-7 Vanguard', cls: 'ar', slot: 'primary', mode: 'auto', dmg: 22, head: 1.8, rpm: 650, mag: 30, res: 150, reload: 2.0, spreadHip: 2.4, spreadAds: 0.3, recoilP: 0.85, recoilY: 0.35, fo: [24, 55], zoom: 0.8, desc: 'Verlässlicher Allrounder.', unlock: 1, price: 0,
    m: { len: 0.74, h: 0.12, barrel: 0.3, stock: 0.22, mag: 0.14, sight: 'dot' } }),
  hornet: W({ id: 'hornet', name: 'Hornet R3', cls: 'ar', slot: 'primary', mode: 'burst', burst: 3, burstGap: 0.26, dmg: 26, head: 2.0, rpm: 950, mag: 30, res: 150, reload: 2.1, spreadHip: 2.2, spreadAds: 0.2, recoilP: 0.7, recoilY: 0.2, fo: [30, 65], zoom: 0.75, desc: 'Präziser 3er-Feuerstoß.', unlock: 8, price: 1200,
    m: { len: 0.78, h: 0.12, barrel: 0.34, stock: 0.2, mag: 0.12, sight: 'scope' } }),
  bulwark: W({ id: 'bulwark', name: 'Bulwark 9', cls: 'ar', slot: 'primary', mode: 'auto', dmg: 33, head: 1.7, rpm: 420, mag: 25, res: 125, reload: 2.5, spreadHip: 2.8, spreadAds: 0.4, recoilP: 1.5, recoilY: 0.5, fo: [28, 60], zoom: 0.8, speed: 0.92, desc: 'Schwer, brutal, langsam.', unlock: 20, price: 2800,
    m: { len: 0.82, h: 0.15, barrel: 0.3, stock: 0.26, mag: 0.16, sight: 'iron', heavy: true } }),
  // --- MPs ---
  zipper: W({ id: 'zipper', name: 'Zipper-9', cls: 'smg', slot: 'primary', mode: 'auto', dmg: 15, head: 1.6, rpm: 950, mag: 32, res: 192, reload: 1.7, spreadHip: 3.0, spreadAds: 0.9, spreadMove: 0.6, recoilP: 0.5, recoilY: 0.4, fo: [12, 30], minMul: 0.5, zoom: 0.88, speed: 1.05, adsTime: 0.12, desc: 'Schnell, wendig, nah.', unlock: 3, price: 600,
    m: { len: 0.5, h: 0.11, barrel: 0.12, stock: 0.0, mag: 0.18, sight: 'dot' } }),
  stinger: W({ id: 'stinger', name: 'Stinger', cls: 'smg', slot: 'primary', mode: 'auto', dmg: 18, head: 1.7, rpm: 780, mag: 28, res: 168, reload: 1.8, spreadHip: 2.6, spreadAds: 0.6, spreadMove: 0.7, recoilP: 0.6, recoilY: 0.3, fo: [16, 38], minMul: 0.55, zoom: 0.86, speed: 1.03, desc: 'Ausgewogene MP mit Reichweite.', unlock: 14, price: 1500,
    m: { len: 0.56, h: 0.11, barrel: 0.16, stock: 0.12, mag: 0.2, sight: 'dot' } }),
  // --- Schrotflinten ---
  breaker: W({ id: 'breaker', name: 'Breaker 12', cls: 'sg', slot: 'primary', mode: 'pump', pump: true, pellets: 9, dmg: 12.5, head: 1.4, rpm: 75, mag: 6, res: 36, reload: 2.7, spreadHip: 5.2, spreadAds: 3.6, spreadMove: 0.8, recoilP: 4, recoilY: 0.8, fo: [5, 16], minMul: 0.08, zoom: 0.9, speed: 0.98, desc: 'Ein Schuss, ein Treffer – nahe.', unlock: 6, price: 1000,
    m: { len: 0.82, h: 0.1, barrel: 0.46, stock: 0.26, mag: 0.0, sight: 'iron', pump: true } }),
  scatter: W({ id: 'scatter', name: 'Scatter Q', cls: 'sg', slot: 'primary', mode: 'auto', pellets: 7, dmg: 8.5, head: 1.4, rpm: 230, mag: 10, res: 60, reload: 2.4, spreadHip: 6, spreadAds: 4.5, spreadMove: 0.8, recoilP: 2.2, recoilY: 0.7, fo: [4, 13], minMul: 0.08, zoom: 0.9, speed: 0.98, desc: 'Vollautomatische Nahkampfwalze.', unlock: 24, price: 2400,
    m: { len: 0.7, h: 0.13, barrel: 0.3, stock: 0.2, mag: 0.2, sight: 'iron', heavy: true } }),
  // --- Marksman / Scharfschützen ---
  longbow: W({ id: 'longbow', name: 'Longbow M2', cls: 'dmr', slot: 'primary', mode: 'semi', dmg: 48, head: 2.1, rpm: 270, mag: 12, res: 60, reload: 2.3, spreadHip: 3.4, spreadAds: 0.1, spreadMove: 2.2, recoilP: 1.7, recoilY: 0.3, fo: [40, 95], minMul: 0.8, zoom: 0.5, adsTime: 0.22, speed: 0.95, scope: false, desc: 'Halbautomatisches Präzisionsgewehr.', unlock: 10, price: 1800,
    m: { len: 0.9, h: 0.11, barrel: 0.42, stock: 0.24, mag: 0.1, sight: 'scope' } }),
  kestrel: W({ id: 'kestrel', name: 'Kestrel-X', cls: 'sniper', slot: 'primary', mode: 'bolt', dmg: 96, head: 2.6, rpm: 52, mag: 5, res: 25, reload: 3.2, spreadHip: 7, spreadAds: 0.0, spreadMove: 4, spreadAir: 6, recoilP: 3.5, recoilY: 0.6, fo: [80, 160], minMul: 1, zoom: 0.2, adsTime: 0.28, speed: 0.9, scope: true, tracer: 0xffffff, desc: 'Kopfschuss = Ausschalten.', unlock: 18, price: 3000,
    m: { len: 1.1, h: 0.1, barrel: 0.55, stock: 0.3, mag: 0.08, sight: 'bigscope' } }),
  horizon: W({ id: 'horizon', name: 'Horizon', cls: 'sniper', slot: 'primary', mode: 'semi', dmg: 62, head: 2.2, rpm: 160, mag: 8, res: 40, reload: 3.0, spreadHip: 6, spreadAds: 0.05, spreadMove: 4, spreadAir: 6, recoilP: 2.6, recoilY: 0.5, fo: [60, 140], minMul: 0.9, zoom: 0.22, adsTime: 0.26, speed: 0.9, scope: true, tracer: 0xffffff, desc: 'Selbstladender Scharfschütze.', unlock: 30, price: 3800,
    m: { len: 1.05, h: 0.12, barrel: 0.48, stock: 0.28, mag: 0.14, sight: 'bigscope' } }),
  thunder: W({ id: 'thunder', name: 'Thunder LMG', cls: 'lmg', slot: 'primary', mode: 'auto', dmg: 21, head: 1.6, rpm: 600, mag: 100, res: 200, reload: 4.6, spreadHip: 3.4, spreadAds: 0.7, recoilP: 0.75, recoilY: 0.5, fo: [24, 55], minMul: 0.6, zoom: 0.82, speed: 0.84, adsTime: 0.26, desc: '100 Schuss Dauerfeuer.', unlock: 34, price: 3400,
    m: { len: 0.9, h: 0.16, barrel: 0.34, stock: 0.24, mag: 0.26, sight: 'iron', heavy: true, box: true } }),
  // --- Energie ---
  photon: W({ id: 'photon', name: 'Photon Lance', cls: 'energy', slot: 'primary', mode: 'auto', energy: true, dmg: 19, head: 1.7, rpm: 640, mag: 40, res: 200, reload: 2.2, spreadHip: 2.0, spreadAds: 0.15, recoilP: 0.3, recoilY: 0.1, fo: [30, 70], minMul: 0.75, zoom: 0.8, tracer: 0x5ee8ff, desc: 'Fast rückstoßfreier Energiestrahl.', unlock: 16, price: 2200,
    m: { len: 0.7, h: 0.13, barrel: 0.3, stock: 0.15, mag: 0.0, sight: 'dot', energy: true } }),
  arc: W({ id: 'arc', name: 'Arc Caster', cls: 'energy', slot: 'primary', mode: 'semi', energy: true, pellets: 5, dmg: 15, head: 1.5, rpm: 120, mag: 8, res: 48, reload: 2.3, spreadHip: 4.2, spreadAds: 2.6, recoilP: 2.2, recoilY: 0.5, fo: [8, 22], minMul: 0.15, zoom: 0.88, tracer: 0xc78bff, desc: 'Energie-Schrot mit Blitzen.', unlock: 28, price: 2600,
    m: { len: 0.62, h: 0.15, barrel: 0.24, stock: 0.1, mag: 0.0, sight: 'iron', energy: true, heavy: true } }),
  // --- Pistolen ---
  pocket9: W({ id: 'pocket9', name: 'Pocket-9', cls: 'pistol', slot: 'secondary', mode: 'semi', dmg: 20, head: 1.9, rpm: 420, mag: 15, res: 90, reload: 1.3, spreadHip: 2.0, spreadAds: 0.5, spreadMove: 0.8, recoilP: 1.2, recoilY: 0.3, fo: [14, 38], minMul: 0.5, zoom: 0.9, speed: 1.05, adsTime: 0.1, equip: 0.25, desc: 'Zuverlässige Seitenwaffe.', unlock: 1, price: 0,
    m: { len: 0.28, h: 0.11, barrel: 0.1, stock: 0, mag: 0.08, sight: 'iron', pistol: true } }),
  marshal: W({ id: 'marshal', name: 'Marshal .45', cls: 'pistol', slot: 'secondary', mode: 'semi', dmg: 46, head: 2.1, rpm: 190, mag: 7, res: 42, reload: 1.9, spreadHip: 2.4, spreadAds: 0.2, spreadMove: 1.2, recoilP: 2.5, recoilY: 0.6, fo: [18, 45], minMul: 0.55, zoom: 0.88, speed: 1.03, equip: 0.3, desc: 'Schwerer Revolver-Feeling.', unlock: 12, price: 1400,
    m: { len: 0.32, h: 0.12, barrel: 0.14, stock: 0, mag: 0.0, sight: 'iron', pistol: true, revolver: true } }),
  viper: W({ id: 'viper', name: 'Viper', cls: 'pistol', slot: 'secondary', mode: 'auto', dmg: 12, head: 1.6, rpm: 820, mag: 20, res: 120, reload: 1.6, spreadHip: 3.4, spreadAds: 1.2, spreadMove: 0.7, recoilP: 0.5, recoilY: 0.4, fo: [10, 24], minMul: 0.45, zoom: 0.9, speed: 1.06, equip: 0.25, desc: 'Vollautomatische Maschinenpistole.', unlock: 22, price: 1900,
    m: { len: 0.3, h: 0.1, barrel: 0.1, stock: 0, mag: 0.14, sight: 'iron', pistol: true } }),
  // --- Nahkampf ---
  knife: W({ id: 'knife', name: 'Combat Knife', cls: 'melee', slot: 'melee', mode: 'melee', dmg: 45, head: 1, rpm: 150, mag: Infinity, res: 0, reload: 0, spreadHip: 0, spreadAds: 0, melee: 2.3, back: 3.4, speed: 1.12, equip: 0.25, desc: 'Von hinten tödlich.', unlock: 1, price: 0,
    m: { len: 0.3, h: 0.04, blade: true } }),
  edge: W({ id: 'edge', name: 'Energy Edge', cls: 'melee', slot: 'melee', mode: 'melee', energy: true, dmg: 55, head: 1, rpm: 130, mag: Infinity, res: 0, reload: 0, spreadHip: 0, spreadAds: 0, melee: 2.5, back: 3, speed: 1.1, equip: 0.3, tracer: 0x5ee8ff, desc: 'Plasmaklinge, größere Reichweite.', unlock: 26, price: 2000,
    m: { len: 0.42, h: 0.05, blade: true, energy: true } }),
};
export const WEAPON_LIST = Object.values(WEAPONS);
export const PRIMARIES = WEAPON_LIST.filter((w) => w.slot === 'primary');
export const SECONDARIES = WEAPON_LIST.filter((w) => w.slot === 'secondary');
export const MELEES = WEAPON_LIST.filter((w) => w.slot === 'melee');
export const DEFAULT_LOADOUT = { primary: 'vx7', secondary: 'pocket9', melee: 'knife' };
export const GUNGAME_ORDER = ['pocket9', 'marshal', 'viper', 'zipper', 'stinger', 'scatter', 'breaker', 'vx7', 'hornet', 'bulwark', 'photon', 'longbow', 'kestrel', 'knife'];
export const CLASS_NAMES = { ar: 'Sturmgewehr', smg: 'MP', sg: 'Schrotflinte', dmr: 'Marksman', sniper: 'Scharfschütze', lmg: 'MG', energy: 'Energie', pistol: 'Pistole', melee: 'Nahkampf' };

/** Streuung in Grad für den aktuellen Zustand. st: {ads, moving(0..1), air, crouch, bloom} */
export function spreadDeg(w, st) {
  let s = st.ads ? w.spreadAds : w.spreadHip;
  s += w.spreadMove * (st.moving || 0);
  if (st.air) s += w.spreadAir;
  if (st.crouch) s *= 0.75;
  s += Math.min(w.bloomMax, st.bloom || 0) * (st.ads ? 0.4 : 1) * w.bloom;
  return Math.max(0, s);
}
/** Deterministische Schrotkugel-Richtung aus Seed; dir normiert. */
export function pelletDir(dir, seed, i, spread) {
  if (!spread) return { x: dir.x, y: dir.y, z: dir.z };
  const r = new Rng((seed * 131 + i * 7919) >>> 0);
  const a = r.next() * Math.PI * 2, m = Math.sqrt(r.next()) * spread * DEG;
  // Orthonormalbasis um dir
  let ux = 0, uy = 1, uz = 0;
  if (Math.abs(dir.y) > 0.99) { ux = 1; uy = 0; }
  let rx = uy * dir.z - uz * dir.y, ry = uz * dir.x - ux * dir.z, rz = ux * dir.y - uy * dir.x;
  let l = Math.hypot(rx, ry, rz) || 1; rx /= l; ry /= l; rz /= l;
  const vx = dir.y * rz - dir.z * ry, vy = dir.z * rx - dir.x * rz, vz = dir.x * ry - dir.y * rx;
  const ox = Math.tan(m) * Math.cos(a), oy = Math.tan(m) * Math.sin(a);
  let x = dir.x + rx * ox + vx * oy, y = dir.y + ry * ox + vy * oy, z = dir.z + rz * ox + vz * oy;
  l = Math.hypot(x, y, z) || 1;
  return { x: x / l, y: y / l, z: z / l };
}
export function damageAt(w, dist, zone) {
  const [a, b] = w.fo;
  const f = dist <= a ? 1 : dist >= b ? w.minMul : 1 + (w.minMul - 1) * ((dist - a) / (b - a));
  const z = zone === 'head' ? w.head : zone === 'legs' ? w.legs : 1;
  return w.dmg * f * z;
}
