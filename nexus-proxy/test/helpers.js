// Test-Hilfen: App im Speicher starten, Cookie-/CSRF-fähiger Client, lokaler Upstream-Server.
import http from 'node:http';
import zlib from 'node:zlib';
import { createApp } from '../server/app.js';
import { buildProxyUrl } from '../public/js/shared/proxyurl.js';

export async function startApp({ strict = false, config = {} } = {}) {
  const ctx = createApp({
    config: {
      dataDir: ':memory:',
      secret: 'test-secret-test-secret-test-secret-123456',
      production: false,
      rate: { register: [10000, 3600], mail: [10000, 3600] },
      proxy: { unsafeTestMode: !strict, upstreamTimeoutMs: 1500, totalTimeoutMs: 3000, maxHtmlBytes: 200_000, maxAssetBytes: 300_000, maxCssBytes: 100_000 },
      ...config,
    },
  });
  const server = http.createServer(ctx.app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    ctx,
    base,
    async close() {
      await new Promise((r) => {
        server.closeAllConnections?.();
        server.close(r);
      });
      ctx.stop();
    },
  };
}

/** Minimaler Client mit Cookie-Jar und CSRF-Token. */
export function createClient(base) {
  let cookie = '';
  let csrf = '';
  const c = {
    get csrf() {
      return csrf;
    },
    async raw(method, path, { body, headers = {}, rawBody } = {}) {
      const h = { ...headers };
      if (cookie) h.cookie = cookie;
      if (csrf && method !== 'GET' && !('x-csrf-token' in h)) h['x-csrf-token'] = csrf;
      let payload;
      if (rawBody !== undefined) payload = rawBody;
      else if (body !== undefined) {
        h['content-type'] = 'application/json';
        payload = JSON.stringify(body);
      }
      if (method !== 'GET' && !('origin' in h)) h.origin = base;
      const res = await fetch(base + path, { method, headers: h, body: payload, redirect: 'manual' });
      const set = res.headers.getSetCookie?.() || [];
      for (const s of set) {
        const [pair] = s.split(';');
        const [name, value] = pair.split('=');
        if (/Max-Age=0|Expires=Thu, 01 Jan 1970/i.test(s) || value === '') cookie = '';
        else cookie = `${name}=${value}`;
      }
      return res;
    },
    async api(method, path, body, opts = {}) {
      const res = await c.raw(method, '/api' + path, { body, ...opts });
      const text = await res.text();
      let json = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch { /* kein JSON */ }
      if (json?.csrfToken) csrf = json.csrfToken;
      if (json && 'csrfToken' in json && json.csrfToken === null) csrf = '';
      return { status: res.status, json, headers: res.headers, text };
    },
    async register(username = 'alice', password = 'correct-horse-battery') {
      return c.api('POST', '/auth/register', { username, password, acceptTerms: true });
    },
    async login(username, password) {
      return c.api('POST', '/auth/login', { username, password });
    },
  };
  return c;
}

/** Lokaler Upstream-Server, der verschiedene Antworten für Proxy-Tests liefert. */
export async function startUpstream() {
  const hits = [];
  const server = http.createServer((req, res) => {
    hits.push({ url: req.url, headers: req.headers });
    const u = new URL(req.url, 'http://x');
    switch (u.pathname) {
      case '/page':
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'set-cookie': 'secret=1; Path=/' });
        return res.end(`<!doctype html><html><head><title>Testseite</title><link rel="stylesheet" href="/style.css"><script src="/evil.js"></script><script>document.cookie='x'</script></head>
<body onload="steal()"><h1>Hallo</h1><a href="/other?x=1">weiter</a><a href="javascript:alert(1)">js</a><a href="https://elsewhere.example.net/x">extern</a>
<img src="/img.png" srcset="/img.png 1x, /img2.png 2x"><iframe src="/page"></iframe><form action="/search"><input name="q"></form>
<img src="https://doubleclick.net/pixel.gif"><div style="background:url(/bg.png)">x</div></body></html>`);
      case '/other':
        res.writeHead(200, { 'content-type': 'text/html' });
        return res.end('<html><head><title>Andere</title></head><body>andere Seite ' + u.search + '</body></html>');
      case '/style.css':
        res.writeHead(200, { 'content-type': 'text/css' });
        return res.end('body{background:url(/bg.png)} @import "/more.css"; a{behavior:url(x.htc)}');
      case '/img.png':
        res.writeHead(200, { 'content-type': 'image/png', 'content-length': 8 });
        return res.end(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
      case '/redirect':
        res.writeHead(302, { location: '/other?from=redirect' });
        return res.end();
      case '/redirect-internal':
        res.writeHead(302, { location: 'http://169.254.169.254/latest/meta-data/' });
        return res.end();
      case '/slow':
        return setTimeout(() => {
          res.writeHead(200, { 'content-type': 'text/html' });
          res.end('<p>spät</p>');
        }, 4000);
      case '/big':
        res.writeHead(200, { 'content-type': 'text/html' });
        return res.end('<p>' + 'x'.repeat(500_000) + '</p>');
      case '/js':
        res.writeHead(200, { 'content-type': 'application/javascript' });
        return res.end('alert(1)');
      case '/bin':
        res.writeHead(200, { 'content-type': 'application/octet-stream' });
        return res.end('MZ');
      case '/gz': {
        const body = zlib.gzipSync('<html><head><title>gz</title></head><body>komprimiert äöü</body></html>');
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-encoding': 'gzip' });
        return res.end(body);
      }
      case '/bomb': {
        const body = zlib.gzipSync(Buffer.alloc(5_000_000, 'a'));
        res.writeHead(200, { 'content-type': 'text/html', 'content-encoding': 'gzip' });
        return res.end(body);
      }
      case '/latin1':
        res.writeHead(200, { 'content-type': 'text/html; charset=iso-8859-1' });
        return res.end(Buffer.from('<html><body>Gr\xfc\xdfe</body></html>', 'latin1'));
      case '/svg':
        res.writeHead(200, { 'content-type': 'image/svg+xml' });
        return res.end('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
      case '/echo-headers':
        res.writeHead(200, { 'content-type': 'application/json' });
        return res.end(JSON.stringify(req.headers));
      default:
        res.writeHead(404, { 'content-type': 'text/html' });
        return res.end('<html><body>nicht gefunden</body></html>');
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  return {
    port,
    hits,
    host: `localhost:${port}`,
    url: (p = '/') => `http://localhost:${port}${p}`,
    close: () => new Promise((r) => {
      server.closeAllConnections?.();
      server.close(r);
    }),
  };
}

/** Legt eine freigegebene Domain an (in Tests für "localhost"). */
export function allow(ctx, domain = 'localhost', extra = {}) {
  ctx.db.run('INSERT OR REPLACE INTO allowed_domains (domain,label,category,featured,subdomains,start_url,description,enabled,created_at) VALUES (?,?,?,?,?,?,?,1,?)',
    domain, extra.label || domain, extra.category || 'dev', 0, 1, null, '', Date.now());
  ctx.allowlist.reload();
}

export const proxyPath = (ticket, url) => buildProxyUrl(ticket, url, { upgradeHttp: false });
