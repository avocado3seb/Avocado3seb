// HTML-Bereinigung und URL-Umschreibung auf Basis eines echten HTML5-Parsers (parse5).
// Ergebnis: ein skriptfreies Dokument, dessen Links, Bilder, Stylesheets und Formulare
// ausschließlich über den Proxy laufen. Kein Regex-Gefummel am Markup.
import { parse, parseFragment, serialize, defaultTreeAdapter as tree } from 'parse5';
import { createUrlRewriter, rewriteSrcset, cleanUrlInput } from './urlRewriter.js';
import { rewriteCss } from './rewriteCss.js';
import { runtimeScriptTag } from './runtimeScript.js';

const REMOVE_TAGS = new Set([
  'script', 'iframe', 'frame', 'frameset', 'object', 'embed', 'applet', 'noembed', 'portal', 'base',
  'foreignobject', 'handler', 'listener', 'param', 'bgsound',
  // MathML-Elemente, die für Namespace-Verwirrung (mXSS) missbraucht werden
  'mglyph', 'malignmark',
]);
const DROP_ATTRS = new Set(['integrity', 'crossorigin', 'nonce', 'referrerpolicy', 'ping', 'srcdoc', 'download', 'autoplay', 'formtarget', 'manifest', 'contenteditable']);
const URL_ATTRS = new Set(['href', 'src', 'poster', 'action', 'formaction', 'background', 'xlink:href']);
const KEEP_LINK_RELS = new Set(['stylesheet', 'icon', 'shortcut', 'apple-touch-icon', 'apple-touch-icon-precomposed']);
const LAZY_ATTRS = ['data-src', 'data-lazy-src', 'data-original', 'data-lazy'];

const attr = (el, name) => el.attrs.find((a) => a.name === name);
const getAttr = (el, name) => attr(el, name)?.value;
/** Attributnamen sind in SVG case-sensitiv (z. B. attributeName) – für Prüfungen ohne Case-Unterschied. */
const getAttrCI = (el, name) => el.attrs.find((a) => a.name.toLowerCase() === name)?.value;
function setAttr(el, name, value) {
  const a = attr(el, name);
  if (a) a.value = value;
  else el.attrs.push({ name, value });
}
const delAttr = (el, name) => {
  el.attrs = el.attrs.filter((a) => a.name !== name);
};

/** Dekodiert einen Byte-Puffer anhand BOM, HTTP-Header und <meta charset>. */
export function decodeBody(buf, contentType = '', { sniffMeta = true } = {}) {
  let label = null;
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) label = 'utf-8';
  else if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) label = 'utf-16be';
  else if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) label = 'utf-16le';
  if (!label) {
    const m = /charset\s*=\s*["']?([\w:.-]+)/i.exec(contentType);
    if (m) label = m[1];
  }
  if (!label && sniffMeta) {
    const head = buf.subarray(0, 2048).toString('latin1');
    const m = /<meta[^>]+charset\s*=\s*["']?([\w:.-]+)/i.exec(head);
    if (m) label = m[1];
  }
  try {
    return new TextDecoder(label || 'utf-8').decode(buf);
  } catch {
    return new TextDecoder('utf-8').decode(buf);
  }
}

/**
 * Bereinigt und schreibt ein HTML-Dokument um. Das Ergebnis wird so lange erneut geparst und
 * bereinigt, bis es sich nicht mehr verändert (Schutz gegen Mutations-XSS: der Browser parst
 * die serialisierte Ausgabe ein zweites Mal – was dort entstünde, sieht auch unser zweiter Durchlauf).
 *
 * @param {string} html
 * @param {{ticket:string, baseUrl:URL, nonce:string, allowHttp?:boolean, isBlockedHost?:(h:string)=>boolean, status?:number}} opts
 * @returns {string}
 */
export function rewriteHtml(html, opts) {
  const { baseUrl, nonce, status = 200 } = opts;
  let current = html;
  let doc = null;
  for (let pass = 0; pass < 4; pass++) {
    doc = parse(current, { scriptingEnabled: false });
    sanitizeDocument(doc, opts);
    const out = serialize(doc);
    if (out === current) break;
    current = out;
    doc = null;
  }
  if (!doc) throw new Error('HTML-Bereinigung nicht stabil');

  // Eigene, vertrauenswürdige Bestandteile in <head> einfügen (nach der Stabilisierung).
  const head = findFirst(doc, (n) => n.tagName === 'head');
  if (head) {
    const frag = parseFragment(
      '<meta charset="utf-8"><meta name="referrer" content="no-referrer">' +
        runtimeScriptTag(nonce, { real: baseUrl.href, err: null, status }),
    );
    const first = head.childNodes[0] || null;
    for (const n of [...frag.childNodes]) {
      tree.detachNode(n);
      if (first) tree.insertBefore(head, n, first);
      else tree.appendChild(head, n);
    }
  }
  return serialize(doc);
}

function sanitizeDocument(doc, opts) {
  const { ticket, baseUrl, allowHttp = false, isBlockedHost } = opts;
  const rw = createUrlRewriter({ ticket, base: baseUrl, allowHttp, isBlockedHost });

  // 1) <base href> bestimmt die Auflösungsbasis für das gesamte Dokument.
  const firstBase = findFirst(doc, (n) => n.tagName === 'base' && getAttr(n, 'href') != null);
  if (firstBase) {
    try {
      const b = new URL(getAttr(firstBase, 'href').trim(), baseUrl);
      if (b.protocol === 'http:' || b.protocol === 'https:') rw.setBase(b);
    } catch { /* ungültige Basis ignorieren */ }
  }

  const cssUrl = (css) => rewriteCss(css, rw);

  function handleElement(el) {
    const tag = el.tagName.toLowerCase();
    if (REMOVE_TAGS.has(tag)) return 'remove';
    if (tag === 'noscript') return 'unwrap';
    if ((tag === 'animate' || tag === 'set' || tag === 'animatemotion') && /href|^on/i.test(getAttrCI(el, 'attributename') || '')) return 'remove';

    if (tag === 'meta') {
      if (attr(el, 'charset')) return 'remove';
      const equiv = (getAttr(el, 'http-equiv') || '').toLowerCase();
      if (equiv) {
        if (equiv !== 'refresh') return 'remove';
        const m = /^\s*(\d*\.?\d*)\s*(?:[;,]\s*(?:url\s*=\s*)?(.*))?$/i.exec(getAttr(el, 'content') || '');
        const target = m && m[2] ? m[2].trim().replace(/^['"]|['"]$/g, '') : '';
        if (!target) return 'remove';
        const r = rw.rewrite(target, 'nav');
        if (!r) return 'remove';
        setAttr(el, 'content', `${m[1] || 0}; url=${r}`);
      }
      if ((getAttr(el, 'name') || '').toLowerCase() === 'referrer') return 'remove';
    }

    if (tag === 'link') {
      const rels = (getAttr(el, 'rel') || '').toLowerCase().split(/\s+/).filter(Boolean);
      if (!rels.some((r) => KEEP_LINK_RELS.has(r))) return 'remove';
      if (rels.includes('stylesheet') && getAttr(el, 'href') && isBlockedHost) {
        // Blockierte Stylesheets (Tracker/Werbung) werden gar nicht erst verlinkt (rewrite → null → Attribut entfällt)
      }
    }

    if (tag === 'style') {
      for (const child of el.childNodes) {
        if (child.nodeName === '#text') child.value = cssUrl(child.value);
      }
    }

    if (tag === 'img') {
      const src = getAttr(el, 'src');
      if (!src || /^data:/i.test(src.trim())) {
        for (const n of LAZY_ATTRS) {
          const lazy = getAttr(el, n);
          if (lazy && !/^data:/i.test(lazy.trim())) {
            setAttr(el, 'src', lazy);
            break;
          }
        }
      }
      if (!getAttr(el, 'srcset')) {
        const lazySet = getAttr(el, 'data-srcset');
        if (lazySet) setAttr(el, 'srcset', lazySet);
      }
    }
    if (tag === 'source') {
      if (!getAttr(el, 'srcset') && getAttr(el, 'data-srcset')) setAttr(el, 'srcset', getAttr(el, 'data-srcset'));
    }

    if (tag === 'input') {
      const type = (getAttr(el, 'type') || 'text').toLowerCase();
      if (type === 'password' || type === 'file') {
        setAttr(el, 'disabled', '');
        setAttr(el, 'placeholder', type === 'password' ? 'Passwort-Eingabe über den Proxy gesperrt' : 'Datei-Upload gesperrt');
      }
    }

    // Attribute bereinigen / umschreiben
    const out = [];
    for (const a of el.attrs) {
      const name = a.name.toLowerCase();
      if (name.startsWith('on') || DROP_ATTRS.has(name)) continue;
      if (/^(javascript|vbscript|livescript):/i.test(cleanUrlInput(a.value))) continue; // z. B. SVG <set to="javascript:…">
      if (name === 'style') {
        a.value = cssUrl(a.value);
        out.push(a);
        continue;
      }
      if (name === 'srcset' || name === 'imagesrcset') {
        const v = rewriteSrcset(a.value, rw);
        if (v) {
          a.value = v;
          out.push(a);
        }
        continue;
      }
      if (name === 'target') {
        if (tag === 'a' && a.value.toLowerCase() === '_blank') out.push(a);
        continue;
      }
      if (URL_ATTRS.has(name)) {
        const nav = tag === 'a' || tag === 'area' || name === 'action' || name === 'formaction';
        const r = rw.rewrite(a.value, nav ? 'nav' : 'asset');
        if (r == null) continue;
        a.value = r;
        out.push(a);
        continue;
      }
      out.push(a);
    }
    el.attrs = out;

    if ((tag === 'video' || tag === 'audio') && attr(el, 'src') === undefined) { /* Quellen stehen in <source> */ }
    return 'keep';
  }

  // 2) Iterative Traversierung (kein Stack-Overflow bei extrem tiefen Dokumenten).
  const stack = [doc];
  while (stack.length) {
    const node = stack.pop();
    if (node.nodeName === '#comment') {
      tree.detachNode(node);
      continue;
    }
    if (node.tagName) {
      const verdict = handleElement(node);
      if (verdict === 'remove') {
        tree.detachNode(node);
        continue;
      }
      if (verdict === 'unwrap') {
        const parent = node.parentNode;
        for (const c of [...node.childNodes]) {
          tree.detachNode(c);
          tree.insertBefore(parent, c, node);
          stack.push(c);
        }
        tree.detachNode(node);
        continue;
      }
      if (node.content) stack.push(node.content);
    }
    if (node.childNodes) for (const c of node.childNodes) stack.push(c);
  }
}

function findFirst(root, pred) {
  const stack = [root];
  while (stack.length) {
    const n = stack.shift();
    if (n.tagName && pred(n)) return n;
    if (n.childNodes) stack.push(...n.childNodes);
  }
  return null;
}
