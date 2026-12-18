// Baut aus Modus + Spielerprofil eine komplette Match-Konfiguration (Matchmaking, Bots, Karte)
import { RNG, hashStr, clamp } from '../util.js';
import { MODE_BY_ID, playerCount } from '../data/modes.js';
import { BRAWLERS } from '../data/brawlers.js';
import { ARENAS, ARENA_BY_ID, THEME, EVENT_ARENAS } from '../data/world.js';
import { BOSSES } from '../data/bosses.js';
import { botName } from '../data/social.js';
import { stratFor } from './ai.js';

export const diffForTrophies = (t) => (t < 150 ? 'easy' : t < 700 ? 'normal' : t < 2200 ? 'hard' : 'expert');

// Karten passend zu Modus wählen
export function pickArena(modeId, rng, prefer) {
  const m = MODE_BY_ID[modeId];
  if (prefer && ARENA_BY_ID[prefer]) return ARENA_BY_ID[prefer];
  let pool = ARENAS;
  if (m.engine === 'ball') pool = ARENAS.filter((a) => ['scatter', 'pillars', 'bushfield', 'diagonal', 'cross', 'ring'].includes(a.style) && THEME[a.theme].hazard !== 'void');
  else if (m.arena.kind === 'boss' || m.arena.kind === 'training') pool = ARENAS.filter((a) => ['scatter', 'pillars', 'ring', 'cross'].includes(a.style));
  else if (m.engine === 'showdown') pool = ARENAS.filter((a) => !['river', 'fortress'].includes(a.style));
  else if (modeId === 'platforms') pool = ARENAS.filter((a) => ['river'].includes(a.style));
  return pool[rng.int(pool.length)];
}
export function bossForTheme(theme) { return Object.values(BOSSES).find((b) => b.theme === theme)?.key || 'robot'; }

export function buildMatch(modeId, o = {}) {
  const mode = MODE_BY_ID[modeId];
  if (!mode) throw new Error('Unbekannter Modus ' + modeId);
  const seed = o.seed ?? ((Date.now() ^ 0x5bd1e995) >>> 0);
  const rng = new RNG(seed);
  const prof = o.profile;
  const total = o.playerCount ?? playerCount(mode);
  const picked = pickArena(modeId, rng, o.arenaId);
  const arenaSpec = { arenaId: picked.id, theme: o.theme || picked.theme, style: picked.style, seed: picked.seed, size: mode.arena.size || picked.size, name: picked.name, kind: mode.arena.kind, perTeam: mode.players.per, spawns: mode.players.teams === 'ffa' ? total : undefined, variant: o.variant ?? (rng.int(1000)) };
  for (const k of ['w', 'h', 'platforms', 'parkour', 'hazard', 'noHazard']) if (mode.arena[k] != null) arenaSpec[k] = mode.arena[k];
  if (mode.arena.kind === 'boss' || mode.arena.kind === 'training') { arenaSpec.density = 0.35; arenaSpec.crates = 0; }
  if (o.custom) { arenaSpec.custom = o.custom; arenaSpec.kind = mode.arena.kind === 'ffa' ? 'ffa' : 'team'; arenaSpec.name = o.customName; }
  if (modeId === 'platforms') arenaSpec.style = 'river';
  if (mode.arena.kind === 'ffa' && !arenaSpec.size) arenaSpec.size = 'L';
  const me = prof?.brawlers?.[prof.selected] || { level: 1 };
  const ffa = mode.players.teams === 'ffa';
  const teams = ffa ? total : mode.players.teams;
  const per = ffa ? 1 : mode.players.per;
  const coop = mode.coop;
  // Menschliche Spieler pro Platz: Einzelspieler = Platz 0; Mehrspieler (o.humans) verteilt sich gleichmäßig auf die Teams
  const humanAt = new Map(); const humanSlots = [];
  if (o.humans?.length) {
    o.humans.slice(0, total).forEach((hu, k) => { const sl = ffa || coop ? k : (k % teams) * per + Math.floor(k / teams); humanAt.set(sl, hu); humanSlots.push(sl); });
  } else if (!o.spectate) humanAt.set(0, { name: prof?.name || 'Du', brawler: prof?.selected ?? 0, level: me.level || 1, gadget: me.gadget ?? 0, star: me.star ?? 0, skin: o.skinObj || null, trophies: me.trophies || 0 });
  const hus = [...humanAt.values()];
  const myLevel = Math.round(hus.reduce((a, b) => a + (b.level || 1), 0) / Math.max(1, hus.length)) || me.level || 1;
  const myTroph = o.humans?.length ? hus.reduce((a, b) => a + (b.trophies || 0), 0) / hus.length : me.trophies || 0;
  const diff = o.diff || diffForTrophies(myTroph);
  const used = new Set(hus.map((x) => x.brawler));
  const players = [];
  for (let i = 0; i < total; i++) {
    const team = ffa ? i : coop ? 0 : Math.floor(i / per);
    const hu = humanAt.get(i); const isHuman = !!hu;
    let id = hu ? hu.brawler : o.botBrawlers?.[i] ?? pickBot(rng, used, o);
    if (!isHuman) used.add(id);
    const def = BRAWLERS[id];
    const lvl = hu ? (hu.level || 1) : clamp(Math.round(myLevel + rng.range(-1.5, 1.5)), 1, 11);
    const p = {
      brawler: id, level: lvl, team, isHuman, name: hu ? hu.name : botName(rng), slot: i,
      gadget: lvl >= 4 ? (hu ? (hu.gadget ?? 0) : rng.int(2)) : null, star: lvl >= 7 ? (hu ? (hu.star ?? 0) : rng.int(2)) : null,
      skin: hu ? hu.skin || null : null, diff: isHuman ? null : (coop ? 'hard' : diff), strat: stratFor(def, i + (o.stratShift || 0)),
      bond: false, bot: false,
    };
    players.push(p);
  }
  // Partner-Boni (Charakter-Paare im selben Team)
  for (const a of players) for (const b of players) if (a !== b && a.team === b.team && BRAWLERS[a.brawler].bond.partner === b.brawler) a.bond = true;
  const opts = { ...mode.opts };
  if (mode.engine === 'pve') {
    const th = arenaSpec.theme;
    if (opts.pve === 'boss') opts.boss = o.boss || bossForTheme(th);
    if (o.pveOpts) Object.assign(opts, o.pveOpts);
    opts.scale = o.scale || 1;
  }
  if (o.opts) Object.assign(opts, o.opts);
  return { modeId, engine: mode.engine, opts, arena: arenaSpec, players, seed, diff, allUnlocked: !!o.allUnlocked || modeId === 'training', spectate: !!o.spectate, rated: o.rated, humanSlots };
}

function pickBot(rng, used, o) {
  for (let i = 0; i < 40; i++) { const id = rng.int(BRAWLERS.length); if (!used.has(id)) return id; }
  return rng.int(BRAWLERS.length);
}
