import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildProxyUrl, parseProxyPath, proxyUrlToReal } from '../public/js/shared/proxyurl.js';
import { classifyInput, hostLabel } from '../public/js/shared/omnibox.js';
import { buildSearchUrl, ENGINES } from '../public/js/shared/engines.js';
import { matchRoute, ROUTES } from '../public/js/routes.js';
import { isPublicIp, assertPublicHostname } from '../server/proxy/ssrf.js';
import { createTicketService } from '../server/proxy/ticket.js';
import { Blocklist } from '../server/proxy/blocklist.js';
import { parseSrcset, createUrlRewriter } from '../server/proxy/urlRewriter.js';
import { rewriteCss } from '../server/proxy/rewriteCss.js';
import { rewriteHtml, decodeBody } from '../server/proxy/rewriteHtml.js';
import { classify } from '../server/proxy/handler.js';
import { RateLimiter } from '../server/lib/rateLimit.js';
import { hashPassword, verifyPassword } from '../server/lib/crypto.js';
import { checkPasswordPolicy } from '../server/lib/passwords.js';
import { readSettings, mergeSettings, defaultSettings } from '../server/lib/settings.js';

const TICKET = 'AAAAAAAAAAAAAAAA.BBBBBBBBBBBBBBBB';

test('Proxy-URLs: Hin- und Rückweg', () => {
  const p = buildProxyUrl(TICKET, 'https://Example.com/a/b?x=1&y=%C3%A4#frag');
  assert.equal(p, `/p/${TICKET}/https/example.com/a/b?x=1&y=%C3%A4#frag`);
  const parsed = parseProxyPath(p);
  assert.equal(parsed.url, 'https://example.com/a/b?x=1&y=%C3%A4');
  assert.equal(parsed.host, 'example.com');
  assert.equal(proxyUrlToReal(p), 'https://example.com/a/b?x=1&y=%C3%A4#frag');
});

test('Proxy-URLs: http wird auf https angehoben (inkl. Port-Verwurf)', () => {
  assert.equal(buildProxyUrl(TICKET, 'http://example.com:8080/x'), `/p/${TICKET}/https/example.com/x`);
  assert.equal(buildProxyUrl(TICKET, 'http://example.com/x', { upgradeHttp: false }), `/p/${TICKET}/http/example.com/x`);
});

test('Proxy-URLs: ungültige Eingaben', () => {
  assert.equal(buildProxyUrl(TICKET, 'javascript:alert(1)'), null);
  assert.equal(buildProxyUrl(TICKET, 'ftp://example.com/'), null);
  assert.equal(buildProxyUrl(TICKET, 'https://u:p@example.com/'), null);
  assert.equal(buildProxyUrl(TICKET, 'kein url'), null);
  assert.equal(parseProxyPath('/p/x/https/example.com/'), null, 'Ticket zu kurz');
  assert.equal(parseProxyPath(`/p/${TICKET}/ftp/example.com/`), null);
  assert.equal(parseProxyPath(`/p/${TICKET}/https/exa mple.com/`), null);
  assert.equal(parseProxyPath(`/p/${TICKET}/https/user@evil.com/`), null);
  assert.equal(parseProxyPath(`/p/${TICKET}/https/`), null);
  assert.equal(parseProxyPath('/q/abc'), null);
  assert.equal(parseProxyPath(`/p/${TICKET}/https/example.com`).url, 'https://example.com/');
});

test('Omnibox: URL oder Suche, gefährliche Schemata, Grenzfälle', () => {
  assert.deepEqual(classifyInput('wikipedia.org'), { type: 'url', url: 'https://wikipedia.org/' });
  assert.equal(classifyInput('https://example.com/pfad?x=1').url, 'https://example.com/pfad?x=1');
  assert.equal(classifyInput('de.wikipedia.org/wiki/Berlin').type, 'url');
  assert.equal(classifyInput('hallo welt').type, 'search');
  assert.equal(classifyInput('node.js tutorial').type, 'search', 'Leerzeichen → Suche');
  assert.equal(classifyInput('katzen').type, 'search');
  assert.equal(classifyInput('localhost').type, 'search');
  assert.equal(classifyInput('1.2.3.4').type, 'search');
  const s = classifyInput('Käse & Brot', { engine: 'duckduckgo' });
  assert.equal(s.url, 'https://html.duckduckgo.com/html/?q=K%C3%A4se%20%26%20Brot');
  assert.equal(classifyInput('javascript:alert(1)').reason, 'scheme');
  assert.equal(classifyInput('data:text/html,<script>').reason, 'scheme');
  assert.equal(classifyInput('file:///etc/passwd').reason, 'scheme');
  assert.equal(classifyInput('ftp://example.com').reason, 'scheme');
  assert.equal(classifyInput('https://user:pw@example.com').reason, 'bad_url');
  assert.equal(classifyInput('   ').reason, 'empty');
  assert.equal(classifyInput('a'.repeat(3000)).reason, 'too_long');
  assert.equal(classifyInput('x', { engine: 'wikipedia', lang: 'en' }).url, 'https://en.wikipedia.org/w/index.php?search=x');
  assert.equal(hostLabel('https://www.example.com/x'), 'example.com');
});

test('Suchmaschinen: alle haben gültige URL-Vorlagen', () => {
  for (const e of ENGINES) {
    const u = new URL(buildSearchUrl(e.id, 'test', 'de'));
    assert.equal(u.protocol, 'https:');
    assert.ok(u.hostname.endsWith(e.domain), e.id);
  }
});

test('Routentabelle: eindeutige Pfade, Treffer ohne/mit Slash', () => {
  const paths = ROUTES.map((r) => r.path);
  assert.equal(new Set(paths).size, paths.length);
  assert.equal(matchRoute('/faq/').view, 'faq');
  assert.equal(matchRoute('/'), ROUTES[0]);
  assert.equal(matchRoute('/xyz'), null);
});

test('IP-Klassifizierung: alle reservierten Bereiche sind gesperrt', () => {
  for (const ip of ['127.0.0.1', '10.0.0.1', '172.16.5.5', '172.31.255.255', '192.168.0.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1', '255.255.255.255', '::1', '::', 'fe80::1', 'fc00::1', 'fd12::1', '::ffff:127.0.0.1', '::ffff:10.0.0.1', '64:ff9b::7f00:1', '2002:7f00:1::', 'ff02::1']) {
    assert.equal(isPublicIp(ip), false, ip);
  }
  for (const ip of ['8.8.8.8', '1.1.1.1', '93.184.216.34', '172.32.0.1', '2606:4700:4700::1111', '::ffff:8.8.8.8']) {
    assert.equal(isPublicIp(ip), true, ip);
  }
  assert.equal(isPublicIp('nicht-ip'), false);
});

test('Hostname-Prüfung', () => {
  assert.equal(assertPublicHostname('Example.COM.'), 'example.com');
  for (const h of ['localhost', 'intranet', 'a.local', 'x.internal', 'foo.lan', '127.0.0.1', '10.0.0.1', '', 'a..b', '-x.com', 'x_y.com', 'x.123']) {
    assert.throws(() => assertPublicHostname(h), undefined, h);
  }
  assert.doesNotThrow(() => assertPublicHostname('localhost', { allowSingleLabel: true }));
});

test('Tickets: signiert, manipulationssicher, ablaufend', () => {
  const svc = createTicketService('geheim-geheim-geheim-geheim-geheim', 3600);
  const other = createTicketService('anderes-geheimnis-anderes-geheimnis', 3600);
  const now = Date.now();
  const t = svc.issue({ uid: 7, lang: 'en' }, now);
  assert.deepEqual({ ...svc.verify(t, now + 1000) }, { uid: 7, exp: Math.floor(now / 1000) + 3600, lang: 'en' });
  assert.equal(svc.verify(t, now + 3601_000).error, 'expired');
  assert.equal(other.verify(t, now).error, 'invalid');
  assert.equal(svc.verify(t.slice(0, -2) + 'xx', now).error, 'invalid');
  assert.equal(svc.verify('', now).error, 'invalid');
  assert.equal(svc.verify(undefined, now).error, 'invalid');
  assert.match(t, /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/, 'URL-sicher');
});

test('Blockliste: Suffix-Match inkl. Subdomains, nicht auf Teilstrings', () => {
  const b = new Blocklist(['doubleclick.net', 'bit.ly']);
  assert.ok(b.isBlocked('doubleclick.net'));
  assert.ok(b.isBlocked('ad.doubleclick.net'));
  assert.ok(b.isBlocked('AD.DoubleClick.NET.'));
  assert.ok(!b.isBlocked('mydoubleclick.net'));
  assert.ok(!b.isBlocked('net'));
});

test('srcset-Parser: Kommas in URLs, Deskriptoren, Leerraum', () => {
  assert.deepEqual(parseSrcset('a.png 1x, b.png 2x'), [{ url: 'a.png', desc: '1x' }, { url: 'b.png', desc: '2x' }]);
  assert.deepEqual(parseSrcset('  a.png  ,b.png 480w,  '), [{ url: 'a.png', desc: '' }, { url: 'b.png', desc: '480w' }]);
  assert.deepEqual(parseSrcset('data:image/png;base64,AAA= 1x, c.png 2x').map((x) => x.desc), ['1x', '2x'].slice(0, 1).concat(['2x']).slice(0, 2));
  assert.deepEqual(parseSrcset(''), []);
});

const rw = () => createUrlRewriter({ ticket: TICKET, base: new URL('https://example.com/dir/page.html'), isBlockedHost: (h) => h === 'tracker.test' });

test('URL-Rewriter: relative, protokoll-relative, Sonderfälle', () => {
  const r = rw();
  assert.equal(r.rewrite('img.png'), `/p/${TICKET}/https/example.com/dir/img.png`);
  assert.equal(r.rewrite('../up.png'), `/p/${TICKET}/https/example.com/up.png`);
  assert.equal(r.rewrite('/root.png'), `/p/${TICKET}/https/example.com/root.png`);
  assert.equal(r.rewrite('//cdn.example.org/x.js?y=1'), `/p/${TICKET}/https/cdn.example.org/x.js?y=1`);
  assert.equal(r.rewrite('#top', 'nav'), '#top');
  assert.equal(r.rewrite('mailto:a@b.de', 'nav'), 'mailto:a@b.de');
  assert.equal(r.rewrite('mailto:a@b.de', 'asset'), null);
  assert.equal(r.rewrite('javascript:alert(1)', 'nav'), null);
  assert.equal(r.rewrite('  JaVa\nScRiPt:alert(1)', 'nav'), null);
  assert.equal(r.rewrite('vbscript:x', 'nav'), null);
  assert.equal(r.rewrite('data:text/html,<script>alert(1)</script>', 'nav'), null);
  assert.equal(r.rewrite('data:image/svg+xml;base64,AAAA', 'nav'), null, 'data: nie für Navigation');
  assert.equal(r.rewrite('data:image/png;base64,AAAA', 'asset'), 'data:image/png;base64,AAAA');
  assert.equal(r.rewrite('data:text/html;base64,AAAA', 'asset'), null);
  assert.equal(r.rewrite('blob:https://x/y', 'asset'), null);
  assert.equal(r.rewrite('file:///etc/passwd', 'nav'), null);
  assert.equal(r.rewrite('https://u:p@evil.com/', 'nav'), null);
  assert.equal(r.rewrite('https://tracker.test/p.gif', 'asset'), null);
  assert.ok(r.rewrite('https://tracker.test/', 'nav'), 'Navigation zu Trackern führt zur Proxy-Fehlerseite');
  assert.equal(r.rewrite('', 'nav'), '');
});

test('CSS-Rewriter', () => {
  const r = rw();
  const css = rewriteCss(`
    @import "a.css"; @import url(b.css); @import url('c.css') screen;
    .x{background:url(img.png)} .y{background:url( "img 2.png" )} .z{background:url('data:image/png;base64,AAA')}
    .w{width:expression(alert(1))} .v{behavior:url(x.htc);-moz-binding:url(x.xml#y)} .u{background:url(javascript:alert(1))}
    .t{background:image-set("a.png" 1x, "b.png" 2x)} @font-face{src:url(f.woff2) format("woff2")}`, r);
  assert.match(css, /@import "\/p\/[^"]+\/dir\/a\.css"/);
  assert.match(css, /@import url\("\/p\/[^"]+\/dir\/b\.css"\)/);
  assert.match(css, /@import url\("\/p\/[^"]+\/dir\/c\.css"\) screen/);
  assert.match(css, /\.x\{background:url\("\/p\/[^"]+\/dir\/img\.png"\)\}/);
  assert.match(css, /img%202\.png|img 2\.png/);
  assert.match(css, /url\("data:image\/png;base64,AAA"\)/);
  assert.ok(!/expression\(/.test(css) && !/behavior\s*:/.test(css) && !/-moz-binding\s*:/.test(css));
  assert.ok(!/javascript:/.test(css));
  assert.match(css, /image-set\("\/p\/[^"]+\/a\.png" 1x, "\/p\/[^"]+\/b\.png" 2x\)/);
  assert.match(css, /url\("\/p\/[^"]+\/f\.woff2"\)/);
  assert.ok(!/\/p\/[^"]*\/p\//.test(css), 'keine doppelte Umschreibung');
});

const rewrite = (html, extra = {}) => rewriteHtml(html, { ticket: TICKET, baseUrl: new URL('https://example.com/dir/page.html'), nonce: 'NONCE123', ...extra });
const countScripts = (html) => (html.match(/<script\b/gi) || []).length;

test('HTML-Rewriter: Skript-Vektoren werden restlos entfernt', () => {
  const vectors = [
    '<script>alert(1)</script>', '<SCRIPT SRC=//evil/x.js></SCRIPT>', '<img src=x onerror=alert(1)>', '<svg onload=alert(1)>',
    '<svg><script>alert(1)</script></svg>', '<svg><a xlink:href="javascript:alert(1)"><text>x</text></a></svg>',
    '<a href="javascript:alert(1)">x</a>', '<a href="&#106;avascript:alert(1)">x</a>', '<a href="jav&#x09;ascript:alert(1)">x</a>',
    '<iframe src="javascript:alert(1)"></iframe>', '<iframe srcdoc="<script>alert(1)</script>"></iframe>', '<object data="x.swf"></object>',
    '<embed src="x.swf">', '<form action="javascript:alert(1)"><button>x</button></form>', '<button formaction="javascript:alert(1)">x</button>',
    '<body onload=alert(1)>', '<div onmouseover="alert(1)">x</div>', '<meta http-equiv="refresh" content="0;url=javascript:alert(1)">',
    '<link rel="stylesheet" href="javascript:alert(1)">', '<math><mtext><table><mglyph><style><img src=x onerror=alert(1)>',
    '<noscript><img src=x onerror=alert(1)></noscript>', '<svg><set attributeName="href" to="javascript:alert(1)"/></svg>',
    '<svg><foreignObject><script>alert(1)</script></foreignObject></svg>', '<template><script>alert(1)</script></template>',
    '<base href="javascript:alert(1)//"><a href="x">x</a>', '<video><source src="javascript:alert(1)"></video>',
    '<div style="background:url(javascript:alert(1))">x</div>', '<style>@import "javascript:alert(1)";</style>',
  ];
  for (const v of vectors) {
    const out = rewrite(`<!doctype html><html><head><title>t</title></head><body>${v}</body></html>`);
    assert.equal(countScripts(out), 1, `Nur die eigene Runtime darf bleiben: ${v}\n${out}`);
    assert.ok(!/<[a-z]+[^>]*\son[a-z]+\s*=/i.test(out.replace(/<script nonce[\s\S]*?<\/script>/, '')), `Kein Event-Handler: ${v}`);
    assert.ok(!/javascript:/i.test(out.replace(/<script nonce[\s\S]*?<\/script>/, '')), `Kein javascript:-URL: ${v}`);
    assert.ok(!/<(iframe|object|embed)\b/i.test(out), `Kein Einbettungs-Tag: ${v}`);
    assert.match(out, /<script nonce="NONCE123">/);
  }
});

test('HTML-Rewriter: Inhalte, Lazy-Images, noscript, base, Refresh', () => {
  const out = rewrite(`<html><head><base href="/sub/"><meta http-equiv="refresh" content="3; URL='next.html'"><meta charset="latin1"></head><body>
    <noscript><p>Ohne JS</p></noscript><img data-src="lazy.jpg" src="data:image/gif;base64,R0lGOD">
    <a href="a.html" target="_top">t</a><a href="b.html" target="_blank">b</a><a href="c.html" download>d</a>
    <input type="password" name="pw"><video autoplay src="v.mp4"></video><a href="tel:+491234">tel</a></body></html>`);
  assert.match(out, /<p>Ohne JS<\/p>/);
  assert.ok(!/<noscript/.test(out));
  assert.match(out, new RegExp(`<img[^>]+src="/p/${TICKET.replace('.', '\\.')}/https/example.com/sub/lazy.jpg"`));
  assert.match(out, /href="\/p\/[^"]+\/sub\/a\.html"/);
  assert.ok(!/target="_top"/.test(out));
  assert.match(out, /target="_blank"/);
  assert.ok(!/download/.test(out));
  assert.match(out, /type="password" name="pw" disabled=""/);
  assert.ok(!/autoplay/.test(out));
  assert.match(out, /content="3; url=\/p\/[^"]+\/sub\/next\.html"/);
  assert.match(out, /href="tel:\+491234"/);
  assert.equal((out.match(/<meta charset/g) || []).length, 1, 'Nur unser charset-Meta');
  assert.match(out, /<meta name="referrer" content="no-referrer">/);
});

test('HTML-Rewriter: extrem tief verschachteltes HTML crasht nicht', () => {
  const deep = '<div>'.repeat(20000) + 'x' + '</div>'.repeat(20000);
  const out = rewrite(`<html><body>${deep}</body></html>`);
  assert.ok(out.length > 20000);
});

test('Zeichensatz-Erkennung', () => {
  assert.equal(decodeBody(Buffer.from('Gr\xfc\xdfe', 'latin1'), 'text/html; charset=iso-8859-1'), 'Grüße');
  assert.equal(decodeBody(Buffer.from('<meta charset="windows-1252">Gr\xfc\xdfe', 'latin1'), 'text/html'), '<meta charset="windows-1252">Grüße');
  assert.equal(decodeBody(Buffer.from('äöü', 'utf8'), 'text/html'), 'äöü');
  assert.equal(decodeBody(Buffer.from('abc'), 'text/html; charset=gibtsnicht'), 'abc');
});

test('Inhaltstyp-Klassifizierung', () => {
  assert.equal(classify('text/html'), 'html');
  assert.equal(classify('application/xhtml+xml'), 'html');
  assert.equal(classify('text/css'), 'css');
  assert.equal(classify('image/svg+xml'), 'image');
  assert.equal(classify('font/woff2'), 'font');
  assert.equal(classify('video/mp4'), 'media');
  assert.equal(classify('application/json'), 'text');
  for (const bad of ['application/javascript', 'text/javascript', 'application/octet-stream', 'application/zip', 'application/pdf', 'application/x-msdownload', 'application/wasm', '', undefined]) {
    assert.equal(classify(bad), null, String(bad));
  }
});

test('Rate-Limiter: Fenster, Peek, Reset', () => {
  const l = new RateLimiter({ max: 3, windowSec: 10 });
  const t0 = 1_000_000;
  assert.ok(l.consume('a', t0).allowed && l.consume('a', t0).allowed && l.consume('a', t0).allowed);
  const blocked = l.consume('a', t0 + 1000);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.retryAfterSec, 9);
  assert.ok(l.consume('b', t0).allowed, 'Schlüssel sind getrennt');
  assert.equal(l.peek('a', t0 + 1000).blocked, true);
  assert.ok(l.consume('a', t0 + 10_001).allowed, 'Neues Fenster');
  l.reset('a');
  assert.equal(l.peek('a', t0).blocked, false);
  l.stop();
});

test('Passwörter: scrypt-Hash, Verifikation, Richtlinie', async () => {
  const h = await hashPassword('Sehr-geheimes-Passwort');
  assert.match(h, /^scrypt\$32768\$8\$1\$/);
  assert.equal(await verifyPassword('Sehr-geheimes-Passwort', h), true);
  assert.equal(await verifyPassword('falsch', h), false);
  assert.equal(await verifyPassword('x', 'kaputt'), false);
  assert.equal(await verifyPassword('x', 'scrypt$99999999999$8$1$AA$AA'), false);
  assert.notEqual(h, await hashPassword('Sehr-geheimes-Passwort'), 'Zufälliges Salz');
  assert.equal(checkPasswordPolicy('password123'), 'password_common');
  assert.equal(checkPasswordPolicy('aaaaaaaaaaaa'), 'password_weak');
  assert.equal(checkPasswordPolicy('alice-ist-toll', 'alice'), 'password_contains_username');
  assert.equal(checkPasswordPolicy('ein-gutes-langes-pw', 'alice'), null);
});

test('Einstellungen: robustes Lesen und Zusammenführen', () => {
  assert.deepEqual(readSettings('kaputt'), defaultSettings());
  const s = readSettings(JSON.stringify({ theme: 'sunset', language: 'xx', privacy: { saveHistory: false, collectStats: 'ja' } }));
  assert.equal(s.theme, 'sunset');
  assert.equal(s.language, 'de');
  assert.equal(s.privacy.saveHistory, false);
  assert.equal(s.privacy.collectStats, true);
  assert.equal(mergeSettings(s, { privacy: { saveSearches: false } }).privacy.saveHistory, false);
});
