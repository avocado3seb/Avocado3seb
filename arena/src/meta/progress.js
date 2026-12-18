// Fortschritt: Level (bis 500), XP, Level-Belohnungen, Waffenfreischaltung
import { WEAPONS, WEAPON_LIST } from '../shared/weapons.js';
import { CATALOG } from '../data/cosmetics.js';

export const MAX_LEVEL = 500;
/** XP, die von Level l auf l+1 nötig sind */
export const xpNeed = (l) => Math.round(200 + 6 * l + 0.01 * l * l);
export function totalXpTo(level) { let s = 0; for (let l = 1; l < level; l++) s += xpNeed(l); return s; }
export const LEVEL_FRAMES = { 10: 'terracotta', 20: 'avocado', 30: 'azure', 50: 'violet', 100: 'gold', 150: 'neon', 200: 'flame', 300: 'diamond', 500: 'elite' };
export const LEVEL_TITLES = { 100: 'level100', 250: 'level250', 500: 'level500' };
export const levelReward = (l) => ({ credits: 40 + Math.min(l, 200) + (l % 10 === 0 ? 200 : 0) + (l % 50 === 0 ? 500 : 0), frame: LEVEL_FRAMES[l] || null, title: LEVEL_TITLES[l] || null });

/** Waffen, die ab diesem Level kostenlos (price 0) automatisch freigeschaltet sind */
export function syncWeapons(p) {
  for (const w of WEAPON_LIST) if (!p.weapons.includes(w.id) && w.price === 0 && p.level >= w.unlock) p.weapons.push(w.id);
}
export const weaponState = (p, id) => { const w = WEAPONS[id]; if (p.weapons.includes(id)) return 'owned'; if (p.level < w.unlock) return 'locked'; return 'buyable'; };
export function buyWeapon(p, id) {
  const w = WEAPONS[id]; if (!w) return { ok: false, err: 'Unbekannte Waffe' }; if (p.weapons.includes(id)) return { ok: false, err: 'Bereits freigeschaltet' };
  if (p.level < w.unlock) return { ok: false, err: `Ab Level ${w.unlock}` }; if (p.credits < w.price) return { ok: false, err: 'Nicht genug Credits' };
  p.credits -= w.price; p.weapons.push(id); return { ok: true };
}

/** XP gutschreiben; Level-Ups geben Credits, Rahmen und Titel */
export function addXp(p, amount) {
  amount = Math.max(0, Math.round(amount)); const ups = []; let credits = 0; const startLevel = p.level;
  if (p.level >= MAX_LEVEL) { p.xp = 0; return { gained: amount, ups, credits, startLevel }; }
  p.xp += amount;
  while (p.level < MAX_LEVEL && p.xp >= xpNeed(p.level)) {
    p.xp -= xpNeed(p.level); p.level++; const r = levelReward(p.level); p.credits += r.credits; credits += r.credits;
    if (r.frame) grant(p, 'frame:' + r.frame); if (r.title) grant(p, 'title:' + r.title); ups.push({ level: p.level, ...r });
  }
  if (p.level >= MAX_LEVEL) p.xp = 0;
  syncWeapons(p); return { gained: amount, ups, credits, startLevel };
}
export function grant(p, id) { if (CATALOG[id] && !p.owned.includes(id)) { p.owned.push(id); return true; } return false; }
export const owns = (p, id) => p.owned.includes(id);
