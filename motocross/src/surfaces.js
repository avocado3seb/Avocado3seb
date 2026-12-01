// Bodenarten: bestimmen Grip, Rollwiderstand, Spuren, Staub und Optik
export const S = { GRASS: 0, HARD: 1, LOOSE: 2, MUD: 3, SAND: 4, GRAVEL: 5, ROCK: 6, SNOW: 7, ASPHALT: 8, ASH: 9, CLAY: 10, WATER: 11 };
export const NSURF = 12;
// grip: Reibwert, rr: Rollwiderstand, deform: Spurbildung 0..1, dust: Staub/Wurf, loose: Neigung zum Wegrutschen (Schlupf-Abfall)
export const SURF = [
  { key: 'grass', name: 'Gras', grip: 0.82, rr: 0.035, deform: 0.30, dust: 0.1, loose: 0.25, bump: 0.5, col: 0x5d7a3a, pcol: 0x6d5a3c, layer: 0 },
  { key: 'hard', name: 'Festgefahren', grip: 1.08, rr: 0.020, deform: 0.18, dust: 0.45, loose: 0.10, bump: 0.2, col: 0x8a6a4a, pcol: 0x9a7a58, layer: 1 },
  { key: 'loose', name: 'Lockerer Boden', grip: 0.88, rr: 0.045, deform: 0.55, dust: 0.85, loose: 0.45, bump: 0.4, col: 0x8f7050, pcol: 0xa08060, layer: 1 },
  { key: 'mud', name: 'Schlamm', grip: 0.58, rr: 0.120, deform: 1.00, dust: 0.0, loose: 0.80, bump: 0.6, col: 0x4a3828, pcol: 0x4a3626, layer: 3 },
  { key: 'sand', name: 'Sand', grip: 0.74, rr: 0.105, deform: 0.90, dust: 1.00, loose: 0.65, bump: 0.2, col: 0xd2b27a, pcol: 0xdcc190, layer: 2 },
  { key: 'gravel', name: 'Schotter', grip: 0.80, rr: 0.045, deform: 0.25, dust: 0.55, loose: 0.55, bump: 0.7, col: 0x8a8782, pcol: 0x9a968e, layer: 4 },
  { key: 'rock', name: 'Fels', grip: 1.02, rr: 0.030, deform: 0.0, dust: 0.15, loose: 0.05, bump: 1.0, col: 0x77716a, pcol: 0x8a857c, layer: 4 },
  { key: 'snow', name: 'Schnee', grip: 0.46, rr: 0.075, deform: 0.75, dust: 0.5, loose: 0.7, bump: 0.15, col: 0xeef2f6, pcol: 0xf4f8fb, layer: 5 },
  { key: 'asphalt', name: 'Asphalt', grip: 1.22, rr: 0.014, deform: 0.0, dust: 0.0, loose: 0.0, bump: 0.05, col: 0x44464a, pcol: 0x666666, layer: 6 },
  { key: 'ash', name: 'Vulkanasche', grip: 0.72, rr: 0.085, deform: 0.80, dust: 0.9, loose: 0.6, bump: 0.3, col: 0x3a3836, pcol: 0x4c4a48, layer: 2 },
  { key: 'clay', name: 'Lehm', grip: 0.98, rr: 0.030, deform: 0.45, dust: 0.35, loose: 0.20, bump: 0.25, col: 0x9a5a38, pcol: 0xa86c48, layer: 1 },
  { key: 'water', name: 'Wasser', grip: 0.40, rr: 0.250, deform: 0.0, dust: 0.0, loose: 0.9, bump: 0.0, col: 0x2a6a8a, pcol: 0xbfd8e8, layer: 3 },
];
export const NLAYER = 7;
// Farbmultiplikator je Bodenart (Textur ist neutral, Tönung kommt hier her)
export const SURF_TINT = [
  [0.78, 0.92, 0.55], [0.86, 0.74, 0.60], [0.96, 0.82, 0.66], [0.55, 0.45, 0.38], [1.0, 0.88, 0.62], [0.9, 0.9, 0.88],
  [0.88, 0.86, 0.84], [1, 1, 1], [0.72, 0.72, 0.75], [0.30, 0.29, 0.28], [1.0, 0.62, 0.45], [0.4, 0.5, 0.5],
];
