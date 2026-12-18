// Saisonale Ereignisse (jährlich wiederkehrend, nach Datum), Wochenend-Bonus, Wochenmodus
import { CATALOG, RARITY } from '../data/cosmetics.js';
import { Rng, hashStr } from '../shared/util.js';
import { dayKey } from './dates.js';

export const EVENTS = [
  { id: 'winter', name: 'Wintergipfel', icon: '❄', color: '#8fd3ff', from: [12, 10], to: [1, 6], mult: 1.5, desc: 'Frostige Karten, doppelte Marken und exklusive Eis-Items.' },
  { id: 'spring', name: 'Frühlingsfest', icon: '✿', color: '#9bbf3c', from: [3, 18], to: [4, 5], mult: 1.5, desc: 'Avocado-Blüte: mehr XP und Marken.' },
  { id: 'summer', name: 'Sonnenwende', icon: '☀', color: '#ffb347', from: [6, 14], to: [7, 2], mult: 1.5, desc: 'Sommerhitze – mehr XP für Strandkarten.' },
  { id: 'fall', name: 'Nacht der Neonschatten', icon: '☾', color: '#b36bff', from: [10, 24], to: [11, 3], mult: 1.75, desc: 'Neon-Nächte mit 75 % Bonus-XP.' },
  { id: 'anniv', name: 'Avocado-Geburtstag', icon: '★', color: '#d97757', from: [8, 14], to: [8, 24], mult: 2, desc: 'Doppelte XP für alle.' },
];
const inRange = (d, ev) => { const m = d.getMonth() + 1, day = d.getDate(); const a = ev.from[0] * 100 + ev.from[1], b = ev.to[0] * 100 + ev.to[1], x = m * 100 + day; return a <= b ? x >= a && x <= b : x >= a || x <= b; };
export const activeEvent = (d = new Date()) => EVENTS.find((e) => inRange(d, e)) || null;
export function upcomingEvent(d = new Date()) {
  const y = d.getFullYear(); let best = null, bd = 1e12;
  for (const e of EVENTS) for (const yy of [y, y + 1]) { const s = new Date(yy, e.from[0] - 1, e.from[1]); if (s > d && s - d < bd) { bd = s - d; best = { ...e, in: Math.ceil((s - d) / 86400000) }; } }
  return best;
}
export const isWeekend = (d = new Date()) => d.getDay() === 0 || d.getDay() === 6;
/** XP-Multiplikator: Ereignis (falls aktiv) und Wochenende (nicht kumulativ, das Größere zählt) */
export function xpMultiplier(d = new Date()) { const e = activeEvent(d); return Math.max(e ? e.mult : 1, isWeekend(d) ? 1.25 : 1); }
export function multiplierLabel(d = new Date()) { const e = activeEvent(d); const m = xpMultiplier(d); if (m <= 1) return ''; return e && e.mult >= (isWeekend(d) ? 1.25 : 1) ? `${e.name}: ×${m} XP` : `Wochenend-Bonus: ×${m} XP`; }
const TOKEN_PRICE = { common: 30, uncommon: 60, rare: 120, epic: 220, legendary: 400 };
/** Ereignis-Shop: Items gegen Marken (3 pro Ereignis, deterministisch) */
export function eventShop(ev, year = new Date().getFullYear()) {
  if (!ev) return [];
  const pool = Object.values(CATALOG).filter((i) => i.src === 'shop' && (i.type === 'wskin' || i.type === 'char' || i.type === 'fx' || i.type === 'emote'));
  const rng = new Rng(hashStr(ev.id + year)); const picks = []; const want = ['rare', 'epic', 'legendary', 'rare', 'uncommon'];
  for (const r of want) { const cand = pool.filter((i) => i.rarity === r && !picks.find((p) => p.id === i.id)); if (cand.length) { const it = rng.pick(cand); picks.push({ id: it.id, tokens: TOKEN_PRICE[r] }); } }
  return picks;
}
export function weeklyMode(d = new Date()) { return d; }
export { dayKey, RARITY };
