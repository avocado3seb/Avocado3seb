// Datumshilfen (lokale Zeit): Tages-, Wochen-, Monatsschlüssel und Saison
const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export function weekKey(d = new Date()) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); const wd = (x.getDay() + 6) % 7; x.setDate(x.getDate() - wd); return dayKey(x); }
export const monthKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
export const seasonIndex = (d = new Date()) => d.getFullYear() * 12 + d.getMonth();
export const SEASON_NAMES = ['Frostbiss', 'Neon-Nächte', 'Frühlingsgrün', 'Aprilwetter', 'Blütenjagd', 'Sonnenwende', 'Hitzewelle', 'Dünenglut', 'Erntezeit', 'Schattenjagd', 'Nebelfront', 'Wintergipfel'];
export const seasonName = (d = new Date()) => SEASON_NAMES[d.getMonth()];
export function daysLeftInMonth(d = new Date()) { const e = new Date(d.getFullYear(), d.getMonth() + 1, 1); return Math.ceil((e - d) / 86400000); }
export const yesterdayKey = (d = new Date()) => { const x = new Date(d); x.setDate(x.getDate() - 1); return dayKey(x); };
export function hoursToNextDay(d = new Date()) { const e = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1); return Math.ceil((e - d) / 3600000); }
