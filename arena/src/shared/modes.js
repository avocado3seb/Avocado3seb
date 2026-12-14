// Spielmodi (reine Daten). type bestimmt die Regel-Logik in sim.js
export const DIFFS = [
  { id: 0, name: 'Einsteiger', react: 0.75, aim: 7.5, turn: 130, head: 0.03, speed: 0.8, memory: 1.6, burst: [0.2, 0.5], pause: [0.5, 1.1], sight: 38, strafe: 0.25 },
  { id: 1, name: 'Normal', react: 0.45, aim: 3.8, turn: 230, head: 0.1, speed: 0.9, memory: 2.4, burst: [0.3, 0.8], pause: [0.35, 0.8], sight: 50, strafe: 0.55 },
  { id: 2, name: 'Profi', react: 0.26, aim: 2.0, turn: 380, head: 0.2, speed: 1.0, memory: 3.2, burst: [0.4, 1.1], pause: [0.2, 0.55], sight: 62, strafe: 0.8 },
  { id: 3, name: 'Elite', react: 0.14, aim: 1.0, turn: 600, head: 0.34, speed: 1.04, memory: 4, burst: [0.5, 1.4], pause: [0.1, 0.35], sight: 75, strafe: 0.95 },
];
export const MUTATORS = {
  none: { id: 'none', name: 'Standard' },
  lowgrav: { id: 'lowgrav', name: 'Niedrige Schwerkraft', grav: 0.42, desc: 'Springe weit, schieße hoch.' },
  turbo: { id: 'turbo', name: 'Turbo', speed: 1.3, desc: 'Alles ist schneller.' },
  bighead: { id: 'bighead', name: 'Großer Kopf', head: 1.8, desc: 'Köpfe sind größer.' },
  hardcore: { id: 'hardcore', name: 'Hardcore', hp: 50, regen: false, desc: '50 Leben, keine Regeneration.' },
};
export const WEEKLY_ROTATION = ['lowgrav', 'turbo', 'bighead', 'hardcore'];

const T = (o) => ({ teams: true, sizes: [1, 2, 3, 4, 5, 10], size: 4, time: 480, respawn: 2.4, regen: true, loadout: 'free', freeze: 5, ...o });
export const MODES = {
  tdm: T({ id: 'tdm', name: 'Team-Deathmatch', type: 'dm', icon: '⚔', desc: 'Zwei Teams, erstes Team mit genug Eliminierungen gewinnt.', score: (n) => 20 + n * 8 }),
  ffa: T({ id: 'ffa', name: 'Jeder gegen Jeden', type: 'dm', teams: false, sizes: [4, 6, 8, 12, 16, 20], size: 8, icon: '☠', desc: 'Jeder gegen jeden – erster auf 25 gewinnt.', score: () => 25 }),
  duel: T({ id: 'duel', name: '1v1 Duell', type: 'elim', sizes: [1], size: 1, icon: '🎯', rounds: 5, roundTime: 75, regen: false, respawn: 0, desc: 'Best-of-9: Wer zuerst 5 Runden gewinnt.', freeze: 4 }),
  elim: T({ id: 'elim', name: 'Eliminierung', type: 'elim', sizes: [2, 3, 4, 5], size: 3, icon: '🛡', rounds: 6, roundTime: 90, regen: false, respawn: 0, desc: 'Rundenbasiert, kein Respawn. Letztes Team gewinnt.', freeze: 4 }),
  ranked: T({ id: 'ranked', name: 'Ranked', type: 'elim', sizes: [1, 2], size: 1, icon: '🏆', rounds: 5, roundTime: 75, regen: false, respawn: 0, ranked: true, desc: 'Rang-Punkte. Gegner passen sich deinem Rang an.', freeze: 4 }),
  koth: T({ id: 'koth', name: 'Kontrollpunkt', type: 'koth', icon: '⚑', score: () => 100, time: 600, desc: 'Halte die Zone – nur wenn kein Gegner drin ist, zählt es.' }),
  ctf: T({ id: 'ctf', name: 'Capture the Flag', type: 'ctf', sizes: [2, 3, 4, 5, 10], size: 4, icon: '⚐', score: () => 3, time: 600, desc: 'Erbeute die gegnerische Flagge, bring sie zur eigenen Basis.' }),
  gungame: T({ id: 'gungame', name: 'Waffenwechsel', type: 'gungame', teams: false, sizes: [4, 6, 8, 12], size: 6, icon: '🔫', loadout: 'gungame', desc: 'Jede Eliminierung gibt die nächste Waffe. Letzte: Messer.', time: 720 }),
  random: T({ id: 'random', name: 'Zufallswaffen', type: 'dm', icon: '🎲', loadout: 'random', score: (n) => 20 + n * 8, desc: 'Bei jedem Spawn eine neue Zufallswaffe.' }),
  sniper: T({ id: 'sniper', name: 'Scharfschützen', type: 'dm', icon: '🔭', loadout: 'sniper', score: (n) => 15 + n * 5, desc: 'Nur Scharfschützengewehre und Messer.' }),
  pistol: T({ id: 'pistol', name: 'Pistolen', type: 'dm', icon: '🔸', loadout: 'pistol', score: (n) => 20 + n * 6, desc: 'Nur Pistolen und Messer.' }),
  melee: T({ id: 'melee', name: 'Nahkampf', type: 'dm', icon: '🗡', loadout: 'melee', score: (n) => 12 + n * 4, desc: 'Nur Messer – schneller laufen.', speedMul: 1.12 }),
  warmup: T({ id: 'warmup', name: 'Aufwärmen', type: 'dm', teams: false, sizes: [4, 6, 8], size: 6, icon: '☀', score: () => 9999, time: 300, respawn: 1.2, freeze: 2, desc: 'Entspannt gegen leichte Bots. Keine Ranglisten-Wirkung.', warm: true }),
  weekly: T({ id: 'weekly', name: 'Wochenmodus', type: 'dm', icon: '★', score: (n) => 20 + n * 8, desc: 'Wechselnde Regel-Variante – jede Woche eine andere.', weekly: true }),
  survival: T({ id: 'survival', name: 'Überleben', type: 'survival', sizes: [1, 2, 3, 4], size: 2, teams: true, icon: '🌊', respawn: 0, desc: 'Kooperativ gegen Wellen von Bots. Wie weit kommt ihr?', time: 99999, freeze: 4 }),
  // Training
  range: T({ id: 'range', name: 'Schießstand', type: 'range', sizes: [1], size: 1, teams: false, icon: '◎', time: 99999, freeze: 0, desc: 'Ziele in verschiedenen Entfernungen.', training: true }),
  testarena: T({ id: 'testarena', name: 'Waffen-Testarena', type: 'range', sizes: [1], size: 1, teams: false, icon: '🧪', time: 99999, freeze: 0, loadout: 'all', desc: 'Alle Waffen ausprobieren.', training: true }),
  aim: T({ id: 'aim', name: 'Aim-Trainer', type: 'aim', sizes: [1], size: 1, teams: false, icon: '✛', time: 60, freeze: 3, desc: '60 Sekunden Ziele treffen.', training: true }),
  parkour: T({ id: 'parkour', name: 'Bewegungsparcours', type: 'parkour', sizes: [1], size: 1, teams: false, icon: '⇪', time: 300, freeze: 3, desc: 'Springen, Rutschen, Zeitrekord.', training: true }),
};
export const MATCH_MODES = ['tdm', 'ffa', 'duel', 'elim', 'ranked', 'koth', 'ctf', 'gungame', 'random', 'sniper', 'pistol', 'melee', 'warmup', 'weekly', 'survival'];
export const TRAIN_MODES = ['range', 'testarena', 'aim', 'parkour'];
export function weekIndex(d = new Date()) { return Math.floor((d.getTime() - Date.UTC(2026, 0, 5)) / (7 * 86400000)); }
export function weeklyMutator(d = new Date()) { return WEEKLY_ROTATION[((weekIndex(d) % 4) + 4) % 4]; }
