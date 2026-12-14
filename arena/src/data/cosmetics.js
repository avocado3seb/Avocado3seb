// Kosmetik-Katalog: Waffen-Skins, Charaktere, Emotes, Abschlusseffekte, Titel, Profilrahmen
import { WEAPON_LIST } from '../shared/weapons.js';

export const RARITY = {
  common: { id: 'common', name: 'Gewöhnlich', color: '#b8b2a7', price: 300, order: 0, weight: 50 },
  uncommon: { id: 'uncommon', name: 'Ungewöhnlich', color: '#7fc96b', price: 700, order: 1, weight: 28 },
  rare: { id: 'rare', name: 'Selten', color: '#4aa3e0', price: 1500, order: 2, weight: 14 },
  epic: { id: 'epic', name: 'Episch', color: '#b36bff', price: 3000, order: 3, weight: 6 },
  legendary: { id: 'legendary', name: 'Legendär', color: '#ffb347', price: 6000, order: 4, weight: 2 },
};
export const RARITY_LIST = Object.values(RARITY);

// ---- Waffen-Skin-Stile (auf jede Waffe anwendbar)
const S = (id, name, rarity, tex, c1, c2, o = {}) => ({ id, name, rarity, tex, c1, c2, metal: 0.55, rough: 0.45, emi: 0, anim: 'none', glow: 0, ...o });
export const SKIN_STYLES = [
  S('standard', 'Standard', 'common', 'solid', 0x3a3d44, 0x22252a, { metal: 0.6 }),
  S('carbon', 'Carbon', 'common', 'carbon', 0x1b1c20, 0x2e3036, { metal: 0.7, rough: 0.35 }),
  S('steel', 'Stahl', 'common', 'brushed', 0x8a9099, 0x5b6068, { metal: 0.9, rough: 0.3 }),
  S('forest', 'Waldtarn', 'uncommon', 'camo', 0x3f5a2c, 0x26371b, { c3: 0x5b4a2a }),
  S('desert', 'Wüstentarn', 'uncommon', 'camo', 0xb59a62, 0x8a7242, { c3: 0x6a5a38 }),
  S('urban', 'Stadttarn', 'uncommon', 'camo', 0x6f7478, 0x4a4e52, { c3: 0x2e3134 }),
  S('hazard', 'Warnstreifen', 'uncommon', 'stripes', 0xe0b020, 0x1a1a1a),
  S('hex', 'Wabe', 'uncommon', 'hex', 0x2d3a4a, 0x4a6a8a, { emi: 0x4aa3e0, glow: 0.5 }),
  S('sunset', 'Abendrot', 'uncommon', 'gradient', 0xff7a3a, 0x7a2a8a),
  S('avocado', 'Avocado', 'rare', 'gradient', 0x9bbf3c, 0x3a5a20, { emi: 0x9bbf3c, glow: 0.35 }),
  S('terracotta', 'Terrakotta', 'rare', 'solid', 0xd97757, 0x8a4a34, { rough: 0.6, metal: 0.3, emi: 0xd97757, glow: 0.3 }),
  S('circuit', 'Platine', 'rare', 'circuit', 0x0f2a24, 0x2bd6a0, { emi: 0x2bd6a0, glow: 0.9 }),
  S('toxic', 'Toxisch', 'rare', 'noise', 0x1a2a10, 0x9aff3a, { emi: 0x9aff3a, glow: 0.8, anim: 'pulse' }),
  S('neon_cyan', 'Neon Cyan', 'rare', 'solid', 0x10202a, 0x00e5ff, { emi: 0x00e5ff, glow: 1.2, anim: 'pulse' }),
  S('neon_pink', 'Neon Pink', 'rare', 'solid', 0x240f20, 0xff2bd6, { emi: 0xff2bd6, glow: 1.2, anim: 'pulse' }),
  S('neon_lime', 'Neon Lime', 'rare', 'solid', 0x16240f, 0xb4ff2b, { emi: 0xb4ff2b, glow: 1.2, anim: 'pulse' }),
  S('obsidian', 'Obsidian', 'rare', 'noise', 0x0a0a10, 0x3a2a5a, { metal: 0.9, rough: 0.15 }),
  S('ice', 'Eis', 'epic', 'ice', 0x9fd8ff, 0xe8f6ff, { metal: 0.3, rough: 0.15, emi: 0x6ad0ff, glow: 0.5, anim: 'scroll' }),
  S('fire', 'Feuer', 'epic', 'flames', 0x2a0a04, 0xff6a1a, { emi: 0xff5a1a, glow: 1.1, anim: 'scroll' }),
  S('lava', 'Lava', 'epic', 'noise', 0x1a0a06, 0xff4a0a, { emi: 0xff4a0a, glow: 1.0, anim: 'pulse' }),
  S('aurora', 'Aurora', 'epic', 'gradient', 0x2bffd1, 0xb86bff, { emi: 0x6affd8, glow: 0.7, anim: 'scroll' }),
  S('chrome', 'Chrom', 'epic', 'solid', 0xe6e8ee, 0xaab0bc, { metal: 1, rough: 0.08 }),
  S('jade', 'Jade', 'epic', 'noise', 0x1f7a52, 0x6affb0, { metal: 0.4, rough: 0.2, emi: 0x2bd68a, glow: 0.3 }),
  S('gold', 'Gold', 'legendary', 'solid', 0xf2c14a, 0xb88a1a, { metal: 1, rough: 0.18, emi: 0xffc23a, glow: 0.18 }),
  S('diamond', 'Diamant', 'legendary', 'facets', 0xbff3ff, 0x6ad0ff, { metal: 0.9, rough: 0.05, emi: 0x9ae8ff, glow: 0.5, anim: 'scroll' }),
  S('galaxy', 'Galaxy', 'legendary', 'stars', 0x0a0620, 0x7a4aff, { emi: 0x9a7aff, glow: 0.7, anim: 'scroll' }),
  S('holo', 'Holo', 'legendary', 'gradient', 0xff6ad5, 0x6ad5ff, { metal: 0.8, rough: 0.12, emi: 0xffffff, glow: 0.5, anim: 'hue' }),
];
export const SKIN_BY_ID = Object.fromEntries(SKIN_STYLES.map((s) => [s.id, s]));
export const skinId = (w, style) => `${w}:${style}`;
export function parseSkin(id) { const [w, s] = String(id).split(':'); return { w, style: SKIN_BY_ID[s] || SKIN_BY_ID.standard }; }

// ---- Charaktere (30 spielbare + Bot-Varianten)
const C = (id, name, rarity, theme, suit, armor, acc, head, o = {}) => ({ id, name, rarity, theme, suit, armor, acc, head, skin: 0xe0b48a, build: 'std', glow: 0, ...o });
export const CHARACTERS = [
  C('rookie', 'Rekrut', 'common', 'Soldat', 0x4a5a3a, 0x2e3a28, 0xd97757, 'helmet'),
  C('vanguard', 'Vanguard', 'common', 'Soldat', 0x3a4a5a, 0x242e3a, 0x4aa3e0, 'helmet'),
  C('ranger', 'Ranger', 'common', 'Soldat', 0x6a5a3a, 0x3a3022, 0x9bbf3c, 'cap'),
  C('sentinel', 'Sentinel', 'uncommon', 'Soldat', 0x5a5f66, 0x30343a, 0xffd23a, 'visor', { build: 'bulky' }),
  C('shade', 'Shade', 'uncommon', 'Ninja', 0x22222a, 0x15151a, 0xff3a5a, 'hood', { build: 'slim' }),
  C('desert_fox', 'Wüstenfuchs', 'uncommon', 'Wüste', 0xb59a62, 0x7a6232, 0xff7a2f, 'cap'),
  C('jungle', 'Dschungel', 'uncommon', 'Natur', 0x2f5a2a, 0x1c3a1a, 0x8cff3a, 'hood'),
  C('cyber_ghost', 'Cyber Ghost', 'rare', 'Cyberpunk', 0x20202e, 0x14141e, 0x00e5ff, 'visor', { glow: 1 }),
  C('neon_punk', 'Neon Punk', 'rare', 'Cyberpunk', 0x2a1a3a, 0x1a0f26, 0xff2bd6, 'crest', { glow: 1 }),
  C('street_samurai', 'Street Samurai', 'rare', 'Cyberpunk', 0x3a1a1a, 0x240f0f, 0xff5a3a, 'mask', { glow: 1 }),
  C('glitch', 'Glitch', 'rare', 'Cyberpunk', 0x0f2a24, 0x081a16, 0x2bffd1, 'hood', { glow: 1, build: 'slim' }),
  C('hacker', 'Hacker', 'rare', 'Cyberpunk', 0x24242a, 0x15151a, 0xb4ff2b, 'hat', { glow: 1 }),
  C('unit7', 'Unit-7', 'rare', 'Roboter', 0x8a9099, 0x4a5058, 0x4aa3e0, 'robot', { build: 'robot', skin: 0x6a7078, glow: 1 }),
  C('rusty', 'Rusty', 'uncommon', 'Roboter', 0x8a5a3a, 0x4a3022, 0xffb347, 'robot', { build: 'robot', skin: 0x7a5a42, glow: 1 }),
  C('titan', 'Titan', 'epic', 'Roboter', 0x3a3f4a, 0x1a1c22, 0xff3a3a, 'robot', { build: 'bulky', skin: 0x2a2e36, glow: 1 }),
  C('chrome_bot', 'Chrome-Bot', 'epic', 'Roboter', 0xdfe3ea, 0x9aa0ac, 0x00e5ff, 'robot', { build: 'robot', skin: 0xc8ccd6, glow: 1 }),
  C('astro', 'Astronaut', 'rare', 'Weltraum', 0xe8e8ee, 0x9aa0b0, 0xff7a1f, 'bubble'),
  C('nebula', 'Nebula', 'epic', 'Weltraum', 0x2a1a5a, 0x150d34, 0xb86bff, 'bubble', { glow: 1 }),
  C('lunar', 'Lunar', 'rare', 'Weltraum', 0xb8bcc8, 0x6a6e7c, 0x3ab8ff, 'bubble'),
  C('cosmic_knight', 'Kosmos-Ritter', 'legendary', 'Weltraum', 0x1a1240, 0x0d0824, 0x9a7aff, 'horns', { glow: 1, build: 'bulky' }),
  C('frost', 'Frost', 'rare', 'Eis', 0x8fc8ee, 0x4a7aa0, 0xe8f6ff, 'hood'),
  C('yeti', 'Yeti', 'epic', 'Eis', 0xe8f0f6, 0xaac0d0, 0x4fd8ff, 'horns', { build: 'bulky', skin: 0xdce8f2 }),
  C('glacier', 'Gletscher', 'epic', 'Eis', 0x5a8ab8, 0x2e4a68, 0xbfeaff, 'helmet', { glow: 1 }),
  C('ember', 'Ember', 'rare', 'Feuer', 0x4a1a0a, 0x2a0e06, 0xff6a1a, 'hood', { glow: 1 }),
  C('inferno', 'Inferno', 'epic', 'Feuer', 0x2a0a04, 0x140502, 0xff4a0a, 'horns', { glow: 1, build: 'bulky' }),
  C('magma', 'Magma', 'epic', 'Feuer', 0x3a2a24, 0x1a1210, 0xff5a1a, 'crest', { glow: 1 }),
  C('midas', 'Midas', 'legendary', 'Gold', 0xf2c14a, 0xb88a1a, 0xffffff, 'visor', { glow: 0.6 }),
  C('aurum', 'Aurum', 'legendary', 'Gold', 0x2a2418, 0xf2c14a, 0xffd23a, 'crest', { glow: 1 }),
  C('guac', 'Guac', 'epic', 'Avocado', 0x7aa02c, 0x3a5a18, 0xd97757, 'cap', { skin: 0xc2d98a }),
  C('terra', 'Terra', 'legendary', 'Avocado', 0xd97757, 0x7a3a24, 0xf4efe6, 'crest', { glow: 0.7 }),
  // Bots (nicht erwerbbar)
  ...[0x6a4a3a, 0x3a5a6a, 0x5a3a6a, 0x4a6a3a, 0x6a3a3a, 0x3a3a3a].map((c, i) => C('bot' + (i + 1), 'Bot ' + (i + 1), 'common', 'Bot', c, 0x24262a, [0xff7a3a, 0x3ab8ff, 0xb86bff, 0x9bbf3c, 0xff4a4a, 0xffd23a][i], ['helmet', 'visor', 'cap', 'hood', 'robot', 'helmet'][i], { bot: true })),
];
export const CHAR_BY_ID = Object.fromEntries(CHARACTERS.map((c) => [c.id, c]));
export const PLAYABLE_CHARS = CHARACTERS.filter((c) => !c.bot);

// ---- Emotes
const E = (id, name, rarity) => ({ id, name, rarity });
export const EMOTES = [
  E('wave', 'Winken', 'common'), E('salute', 'Salut', 'common'), E('clap', 'Applaus', 'common'), E('shrug', 'Schulterzucken', 'common'),
  E('flex', 'Muskeln', 'uncommon'), E('point', 'Zeigen', 'uncommon'), E('think', 'Nachdenken', 'uncommon'), E('cheer', 'Jubeln', 'uncommon'),
  E('dance', 'Tanz', 'rare'), E('spin', 'Pirouette', 'rare'), E('robot', 'Roboter-Tanz', 'epic'), E('floss', 'Floss', 'legendary'),
];
export const EMOTE_BY_ID = Object.fromEntries(EMOTES.map((e) => [e.id, e]));
export const emoteIndex = (id) => EMOTES.findIndex((e) => e.id === id) + 1; // 0 = keiner

// ---- Abschlusseffekte (Kill-Effekte)
export const KILL_FX = [
  { id: 'none', name: 'Standard', rarity: 'common', c: 0xff5544 },
  { id: 'confetti', name: 'Konfetti', rarity: 'uncommon', c: 0xffd23a },
  { id: 'embers', name: 'Glut', rarity: 'rare', c: 0xff6a1a },
  { id: 'frost', name: 'Eissplitter', rarity: 'rare', c: 0x9ae8ff },
  { id: 'neon', name: 'Neon-Ringe', rarity: 'epic', c: 0xff2bd6 },
  { id: 'coins', name: 'Goldregen', rarity: 'epic', c: 0xf2c14a },
  { id: 'galaxy', name: 'Sternenstaub', rarity: 'legendary', c: 0x9a7aff },
];
export const FX_BY_ID = Object.fromEntries(KILL_FX.map((f) => [f.id, f]));

// ---- Titel / Rahmen / Abzeichen
export const TITLES = [
  { id: 'newbie', name: 'Frischling' }, { id: 'sharp', name: 'Scharfschütze' }, { id: 'headhunter', name: 'Kopfjäger' }, { id: 'unstoppable', name: 'Unaufhaltsam' },
  { id: 'veteran', name: 'Veteran' }, { id: 'champion', name: 'Champion' }, { id: 'ace', name: 'Ass' }, { id: 'sprinter', name: 'Sprinter' },
  { id: 'duelist', name: 'Duellant' }, { id: 'captain', name: 'Flaggenträger' }, { id: 'hillking', name: 'Zonenkönig' }, { id: 'survivor', name: 'Überlebender' },
  { id: 'collector', name: 'Sammler' }, { id: 'pass100', name: 'Pass-Meister' }, { id: 'elite', name: 'Elite' }, { id: 'legend', name: 'Legende' },
  { id: 'avocado', name: 'Avocado-Fan' }, { id: 'level100', name: 'Level 100' }, { id: 'level250', name: 'Level 250' }, { id: 'level500', name: 'Level 500' },
];
export const TITLE_BY_ID = Object.fromEntries(TITLES.map((t) => [t.id, t]));
export const FRAMES = [
  { id: 'none', name: 'Kein Rahmen', c: 'transparent' }, { id: 'terracotta', name: 'Terrakotta', c: '#d97757' }, { id: 'avocado', name: 'Avocado', c: '#9bbf3c' },
  { id: 'azure', name: 'Azur', c: '#4aa3e0' }, { id: 'violet', name: 'Violett', c: '#b36bff' }, { id: 'gold', name: 'Gold', c: '#ffb347' },
  { id: 'neon', name: 'Neon', c: '#00e5ff' }, { id: 'flame', name: 'Flamme', c: '#ff6a1a' }, { id: 'diamond', name: 'Diamant', c: '#bff3ff' }, { id: 'elite', name: 'Elite', c: '#ff4a6a' },
];
export const FRAME_BY_ID = Object.fromEntries(FRAMES.map((f) => [f.id, f]));

// ---- Ränge
export const RANKS = [
  { id: 'bronze', name: 'Bronze', color: '#c08050', tiers: 3 }, { id: 'silver', name: 'Silber', color: '#c0c8d0', tiers: 3 }, { id: 'gold', name: 'Gold', color: '#ffc23a', tiers: 3 },
  { id: 'platinum', name: 'Platin', color: '#6adcc8', tiers: 3 }, { id: 'diamond', name: 'Diamant', color: '#6ad0ff', tiers: 3 }, { id: 'master', name: 'Meister', color: '#b36bff', tiers: 3 },
  { id: 'elite', name: 'Elite', color: '#ff4a6a', tiers: 1 },
];

// ---- Katalog (alle Gegenstände). type: wskin | char | emote | fx | frame | title
export function buildCatalog() {
  const items = {};
  const add = (o) => { items[o.id] = o; };
  for (const w of WEAPON_LIST) for (const st of SKIN_STYLES) {
    if (st.id === 'standard') continue;
    add({ id: skinId(w.id, st.id), type: 'wskin', w: w.id, style: st.id, name: `${w.name} · ${st.name}`, rarity: st.rarity, price: Math.round(RARITY[st.rarity].price * (w.slot === 'melee' ? 0.8 : 1)), src: 'shop' });
  }
  for (const c of PLAYABLE_CHARS) add({ id: 'char:' + c.id, type: 'char', ref: c.id, name: c.name, rarity: c.rarity, price: c.id === 'rookie' ? 0 : Math.round(RARITY[c.rarity].price * 1.4), src: c.id === 'rookie' ? 'default' : 'shop' });
  for (const e of EMOTES) add({ id: 'emote:' + e.id, type: 'emote', ref: e.id, name: e.name, rarity: e.rarity, price: e.id === 'wave' ? 0 : Math.round(RARITY[e.rarity].price * 0.7), src: e.id === 'wave' ? 'default' : 'shop' });
  for (const f of KILL_FX) add({ id: 'fx:' + f.id, type: 'fx', ref: f.id, name: f.name, rarity: f.rarity, price: f.id === 'none' ? 0 : Math.round(RARITY[f.rarity].price * 0.9), src: f.id === 'none' ? 'default' : 'shop' });
  for (const f of FRAMES) add({ id: 'frame:' + f.id, type: 'frame', ref: f.id, name: f.name, rarity: f.id === 'none' ? 'common' : ['gold', 'diamond', 'elite'].includes(f.id) ? 'epic' : 'uncommon', price: 0, src: f.id === 'none' ? 'default' : 'level' });
  for (const t of TITLES) add({ id: 'title:' + t.id, type: 'title', ref: t.id, name: t.name, rarity: 'rare', price: 0, src: 'achievement' });
  // Standard-Skins aller Waffen sind immer frei
  for (const w of WEAPON_LIST) add({ id: skinId(w.id, 'standard'), type: 'wskin', w: w.id, style: 'standard', name: `${w.name} · Standard`, rarity: 'common', price: 0, src: 'default' });
  return items;
}
export const CATALOG = buildCatalog();
export const DEFAULT_OWNED = Object.values(CATALOG).filter((i) => i.src === 'default').map((i) => i.id);
