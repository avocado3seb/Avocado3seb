// Zentrale Konfiguration. Alle Werte stammen aus Umgebungsvariablen (siehe .env.example).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..');

export const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8')).version;
export const EDITION = 'Ultimate Edition';

/** Lädt eine einfache .env-Datei (KEY=VALUE), ohne bestehende Variablen zu überschreiben. */
export function loadDotEnv(file = path.join(ROOT_DIR, '.env')) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (!m || line.trim().startsWith('#')) continue;
    let v = m[2];
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (process.env[m[1]] === undefined) process.env[m[1]] = v;
  }
}

const bool = (v, d = false) => (v === undefined || v === '' ? d : ['1', 'true', 'yes', 'on'].includes(String(v).toLowerCase()));
const int = (v, d, min = 0, max = Number.MAX_SAFE_INTEGER) => {
  const n = Number.parseInt(v ?? '', 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d;
};

/**
 * Baut das Konfigurationsobjekt. `overrides` wird in Tests verwendet
 * (z. B. dataDir ':memory:'); der Produktionsstart übergibt nichts.
 */
export function buildConfig(env = process.env, overrides = {}) {
  const production = (env.NODE_ENV || 'development') === 'production';
  const publicUrl = (env.NEXUS_PUBLIC_URL || '').replace(/\/+$/, '');
  let secret = env.NEXUS_SECRET || '';
  let ephemeralSecret = false;
  if (secret.length < 32) {
    secret = crypto.randomBytes(32).toString('hex');
    ephemeralSecret = true;
  }
  const cfg = {
    env: production ? 'production' : (env.NODE_ENV || 'development'),
    production,
    host: env.HOST || '0.0.0.0',
    port: int(env.PORT, 3000, 0, 65535),
    publicUrl,
    secret,
    ephemeralSecret,
    dataDir: path.resolve(env.NEXUS_DATA_DIR || path.join(ROOT_DIR, 'data')),
    trustProxy: int(env.NEXUS_TRUST_PROXY, production ? 1 : 0, 0, 10),
    forceHttps: bool(env.NEXUS_FORCE_HTTPS, false),
    registration: env.NEXUS_REGISTRATION === 'closed' ? 'closed' : 'open',
    maintenanceEnv: bool(env.NEXUS_MAINTENANCE, false),
    tls: env.NEXUS_TLS_KEY && env.NEXUS_TLS_CERT ? { key: env.NEXUS_TLS_KEY, cert: env.NEXUS_TLS_CERT } : null,
    build: env.NEXUS_BUILD || '',
    operator: {
      name: env.NEXUS_OPERATOR_NAME || '',
      address: env.NEXUS_OPERATOR_ADDRESS || '',
      email: env.NEXUS_OPERATOR_EMAIL || '',
      phone: env.NEXUS_OPERATOR_PHONE || '',
      extra: env.NEXUS_OPERATOR_EXTRA || '',
    },
    proxy: {
      upstreamTimeoutMs: int(env.NEXUS_UPSTREAM_TIMEOUT_MS, 15000, 1000, 120000),
      totalTimeoutMs: int(env.NEXUS_TOTAL_TIMEOUT_MS, 30000, 2000, 300000),
      maxHtmlBytes: int(env.NEXUS_MAX_HTML_BYTES, 5 * 1024 * 1024, 1024),
      maxCssBytes: int(env.NEXUS_MAX_CSS_BYTES, 2 * 1024 * 1024, 1024),
      maxAssetBytes: int(env.NEXUS_MAX_ASSET_BYTES, 15 * 1024 * 1024, 1024),
      maxMediaBytes: int(env.NEXUS_MAX_MEDIA_BYTES, 60 * 1024 * 1024, 1024),
      maxRedirectsHint: 5,
      ticketTtlSeconds: int(env.NEXUS_TICKET_TTL, 12 * 3600, 60),
      // Nur für automatisierte Tests – wird im Produktionsstart nie gesetzt.
      unsafeTestMode: false,
    },
    session: {
      cookieName: production ? '__Host-nexus_sid' : 'nexus_sid',
      idleDays: 14,
      absoluteDays: 30,
    },
    limits: {
      jsonBody: '64kb',
      avatarBytes: 256 * 1024,
    },
    rate: {
      // [maximale Anfragen, Fenster in Sekunden]
      api: [400, 60],
      auth: [10, 15 * 60],
      register: [6, 60 * 60],
      proxy: [600, 60],
      suggest: [90, 60],
      mail: [6, 60 * 60],
      write: [120, 60],
    },
  };
  return deepMerge(cfg, overrides);
}

function deepMerge(a, b) {
  for (const [k, v] of Object.entries(b || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v) && a[k] && typeof a[k] === 'object') deepMerge(a[k], v);
    else a[k] = v;
  }
  return a;
}
