// Schema und Standardwerte der persönlichen Einstellungen.
import { z } from './validate.js';
import { ENGINE_IDS } from '../../public/js/shared/engines.js';

export const THEMES = ['nexus', 'aurora', 'sunset', 'matrix'];
export const MODES = ['dark', 'light', 'auto'];
export const LANGUAGES = ['de', 'en'];

const bool = z.boolean('invalid');
const privacyShape = {
  saveHistory: bool,
  saveSearches: bool,
  collectStats: bool,
  remoteSuggestions: bool,
};
const shape = {
  mode: z.enum(MODES, 'invalid'),
  theme: z.enum(THEMES, 'invalid'),
  language: z.enum(LANGUAGES, 'invalid'),
  searchEngine: z.enum(ENGINE_IDS, 'invalid'),
  animations: bool,
};

/** Vollständige Einstellungen (alle Felder Pflicht). */
export const settingsSchema = z.object({ ...shape, privacy: z.object(privacyShape).strict() }).strict();
/** Teiländerung (alle Felder optional, auch in `privacy`). */
export const settingsPatchSchema = z.object({ ...shape, privacy: z.object(privacyShape).partial().strict() }).partial().strict();

export const defaultSettings = () => ({
  mode: 'dark',
  theme: 'nexus',
  language: 'de',
  searchEngine: 'duckduckgo',
  animations: true,
  privacy: { saveHistory: true, saveSearches: true, collectStats: true, remoteSuggestions: true },
});

/** Liest gespeicherte Einstellungen robust (fehlende/ungültige Felder → Standard). */
export function readSettings(json) {
  let raw = {};
  try {
    raw = JSON.parse(json || '{}') || {};
  } catch { /* Standard */ }
  const out = defaultSettings();
  for (const [k, schema] of Object.entries(shape)) {
    const r = schema.safeParse(raw[k]);
    if (r.success) out[k] = r.data;
  }
  for (const [k, schema] of Object.entries(privacyShape)) {
    const r = schema.safeParse(raw.privacy?.[k]);
    if (r.success) out.privacy[k] = r.data;
  }
  return out;
}

/** Wendet eine Teiländerung an. */
export function mergeSettings(current, patch) {
  const next = { ...current, ...patch };
  next.privacy = { ...current.privacy, ...(patch.privacy || {}) };
  return next;
}
