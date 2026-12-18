// Allgemeine Hilfsfunktionen (ohne DOM – läuft auch in Node für Tests)
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const TAU = Math.PI * 2;
export const dist2 = (ax, ay, bx, by) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by);
export const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
export function angDiff(a, b) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// Deterministischer Zufallsgenerator (Zustand = 1 Zahl, daher leicht zu speichern)
export class RNG {
  constructor(seed = 1) {
    this.s = (seed >>> 0) || 1;
  }
  next() {
    let a = (this.s = (this.s + 0x6d2b79f5) | 0);
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a, b) { return a + (b - a) * this.next(); }
  int(n) { return Math.floor(this.next() * n); }
  between(a, b) { return a + this.int(b - a + 1); }
  pick(arr) { return arr[this.int(arr.length)]; }
  chance(p) { return this.next() < p; }
  shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = this.int(i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
}

export const fmt = (n) => {
  n = Math.round(n);
  if (Math.abs(n) >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace('.0', '') + ' Mio';
  if (Math.abs(n) >= 1e4) return (n / 1e3).toFixed(1).replace('.0', '') + 'k';
  return String(n);
};
export const fmtTime = (s) => {
  s = Math.max(0, Math.ceil(s));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
};
export const hsl = (h, s, l) => `hsl(${Math.round(h) % 360},${Math.round(s)}%,${Math.round(l)}%)`;

// HSL → 0xRRGGBB
export function hslToHex(h, s, l) {
  h = ((h % 360) + 360) % 360; s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return (Math.round(f(0) * 255) << 16) | (Math.round(f(8) * 255) << 8) | Math.round(f(4) * 255);
}
export const hex = (n) => '#' + (n >>> 0).toString(16).padStart(6, '0');

// Tagesschlüssel / Wochen-/Saison-Berechnung (lokale Zeit, damit "täglich" für den Spieler stimmt)
export const dayNum = (d = Date.now()) => {
  const x = new Date(d);
  return Math.floor((Date.UTC(x.getFullYear(), x.getMonth(), x.getDate())) / 86400000);
};
export const weekNum = (d = Date.now()) => Math.floor((dayNum(d) + 3) / 7); // Wochen beginnen Montag
export const SEASON_DAYS = 30;
export const seasonNum = (d = Date.now()) => Math.floor(dayNum(d) / SEASON_DAYS);
export const seasonDay = (d = Date.now()) => dayNum(d) % SEASON_DAYS;
