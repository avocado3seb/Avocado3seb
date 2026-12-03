// Domain-Whitelist: nur ausdrücklich freigegebene Domains dürfen geladen werden.
// Einträge liegen in der Datenbank (Admin-Bereich) und werden im Speicher gecacht.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const DEFAULT_ALLOWLIST_FILE = path.join(__dirname, '..', 'config', 'default-allowlist.json');
export const DOMAIN_RE = /^(?=.{3,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}$/;

export function normalizeDomain(input) {
  let d = String(input || '').trim().toLowerCase();
  d = d.replace(/^https?:\/\//, '').replace(/[/?#].*$/, '').replace(/\.$/, '');
  return d;
}

export class Allowlist {
  /** @param {import('../db/index.js').Db} db @param {{allowSingleLabel?: boolean}} [opts] */
  constructor(db, opts = {}) {
    this.db = db;
    this.opts = opts;
    this.map = new Map();
    this.reload();
  }

  reload() {
    const rows = this.db.all('SELECT * FROM allowed_domains WHERE enabled = 1');
    this.map = new Map(rows.map((r) => [r.domain, r]));
    this.version = (this.version || 0) + 1;
  }

  /** Liefert den passenden Eintrag oder null. Suffix-Match nur an Label-Grenzen. */
  match(hostname) {
    let h = String(hostname || '').toLowerCase();
    if (h.endsWith('.')) h = h.slice(0, -1);
    if (!h) return null;
    // Test-/Intranet-Modus: Port wurde evtl. angehängt
    const labels = h.split('.');
    for (let i = 0; i < labels.length; i++) {
      const candidate = labels.slice(i).join('.');
      const entry = this.map.get(candidate);
      if (entry) {
        if (i === 0 || entry.subdomains) return entry;
        return null;
      }
      if (i === labels.length - 2 && !this.opts.allowSingleLabel) break; // keine TLD-Einträge
    }
    return null;
  }

  isAllowed(hostname) {
    return this.match(hostname) !== null;
  }

  list() {
    return [...this.map.values()];
  }
}

/** Befüllt die Tabelle beim ersten Start mit der mitgelieferten Standardliste. */
export function seedDefaultAllowlist(db, file = DEFAULT_ALLOWLIST_FILE) {
  const count = db.get('SELECT COUNT(*) AS n FROM allowed_domains').n;
  if (count > 0) return 0;
  const entries = JSON.parse(fs.readFileSync(file, 'utf8'));
  const stmt = db.prepare(
    `INSERT OR IGNORE INTO allowed_domains (domain,label,category,featured,subdomains,start_url,description,enabled,created_at)
     VALUES (?,?,?,?,?,?,?,1,?)`,
  );
  const now = Date.now();
  db.transaction(() => {
    for (const e of entries) {
      stmt.run(e.domain, e.label || e.domain, e.category || 'other', e.featured ? 1 : 0, e.subdomains === false ? 0 : 1, e.start_url || null, e.description || '', now);
    }
  });
  return entries.length;
}
