// Shop: Tagesangebote, Wochenangebote, Kauf, Inventar, Ausrüstung
import { CATALOG, RARITY } from '../data/cosmetics.js';
import { Rng, hashStr } from '../shared/util.js';
import { dayKey, weekKey } from './dates.js';
import { grant } from './progress.js';

const pool = () => Object.values(CATALOG).filter((i) => i.src === 'shop');
/** 6 Tagesangebote (eines mit 30 % Rabatt), wechseln täglich */
export function dailyOffers(date = new Date()) {
  const rng = new Rng(hashStr('daily' + dayKey(date))); const all = pool(); const picks = []; const want = ['common', 'uncommon', 'uncommon', 'rare', 'rare', 'epic'];
  for (const r of want) { const c = all.filter((i) => i.rarity === r && !picks.includes(i)); if (c.length) picks.push(rng.pick(c)); }
  return picks.map((it, i) => ({ id: it.id, price: i === 1 ? Math.round(it.price * 0.7) : it.price, off: i === 1 ? 30 : 0 }));
}
/** 3 Wochen-Highlights (selten und besser, 20 % Rabatt) */
export function weeklyOffers(date = new Date()) {
  const rng = new Rng(hashStr('weekly' + weekKey(date))); const all = pool(); const picks = [];
  for (const r of ['rare', 'epic', 'legendary']) { const c = all.filter((i) => i.rarity === r && !picks.includes(i)); if (c.length) picks.push(rng.pick(c)); }
  return picks.map((it) => ({ id: it.id, price: Math.round(it.price * 0.8), off: 20 }));
}
export function buyItem(p, id, price) {
  const it = CATALOG[id]; if (!it) return { ok: false, err: 'Unbekannter Gegenstand' }; if (p.owned.includes(id)) return { ok: false, err: 'Bereits im Besitz' };
  price = price ?? it.price; if (it.src !== 'shop') return { ok: false, err: 'Nicht kaufbar' }; if (p.credits < price) return { ok: false, err: `Dir fehlen ${price - p.credits} Credits` };
  p.credits -= price; grant(p, id); p.stats.bought = (p.stats.bought || 0) + 1; return { ok: true, item: it };
}
export function buyWithTokens(p, id, tokens) { const it = CATALOG[id]; if (!it) return { ok: false, err: 'Unbekannt' }; if (p.owned.includes(id)) return { ok: false, err: 'Bereits im Besitz' }; if ((p.tokens || 0) < tokens) return { ok: false, err: 'Nicht genug Marken' }; p.tokens -= tokens; grant(p, id); return { ok: true, item: it }; }
/** Ausrüsten (prüft Besitz). type: wskin | char | emote | fx | frame | title */
export function equip(p, id, slot = 0) {
  const it = CATALOG[id]; if (!it || !p.owned.includes(id)) return { ok: false, err: 'Nicht im Besitz' }; const eq = p.eq;
  switch (it.type) {
    case 'wskin': eq.skins[it.w] = it.style; break;
    case 'char': eq.char = it.ref; break;
    case 'fx': eq.fx = it.ref; break;
    case 'frame': eq.frame = it.ref; break;
    case 'title': eq.title = it.ref; break;
    case 'emote': eq.emotes = eq.emotes.map((e, i) => (i === slot ? it.ref : e === it.ref ? null : e)); break;
    default: return { ok: false, err: 'Nicht ausrüstbar' };
  }
  return { ok: true };
}
export const rarityOf = (id) => RARITY[(CATALOG[id] || {}).rarity || 'common'];
/** Kosmetik-Daten, die ins Match mitgeschickt werden */
export function cosOf(p) { return { char: p.eq.char, fx: p.eq.fx, frame: p.eq.frame, title: p.eq.title, skins: { ...p.eq.skins }, emotes: p.eq.emotes.filter(Boolean) }; }
export function loadoutOf(p) { const l = p.loadouts[p.loadoutIdx] || p.loadouts[0]; return { primary: l.primary, secondary: l.secondary, melee: l.melee }; }
