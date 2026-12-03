// Winziger Zustands-Speicher mit Ereignissen. Hält Sitzung, Einstellungen und gecachte Listen.
const listeners = new Map();

export const state = {
  meta: null,
  user: null,
  csrf: null,
  settings: null,
  allowlist: [],
  allowlistVersion: 0,
  favorites: [],
  categories: [],
  favoritesLoaded: false,
};

export function on(event, fn) {
  if (!listeners.has(event)) listeners.set(event, new Set());
  listeners.get(event).add(fn);
  return () => listeners.get(event)?.delete(fn);
}

export function emit(event, payload) {
  for (const fn of listeners.get(event) || []) {
    try {
      fn(payload);
    } catch (e) {
      console.error(`Listener für "${event}" fehlgeschlagen`, e);
    }
  }
}

export const DEFAULT_SETTINGS = {
  mode: 'dark',
  theme: 'nexus',
  language: 'de',
  searchEngine: 'duckduckgo',
  animations: true,
  privacy: { saveHistory: true, saveSearches: true, collectStats: true, remoteSuggestions: true },
};

export function setSession(user, csrf) {
  state.user = user;
  state.csrf = csrf;
  state.settings = user ? { ...DEFAULT_SETTINGS, ...user.settings, privacy: { ...DEFAULT_SETTINGS.privacy, ...(user.settings?.privacy || {}) } } : null;
  if (!user) {
    state.favorites = [];
    state.categories = [];
    state.favoritesLoaded = false;
  }
  emit('session', state.user);
}

export function setSettings(settings) {
  state.settings = settings;
  if (state.user) state.user.settings = settings;
  emit('settings', settings);
}

export const isAdmin = () => state.user?.role === 'admin';
export const lang = () => state.settings?.language || localStorage.getItem('nexus.lang') || 'de';
