// Lokale Speicherung: Einstellungen, Profile (Accounts/Gast), Backups, Export/Import
import { DEFAULT_KEYS, defaultSettings, newProfile, mergeDeep } from '../meta/profile.js';

const KEY = 'avocado-arena.v1';
const BAK = 'avocado-arena.bak';
const hash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };

export { DEFAULT_KEYS, KEY_LABELS, defaultSettings, newProfile } from '../meta/profile.js';

class Store {
  constructor() { this.data = null; this.listeners = new Set(); this.dirty = false; this.load(); this.timer = setInterval(() => this.save(), 15000); addEventListener('beforeunload', () => this.save()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.save(); }); }
  load() {
    let raw = null; try { raw = localStorage.getItem(KEY); } catch { /* privat */ }
    let d = null;
    if (raw) { try { const o = JSON.parse(raw); if (o && o.c === hash(JSON.stringify(o.d))) d = o.d; } catch { /* kaputt */ } }
    if (!d) for (let i = 1; i <= 3 && !d; i++) { try { const b = localStorage.getItem(BAK + i); if (b) { const o = JSON.parse(b); if (o && o.c === hash(JSON.stringify(o.d))) { d = o.d; this.recovered = true; } } } catch { /* nächstes */ } }
    this.data = d || { v: 1, settings: defaultSettings(), active: null, profiles: {} };
    this.data.settings = mergeDeep(defaultSettings(), this.data.settings);
    this.migrate();
  }
  migrate() { for (const p of Object.values(this.data.profiles)) { const base = newProfile(p.name, p.guest); for (const k of Object.keys(base)) if (!(k in p)) p[k] = base[k]; p.stats = mergeDeep(base.stats, p.stats); } }
  save() {
    if (!this.data) return; const body = JSON.stringify(this.data);
    try {
      localStorage.setItem(KEY, JSON.stringify({ c: hash(body), d: this.data }));
      const now = Date.now(); if (!this.lastBak || now - this.lastBak > 120000) { // rotierende Sicherungen
        this.lastBak = now; for (let i = 3; i > 1; i--) { const v = localStorage.getItem(BAK + (i - 1)); if (v) localStorage.setItem(BAK + i, v); }
        localStorage.setItem(BAK + 1, JSON.stringify({ c: hash(body), d: this.data }));
      }
    } catch { /* Speicher voll */ }
    this.dirty = false;
  }
  touch() { this.dirty = true; for (const f of this.listeners) f(); }
  on(f) { this.listeners.add(f); return () => this.listeners.delete(f); }
  get settings() { return this.data.settings; }
  get profile() { return this.data.profiles[this.data.active] || null; }
  profiles() { return Object.values(this.data.profiles); }
  createProfile(name, guest = false) { name = String(name || 'Spieler').replace(/[^\p{L}\p{N} _\-.]/gu, '').trim().slice(0, 16) || 'Spieler'; const p = newProfile(name, guest); this.data.profiles[p.id] = p; this.data.active = p.id; this.save(); this.touch(); return p; }
  select(id) { if (this.data.profiles[id]) { this.data.active = id; this.save(); this.touch(); } }
  remove(id) { delete this.data.profiles[id]; if (this.data.active === id) this.data.active = Object.keys(this.data.profiles)[0] || null; this.save(); this.touch(); }
  /** Der Admin-Schlüssel gehört nie in eine Sicherungsdatei */
  exportJSON() { const st = this.settings; const k = st && st.adminKey; if (st) st.adminKey = ''; try { return JSON.stringify({ c: hash(JSON.stringify(this.data)), d: this.data }, null, 1); } finally { if (st) st.adminKey = k || ''; } }
  importJSON(text) {
    const o = JSON.parse(text); if (!o || !o.d || o.c !== hash(JSON.stringify(o.d))) throw new Error('Datei beschädigt oder verändert');
    this.data = o.d; this.data.settings = mergeDeep(defaultSettings(), this.data.settings); this.migrate(); this.save(); this.touch();
  }
  reset() { this.data = { v: 1, settings: defaultSettings(), active: null, profiles: {} }; this.save(); this.touch(); }
}
export const store = new Store();
