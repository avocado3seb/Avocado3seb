// Karriere-Daten: Klassen, Meisterschaften, Teams, Sponsoren, Fahrerfeld, Punkte & Preisgelder (reine Daten/Logik)
import { RNG, clamp, hashStr, fmtMoney } from './util.js';
import { W, REGIONS } from './world.js';
import { makeProfile } from './ai.js';
import { BIKES, newOwned } from './bikeData.js';

export const CAREER_CLASSES = [
  { id: 0, name: 'Anfänger', short: 'Rookie', tier: 1, base: 900, ai: 0, color: '#4cd964', lic: { level: 1 }, desc: 'Kleine Bikes, kurze Rennen – lerne die Grundlagen.' },
  { id: 1, name: 'Amateur', short: 'Amateur', tier: 2, base: 2600, ai: 1, color: '#5ac8fa', lic: { level: 4, lessons: 5 }, desc: '250er und Enduro. Härtere Gegner, mehr Sponsoren.' },
  { id: 2, name: 'Profi', short: 'Pro', tier: 3, base: 7500, ai: 2, color: '#ffcc00', lic: { level: 9, title: 1 }, desc: '450er und Elektro. Nationale Meisterschaften.' },
  { id: 3, name: 'Elite', short: 'Elite', tier: 4, base: 19000, ai: 3, color: '#ff3b30', lic: { level: 15, title: 2 }, desc: 'Factory-Bikes, Weltmeisterschaft und Supercross-Finale.' },
];
export const POINTS = [25, 22, 20, 18, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
export const prizeFor = (cls, pos) => Math.round(CAREER_CLASSES[cls].base * Math.max(0.05, 1 - 0.075 * (pos - 1)) * (pos <= 10 ? 1 : 0.35) / 10) * 10;
export const levelFor = (xp) => Math.min(40, Math.floor(Math.sqrt(Math.max(0, xp) / 90)) + 1);
export const xpForLevel = (l) => Math.round((l - 1) * (l - 1) * 90);

// ---- Meisterschaften (Runden = Rundstrecken-Indices: Region*10 + Slot; Slots: 0-2 klassisch, 3-6 Themenstrecke, 7 Training, 8 Nacht, 9 Indoor-Arena)
const reg = (slot, regions) => regions.map((r) => r * 10 + slot);
const CH = [
  { id: 'c0a', cls: 0, name: 'Sonnental Junior Cup', rounds: [0, 1, 2, 7, 10], laps: 2, desc: 'Der Einstieg im Sonnental.' },
  { id: 'c0b', cls: 0, name: 'Landesmeisterschaft Nachwuchs', rounds: reg(0, [1, 2, 3, 6, 7, 8]), laps: 2, desc: 'Sechs Läufe quer durchs Land.' },
  { id: 'c0c', cls: 0, name: 'Akademie-Pokal (Trainingsstrecken)', rounds: reg(7, [0, 1, 2, 3, 4, 5]), laps: 2, desc: 'Kurze, faire Kurse – ideal zum Üben.' },
  { id: 'c0d', cls: 0, name: 'Wald- & Moor-Cup', rounds: [11, 12, 70, 71, 72], laps: 2, desc: 'Schlamm, Wurzeln und Nebel für Einsteiger.' },
  { id: 'c1a', cls: 1, name: 'Amateur Open', rounds: [3, 4, 13, 14, 23, 24], laps: 3, desc: 'Sechs Rennen für ambitionierte Amateure.' },
  { id: 'c1b', cls: 1, name: 'Lichterstadt Nacht-Serie', rounds: [90, 91, 92, 93, 94], laps: 3, desc: 'Rennen unter Flutlicht in der Lichterstadt.' },
  { id: 'c1c', cls: 1, name: 'Enduro-Cup', rounds: reg(5, [1, 7, 3, 4, 5, 6]), laps: 3, desc: 'Enge Kurse mit Baumstämmen und Hindernissen.' },
  { id: 'c1d', cls: 1, name: 'Wüsten-Rallye', rounds: [20, 21, 23, 24, 33, 34], laps: 3, desc: 'Sand, Dünen und rote Canyons.' },
  { id: 'c1e', cls: 1, name: 'Küsten-Cup', rounds: [60, 61, 62, 63, 64, 65], laps: 3, desc: 'Strand, Wind und Klippen an der Salzküste.' },
  { id: 'c2a', cls: 2, name: 'Pro Nationals', rounds: reg(1, [0, 1, 2, 3, 4, 5, 6, 8]), laps: 4, desc: 'Die nationale Profi-Meisterschaft.' },
  { id: 'c2b', cls: 2, name: 'Supercross Pro', rounds: [91, 92, 93, 94, 96, 90], laps: 4, desc: 'Stadion-Action: Rhythmus-Sektionen & Flutlicht.' },
  { id: 'c2c', cls: 2, name: 'Nacht-GP-Serie', rounds: reg(8, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]), laps: 4, desc: 'Zehn Nachtrennen unter Flutlicht.' },
  { id: 'c2d', cls: 2, name: 'Gebirgs-Challenge', rounds: [46, 43, 44, 56, 53, 54, 86, 83], laps: 4, desc: 'Schnee, Fels und Vulkanasche – die härtesten Bergstrecken.' },
  { id: 'c3a', cls: 3, name: 'Welt-Meisterschaft', rounds: [2, 12, 25, 36, 46, 56, 66, 76, 86, 96], laps: 5, desc: 'Zehn Läufe um den WM-Titel.' },
  { id: 'c3b', cls: 3, name: 'Elite Supercross Finale', rounds: [91, 94, 96, 99, 19, 49], laps: 5, desc: 'Das große Finale der besten Fahrer.' },
  { id: 'c3c', cls: 3, name: 'Indoor Arena Masters', rounds: reg(9, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]), laps: 5, desc: 'Zehn Hallen, null Wetter, pures Supercross.' },
  { id: 'c3d', cls: 3, name: 'Mitternachts-Cup', rounds: [98, 99, 88, 89, 78, 79], laps: 5, desc: 'Nachtrennen und Arenen im Wechsel.' },
  { id: 'c3e', cls: 3, name: 'Weltreise-Serie', rounds: reg(1, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]), laps: 5, desc: 'Je ein Lauf in jeder Region der Welt.' },
];
export function championships() {
  const nC = W.circuits.length; return CH.map((c) => ({ ...c, rounds: c.rounds.map((r) => Math.min(nC - 1, r)), rounds_: c.rounds.length }));
}
export const champById = (id) => championships().find((c) => c.id === id);

// ---- Fahrerfeld (60 Fahrer, 15 je Klasse)
const FIRST = ['Luca', 'Jonas', 'Mats', 'Elias', 'Noah', 'Felix', 'Tom', 'Ben', 'Leon', 'Paul', 'Finn', 'Max', 'Jan', 'Eric', 'Tim', 'Nico', 'Sven', 'Kai', 'Arne', 'Ole', 'Marco', 'Diego', 'Rafa', 'Hugo', 'Theo', 'Yuki', 'Kenji', 'Ryo', 'Aiden', 'Cole', 'Jace', 'Ryder', 'Tyler', 'Mateo', 'Andre', 'Pedro', 'Viktor', 'Anton', 'Lars', 'Emil', 'Maya', 'Lena', 'Nora', 'Sofia', 'Jana', 'Mia', 'Ida', 'Zoe', 'Lara', 'Emma'];
const LAST = ['Brandt', 'Keller', 'Novak', 'Larsen', 'Moretti', 'Vargas', 'Kowalski', 'Lindqvist', 'Hartmann', 'Dubois', 'Tanaka', 'Reyes', 'Okafor', 'Schmitt', 'Bergström', 'Fischer', 'Weber', 'Ivanov', 'Costa', 'Ortega', 'Haas', 'Nilsson', 'Maier', 'Petit', 'Jensen', 'Vogel', 'Wolff', 'Lang', 'Berger', 'Sato', 'Kim', 'Carter', 'Hughes', 'Cole', 'Ramos', 'Silva', 'Becker', 'Braun', 'Stein', 'Frei'];
const FLAGS = ['🇩🇪', '🇺🇸', '🇸🇪', '🇮🇹', '🇦🇹', '🇫🇮', '🇳🇴', '🇯🇵', '🇪🇸', '🇨🇭', '🇫🇷', '🇳🇱', '🇧🇷', '🇦🇺', '🇬🇧', '🇨🇿'];
let ROSTER = null;
export function roster() {
  if (ROSTER) return ROSTER; const rng = new RNG(424242); ROSTER = [];
  for (let i = 0; i < 60; i++) {
    const cls = Math.floor(i / 15); const name = `${rng.pick(FIRST)} ${rng.pick(LAST)}`; const nat = rng.pick(FLAGS); const prof = makeProfile(new RNG(1000 + i * 31), cls, name, nat);
    ROSTER.push({ id: 'r' + i, name, nat, cls, prof, num: 2 + ((i * 7 + 3) % 97), teamIdx: i % TEAMS.length, hue: (i * 47) % 360 });
  }
  return ROSTER;
}
// ---- Teams
export const TEAMS = [
  { id: 't0', name: 'Rusty Wheels Racing', tier: 1, c: ['#c0392b', '#f1c40f', '#111'], brand: 'kestrel', base: 250, win: 400, pod: 150, need: { fans: 0 }, perk: 'Ersatzteile −10 %', disc: 0.1, country: 'DE' },
  { id: 't1', name: 'Green Valley MX', tier: 1, c: ['#27ae60', '#ecf0f1', '#111'], brand: 'vortex', base: 300, win: 450, pod: 180, need: { fans: 50 }, perk: 'Gratis Reifen je Rennen', disc: 0.05, country: 'US' },
  { id: 't2', name: 'Nordic Dirt Team', tier: 2, c: ['#2980b9', '#ecf0f1', '#f39c12'], brand: 'rolfson', base: 700, win: 900, pod: 350, need: { fans: 300 }, perk: 'Fahrwerks-Support', disc: 0.12, country: 'FI' },
  { id: 't3', name: 'Helix Junior Squad', tier: 2, c: ['#1c4fd8', '#f2f2f2', '#ffd400'], brand: 'helix', base: 800, win: 1000, pod: 400, need: { fans: 400 }, perk: 'Werksteile günstiger', disc: 0.15, country: 'IT' },
  { id: 't4', name: 'Ironfang Factory Junior', tier: 2, c: ['#c0111f', '#161616', '#e8e8e8'], brand: 'ironfang', base: 900, win: 1100, pod: 450, need: { fans: 600 }, perk: 'Motorrevision gratis', disc: 0.1, country: 'SE' },
  { id: 't5', name: 'Apex Racing Pro', tier: 3, c: ['#f4f4f4', '#d6001c', '#0a0a0a'], brand: 'apex', base: 2400, win: 3000, pod: 1200, need: { fans: 1500 }, perk: 'Factory-Fahrwerk', disc: 0.2, country: 'AT' },
  { id: 't6', name: 'Tundra Works', tier: 3, c: ['#0d6e8c', '#e8eef2', '#ff5a1f'], brand: 'tundra', base: 2600, win: 3200, pod: 1300, need: { fans: 2000 }, perk: 'Wartung gratis', disc: 0.2, country: 'NO' },
  { id: 't7', name: 'Sakura Moto Division', tier: 3, c: ['#e8e8e8', '#d4145a', '#111'], brand: 'sakura', base: 2800, win: 3400, pod: 1400, need: { fans: 2500 }, perk: 'Hochdrehzahl-Tuning', disc: 0.18, country: 'JP' },
  { id: 't8', name: 'Matador Factory Team', tier: 4, c: ['#ffcf00', '#111111', '#c8102e'], brand: 'matador', base: 7000, win: 9000, pod: 3500, need: { fans: 5000 }, perk: 'Werks-Bike gestellt', disc: 0.3, country: 'ES' },
  { id: 't9', name: 'Kestrel Factory Racing', tier: 4, c: ['#ff6a00', '#111111', '#ffffff'], brand: 'kestrel', base: 7500, win: 9500, pod: 3800, need: { fans: 6500 }, perk: 'Werks-Bike gestellt', disc: 0.3, country: 'DE' },
  { id: 't10', name: 'Nova Electric Works', tier: 4, c: ['#00c2a8', '#0a0f14', '#f0f4f8'], brand: 'nova', base: 8000, win: 10000, pod: 4000, need: { fans: 8000 }, perk: 'Elektro-Werks-Bike', disc: 0.3, country: 'CH' },
  { id: 't11', name: 'Vortex Thunder Racing', tier: 4, c: ['#2fb34a', '#101010', '#d9d9d9'], brand: 'vortex', base: 8200, win: 10500, pod: 4200, need: { fans: 10000 }, perk: 'Unbegrenzte Ersatzteile', disc: 0.35, country: 'US' },
];
// ---- Sponsoren
export const SPONSORS = [
  { id: 's0', name: 'Volt Energy', short: 'VOLT', tier: 0, bg: '#ffe600', fg: '#111', cat: 'Energy-Drink' }, { id: 's1', name: 'GripTek Tires', short: 'GRIP', tier: 0, bg: '#111', fg: '#ffcc00', cat: 'Reifen' },
  { id: 's2', name: 'DirtOil', short: 'DIRT', tier: 0, bg: '#c0392b', fg: '#fff', cat: 'Öl & Schmierstoffe' }, { id: 's3', name: 'HelmetHub', short: 'HELM', tier: 0, bg: '#2980b9', fg: '#fff', cat: 'Ausrüstung' },
  { id: 's4', name: 'Sonnental Bank', short: 'SBNK', tier: 0, bg: '#27ae60', fg: '#fff', cat: 'Bank' }, { id: 's5', name: 'BoostBar', short: 'BOOST', tier: 1, bg: '#e67e22', fg: '#111', cat: 'Sportnahrung' },
  { id: 's6', name: 'AirFlow Filters', short: 'AFLO', tier: 1, bg: '#ecf0f1', fg: '#c0392b', cat: 'Luftfilter' }, { id: 's7', name: 'Quantum Mobile', short: 'QMOB', tier: 1, bg: '#8e44ad', fg: '#fff', cat: 'Telekom' },
  { id: 's8', name: 'Rapid Chain Co.', short: 'RCHN', tier: 1, bg: '#16a085', fg: '#fff', cat: 'Ketten' }, { id: 's9', name: 'Titan Suspension', short: 'TITAN', tier: 2, bg: '#f1c40f', fg: '#111', cat: 'Fahrwerk' },
  { id: 's10', name: 'RedLine Fuel', short: 'RLNF', tier: 2, bg: '#e74c3c', fg: '#fff', cat: 'Kraftstoff' }, { id: 's11', name: 'Alpine Watches', short: 'ALPN', tier: 2, bg: '#1abc9c', fg: '#111', cat: 'Uhren' },
  { id: 's12', name: 'MegaMotors Auto', short: 'MEGA', tier: 2, bg: '#34495e', fg: '#fff', cat: 'Automobil' }, { id: 's13', name: 'Phantom Goggles', short: 'PHNT', tier: 2, bg: '#000', fg: '#0ff', cat: 'Brillen' },
  { id: 's14', name: 'Sakura Electronics', short: 'SKRA', tier: 3, bg: '#fff', fg: '#d4145a', cat: 'Elektronik' }, { id: 's15', name: 'Zenith Airlines', short: 'ZNTH', tier: 3, bg: '#0a3d91', fg: '#fff', cat: 'Fluggesellschaft' },
  { id: 's16', name: 'Apex Energy Drink', short: 'APXE', tier: 3, bg: '#d6001c', fg: '#fff', cat: 'Energy-Drink' }, { id: 's17', name: 'IronCore Gear', short: 'IRON', tier: 3, bg: '#555', fg: '#ffb300', cat: 'Schutzausrüstung' },
  { id: 's18', name: 'Nova Power', short: 'NOVA', tier: 3, bg: '#00c2a8', fg: '#111', cat: 'Energie' }, { id: 's19', name: 'Global Logistics', short: 'GLOB', tier: 3, bg: '#2c3e50', fg: '#f39c12', cat: 'Logistik' },
];
export const OBJECTIVES = {
  finish_top: (n, m) => ({ type: 'finish_top', n, m, text: `${m}× unter die Top ${n} fahren` }), win: (m) => ({ type: 'win', m, text: `${m} Rennen gewinnen` }), clean: (m) => ({ type: 'clean', m, text: `${m} Rennen ohne Sturz beenden` }),
  jump: (d) => ({ type: 'jump', d, text: `Einen Sprung über ${d} m landen` }), hidden: (n) => ({ type: 'hidden', n, text: `${n} versteckte Sprünge entdecken` }), wheelie: (t) => ({ type: 'wheelie', t, text: `Einen ${t}-Sekunden-Wheelie` }),
  speed: (k) => ({ type: 'speed', k, text: `${k} km/h Höchstgeschwindigkeit erreichen` }), podium: (m) => ({ type: 'podium', m, text: `${m}× aufs Podium` }), fastlap: (m) => ({ type: 'fastlap', m, text: `${m}× schnellste Rennrunde` }),
};
export function sponsorOffers(fans, cls, seed, taken) {
  const rng = new RNG(seed); const out = []; const maxTier = Math.min(3, Math.floor(Math.log10(Math.max(10, fans)) - 0.6) + cls * 0.4);
  const pool = SPONSORS.filter((s) => s.tier <= maxTier && !taken.includes(s.id)); rng.shuffle(pool);
  for (const s of pool.slice(0, 5)) {
    const k = 1 + s.tier * 1.6; const kinds = [() => OBJECTIVES.finish_top(8 - Math.min(5, cls * 2 + s.tier), 3), () => OBJECTIVES.clean(2 + (rng.next() < 0.5 ? 1 : 0)), () => OBJECTIVES.jump(18 + 6 * s.tier), () => OBJECTIVES.hidden(2 + s.tier), () => OBJECTIVES.wheelie(4 + s.tier * 2), () => OBJECTIVES.speed(100 + s.tier * 8 + cls * 4), () => OBJECTIVES.podium(1 + (s.tier > 1 ? 1 : 0)), () => OBJECTIVES.win(1)];
    const obj = kinds[rng.int(kinds.length)](); const races = 4 + rng.int(5);
    out.push({ sponsor: s.id, obj, races, signing: Math.round((500 * k * (0.8 + rng.next() * 0.4)) / 50) * 50, perRace: Math.round((160 * k * (0.8 + rng.next() * 0.5)) / 10) * 10, bonus: Math.round((1800 * k * (0.9 + rng.next() * 0.5)) / 50) * 50, fans: Math.round(30 * k), progress: 0, id: 'o' + seed + s.id });
  }
  return out;
}
export const sponsorById = (id) => SPONSORS.find((s) => s.id === id);
export const teamById = (id) => TEAMS.find((t) => t.id === id);
// Bikes für die KI je Klasse
export function pickAIBike(cls, rng) {
  const tier = cls + 1; const pool = BIKES.filter((b) => (cls === 3 ? b.tier >= 3 : b.tier === tier || (cls === 2 && b.tier === 3)) && b.cls !== 'mini' || (cls === 0 && b.cls === 'mini' && rng.chance(0.3)));
  const pick = pool.length ? rng.pick(pool) : rng.pick(BIKES.filter((b) => b.tier <= tier)); return pick;
}
export function aiOwned(rider, cls, rng, teamColors) {
  const b = pickAIBike(cls, rng); const o = newOwned(b.id, 'ai' + rider.id); o.look.num = rider.num; if (teamColors) { o.look.c1 = teamColors[0]; o.look.c2 = teamColors[1]; o.look.c3 = teamColors[2]; o.look.pat = (rider.teamIdx * 3 + 1) % 10; }
  const lv = Math.floor(rider.prof.skill * 2.6); o.upg.engine = Math.min(4, lv + (cls > 1 ? 1 : 0)); o.upg.susp = Math.min(3, lv); o.upg.brakes = Math.min(3, lv > 1 ? 1 : 0); o.tire = rng.pick(['all', 'soft', 'hard']); o.name = `${b.model}`; return o;
}
export function kitFor(rider, team) { const c = team ? team.c : [`hsl(${rider.hue},65%,50%)`, '#151515', '#ffffff']; return { jersey: c[0], pants: c[1] === '#ecf0f1' ? '#222' : c[1], helmet: rider.hue % 2 ? '#f2f2f2' : c[2], gloves: '#202020', boots: '#e8e8e8', accent: c[2], skin: ['#c9967a', '#e0b090', '#8d5a3c', '#f0c8a8'][rider.num % 4] }; }
