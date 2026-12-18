// Match-Auswertung: XP, Credits, Pass, Rang, Missionen, Erfolge, Statistik
import { MODES } from '../shared/modes.js';
import { WEAPONS } from '../shared/weapons.js';
import { addXp } from './progress.js';
import { addPassXp, ensureSeason } from './pass.js';
import { applyRanked, applyQuit, diffForRank } from './ranks.js';
import { ensureMissions, progressMissions } from './missions.js';
import { checkAchievements } from './achievements.js';
import { xpMultiplier, activeEvent } from './events.js';
import { dayKey, yesterdayKey } from './dates.js';

const DIFF_MUL = [0.6, 0.85, 1, 1.2];
export const DIFF_NAMES = ['Anfänger', 'Normal', 'Schwer', 'Experte'];

/** Tägliche Anmeldung (Serie). Gibt Belohnung zurück oder null. */
export function dailyLogin(p, date = new Date()) {
  const k = dayKey(date); if (p.daily.last === k) return null;
  p.daily.streak = p.daily.last === yesterdayKey(date) ? p.daily.streak + 1 : 1; p.daily.last = k;
  const credits = 50 + Math.min(p.daily.streak, 7) * 25 + (p.daily.streak % 7 === 0 ? 250 : 0); p.credits += credits; const xp = addXp(p, 100 + Math.min(p.daily.streak, 7) * 20);
  return { streak: p.daily.streak, credits, xp: xp.gained };
}

/** Abgebrochenes Ranglistenspiel (Seite neu geladen oder Spiel verlassen) bestrafen */
export function settleQuit(p) { if (!p.activeRanked) return null; p.activeRanked = null; p.stats.losses++; return applyQuit(p); }

export function mySummary(result, uid) { return result.rows.find((r) => r.uid === uid) || null; }

/**
 * Match buchen. result: Sim-Ergebnis + {win, draw}. ctx: {modeId, mapId, diff, ranked, extra:{perWeapon, flags, roundsWon, minutes}, date}
 */
export function processMatch(p, result, ctx) {
  const date = ctx.date || new Date(); const mode = MODES[ctx.modeId] || MODES.tdm; const me = mySummary(result, p.uid) || { k: 0, d: 0, a: 0, hs: 0, pts: 0, dmg: 0, shots: 0, hits: 0, best: 0, ms: 0 };
  const out = { xp: 0, base: 0, mult: 1, credits: 0, ups: [], passXp: 0, passTiers: 0, rank: null, done: [], ach: [], tokens: 0, me, firstWin: false, training: !!mode.training };
  ensureSeason(p, date); ensureMissions(p, date); p.activeRanked = null;
  const win = !!result.win, draw = !!result.draw, ex = ctx.extra || {}; const minutes = Math.round((result.duration || 0) / 60);
  const S = p.stats;
  // Statistik (auch im Training teilweise)
  S.playtime += result.duration || 0; S.shots += me.shots || 0; S.hits += me.hits || 0;
  if (mode.training) {
    if (mode.type === 'aim') { const key = ctx.aimVariant || 'flick'; const sc = result.aim ? result.aim.score : me.ms; p.bests.aim[key] = Math.max(p.bests.aim[key] || 0, sc); out.score = sc; out.best = p.bests.aim[key]; out.xp = Math.min(150, Math.round(sc * 2)); out.base = out.xp; }
    if (mode.type === 'parkour') { const t = me.fin || 0; if (t > 0 && (!p.bests.parkour || t < p.bests.parkour)) { p.bests.parkour = Math.round(t * 100) / 100; out.newBest = true; } out.score = t; out.best = p.bests.parkour; out.xp = t > 0 ? 120 : 0; out.base = out.xp; }
    const a = addXp(p, out.xp); out.ups = a.ups; out.credits = a.credits + Math.round(out.xp * 0.1); p.credits += Math.round(out.xp * 0.1);
    out.ach = checkAchievements(p); return out;
  }
  S.matches++; if (win) S.wins++; else if (!draw) S.losses++; S.kills += me.k; S.deaths += me.d; S.assists += me.a; S.headshots += me.hs; S.damage += me.dmg; S.bestStreak = Math.max(S.bestStreak, me.best || 0);
  S.flags += ex.flags || 0; S.rounds += ex.roundsWon || 0; S.waves += mode.type === 'survival' ? Math.max(0, (result.wave || 1) - 1) : 0; S.melee += ex.melee || 0;
  S.perClass ||= {}; for (const [w, n] of Object.entries(ex.perWeapon || {})) { const W = WEAPONS[w]; if (!W) continue; S.perWeapon[w] = (S.perWeapon[w] || 0) + n; S.perClass[W.cls] = (S.perClass[W.cls] || 0) + n; }
  const pm = (S.perMode[mode.id] ||= { m: 0, w: 0 }); pm.m++; if (win) pm.w++; const pmap = (S.perMap[ctx.mapId] ||= { m: 0, w: 0 }); pmap.m++; if (win) pmap.w++;
  // XP
  const dur = Math.min(result.duration || 0, 900); let base = 30 + me.k * 12 + me.a * 6 + me.hs * 5 + Math.round((me.pts || 0) / 25) + (win ? 100 : draw ? 50 : 30) + Math.round(dur / 20);
  base *= DIFF_MUL[Math.max(0, Math.min(3, ctx.diff ?? 1))]; base = Math.round(base); const mult = xpMultiplier(date); const fw = win && p.daily.firstWin !== dayKey(date); if (fw) { p.daily.firstWin = dayKey(date); base += 150; out.firstWin = true; }
  out.base = base; out.mult = mult; out.xp = Math.round(base * mult);
  const a = addXp(p, out.xp); out.ups = a.ups; const cr = Math.round(out.xp * 0.28) + (win ? 40 : 10); p.credits += cr; out.credits = cr + a.credits;
  out.passXp = out.xp; out.passTiers = addPassXp(p, out.xp);
  const ev = activeEvent(date); if (ev) { out.tokens = 1 + (win ? 1 : 0); p.tokens = (p.tokens || 0) + out.tokens; }
  // Rang
  if (ctx.ranked) { p.stats.rankedMatches = (p.stats.rankedMatches || 0) + 1; out.rank = applyRanked(p, { win, draw, k: me.k, d: me.d, a: me.a, diff: ctx.diff ?? 1 }); }
  // Missionen
  const delta = { kills: me.k, headshots: me.hs, wins: win ? 1 : 0, matches: 1, assists: me.a, damage: me.dmg, melee: ex.melee || 0, flags: ex.flags || 0, minutes, streak: me.best || 0 };
  for (const [w, n] of Object.entries(ex.perWeapon || {})) { const W = WEAPONS[w]; if (W) delta['kills_' + W.cls] = (delta['kills_' + W.cls] || 0) + n; if (W && W.cls === 'dmr') delta.kills_sniper = (delta.kills_sniper || 0) + n; if (W && W.slot === 'secondary') delta.kills_pistol = (delta.kills_pistol || 0) + n; }
  out.done = progressMissions(p, delta);
  // Verlauf
  p.history.unshift({ t: Date.now(), mode: mode.id, map: ctx.mapId, win, draw, k: me.k, d: me.d, a: me.a, xp: out.xp, rank: out.rank ? out.rank.delta : null, dur: result.duration || 0 }); if (p.history.length > 40) p.history.length = 40;
  out.ach = checkAchievements(p); return out;
}
export { diffForRank };
