// Dünner Wrapper um node:sqlite (eingebaut ab Node 22.5, ohne native Abhängigkeiten).
import fs from 'node:fs';
import path from 'node:path';
import { migrate } from './migrations.js';

// node:sqlite meldet in Node 22 noch eine ExperimentalWarning – hier gezielt unterdrücken.
const originalEmit = process.emitWarning;
process.emitWarning = function patched(warning, ...args) {
  const type = typeof args[0] === 'string' ? args[0] : args[0]?.type;
  if (type === 'ExperimentalWarning' && /SQLite/i.test(String(warning))) return;
  return originalEmit.call(process, warning, ...args);
};
const { DatabaseSync } = await import('node:sqlite');
process.emitWarning = originalEmit;

export class Db {
  /** @param {string} file Pfad zur DB-Datei oder ':memory:' */
  constructor(file) {
    if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    this.file = file;
    this.raw = new DatabaseSync(file);
    this.raw.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA synchronous = NORMAL; PRAGMA trusted_schema = OFF;');
    this.cache = new Map();
    migrate(this);
  }

  exec(sql) {
    this.raw.exec(sql);
  }

  prepare(sql) {
    let s = this.cache.get(sql);
    if (!s) {
      s = this.raw.prepare(sql);
      this.cache.set(sql, s);
    }
    return s;
  }

  /** Führt INSERT/UPDATE/DELETE aus → { changes, lastInsertRowid } */
  run(sql, ...params) {
    const r = this.prepare(sql).run(...params);
    return { changes: Number(r.changes), lastInsertRowid: Number(r.lastInsertRowid) };
  }

  get(sql, ...params) {
    return this.prepare(sql).get(...params);
  }

  all(sql, ...params) {
    return this.prepare(sql).all(...params);
  }

  /** Führt fn in einer Transaktion aus (Rollback bei Fehler). */
  transaction(fn) {
    this.raw.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      this.raw.exec('COMMIT');
      return result;
    } catch (err) {
      try {
        this.raw.exec('ROLLBACK');
      } catch { /* bereits zurückgerollt */ }
      throw err;
    }
  }

  getSetting(key, fallback = null) {
    const row = this.get('SELECT value FROM settings_kv WHERE key = ?', key);
    if (!row) return fallback;
    try {
      return JSON.parse(row.value);
    } catch {
      return fallback;
    }
  }

  setSetting(key, value) {
    this.run('INSERT INTO settings_kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, JSON.stringify(value));
  }

  audit(userId, action, detail = '') {
    this.run('INSERT INTO audit_log (user_id, action, detail, ts) VALUES (?,?,?,?)', userId ?? null, action, String(detail).slice(0, 500), Date.now());
  }

  size() {
    if (this.file === ':memory:') return 0;
    try {
      return fs.statSync(this.file).size;
    } catch {
      return 0;
    }
  }

  close() {
    this.raw.close();
  }
}
