// Mehrsprachigkeit (de/en). Wörterbücher werden bei Bedarf geladen.
const dictionaries = {};
let current = 'de';
let dict = {};
let fallback = {};

export const LANGUAGES = [
  { code: 'de', name: 'Deutsch' },
  { code: 'en', name: 'English' },
];

function flatten(obj, prefix = '', out = {}) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, key, out);
    else out[key] = v;
  }
  return out;
}

async function load(code) {
  if (!dictionaries[code]) {
    const mod = await import(`./i18n/${code}.js`);
    dictionaries[code] = flatten(mod.default);
  }
  return dictionaries[code];
}

export async function setLanguage(code) {
  const lang = LANGUAGES.some((l) => l.code === code) ? code : 'de';
  dict = await load(lang);
  fallback = lang === 'de' ? dict : await load('de');
  current = lang;
  document.documentElement.lang = lang;
  try {
    localStorage.setItem('nexus.lang', lang);
  } catch { /* Speicher evtl. gesperrt */ }
  return lang;
}

export const getLanguage = () => current;

/** Übersetzt einen Schlüssel. {name}-Platzhalter werden ersetzt. */
export function t(key, params) {
  let s = dict[key] ?? fallback[key];
  if (s === undefined) {
    console.warn(`i18n: Schlüssel fehlt: ${key}`);
    return key;
  }
  if (params && typeof s === 'string') s = s.replace(/\{(\w+)\}/g, (_m, k) => (params[k] ?? `{${k}}`));
  return s;
}

/** Liefert ein Array/Objekt aus dem Wörterbuch (für Hilfetexte). */
export function tRaw(key) {
  return dict[key] ?? fallback[key];
}

export function detectLanguage() {
  try {
    const stored = localStorage.getItem('nexus.lang');
    if (stored) return stored;
  } catch { /* ignorieren */ }
  return (navigator.language || 'de').toLowerCase().startsWith('en') ? 'en' : 'de';
}

export function formatDate(ts, opts = { dateStyle: 'medium', timeStyle: 'short' }) {
  return new Intl.DateTimeFormat(current, opts).format(new Date(ts));
}

export function formatNumber(n, opts) {
  return new Intl.NumberFormat(current, opts).format(n);
}

export function formatBytes(bytes) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${formatNumber(bytes / 1024 ** i, { maximumFractionDigits: i ? 1 : 0 })} ${units[i]}`;
}

export function formatMs(ms) {
  if (ms >= 1000) return `${formatNumber(ms / 1000, { maximumFractionDigits: 1 })} s`;
  return `${formatNumber(Math.round(ms))} ms`;
}

export function relativeTime(ts) {
  const diff = Date.now() - ts;
  const rtf = new Intl.RelativeTimeFormat(current, { numeric: 'auto' });
  const min = Math.round(diff / 60000);
  if (min < 1) return rtf.format(0, 'second');
  if (min < 60) return rtf.format(-min, 'minute');
  const hours = Math.round(min / 60);
  if (hours < 24) return rtf.format(-hours, 'hour');
  const days = Math.round(hours / 24);
  if (days < 30) return rtf.format(-days, 'day');
  return formatDate(ts, { dateStyle: 'medium' });
}
