// Übersetzung: Schlüssel sind die deutschen Texte. Englisch aus dem Wörterbuch (fehlende Einträge bleiben deutsch).
import { EN } from './data/en.js';
let lang = 'de';
export const setLang = (l) => { lang = l; document.documentElement.lang = l; };
export const getLang = () => lang;
export const t = (k) => (lang === 'en' && EN[k]) || k;
