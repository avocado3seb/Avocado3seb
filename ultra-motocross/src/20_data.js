// ===================== 20_data.js — Inhalte: Motorräder, Strecken, Karriere =====================
const BRANDS = [
  { id: 'vortex', name: 'Vortex', code: 'VX', cols: ['#ff6a00', '#15151a', '#ffd000'] },
  { id: 'ironclad', name: 'Ironclad', code: 'IC', cols: ['#8e949c', '#d11a1a', '#15151a'] },
  { id: 'tundra', name: 'Tundra', code: 'TN', cols: ['#1d5fd6', '#f2f4f7', '#ffb400'] },
  { id: 'zephyr', name: 'Zephyr', code: 'ZR', cols: ['#10b8a6', '#ffe14d', '#16202a'] },
  { id: 'rhino', name: 'Rhino', code: 'RH', cols: ['#2f9e44', '#14181a', '#e8e8e8'] },
  { id: 'falken', name: 'Falken', code: 'FK', cols: ['#e5202b', '#f5f5f5', '#202020'] },
  { id: 'cobra', name: 'Cobra', code: 'CB', cols: ['#161616', '#9eff00', '#bbbbbb'] },
  { id: 'dune', name: 'Dune', code: 'DN', cols: ['#d9b36b', '#e8590c', '#2b2118'] },
  { id: 'titan', name: 'Titan', code: 'TT', cols: ['#ffd400', '#181818', '#ffffff'] },
  { id: 'apex', name: 'Apex', code: 'AX', cols: ['#7b2fd6', '#c7ccd6', '#101018'] }
];
// Modellreihen: Klasse, Hubraum, Motorart, Leistung kW, Masse kg, Höchstgeschwindigkeit km/h (Endgang), Basispreis
const SLOTS = [
  { cls: 'Junior', cc: 85, eng: '2T', kw: 10.5, mass: 72, top: 86, price: 0, lvl: 1, tag: '' },
  { cls: 'Sport', cc: 125, eng: '2T', kw: 21, mass: 86, top: 104, price: 4200, lvl: 1, tag: 'S' },
  { cls: 'Race', cc: 125, eng: '2T', kw: 24, mass: 88, top: 108, price: 8800, lvl: 3, tag: 'R' },
  { cls: 'Pro', cc: 250, eng: '2T', kw: 33, mass: 97, top: 118, price: 15500, lvl: 6, tag: '' },
  { cls: 'Trail', cc: 250, eng: '4T', kw: 27, mass: 103, top: 116, price: 19000, lvl: 7, tag: 'T' },
  { cls: 'Factory', cc: 250, eng: '4T', kw: 31, mass: 101, top: 122, price: 34000, lvl: 10, tag: 'F' },
  { cls: 'Race', cc: 350, eng: '4T', kw: 35, mass: 105, top: 126, price: 52000, lvl: 13, tag: '' },
  { cls: 'Pro', cc: 450, eng: '4T', kw: 38, mass: 107, top: 128, price: 72000, lvl: 16, tag: '' },
  { cls: 'Factory', cc: 450, eng: '4T', kw: 41, mass: 106, top: 132, price: 105000, lvl: 20, tag: 'F' },
  { cls: 'E-MX', cc: 0, eng: 'EV', kw: 44, mass: 118, top: 120, price: 140000, lvl: 24, tag: 'E' }
];
const SERIES = ['', 'X', 'GP', 'MX', 'Z', 'SX', 'Evo', 'Rally', 'Pro', 'S'];
const BIKES = (() => {
  const out = []; const r = rng(4242);
  BRANDS.forEach((b, bi) => SLOTS.forEach((s, si) => {
    const k = 0.95 + r() * 0.12, mk = 0.97 + r() * 0.07;
    const kw = +(s.kw * k).toFixed(1), mass = Math.round(s.mass * mk + (r() - 0.5) * 3);
    const hp = Math.round(kw * 1.36);
    const series = SERIES[(bi * 3 + si) % SERIES.length];
    const nm = s.eng === 'EV' ? `${b.name} ${b.code}-E ${series || 'Volt'}` : `${b.name} ${b.code} ${s.cc}${s.tag}${series ? ' ' + series : ''}`;
    out.push({
      id: 'b' + (bi * 10 + si), brand: b.id, brandName: b.name, name: nm, cls: s.cls, cc: s.cc, eng: s.eng, kw, hp, mass,
      top: Math.round(s.top * (0.97 + r() * 0.06)), handling: +(0.82 + r() * 0.3 + (s.cc <= 125 ? 0.08 : 0)).toFixed(2),
      susp: +(0.85 + r() * 0.3 + si * 0.012).toFixed(2), grip: +(0.92 + r() * 0.14).toFixed(2), brake: +(0.9 + r() * 0.2).toFixed(2),
      price: Math.round(s.price * (0.92 + r() * 0.18) / 50) * 50, lvl: s.lvl, cols: b.cols.slice(), idx: bi * 10 + si, slot: si, cc3: s.cc
    });
  }));
  // eindeutige Namen sicherstellen
  const seen = {}; out.forEach(b => { if (seen[b.name]) b.name += ' II'; seen[b.name] = 1; });
  return out;
})();
const BIKE_BY_ID = {}; BIKES.forEach(b => BIKE_BY_ID[b.id] = b);
const STARTER_BIKES = ['b0', 'b11'];

// ---- Teile / Design ----
const PAINTS = ['#ff6a00', '#e5202b', '#d62d8f', '#7b2fd6', '#1d5fd6', '#0ea5e9', '#10b8a6', '#2f9e44', '#9eff00', '#ffd400', '#f5f5f5', '#8e949c', '#2a2d33', '#15151a', '#d9b36b', '#a0522d'];
const PATTERNS = [{ id: 0, n: 'Einfarbig' }, { id: 1, n: 'Seitenstreifen' }, { id: 2, n: 'Zweigeteilt' }, { id: 3, n: 'Blitz' }, { id: 4, n: 'Karo-Bänder' }, { id: 5, n: 'Flammen' }];
const RIMS = [{ id: 0, n: 'Speichenrad', price: 0 }, { id: 1, n: 'Gussrad', price: 900 }, { id: 2, n: 'Carbon-Felge', price: 2600 }, { id: 3, n: 'Kreuzspeiche', price: 1400 }];
const RIM_COLS = ['#c8ccd2', '#1a1a1e', '#ffd400', '#ff6a00', '#e5202b', '#1d5fd6'];
const TIRES = [
  { id: 'std', n: 'Allround', price: 0, g: { dirt: 1, mud: .88, sand: .92, snow: .85, grass: .96, rock: .95 }, rr: 1, col: '#222' },
  { id: 'hard', n: 'Hartboden', price: 600, g: { dirt: 1.1, mud: .7, sand: .8, snow: .7, grass: .85, rock: 1.05 }, rr: .85, col: '#2a2a2a' },
  { id: 'soft', n: 'Weichboden', price: 600, g: { dirt: 1.05, mud: 1.05, sand: 1.0, snow: .95, grass: 1.05, rock: .9 }, rr: 1.1, col: '#1c1c1c' },
  { id: 'mud', n: 'Schlamm-Spezial', price: 1100, g: { dirt: .95, mud: 1.28, sand: .95, snow: 1.05, grass: 1.12, rock: .85 }, rr: 1.15, col: '#26231f' },
  { id: 'sand', n: 'Sand-Paddel', price: 1100, g: { dirt: .95, mud: .9, sand: 1.3, snow: 1.0, grass: .95, rock: .85 }, rr: 1.05, col: '#2d2820' }
];
const SEATS = [{ id: 0, n: 'Schwarz', c: '#16161a' }, { id: 1, n: 'Rennrot', c: '#a3121b' }, { id: 2, n: 'Grip-Grau', c: '#4a4d55' }, { id: 3, n: 'Team-Blau', c: '#1b3f9a' }, { id: 4, n: 'Neon', c: '#7ad000' }];
const STICKERS = [{ id: 0, n: 'Keine' }, { id: 1, n: 'Sponsor-Balken' }, { id: 2, n: 'Sterne' }, { id: 3, n: 'Zielflagge' }, { id: 4, n: 'Totenkopf-Block' }, { id: 5, n: 'Pfeile' }];
const PLATE_COLS = [{ n: 'Weiß/Schwarz', b: '#f2f2f2', t: '#111' }, { n: 'Gelb/Schwarz', b: '#ffd400', t: '#111' }, { n: 'Schwarz/Weiß', b: '#16161a', t: '#f2f2f2' }, { n: 'Rot/Weiß', b: '#d11a1a', t: '#fff' }, { n: 'Blau/Weiß', b: '#1b4fc0', t: '#fff' }];
const HELMETS = [{ id: 0, n: 'Einfarbig' }, { id: 1, n: 'Mittelstreifen' }, { id: 2, n: 'Zweigeteilt' }, { id: 3, n: 'Sterne' }, { id: 4, n: 'Schachbrett' }];
const GEAR_PATTERNS = [{ id: 0, n: 'Einfarbig' }, { id: 1, n: 'Schulterblock' }, { id: 2, n: 'Querstreifen' }];

const TEAMS = [
  { id: 'priv', n: 'Privatfahrer', desc: 'Keine Bindung, volle Preisgelder.', cls: 0, bonus: { money: 1.15, power: 1, xp: 1 }, col: '#8e949c' },
  { id: 'rookie', n: 'Junior Racing', desc: '+6 % XP, hilft beim Einstieg.', cls: 0, bonus: { money: 1, power: 1, xp: 1.06 }, col: '#10b8a6' },
  { id: 'falken', n: 'Falken Works', desc: '+3 % Leistung.', cls: 1, bonus: { money: 1, power: 1.03, xp: 1 }, col: '#e5202b' },
  { id: 'dune', n: 'Dune Offroad', desc: '+8 % Preisgeld, +2 % Leistung.', cls: 1, bonus: { money: 1.08, power: 1.02, xp: 1 }, col: '#d9b36b' },
  { id: 'titan', n: 'Titan Factory', desc: '+5 % Leistung, +5 % XP.', cls: 2, bonus: { money: 1, power: 1.05, xp: 1.05 }, col: '#ffd400' },
  { id: 'apex', n: 'Apex Elite', desc: '+12 % Preisgeld, +4 % Leistung.', cls: 2, bonus: { money: 1.12, power: 1.04, xp: 1 }, col: '#7b2fd6' }
];
const SPONSORS = [
  { id: 'nitro', n: 'NitroFuel', obj: 'top5', t: 'Platz 1–5', pay: 600, col: '#ff6a00' },
  { id: 'grip', n: 'GripWorks Reifen', obj: 'podium', t: 'Podium', pay: 1100, col: '#1d5fd6' },
  { id: 'clean', n: 'CleanRide Öl', obj: 'nocrash', t: 'Sturzfrei bleiben', pay: 800, col: '#2f9e44' },
  { id: 'speed', n: 'Speedline Helme', obj: 'fastlap', t: 'Schnellste Runde', pay: 1500, col: '#e5202b' },
  { id: 'air', n: 'AirTime Energy', obj: 'air', t: '12 s Flugzeit sammeln', pay: 900, col: '#9eff00' },
  { id: 'win', n: 'Goldkranz Bank', obj: 'win', t: 'Rennen gewinnen', pay: 2400, col: '#ffd400' },
  { id: 'top', n: 'TopSpeed Telekom', obj: 'speed', t: '110 km/h erreichen', pay: 500, col: '#7b2fd6' },
  { id: 'jump', n: 'BigJump Sport', obj: 'jump', t: 'Sprung über 25 m', pay: 1000, col: '#0ea5e9' }
];
const CLASSES = [
  { id: 'rookie', n: 'Anfängerklasse', skill: 0.80, maxSlot: 2, events: 6, prize: 1000, fill: 11, laps: 2, sub: 'Bis 125 ccm · lockere Gegner', unlock: null, rivals: 3, trophy: 'Anfänger-Pokal' },
  { id: 'amateur', n: 'Amateurklasse', skill: 0.89, maxSlot: 5, events: 7, prize: 2400, fill: 13, laps: 3, sub: 'Bis 250 ccm · starke Konkurrenz', unlock: 'rookie', rivals: 4, trophy: 'Amateur-Meisterpokal' },
  { id: 'pro', n: 'Profi-Klasse', skill: 0.98, maxSlot: 9, events: 8, prize: 5600, fill: 15, laps: 3, sub: 'Alle Motorräder · Weltklasse-Feld', unlock: 'amateur', rivals: 5, trophy: 'Profi-Weltmeisterpokal' }
];
const POINTS = [25, 22, 20, 18, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
const FIRST = ['Max', 'Leon', 'Jonas', 'Finn', 'Luca', 'Noah', 'Elias', 'Paul', 'Ben', 'Tim', 'Felix', 'Jan', 'Tom', 'Nico', 'Erik', 'Mats', 'Ole', 'Hugo', 'Theo', 'Marco', 'Luis', 'Kai', 'Sven', 'Lars', 'Jakob', 'Emil', 'Anton', 'Yannik', 'Ryan', 'Liam', 'Carlos', 'Diego', 'Tyler', 'Jack', 'Mika', 'Aiden', 'Sami', 'Ivo', 'Milan', 'Tobi'];
const LAST = ['Berger', 'Kruse', 'Hartmann', 'Voss', 'Lindner', 'Brandt', 'Köhler', 'Maier', 'Roth', 'Sommer', 'Winter', 'Falk', 'Ernst', 'Graf', 'Haas', 'Jung', 'Krause', 'Lang', 'Neumann', 'Otto', 'Peters', 'Reuter', 'Schulte', 'Thiel', 'Wolff', 'Zimmer', 'Alvarez', 'Moreno', 'Carter', 'Reed', 'Novak', 'Kovac', 'Bauer', 'Fuchs', 'Engel', 'Dietz', 'Pohl', 'Arndt', 'Busch', 'Franke'];
function riderName(r) { return FIRST[Math.floor(r() * FIRST.length)] + ' ' + LAST[Math.floor(r() * LAST.length)]; }

// ---- Wetter ----
const WEATHER = {
  sun: { n: 'Sonnenschein', icon: '☀️', cloud: 0.12, rain: 0, fog: 0, wind: 0.15, storm: 0, snow: 0, sand: 0 },
  cloud: { n: 'Bewölkt', icon: '⛅', cloud: 0.55, rain: 0, fog: 0, wind: 0.3, storm: 0, snow: 0, sand: 0 },
  overcast: { n: 'Bedeckt', icon: '☁️', cloud: 0.92, rain: 0, fog: 0.05, wind: 0.3, storm: 0, snow: 0, sand: 0 },
  rain: { n: 'Regen', icon: '🌦️', cloud: 0.85, rain: 0.55, fog: 0.05, wind: 0.35, storm: 0, snow: 0, sand: 0 },
  heavy: { n: 'Starkregen', icon: '🌧️', cloud: 1, rain: 1, fog: 0.15, wind: 0.5, storm: 0, snow: 0, sand: 0 },
  storm: { n: 'Gewitter', icon: '⛈️', cloud: 1, rain: 1, fog: 0.2, wind: 0.8, storm: 1, snow: 0, sand: 0 },
  fog: { n: 'Nebel', icon: '🌫️', cloud: 0.5, rain: 0, fog: 1, wind: 0.05, storm: 0, snow: 0, sand: 0 },
  wind: { n: 'Starker Wind', icon: '💨', cloud: 0.4, rain: 0, fog: 0, wind: 1, storm: 0, snow: 0, sand: 0 },
  snow: { n: 'Schneefall', icon: '❄️', cloud: 0.85, rain: 0, fog: 0.15, wind: 0.3, storm: 0, snow: 1, sand: 0 },
  sand: { n: 'Sandsturm', icon: '🏜️', cloud: 0.3, rain: 0, fog: 0, wind: 1, storm: 0, snow: 0, sand: 1 },
  dynamic: { n: 'Dynamischer Wechsel', icon: '🔄', cloud: 0.3, rain: 0, fog: 0, wind: 0.3, storm: 0, snow: 0, sand: 0, dyn: true }
};
const WX_SEQ = ['sun', 'cloud', 'overcast', 'rain', 'heavy', 'storm', 'cloud', 'sun', 'fog', 'cloud'];

// ---- Streckentypen ----
const TTYPES = {
  pro: { n: 'Profi-Rennstrecke', icon: '🏁', surf: 'dirt', ground: 'grass', R: [135, 230], hw: 6, amp: 5, jumps: 1.0, whoops: 0.7, tod: [11, 16], wx: ['sun', 'cloud', 'sun'], stands: 2, trees: 0.35, grad: 0.18, laps: 3 },
  sand: { n: 'Sandstrecke', icon: '🏖️', surf: 'sand', ground: 'sand', R: [115, 200], hw: 5.5, amp: 7, jumps: 0.6, whoops: 1.0, tod: [9, 17], wx: ['sun', 'wind', 'cloud'], stands: 0, trees: 0.05, grad: 0.2, laps: 3 },
  mud: { n: 'Schlammstrecke', icon: '🟤', surf: 'mud', ground: 'grass', R: [110, 200], hw: 5.5, amp: 5, jumps: 0.5, whoops: 0.6, tod: [10, 16], wx: ['rain', 'cloud', 'heavy'], stands: 0, trees: 0.4, grad: 0.17, laps: 3 },
  forest: { n: 'Waldstrecke', icon: '🌲', surf: 'dirt', ground: 'forest', R: [120, 210], hw: 5, amp: 11, jumps: 0.55, whoops: 0.4, tod: [8, 17], wx: ['cloud', 'sun', 'fog'], stands: 0, trees: 1.0, grad: 0.22, laps: 3 },
  mountain: { n: 'Bergstrecke', icon: '⛰️', surf: 'gravel', ground: 'rock', R: [130, 220], hw: 5, amp: 40, jumps: 0.4, whoops: 0.3, tod: [9, 16], wx: ['sun', 'cloud', 'wind'], stands: 0, trees: 0.3, grad: 0.30, laps: 2 },
  desert: { n: 'Wüstenstrecke', icon: '🌵', surf: 'desert', ground: 'desert', R: [125, 225], hw: 6, amp: 14, jumps: 0.7, whoops: 0.8, tod: [8, 18], wx: ['sun', 'sun', 'sand'], stands: 0, trees: 0.04, grad: 0.22, laps: 3 },
  indoor: { n: 'Indoor-Arena', icon: '🏟️', surf: 'dirt', ground: 'arena', R: [58, 88], hw: 4.8, amp: 0, jumps: 1.35, whoops: 0.9, tod: [21, 21], wx: ['sun'], stands: 3, trees: 0, grad: 0.2, laps: 5, indoor: true, kappa: 0.115 },
  night: { n: 'Nachtstrecke', icon: '🌙', surf: 'dirt', ground: 'grass', R: [115, 195], hw: 5.5, amp: 6, jumps: 0.8, whoops: 0.6, tod: [22.5, 23.5], wx: ['sun', 'cloud', 'fog'], stands: 1, trees: 0.3, grad: 0.18, laps: 3, lamps: true },
  training: { n: 'Trainingsgelände', icon: '🎯', surf: 'dirt', ground: 'grass', R: [85, 150], hw: 7, amp: 4, jumps: 0.32, whoops: 0.3, tod: [10, 15], wx: ['sun', 'cloud'], stands: 0, trees: 0.2, grad: 0.15, laps: 3 },
  snow: { n: 'Schneestrecke', icon: '❄️', surf: 'snow', ground: 'snow', R: [110, 200], hw: 5.5, amp: 12, jumps: 0.6, whoops: 0.5, tod: [9, 15], wx: ['snow', 'cloud', 'sun'], stands: 0, trees: 0.45, grad: 0.2, laps: 3 }
};
const TYPE_COUNTS = [['pro', 15], ['sand', 10], ['mud', 10], ['forest', 12], ['mountain', 10], ['desert', 10], ['indoor', 10], ['night', 8], ['training', 8], ['snow', 7]];
const NAME_PRE = {
  pro: ['Adler', 'Falken', 'Königs', 'Silber', 'Rhein', 'Nord', 'Süd', 'West', 'Ost', 'Titan', 'Phoenix', 'Sachsen', 'Bayern', 'Hessen', 'Eifel', 'Harz', 'Lausitz'],
  sand: ['Strand', 'Düne', 'Nordsee', 'Ostsee', 'Salzwind', 'Muschel', 'Möwen', 'Kieler', 'Rügen', 'Sylter', 'Borkum'],
  mud: ['Moor', 'Matsch', 'Torf', 'Sumpf', 'Regenbach', 'Nebelwiesen', 'Lehm', 'Schlamm', 'Auen', 'Teich', 'Bruch'],
  forest: ['Kiefern', 'Tannen', 'Eichen', 'Buchen', 'Schwarzwald', 'Fichtenhain', 'Wolfs', 'Fuchs', 'Hirsch', 'Birken', 'Moos', 'Farn', 'Uhu'],
  mountain: ['Alpen', 'Zugspitz', 'Gipfel', 'Kamm', 'Felsen', 'Grat', 'Almen', 'Adlerhorst', 'Steinwand', 'Passhöhe', 'Karwendel'],
  desert: ['Oasen', 'Skorpion', 'Kaktus', 'Salzsee', 'Canyon', 'Mesa', 'Sonnen', 'Dünenmeer', 'Fata', 'Kamel', 'Karawanen'],
  indoor: ['Stadion', 'Messehalle', 'Dome', 'Hangar', 'Supercross', 'Arena', 'Kuppel', 'Lagerhalle', 'Festhalle', 'Citydome'],
  night: ['Mondlicht', 'Flutlicht', 'Nachtfalke', 'Sternen', 'Neon', 'Lichter', 'Nachteulen', 'Mitternacht'],
  training: ['Fahrschul', 'Übungs', 'Einsteiger', 'Lern', 'Anfänger', 'Trainings', 'Basis', 'Starter'],
  snow: ['Eis', 'Frost', 'Gletscher', 'Winter', 'Polar', 'Schneehase', 'Rauhreif']
};
const NAME_SUF = { pro: [' Ring', ' Circuit', ' Park MX', ' GP'], sand: [' Sprint', ' Strand-Cross', ' Pfad'], mud: [' Marsch', ' Cross', ' Rutsche'], forest: [' Trail', ' Pfad', 'wald-Cross'], mountain: [' Kletterpiste', ' Pass', ' Ridge'], desert: [' Rallye', ' Jagd', ' Run'], indoor: [' Indoor', ' Supercross', ' Cup'], night: [' Nachtrennen', ' Night-MX', ' Loop'], training: [' Camp', ' Piste', ' Parcours'], snow: [' Cross', ' Piste', ' Rennen'] };
const TRACKS = (() => {
  const out = []; let i = 0; const used = {};
  TYPE_COUNTS.forEach(([ty, n]) => {
    const T = TTYPES[ty], r = rng(hashStr('trk' + ty));
    for (let k = 0; k < n; k++, i++) {
      let name, tries = 0;
      do { name = NAME_PRE[ty][Math.floor(r() * NAME_PRE[ty].length)] + NAME_SUF[ty][Math.floor(r() * NAME_SUF[ty].length)]; tries++; } while (used[name] && tries < 40);
      if (used[name]) name += ' ' + (k + 1);
      used[name] = 1;
      const frac = k / Math.max(1, n - 1);
      out.push({
        id: 't' + i, idx: i, type: ty, name, seed: 1000 + i * 7919 + hashStr(ty) % 997,
        R: Math.round(lerp(T.R[0], T.R[1], (frac * 0.55 + r() * 0.45))), diff: 1 + Math.floor(frac * 4.99),
        tod: +(lerp(T.tod[0], T.tod[1], r())).toFixed(1), wx: T.wx[Math.floor(r() * T.wx.length)], laps: T.laps,
        jumpK: T.jumps * (0.8 + frac * 0.5), stretch: 0.72 + r() * 0.5
      });
    }
  });
  return out;
})();
const TRACK_BY_ID = {}; TRACKS.forEach(t => TRACK_BY_ID[t.id] = t);

// ---- Erfolge ----
const ACHIEVEMENTS = [
  { id: 'first', n: 'Erster Start', d: '1 Rennen beenden', f: s => s.races >= 1 },
  { id: 'win1', n: 'Siegerpodest ganz oben', d: '1 Rennen gewinnen', f: s => s.wins >= 1 },
  { id: 'win10', n: 'Serien-Sieger', d: '10 Rennen gewinnen', f: s => s.wins >= 10 },
  { id: 'pod10', n: 'Stammgast auf dem Podium', d: '10 Podiumsplätze', f: s => s.podiums >= 10 },
  { id: 'crash25', n: 'Hart im Nehmen', d: '25 Stürze', f: s => s.crashes >= 25 },
  { id: 'air60', n: 'Flugkünstler', d: '60 s Flugzeit gesamt', f: s => s.airTime >= 60 },
  { id: 'air300', n: 'Luftakrobat', d: '300 s Flugzeit gesamt', f: s => s.airTime >= 300 },
  { id: 'dist50', n: 'Kilometerfresser', d: '50 km gefahren', f: s => s.distance >= 50000 },
  { id: 'flip', n: 'Salto!', d: 'Einen Rückwärtssalto stehen', f: s => s.flips >= 1 },
  { id: 'flip20', n: 'Salto-König', d: '20 Saltos', f: s => s.flips >= 20 },
  { id: 'wheelie', n: 'Wheelie-Meister', d: '100 s auf dem Hinterrad', f: s => s.wheelie >= 100 },
  { id: 'jump40', n: 'Weitspringer', d: 'Sprung über 40 m', f: s => s.longJump >= 40 },
  { id: 'rich', n: 'Gut im Geschäft', d: '100.000 $ verdient', f: s => s.earned >= 100000 },
  { id: 'cam', n: 'Fotograf', d: 'Ein Foto im Foto-Modus', f: s => s.photos >= 1 },
  { id: 'career1', n: 'Aufsteiger', d: 'Anfängerklasse abschließen', f: s => s.classesDone >= 1 },
  { id: 'career3', n: 'Weltmeister', d: 'Profi-Klasse abschließen', f: s => s.classesDone >= 3 },
  { id: 'edit', n: 'Streckenbauer', d: 'Eine eigene Strecke speichern', f: s => s.customTracks >= 1 },
  { id: 'rain', n: 'Regenfahrer', d: '5 Rennen im Regen', f: s => s.rainRaces >= 5 },
  { id: 'night', n: 'Nachtschicht', d: '5 Nachtrennen', f: s => s.nightRaces >= 5 },
  { id: 'tt', n: 'Zeitjäger', d: '10 Bestzeiten', f: s => s.bestTimes >= 10 }
];

// ---- Wöchentliche Herausforderungen (Saisonupdates) ----
function weekNumber(d) {
  d = d || new Date(); const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return { y: t.getUTCFullYear(), w: Math.ceil(((t - y0) / 86400000 + 1) / 7) };
}
function weeklyChallenges() {
  const wk = weekNumber(), r = rng(wk.y * 100 + wk.w), out = [];
  const kinds = [
    { k: 'time', f: (t) => ({ t: `Fahre auf „${t.name}“ eine Runde unter ${Math.round(70 + r() * 40 + t.R * 0.25)} s`, tr: t.id, goal: 0, reward: 1800 }) },
    { k: 'air', f: (t) => ({ t: `Sammle 20 s Flugzeit auf „${t.name}“`, tr: t.id, goal: 20, reward: 1400 }) },
    { k: 'win', f: (t) => ({ t: `Gewinne ein Rennen auf „${t.name}“`, tr: t.id, goal: 1, reward: 2600 }) },
    { k: 'clean', f: (t) => ({ t: `Beende ein Rennen auf „${t.name}“ ohne Sturz`, tr: t.id, goal: 1, reward: 2000 }) },
    { k: 'jump', f: (t) => ({ t: `Springe auf „${t.name}“ über 30 m`, tr: t.id, goal: 30, reward: 1600 }) },
    { k: 'stunt', f: (t) => ({ t: `Erreiche im Stunt-Modus auf „${t.name}“ 4.000 Punkte`, tr: t.id, goal: 4000, reward: 2200 }) }
  ];
  for (let i = 0; i < 6; i++) { const t = TRACKS[Math.floor(r() * TRACKS.length)]; const kd = kinds[i % kinds.length]; const c = kd.f(t); c.k = kd.k; c.id = `wk${wk.y}-${wk.w}-${i}`; out.push(c); }
  return { week: wk, list: out };
}
function seasonNumber() { const d = new Date(); return (d.getFullYear() - 2025) * 4 + Math.floor(d.getMonth() / 3) + 1; }
function seasonCalendar(n) {
  const r = rng(7000 + (n || seasonNumber())), out = [], wxs = ['sun', 'cloud', 'rain', 'fog', 'wind', 'dynamic'];
  for (let i = 0; i < 12; i++) { const t = TRACKS[Math.floor(r() * TRACKS.length)]; const w = wxs[Math.floor(r() * wxs.length)]; out.push({ track: t.id, wx: t.type === 'indoor' ? 'sun' : (t.type === 'snow' ? 'snow' : (t.type === 'desert' && r() < 0.3 ? 'sand' : w)) }); }
  return out;
}
