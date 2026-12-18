// Übersetzung: Schlüssel sind die deutschen Texte. Englisch aus dem Wörterbuch (fehlende Einträge bleiben deutsch).
import { EN, PATTERNS } from './data/en.js';
let lang = 'de';
export const setLang = (l) => { lang = l; document.documentElement.lang = l; };
export const getLang = () => lang;
const cache = new Map();
export function t(k) {
  if (lang !== 'en' || typeof k !== 'string' || !k) return k;
  if (EN[k]) return EN[k];
  if (cache.has(k)) return cache.get(k);
  let out = k;
  const m = k.match(/^([^\p{L}\d]+)(.+)$/u); // führende Emojis/Symbole behalten
  if (m && EN[m[2]]) out = m[1] + EN[m[2]];
  else for (const [re, f] of PATTERNS) { const x = k.match(re); if (x) { out = f(...x); break; } }
  if (cache.size < 3000) cache.set(k, out);
  return out;
}
