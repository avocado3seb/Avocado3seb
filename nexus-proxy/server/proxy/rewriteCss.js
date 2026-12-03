// Schreibt url(...), @import und image-set() in CSS auf Proxy-URLs um und entfernt
// historische Skript-Einschleusungsmöglichkeiten (expression, behavior, -moz-binding).
const URL_FN = /url\(\s*(?:"([^"\\]*(?:\\.[^"\\]*)*)"|'([^'\\]*(?:\\.[^'\\]*)*)'|([^)"'\s][^)]*?))\s*\)/gi;
const IMPORT_STR = /@import\s+(["'])([^"'\n]*)\1/gi;
const IMAGE_SET = /image-set\(([^()]*)\)/gi;
const STRING_LIT = /(["'])([^"'\n]*)\1/g;

/**
 * @param {string} css
 * @param {{rewrite:(v:string,kind:string)=>string|null}} rewriter
 */
export function rewriteCss(css, rewriter) {
  let out = String(css);
  out = out.replace(IMPORT_STR, (_m, q, u) => {
    const r = rewriter.rewrite(u, 'asset');
    return r ? `@import ${q}${r}${q}` : '@import url("data:text/css,")';
  });
  out = out.replace(URL_FN, (_m, dq, sq, bare) => {
    const raw = dq ?? sq ?? bare ?? '';
    const r = rewriter.rewrite(unescapeCssString(raw), 'asset');
    return r ? `url("${r.replace(/"/g, '%22')}")` : 'url("data:,")';
  });
  out = out.replace(IMAGE_SET, (_m, inner) =>
    `image-set(${inner.replace(STRING_LIT, (_s, q, u) => {
      const r = rewriter.rewrite(u, 'asset');
      return r ? `${q}${r}${q}` : `${q}data:,${q}`;
    })})`,
  );
  out = out
    .replace(/expression\s*\(/gi, 'blocked(')
    .replace(/-moz-binding\s*:/gi, '-nexus-blocked:')
    .replace(/behavior\s*:/gi, '-nexus-blocked:')
    .replace(/javascript\s*:/gi, 'blocked:');
  return out;
}

function unescapeCssString(s) {
  return s.replace(/\\([0-9a-f]{1,6})\s?/gi, (_m, hex) => {
    const cp = Number.parseInt(hex, 16);
    return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
  }).replace(/\\(.)/g, '$1');
}
