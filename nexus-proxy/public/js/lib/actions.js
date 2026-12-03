// Gemeinsame Aktionen, die an mehreren Stellen gebraucht werden.
import { api } from '../api.js';
import { state, setSession, setSettings } from '../store.js';

/** Speichert eine Teiländerung der Einstellungen (und wendet sie sofort an). */
export async function saveSettings(patch) {
  const res = await api.put('/users/me/settings', patch);
  setSettings(res.settings);
  return res.settings;
}

export async function logout() {
  try {
    await api.post('/auth/logout');
  } finally {
    const me = await api.get('/auth/me').catch(() => ({ user: null, csrfToken: null }));
    setSession(me.user, me.csrfToken);
  }
}

/** Erlaubte Domains (für Kacheln, Omnibox-Prüfung). Wird gecacht und bei Bedarf neu geladen. */
let allowlistPromise = null;
export function loadAllowlist(force = false) {
  if (!allowlistPromise || force) {
    allowlistPromise = api.get('/proxy/allowlist').then((res) => {
      state.allowlist = res.entries;
      state.allowlistVersion = res.version;
      return res.entries;
    }).catch((e) => {
      allowlistPromise = null;
      throw e;
    });
  }
  return allowlistPromise;
}

/** Findet den Whitelist-Eintrag zu einem Hostnamen (Suffix an Label-Grenzen). */
export function findAllowed(host) {
  const h = String(host || '').toLowerCase().replace(/\.$/, '');
  let best = null;
  for (const e of state.allowlist) {
    if (h === e.domain || (e.subdomains && h.endsWith(`.${e.domain}`))) {
      if (!best || e.domain.length > best.domain.length) best = e;
    }
  }
  return best;
}

/** Favoriten + Kategorien laden (Cache im Store). */
export async function loadFavorites(force = false) {
  if (state.favoritesLoaded && !force) return state.favorites;
  const [favs, cats] = await Promise.all([api.get('/favorites'), api.get('/favorites/categories')]);
  state.favorites = favs.favorites;
  state.categories = cats.categories;
  state.favoritesLoaded = true;
  return state.favorites;
}

export function findFavorite(url) {
  return state.favorites.find((f) => f.url === url) || null;
}
