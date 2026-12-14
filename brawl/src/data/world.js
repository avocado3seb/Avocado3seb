// Welten (Themes), Layout-Stile und die daraus erzeugte Arena-Liste (200+ Arenen)
import { hashStr } from '../util.js';

// kinds für Wand-/Buschdarstellung werden in render/arena3d.js gebaut
const def = {
  hazard: null, hazardAmt: 0, ice: 0, weather: 'none', night: false, glow: null, breakBush: false,
  feat: {}, wallKinds: ['rock'], bushKind: 'bush', deco: ['flower'], crate: 'box', hazardColor: null,
};
const th = (id, name, pre, o) => ({ ...def, id, name, pre, ...o, feat: { ...(o.feat || {}) } });

export const THEMES = [
  th('desert', 'Wüste', 'Dünen', { floor: ['#f2cf86', '#e9c176'], wallC: ['#4fa34a', '#c98a5b'], wallKinds: ['cactus', 'rock'], bushC: '#8cc63f', bushKind: 'scrub', sky: ['#7ec8ff', '#ffe3a8'], weather: 'sand', deco: ['skull', 'tumble'], feat: { pad: 1 }, music: { root: 50, scale: 'phryg', bpm: 112, wave: 'sawtooth', mood: 'wild' }, light: 1.15 }),
  th('ice', 'Eiswelt', 'Eis', { floor: ['#cfeeff', '#bde3f7'], wallC: ['#8fd8ff', '#b6ecff'], wallKinds: ['ice'], bushC: '#a8e6cf', bushKind: 'frost', sky: ['#9fd3ff', '#e8f6ff'], weather: 'snow', ice: 0.45, deco: ['snowman', 'icicle'], feat: { pad: 1 }, music: { root: 57, scale: 'major', bpm: 104, wave: 'triangle', mood: 'cool' }, light: 1.1 }),
  th('jungle', 'Dschungel', 'Dschungel', { floor: ['#5fae4a', '#56a043'], wallC: ['#2f7d32', '#6b4f2d'], wallKinds: ['tree', 'rock'], bushC: '#3ddc5c', bushKind: 'fern', breakBush: true, sky: ['#74d3ff', '#b9f5a1'], weather: 'leaves', hazard: 'water', hazardAmt: 0.1, deco: ['flower', 'mushroom'], feat: { pad: 1 }, music: { root: 48, scale: 'dorian', bpm: 118, wave: 'triangle', mood: 'tribal' }, light: 1.0 }),
  th('volcano', 'Vulkan', 'Magma', { floor: ['#5a3b3b', '#4e3232'], wallC: ['#2b2020', '#4a2c2c'], wallKinds: ['rock'], bushC: '#7a3b1e', bushKind: 'ember', sky: ['#30102a', '#ff6b35'], weather: 'ash', hazard: 'lava', hazardAmt: 0.13, night: true, glow: 'lava', deco: ['ember', 'bone'], feat: { pad: 1 }, music: { root: 43, scale: 'phryg', bpm: 126, wave: 'sawtooth', mood: 'dark' }, light: 0.85, hazardColor: '#ff5a1f' }),
  th('space', 'Weltraum', 'Sternen', { floor: ['#2a2d6b', '#33377d'], wallC: ['#7b5cff', '#c77dff'], wallKinds: ['crystal'], bushC: '#ff5de0', bushKind: 'nebula', sky: ['#07061f', '#2b1a5e'], weather: 'stars', hazard: 'void', hazardAmt: 0.12, night: true, glow: 'crystal', deco: ['star', 'orb'], feat: { plat: 1, tele: 1, pad: 1 }, music: { root: 52, scale: 'pent', bpm: 100, wave: 'sine', mood: 'dreamy' }, light: 0.9 }),
  th('city', 'Stadt', 'Straßen', { floor: ['#9aa3b2', '#8d96a6'], wallC: ['#e07a5f', '#f2cc8f', '#81b29a'], wallKinds: ['house'], bushC: '#58b368', bushKind: 'hedge', sky: ['#7cc4ff', '#e8f1ff'], deco: ['lamp', 'bench'], crate: 'crate', feat: { pad: 1, boost: 1 }, music: { root: 55, scale: 'dorian', bpm: 122, wave: 'square', mood: 'funk' }, light: 1.1 }),
  th('nightcity', 'Nachtmap', 'Neon-Nacht', { floor: ['#1c1f3a', '#22264a'], wallC: ['#3a3f7a', '#4b3f8a'], wallKinds: ['house'], bushC: '#1f8f6c', bushKind: 'hedge', sky: ['#050818', '#2a1b4d'], weather: 'fog', night: true, glow: 'windows', deco: ['lamp'], crate: 'crate', feat: { pad: 1, tele: 1 }, music: { root: 45, scale: 'minor', bpm: 110, wave: 'sawtooth', mood: 'noir' }, light: 0.6 }),
  th('station', 'Weltraumstation', 'Orbit', { floor: ['#c9d2e3', '#b7c1d6'], wallC: ['#5b6b8c', '#7b8cb0'], wallKinds: ['metal'], bushC: '#42d392', bushKind: 'plantbox', sky: ['#050818', '#1b2a5a'], weather: 'stars', hazard: 'void', hazardAmt: 0.1, night: true, glow: 'panel', deco: ['antenna', 'orb'], crate: 'crate', feat: { tele: 1, pad: 1, boost: 1, plat: 1 }, music: { root: 50, scale: 'minor', bpm: 118, wave: 'square', mood: 'tech' }, light: 0.95 }),
  th('pirate', 'Pirateninsel', 'Piraten', { floor: ['#e6c88a', '#d9b977'], wallC: ['#8b5a2b', '#a9713a'], wallKinds: ['barrel', 'rock'], bushC: '#2fbf71', bushKind: 'palmbush', sky: ['#4cc9f0', '#ffe9b0'], hazard: 'water', hazardAmt: 0.2, deco: ['anchor', 'chest'], crate: 'barrel', feat: { pad: 1 }, music: { root: 50, scale: 'dorian', bpm: 124, wave: 'triangle', mood: 'shanty' }, light: 1.15 }),
  th('castle', 'Burg', 'Burg', { floor: ['#9a9aa8', '#8c8c9c'], wallC: ['#b9b9c9', '#a5a5b8'], wallKinds: ['brick'], bushC: '#3f8f4f', bushKind: 'hedge', sky: ['#8ec5ff', '#e7efff'], hazard: 'water', hazardAmt: 0.08, deco: ['banner', 'torch'], feat: { secret: 1, tele: 1 }, music: { root: 48, scale: 'minor', bpm: 100, wave: 'triangle', mood: 'epic' }, light: 1.0 }),
  th('cyber', 'Cyberpunk', 'Cyber', { floor: ['#14122e', '#1c1a42'], wallC: ['#ff2bd6', '#00e5ff'], wallKinds: ['metal'], bushC: '#00f5d4', bushKind: 'holo', sky: ['#0b0027', '#3a0a5e'], weather: 'rain', night: true, glow: 'neon', deco: ['sign', 'lamp'], crate: 'crate', feat: { tele: 1, boost: 1, pad: 1 }, music: { root: 46, scale: 'minor', bpm: 128, wave: 'sawtooth', mood: 'synth' }, light: 0.65 }),
  th('sea', 'Unterwasser', 'Tiefsee', { floor: ['#2a8fb0', '#2480a0'], wallC: ['#ff7b9c', '#ffb36b'], wallKinds: ['coral'], bushC: '#3ddc97', bushKind: 'seagrass', sky: ['#0a4a7a', '#2aa5c8'], weather: 'bubbles', deco: ['shell', 'fish'], feat: { pad: 1, boost: 1 }, music: { root: 53, scale: 'pent', bpm: 96, wave: 'sine', mood: 'calm' }, light: 0.95 }),
  th('toy', 'Spielzeugwelt', 'Spielzeug', { floor: ['#ffd166', '#ffc147'], wallC: ['#ef476f', '#06d6a0', '#118ab2'], wallKinds: ['toy'], bushC: '#ef476f', bushKind: 'ballpit', sky: ['#a0e7ff', '#ffeaa7'], deco: ['ball', 'block'], crate: 'toybox', feat: { pad: 1, boost: 1 }, music: { root: 60, scale: 'major', bpm: 132, wave: 'square', mood: 'playful' }, light: 1.2 }),
  th('candy', 'Süßigkeitenarena', 'Zucker', { floor: ['#ffd6e8', '#ffc2de'], wallC: ['#ff5fa2', '#ffffff'], wallKinds: ['candy'], bushC: '#c77dff', bushKind: 'cotton', sky: ['#ffb3de', '#fff0b3'], hazard: 'lava', hazardAmt: 0.08, hazardColor: '#7b3f1d', deco: ['lolli', 'cupcake'], feat: { pad: 1 }, music: { root: 60, scale: 'major', bpm: 120, wave: 'triangle', mood: 'sweet' }, light: 1.2 }),
  th('volcisle', 'Vulkaninsel', 'Lavainsel', { floor: ['#e0c28b', '#d3b47a'], wallC: ['#3a2a2a', '#5a3a2a'], wallKinds: ['rock', 'palm'], bushC: '#2fbf71', bushKind: 'palmbush', sky: ['#ff8c42', '#ffd1a1'], weather: 'ash', hazard: 'lava', hazardAmt: 0.14, glow: 'lava', deco: ['ember'], feat: { pad: 1 }, music: { root: 45, scale: 'phryg', bpm: 120, wave: 'sawtooth', mood: 'tribal' }, light: 1.0, hazardColor: '#ff6a2a' }),
  th('snow', 'Schneelandschaft', 'Schnee', { floor: ['#ffffff', '#eef6ff'], wallC: ['#2d6a4f', '#40916c'], wallKinds: ['pine'], bushC: '#d8f3dc', bushKind: 'frost', sky: ['#b8d8ff', '#ffffff'], weather: 'snow', ice: 0.2, deco: ['snowman'], feat: { pad: 1 }, music: { root: 55, scale: 'major', bpm: 100, wave: 'triangle', mood: 'cozy' }, light: 1.2 }),
  th('tropic', 'Tropeninsel', 'Palmen', { floor: ['#ffe8a6', '#f5db8e'], wallC: ['#6b4f2d', '#2f9e44'], wallKinds: ['palm', 'rock'], bushC: '#3ddc5c', bushKind: 'fern', sky: ['#40c9ff', '#fff1b8'], hazard: 'water', hazardAmt: 0.2, deco: ['flower', 'shell'], feat: { pad: 1 }, music: { root: 52, scale: 'major', bpm: 116, wave: 'triangle', mood: 'island' }, light: 1.2 }),
  th('ghost', 'Geisterstadt', 'Geister', { floor: ['#7d6e63', '#6f6157'], wallC: ['#5c4033', '#6e4b3a'], wallKinds: ['wood'], bushC: '#8d7b3f', bushKind: 'tumble', sky: ['#3a2b4f', '#a67c8a'], weather: 'fog', night: true, glow: 'windows', deco: ['tomb', 'lamp'], crate: 'barrel', feat: { secret: 1, tele: 1 }, music: { root: 43, scale: 'minor', bpm: 92, wave: 'sine', mood: 'spooky' }, light: 0.7 }),
  th('temple', 'Geheimnisvoller Tempel', 'Tempel', { floor: ['#c9b37a', '#bda768'], wallC: ['#a38b4f', '#8c7640'], wallKinds: ['pillar', 'tomb'], bushC: '#3f9f4f', bushKind: 'fern', breakBush: true, sky: ['#2d6a4f', '#d8f3a0'], hazard: 'lava', hazardAmt: 0.06, deco: ['idol', 'torch'], feat: { secret: 1, tele: 1, plat: 1 }, music: { root: 47, scale: 'phryg', bpm: 108, wave: 'triangle', mood: 'mystic' }, light: 0.9, hazardColor: '#ff8a1f' }),
  th('factory', 'Roboterfabrik', 'Fabrik', { floor: ['#6b7280', '#5f6573'], wallC: ['#ff9f1c', '#e07a1f'], wallKinds: ['pipe', 'metal'], bushC: '#cfd8dc', bushKind: 'steam', sky: ['#3b3f4a', '#7c8596'], weather: 'smoke', deco: ['gear', 'pipe'], crate: 'crate', feat: { boost: 1, pad: 1, tele: 1 }, music: { root: 41, scale: 'minor', bpm: 130, wave: 'square', mood: 'industrial' }, light: 0.9 }),
  th('colony', 'Weltraumkolonie', 'Kolonie', { floor: ['#b5654a', '#a85a40'], wallC: ['#8c4a38', '#c97a5a'], wallKinds: ['dome', 'rock'], bushC: '#9bff6a', bushKind: 'alien', sky: ['#2a0f1a', '#ff9a6b'], weather: 'dust', night: false, hazard: 'void', hazardAmt: 0.05, glow: 'panel', deco: ['antenna', 'crystal'], crate: 'crate', feat: { pad: 1, tele: 1, boost: 1 }, music: { root: 46, scale: 'dorian', bpm: 112, wave: 'sawtooth', mood: 'frontier' }, light: 0.95 }),
];
export const THEME = Object.fromEntries(THEMES.map((t) => [t.id, t]));

export const STYLES = [
  { id: 'cross', name: 'Kreuzung' }, { id: 'scatter', name: 'Streuung' }, { id: 'bushfield', name: 'Dickicht' },
  { id: 'fortress', name: 'Festung' }, { id: 'river', name: 'Flussübergang' }, { id: 'maze', name: 'Labyrinth' },
  { id: 'ring', name: 'Ring' }, { id: 'pillars', name: 'Säulenhalle' }, { id: 'diagonal', name: 'Diagonale' },
  { id: 'courtyards', name: 'Innenhöfe' }, { id: 'terraces', name: 'Terrassen (mehrere Ebenen)' },
];

export const SIZES = { S: { w: 25, h: 17, name: 'Klein' }, M: { w: 31, h: 21, name: 'Mittel' }, L: { w: 41, h: 27, name: 'Groß' }, XL: { w: 55, h: 37, name: 'Riesig' } };

// Alle Standard-Arenen: 21 Welten × 11 Stile = 231
export const ARENAS = [];
THEMES.forEach((t) => STYLES.forEach((s, si) => {
  const id = `${t.id}:${s.id}`;
  const seed = hashStr(id);
  const sizeKey = ['S', 'M', 'M', 'L'][seed % 4];
  ARENAS.push({ id, theme: t.id, style: s.id, seed, size: sizeKey, name: `${t.pre}-${s.name}`, kind: 'std' });
}));

// Saisonale / Event-Arenen (wechseln mit Events, siehe data/meta.js)
export const EVENT_ARENAS = [
  { id: 'ev:halloween', theme: 'ghost', style: 'courtyards', name: 'Kürbis-Friedhof', event: 'halloween', tint: '#ff7a1a', deco: ['pumpkin'] },
  { id: 'ev:xmas', theme: 'snow', style: 'ring', name: 'Wichtelwerkstatt', event: 'xmas', tint: '#ff4d6d', deco: ['gift'] },
  { id: 'ev:easter', theme: 'toy', style: 'bushfield', name: 'Osterwiese', event: 'easter', tint: '#9ef01a', deco: ['egg'] },
  { id: 'ev:summer', theme: 'tropic', style: 'river', name: 'Sommerstrand', event: 'summer', tint: '#ffd60a', deco: ['umbrella'] },
  { id: 'ev:space', theme: 'space', style: 'terraces', name: 'Sternschnuppen-Gipfel', event: 'space', tint: '#9d4edd', deco: ['star'] },
  { id: 'ev:pirate', theme: 'pirate', style: 'fortress', name: 'Schatzbucht-Festung', event: 'pirate', tint: '#caa56a', deco: ['anchor'] },
  { id: 'ev:dragon', theme: 'volcano', style: 'ring', name: 'Drachenhort', event: 'dragon', tint: '#ff4d4d', deco: ['bone'] },
  { id: 'ev:robot', theme: 'factory', style: 'maze', name: 'Prototyp-Labyrinth', event: 'robot', tint: '#00b4d8', deco: ['gear'] },
  { id: 'ev:birthday', theme: 'candy', style: 'pillars', name: 'Geburtstagstorte', event: 'birthday', tint: '#ff70a6', deco: ['balloon'] },
  { id: 'ev:anniv', theme: 'toy', style: 'diagonal', name: 'Jubiläums-Parkett', event: 'anniv', tint: '#ffd23c', deco: ['confetti'] },
].map((a) => ({ ...a, seed: hashStr(a.id), size: 'M', kind: 'event' }));

export const ARENA_BY_ID = Object.fromEntries([...ARENAS, ...EVENT_ARENAS].map((a) => [a.id, a]));
