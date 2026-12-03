// Statische Qualitätsprüfungen für das Frontend: Übersetzungen, Icons, Sicherheitsregeln.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const JS = path.join(ROOT, 'public', 'js');

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : p.endsWith('.js') ? [p] : [];
  });
}
const files = walk(JS);
const strip = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');

function flatten(obj, prefix = '', out = {}) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, key, out);
    else out[key] = v;
  }
  return out;
}

const dict = {};
for (const code of ['de', 'en']) {
  dict[code] = flatten((await import(pathToFileURL(path.join(JS, 'i18n', `${code}.js`)))).default);
}

test('Deutsch und Englisch haben dieselben Übersetzungsschlüssel', () => {
  const de = Object.keys(dict.de);
  const en = Object.keys(dict.en);
  assert.deepEqual(de.filter((k) => !(k in dict.en)), [], 'fehlt in en');
  assert.deepEqual(en.filter((k) => !(k in dict.de)), [], 'fehlt in de');
});

test('Platzhalter und Listenlängen stimmen in beiden Sprachen überein', () => {
  const params = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
  for (const key of Object.keys(dict.de)) {
    const a = dict.de[key];
    const b = dict.en[key];
    if (typeof a === 'string') assert.equal(params(a), params(b), `Platzhalter in "${key}"`);
    else if (Array.isArray(a)) {
      assert.ok(Array.isArray(b), `"${key}" muss in en ebenfalls eine Liste sein`);
      assert.equal(a.length, b.length, `Listenlänge von "${key}"`);
      a.forEach((item, i) => {
        if (item && typeof item === 'object') assert.deepEqual(Object.keys(item).sort(), Object.keys(b[i]).sort(), `Felder von "${key}[${i}]"`);
      });
    }
  }
});

test('alle im Code verwendeten festen Übersetzungsschlüssel existieren', () => {
  const missing = [];
  for (const file of files) {
    if (file.includes(`${path.sep}i18n${path.sep}`)) continue;
    const src = strip(fs.readFileSync(file, 'utf8'));
    for (const m of src.matchAll(/(?<![\w.$])(?:t|tRaw)\(\s*(['"`])([a-zA-Z][\w.-]*)\1/g)) {
      if (!(m[2] in dict.de)) missing.push(`${path.relative(ROOT, file)}: ${m[2]}`);
    }
  }
  assert.deepEqual(missing, []);
});

test('dynamische Schlüssel (Vorlagen) treffen mindestens einen vorhandenen Eintrag', () => {
  const bad = [];
  for (const file of files) {
    if (file.includes(`${path.sep}i18n${path.sep}`)) continue;
    const src = strip(fs.readFileSync(file, 'utf8'));
    for (const m of src.matchAll(/(?<![\w.$])(?:t|tRaw)\(\s*`([a-zA-Z][\w.-]*)\$\{[^`]*`/g)) {
      const prefix = m[1];
      if (!Object.keys(dict.de).some((k) => k.startsWith(prefix))) bad.push(`${path.relative(ROOT, file)}: ${prefix}…`);
    }
  }
  assert.deepEqual(bad, []);
});

test('alle verwendeten Icon-Namen existieren', async () => {
  const { ICONS } = await import(pathToFileURL(path.join(JS, 'lib', 'icons.js')));
  const bad = [];
  for (const file of files) {
    if (file.endsWith('icons.js')) continue;
    const src = strip(fs.readFileSync(file, 'utf8'));
    for (const m of src.matchAll(/(?:icon\(\s*|icon:\s*)['"]([a-z0-9-]+)['"]/g)) if (!ICONS[m[1]]) bad.push(`${path.relative(ROOT, file)}: ${m[1]}`);
  }
  assert.deepEqual(bad, []);
});

test('Frontend nutzt kein innerHTML, eval oder document.write', () => {
  const forbidden = /\b(innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\s*\(|new Function\s*\()/;
  const hits = [];
  for (const file of files) {
    strip(fs.readFileSync(file, 'utf8')).split('\n').forEach((line, i) => {
      if (forbidden.test(line)) hits.push(`${path.relative(ROOT, file)}:${i + 1}: ${line.trim()}`);
    });
  }
  assert.deepEqual(hits, []);
});

/** Zerlegt die Argumentliste eines Aufrufs auf oberster Ebene (berücksichtigt Klammern und Zeichenketten). */
function topLevelArgs(src, openIdx) {
  let depth = 0;
  let quote = null;
  let cur = '';
  const args = [];
  for (let i = openIdx; i < src.length; i++) {
    const c = src[i];
    if (quote) {
      cur += c;
      if (c === '\\') cur += src[++i];
      else if (c === quote) quote = null;
      continue;
    }
    if (c === "'" || c === '"' || c === '`') { quote = c; cur += c; continue; }
    if ('([{'.includes(c)) { depth++; if (depth === 1) continue; }
    if (')]}'.includes(c)) { depth--; if (depth === 0) { args.push(cur); return args; } }
    if (c === ',' && depth === 1) { args.push(cur); cur = ''; continue; }
    cur += c;
  }
  return args;
}

/** Entfernt alles in Klammern und Zeichenketten – übrig bleibt nur der Ausdruck auf oberster Ebene. */
function topOnly(src) {
  let depth = 0;
  let quote = null;
  let out = '';
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = null;
      continue;
    }
    if (c === "'" || c === '"' || c === '`') { quote = c; out += '""'; continue; }
    if ('([{'.includes(c)) { depth++; continue; }
    if (')]}'.includes(c)) { depth--; continue; }
    if (depth === 0) out += c;
  }
  return out;
}

test('natives append() bekommt nie null/undefined/false (würde als Text erscheinen)', () => {
  const hits = [];
  for (const file of files) {
    const src = strip(fs.readFileSync(file, 'utf8'));
    for (const m of src.matchAll(/\.append\(/g)) {
      for (const arg of topLevelArgs(src, m.index + m[0].length - 1)) {
        const a = arg.trim();
        const top = topOnly(a);
        const bad = /\?\s*(null|undefined|false)\s*:/.test(top) || /:\s*(null|undefined|false)\s*$/.test(top) || /(^|[^&])&&(?!&)|\|\|/.test(top) || /^(null|undefined|false)$/.test(top);
        if (bad) hits.push(`${path.relative(ROOT, file)}: ${a.slice(0, 90).replace(/\s+/g, ' ')}`);
      }
    }
  }
  assert.deepEqual(hits, [], 'Statt .append(x ? y : null) die Hilfsfunktion append(parent, [...]) aus lib/dom.js nutzen');
});

test('Frontend setzt keine Inline-Event-Handler oder style-Attribute per Zeichenkette', () => {
  const hits = [];
  for (const file of files) {
    strip(fs.readFileSync(file, 'utf8')).split('\n').forEach((line, i) => {
      if (/setAttribute\(\s*['"]on\w+['"]/.test(line) || /setAttribute\(\s*['"]style['"]/.test(line)) hits.push(`${path.relative(ROOT, file)}:${i + 1}`);
    });
  }
  assert.deepEqual(hits, []);
});

test('jede Route verweist auf eine vorhandene Ansicht', async () => {
  const { ROUTES } = await import(pathToFileURL(path.join(JS, 'routes.js')));
  for (const r of [...ROUTES, { view: 'notfound' }, { view: 'maintenance' }]) {
    assert.ok(fs.existsSync(path.join(JS, 'views', `${r.view}.js`)), `Ansicht fehlt: ${r.view}`);
    if (r.title) assert.ok(r.title in dict.de, `Titel fehlt: ${r.title}`);
  }
});

test('jede Ansicht ist syntaktisch gültig und exportiert mount()', () => {
  for (const file of walk(path.join(JS, 'views'))) {
    const src = fs.readFileSync(file, 'utf8');
    assert.match(src, /export (async )?function mount\(/, `${path.basename(file)} exportiert kein mount()`);
  }
});

test('alle Frontend-Module sind syntaktisch gültig', () => {
  for (const file of files) {
    const r = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
    assert.equal(r.status, 0, `${path.relative(ROOT, file)}\n${r.stderr}`);
  }
});

test('CSS-Dateien enthalten keine externen Ressourcen', () => {
  const dir = path.join(ROOT, 'public', 'css');
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.css'))) {
    const css = fs.readFileSync(path.join(dir, f), 'utf8');
    assert.ok(!/@import\s+url\(\s*['"]?https?:/i.test(css), `${f}: externer @import`);
    assert.ok(!/url\(\s*['"]?https?:\/\//i.test(css), `${f}: externe URL`);
  }
});

test('Whitelist-Beschreibungen der Standard-Seiten sind zweisprachig vorhanden', async () => {
  const { SITE_DESCRIPTIONS, siteDescription } = await import(pathToFileURL(path.join(ROOT, 'public/js/shared/siteDescriptions.js')).href);
  const defaults = JSON.parse(fs.readFileSync(path.join(ROOT, 'server/config/default-allowlist.json'), 'utf8'));
  for (const d of defaults) {
    const entry = SITE_DESCRIPTIONS[d.domain];
    assert.ok(entry, `Beschreibung für ${d.domain} fehlt`);
    assert.equal(entry[0], d.description, `Deutsche Fassung von ${d.domain} weicht vom Standard-Eintrag ab`);
    assert.ok(entry[1] && entry[1] !== entry[0], `Englische Fassung von ${d.domain} fehlt`);
  }
  assert.equal(siteDescription({ domain: 'bbc.com', description: 'Internationale Nachrichten' }, 'en'), 'International news');
  assert.equal(siteDescription({ domain: 'bbc.com', description: 'Eigener Text' }, 'en'), 'Eigener Text');
});
