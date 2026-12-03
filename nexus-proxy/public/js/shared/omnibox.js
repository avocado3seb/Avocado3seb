// Omnibox-Logik: Entscheidet, ob eine Eingabe eine Web-Adresse oder eine Suche ist.
// Rein funktional und ohne DOM – wird auch vom Server-Test genutzt.
import { buildSearchUrl } from './engines.js';

const MAX_INPUT = 2048;
const DANGEROUS_SCHEME = /^(javascript|data|vbscript|file|blob|about|chrome|view-source|ftp|ws|wss|intent|mailto|tel|sms):/i;
const DOMAIN_LIKE = /^(?:[a-z0-9¡-￿](?:[a-z0-9¡-￿-]{0,61}[a-z0-9¡-￿])?\.)+[a-z¡-￿]{2,63}(?::\d{1,5})?(?:[/?#]\S*)?$/i;

/**
 * @param {string} raw Nutzereingabe
 * @param {{engine?:string, lang?:string}} [opts]
 * @returns {{type:'url', url:string} | {type:'search', query:string, url:string} | {type:'invalid', reason:'empty'|'too_long'|'scheme'|'bad_url'}}
 */
export function classifyInput(raw, { engine = 'duckduckgo', lang = 'de' } = {}) {
  const input = String(raw ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  if (!input) return { type: 'invalid', reason: 'empty' };
  if (input.length > MAX_INPUT) return { type: 'invalid', reason: 'too_long' };
  if (DANGEROUS_SCHEME.test(input) && !/^[a-z]+:\/\//i.test(input)) return { type: 'invalid', reason: 'scheme' };
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(input)) {
    if (!/^https?:\/\//i.test(input)) return { type: 'invalid', reason: 'scheme' };
    try {
      const u = new URL(input);
      if (u.username || u.password) return { type: 'invalid', reason: 'bad_url' };
      return { type: 'url', url: u.href };
    } catch {
      return { type: 'invalid', reason: 'bad_url' };
    }
  }
  if (!/\s/.test(input) && DOMAIN_LIKE.test(input)) {
    try {
      const u = new URL('https://' + input);
      if (u.username || u.password) return { type: 'invalid', reason: 'bad_url' };
      return { type: 'url', url: u.href };
    } catch {
      return { type: 'invalid', reason: 'bad_url' };
    }
  }
  return { type: 'search', query: input, url: buildSearchUrl(engine, input, lang) };
}

/** Anzeigename aus einer URL (für Tabs, Favoriten): Host ohne "www.". */
export function hostLabel(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return String(url || '');
  }
}
