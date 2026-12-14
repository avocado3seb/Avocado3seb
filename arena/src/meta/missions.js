// Missionen: täglich, wöchentlich, monatlich, Ereignis. Deterministisch nach Datum.
import { Rng, hashStr } from '../shared/util.js';
import { dayKey, weekKey, monthKey } from './dates.js';
import { activeEvent } from './events.js';

const T = (id, stat, goals, text, kind = 'sum') => ({ id, stat, goals, text, kind });
export const TEMPLATES = [
  T('kills', 'kills', [20, 30, 40], 'Schalte {n} Gegner aus'), T('hs', 'headshots', [6, 10, 15], 'Erziele {n} Kopftreffer'), T('wins', 'wins', [1, 2, 3], 'Gewinne {n} Spiele'),
  T('matches', 'matches', [2, 3, 4], 'Spiele {n} Matches'), T('assists', 'assists', [5, 8, 12], 'Erziele {n} Unterstützungen'), T('damage', 'damage', [2000, 3000, 4500], 'Verursache {n} Schaden'),
  T('melee', 'melee', [2, 3, 5], 'Schalte {n} Gegner im Nahkampf aus'), T('ar', 'kills_ar', [10, 15, 22], '{n} Kills mit Sturmgewehren'), T('smg', 'kills_smg', [10, 15, 22], '{n} Kills mit MPs'),
  T('sniper', 'kills_sniper', [4, 7, 10], '{n} Kills mit Scharfschützengewehren'), T('sg', 'kills_sg', [6, 10, 14], '{n} Kills mit Schrotflinten'), T('pistol', 'kills_pistol', [6, 10, 14], '{n} Kills mit Pistolen'),
  T('flags', 'flags', [1, 2, 3], 'Erobere {n} Flaggen'), T('minutes', 'minutes', [12, 20, 30], 'Spiele {n} Minuten'), T('streak', 'streak', [3, 4, 5], 'Erreiche eine Serie von {n} Kills', 'max'),
];
const SCOPES = { daily: { n: 3, mul: 1, rw: { xp: 200, credits: 80, pass: 150 }, name: 'Täglich' }, weekly: { n: 3, mul: 6, rw: { xp: 900, credits: 350, pass: 700 }, name: 'Wöchentlich' }, monthly: { n: 1, mul: 28, rw: { xp: 3500, credits: 1400, pass: 2500 }, name: 'Monatlich' }, event: { n: 2, mul: 3, rw: { xp: 500, credits: 200, pass: 300, tokens: 40 }, name: 'Ereignis' } };
export const SCOPE_INFO = SCOPES;
const keyOf = (scope, d) => scope === 'daily' ? dayKey(d) : scope === 'weekly' ? weekKey(d) : scope === 'monthly' ? monthKey(d) : (activeEvent(d) ? activeEvent(d).id + d.getFullYear() : '');
function roll(scope, key) {
  const rng = new Rng(hashStr(scope + key)); const S = SCOPES[scope]; const pool = rng.shuffle(TEMPLATES.filter((t) => scope === 'monthly' ? ['kills', 'wins', 'hs', 'damage', 'matches'].includes(t.id) : true)); const out = [];
  for (const t of pool) { if (out.length >= S.n) break; if (t.kind === 'max' && scope !== 'daily') continue; const g = t.kind === 'max' ? t.goals[rng.int(0, 2)] + (scope === 'event' ? 1 : 0) : Math.round(t.goals[rng.int(0, 2)] * S.mul / (t.stat === 'damage' ? 1 : 1)); out.push({ tpl: t.id, goal: g, prog: 0, claimed: false }); }
  return out;
}
export function ensureMissions(p, date = new Date()) {
  p.missions ||= {}; let changed = false;
  for (const scope of Object.keys(SCOPES)) { const key = keyOf(scope, date); const cur = p.missions[scope]; if (!key) { if (cur) { delete p.missions[scope]; changed = true; } continue; } if (!cur || cur.key !== key) { p.missions[scope] = { key, list: roll(scope, key) }; changed = true; } }
  return changed;
}
export const textOf = (m) => TEMPLATES.find((t) => t.id === m.tpl).text.replace('{n}', m.goal);
export const statOf = (m) => TEMPLATES.find((t) => t.id === m.tpl);
/** Fortschritt aus einem Match buchen. delta: {kills, headshots, ...} */
export function progressMissions(p, delta) {
  const done = [];
  for (const scope of Object.keys(p.missions || {})) for (const m of p.missions[scope].list) {
    if (m.claimed || m.prog >= m.goal) continue; const t = statOf(m); const v = delta[t.stat] || 0; if (!v) continue; m.prog = t.kind === 'max' ? Math.max(m.prog, v) : m.prog + v;
    if (m.prog >= m.goal) { m.prog = m.goal; done.push({ scope, text: textOf(m) }); }
  }
  return done;
}
export const claimable = (p) => Object.values(p.missions || {}).reduce((s, g) => s + g.list.filter((m) => !m.claimed && m.prog >= m.goal).length, 0);
export function rewardOf(scope) { return SCOPES[scope].rw; }
