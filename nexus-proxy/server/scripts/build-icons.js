// Erzeugt die PNG-Icons (PWA/Apple-Touch) aus public/img/favicon.svg.
// Benötigt Playwright (nur Entwicklungswerkzeug, nicht zur Laufzeit): npm run build:icons
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const outDir = join(root, 'public', 'img');
mkdirSync(outDir, { recursive: true });
const svg = readFileSync(join(outDir, 'favicon.svg'), 'utf8').replace(/<svg[^>]*>/, '').replace('</svg>', '');

/** @param {number} size @param {number} scale Anteil des Logos an der Fläche @param {boolean} full Vollflächiger Hintergrund (maskable/Apple) */
const page = (size, scale, full) => `<!doctype html><meta charset="utf-8"><style>
html,body{margin:0;width:${size}px;height:${size}px;overflow:hidden;background:${full ? '#0a0a22' : 'transparent'}}
body{display:grid;place-items:center;${full ? 'background:radial-gradient(circle at 30% 20%,#2a1b6e 0%,#0a0a22 70%);' : ''}}
svg{width:${Math.round(size * scale)}px;height:${Math.round(size * scale)}px}
</style><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${svg}</svg>`;

const jobs = [
  ['icon-192.png', 192, 0.94, false],
  ['icon-512.png', 512, 0.94, false],
  ['icon-maskable-512.png', 512, 0.62, true], // Sicherheitszone: Logo innerhalb der inneren 80 %
  ['apple-touch-icon.png', 180, 0.7, true],
];

let chromium;
try {
  ({ chromium } = createRequire(import.meta.url)('playwright'));
} catch {
  console.error('Playwright ist nicht installiert – die vorhandenen Icons in public/img bleiben unverändert.');
  process.exit(1);
}
const browser = await chromium.launch();
for (const [file, size, scale, full] of jobs) {
  const p = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  await p.setContent(page(size, scale, full));
  writeFileSync(join(outDir, file), await p.screenshot({ type: 'png', omitBackground: !full }));
  await p.close();
  console.log('erzeugt', file);
}
await browser.close();
