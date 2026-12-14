// Erfolge, Titel (Belohnung), Sammelstände
import { rankOf } from './ranks.js';
import { grant } from './progress.js';
import { passTier } from './pass.js';

const A = (id, name, desc, get, goal, credits, title) => ({ id, name, desc, get, goal, credits, title });
const S = (k) => (p) => p.stats[k] || 0;
export const ACHIEVEMENTS = [
  A('first_blood', 'Erstes Blut', 'Schalte deinen ersten Gegner aus.', S('kills'), 1, 50),
  A('kills_100', 'Jäger', 'Schalte 100 Gegner aus.', S('kills'), 100, 150), A('kills_1000', 'Veteran der Arena', 'Schalte 1.000 Gegner aus.', S('kills'), 1000, 500), A('kills_5000', 'Ass', 'Schalte 5.000 Gegner aus.', S('kills'), 5000, 1500, 'ace'),
  A('wins_1', 'Erster Sieg', 'Gewinne ein Spiel.', S('wins'), 1, 100), A('wins_10', 'Gewinner', 'Gewinne 10 Spiele.', S('wins'), 10, 250), A('wins_100', 'Champion', 'Gewinne 100 Spiele.', S('wins'), 100, 1000, 'champion'), A('wins_500', 'Legende der Arena', 'Gewinne 500 Spiele.', S('wins'), 500, 3000, 'legend'),
  A('matches_10', 'Neuling', 'Spiele 10 Matches.', S('matches'), 10, 100, 'newbie'), A('matches_100', 'Stammgast', 'Spiele 100 Matches.', S('matches'), 100, 500, 'veteran'),
  A('hs_50', 'Zielsicher', '50 Kopftreffer.', S('headshots'), 50, 150), A('hs_500', 'Kopfjäger', '500 Kopftreffer.', S('headshots'), 500, 800, 'headhunter'), A('hs_2500', 'Chirurg', '2.500 Kopftreffer.', S('headshots'), 2500, 2000),
  A('assist_50', 'Teamplayer', '50 Unterstützungen.', S('assists'), 50, 150), A('assist_500', 'Rückendeckung', '500 Unterstützungen.', S('assists'), 500, 800),
  A('streak_5', 'In Fahrt', 'Serie von 5 Kills.', S('bestStreak'), 5, 150), A('streak_10', 'Unaufhaltsam', 'Serie von 10 Kills.', S('bestStreak'), 10, 500, 'unstoppable'), A('streak_20', 'Amoklauf', 'Serie von 20 Kills.', S('bestStreak'), 20, 1500),
  A('flags_1', 'Beutezug', 'Erobere eine Flagge.', S('flags'), 1, 100), A('flags_25', 'Flaggenträger', 'Erobere 25 Flaggen.', S('flags'), 25, 600, 'captain'),
  A('hill_10', 'Zonenkönig', 'Gewinne 10 Zonenkontrolle-Spiele.', (p) => ((p.stats.perMode.koth || {}).w) || 0, 10, 600, 'hillking'),
  A('duel_10', 'Duellant', 'Gewinne 10 Duelle.', (p) => ((p.stats.perMode.duel || {}).w) || 0, 10, 500, 'duelist'),
  A('waves_10', 'Standhaft', 'Überstehe 10 Wellen (insgesamt).', S('waves'), 10, 200), A('waves_50', 'Überlebender', 'Überstehe 50 Wellen.', S('waves'), 50, 900, 'survivor'),
  A('rounds_25', 'Rundengewinner', 'Gewinne 25 Runden.', S('rounds'), 25, 300), A('melee_10', 'Messerprofi', '10 Nahkampf-Kills.', S('melee'), 10, 200), A('melee_100', 'Klingentänzer', '100 Nahkampf-Kills.', S('melee'), 100, 900),
  A('dmg_10k', 'Schadensmacher', '10.000 Schaden.', S('damage'), 10000, 200), A('dmg_100k', 'Zerstörer', '100.000 Schaden.', S('damage'), 100000, 1000),
  A('time_1h', 'Eingelebt', '1 Stunde gespielt.', (p) => Math.floor((p.stats.playtime || 0) / 3600), 1, 100), A('time_10h', 'Dauergast', '10 Stunden gespielt.', (p) => Math.floor((p.stats.playtime || 0) / 3600), 10, 800),
  A('lvl_10', 'Aufsteiger', 'Erreiche Level 10.', (p) => p.level, 10, 100), A('lvl_50', 'Erfahren', 'Erreiche Level 50.', (p) => p.level, 50, 500), A('lvl_100', 'Hundert!', 'Erreiche Level 100.', (p) => p.level, 100, 1500), A('lvl_250', 'Halbzeit', 'Erreiche Level 250.', (p) => p.level, 250, 4000), A('lvl_500', 'Avocado-Gott', 'Erreiche Level 500.', (p) => p.level, 500, 10000),
  A('rank_gold', 'Goldstandard', 'Erreiche Gold.', (p) => (rankOf(p.rank.peak).idx >= 6 ? 1 : 0), 1, 500), A('rank_diamond', 'Diamantenhände', 'Erreiche Diamant.', (p) => (rankOf(p.rank.peak).idx >= 12 ? 1 : 0), 1, 1500), A('rank_elite', 'Elite', 'Erreiche den Rang Elite.', (p) => (rankOf(p.rank.peak).elite ? 1 : 0), 1, 5000, 'elite'),
  A('own_25', 'Sammler', 'Besitze 25 Gegenstände.', (p) => p.owned.length, 25, 300), A('own_100', 'Hamsterer', 'Besitze 100 Gegenstände.', (p) => p.owned.length, 100, 1200, 'collector'),
  A('pass_25', 'Pass-Neuling', 'Erreiche Pass-Stufe 25.', passTier, 25, 300), A('pass_100', 'Pass-Meister', 'Erreiche Pass-Stufe 100.', passTier, 100, 2000, 'pass100'),
  A('parkour', 'Sprinter', 'Beende den Parkour in unter 90 Sekunden.', (p) => (p.bests.parkour && p.bests.parkour < 90 ? 1 : 0), 1, 500, 'sprinter'),
  A('aim_30', 'Scharfes Auge', 'Erreiche 30 Punkte im Aim-Training.', (p) => Math.max(0, ...Object.values(p.bests.aim || {}), 0), 30, 400),
  A('tutorial', 'Gelernt ist gelernt', 'Schließe das Tutorial ab.', (p) => (p.tutorialDone ? 1 : 0), 1, 200),
  A('avocado_25', 'Avocado-Fan', 'Spiele 25 Matches auf Avocado-Hain.', (p) => ((p.stats.perMap.avocado_grove || {}).m) || 0, 25, 500, 'avocado'),
  A('sniper_100', 'Scharfschütze', '100 Kills mit Scharfschützengewehren.', (p) => (p.stats.perClass || {}).sniper || 0, 100, 800, 'sharp'),
];
export const ACH_BY_ID = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a]));
export function checkAchievements(p) {
  const out = [];
  for (const a of ACHIEVEMENTS) if (!p.ach[a.id] && a.get(p) >= a.goal) { p.ach[a.id] = Date.now(); p.credits += a.credits; if (a.title) grant(p, 'title:' + a.title); out.push(a); }
  for (const t of ['level100', 'level250', 'level500']) { const need = +t.slice(5); if (p.level >= need) grant(p, 'title:' + t); }
  return out;
}
