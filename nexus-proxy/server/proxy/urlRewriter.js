// Gemeinsame Logik zum Umschreiben einzelner URLs (HTML-Attribute, CSS, srcset, Refresh).
import { buildProxyUrl } from '../../public/js/shared/proxyurl.js';

/** Entfernt Zeichen, die Browser vor dem Parsen ignorieren (Tab/Zeilenumbruch, führende Steuerzeichen). */
export function cleanUrlInput(value) {
  return String(value ?? '')
    .replace(/[\t\n\r]/g, '')
    .replace(/^[\u0000-\u0020]+|[\u0000-\u0020]+$/g, '');
}

const KEEP_SCHEMES = new Set(['mailto', 'tel', 'sms']);

/**
 * Erzeugt einen Rewriter für ein Dokument.
 * @param {{ticket:string, base:URL, allowHttp?:boolean, isBlockedHost?:(h:string)=>boolean}} ctx
 */
export function createUrlRewriter(ctx) {
  const { ticket, allowHttp = false, isBlockedHost = () => false } = ctx;
  let base = ctx.base;

  /**
   * @param {string} value Roh-URL
   * @param {'nav'|'asset'} kind Navigation (a/form) oder Ressource (img/css/...)
   * @returns {string|null} Proxy-URL, Originalwert (bei erlaubten Sonderfällen) oder null = Attribut entfernen
   */
  function rewrite(value, kind = 'asset') {
    const v = cleanUrlInput(value);
    if (v === '') return value;
    if (v.startsWith('#')) return v;
    // Bereits umgeschriebene Proxy-URLs (eigenes Ticket) bleiben unverändert → die Umschreibung ist idempotent.
    if (v.startsWith(`/p/${ticket}/`)) return v;
    const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(v);
    if (scheme) {
      const s = scheme[1].toLowerCase();
      if (KEEP_SCHEMES.has(s)) return kind === 'nav' ? v : null;
      if (s === 'data') {
        // Nur eingebettete Bilder/Schriften zulassen – niemals data: für Navigation.
        if (kind === 'asset' && /^data:(image\/(png|jpe?g|gif|webp|avif|bmp|x-icon|svg\+xml)|font\/|application\/font|application\/x-font)/i.test(v)) return v;
        return null;
      }
      if (s !== 'http' && s !== 'https') return null;
    }
    let resolved;
    try {
      resolved = new URL(v, base);
    } catch {
      return null;
    }
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return null;
    if (resolved.username || resolved.password) return null;
    if (kind === 'asset' && isBlockedHost(resolved.hostname)) return null;
    return buildProxyUrl(ticket, resolved, { upgradeHttp: !allowHttp });
  }

  return {
    rewrite,
    get base() {
      return base;
    },
    setBase(u) {
      base = u;
    },
  };
}

/** Zerlegt ein srcset-Attribut nach dem HTML-Algorithmus (URLs dürfen Kommas enthalten). */
export function parseSrcset(value) {
  const out = [];
  const s = String(value ?? '');
  let pos = 0;
  while (pos < s.length) {
    while (pos < s.length && /[\s,]/.test(s[pos])) pos++;
    if (pos >= s.length) break;
    let start = pos;
    while (pos < s.length && !/\s/.test(s[pos])) pos++;
    let url = s.slice(start, pos);
    let desc = '';
    if (url.endsWith(',')) {
      url = url.replace(/,+$/, '');
    } else {
      start = pos;
      let paren = 0;
      while (pos < s.length) {
        const c = s[pos];
        if (c === '(') paren++;
        else if (c === ')') paren = Math.max(0, paren - 1);
        else if (c === ',' && paren === 0) break;
        pos++;
      }
      desc = s.slice(start, pos).trim();
    }
    if (url) out.push({ url, desc });
  }
  return out;
}

export function rewriteSrcset(value, rewriter) {
  return parseSrcset(value)
    .map(({ url, desc }) => {
      const r = rewriter.rewrite(url, 'asset');
      return r ? (desc ? `${r} ${desc}` : r) : null;
    })
    .filter(Boolean)
    .join(', ');
}
