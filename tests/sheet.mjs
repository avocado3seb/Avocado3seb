// Kontaktbogen: je Welt ein Screenshot (nur für Entwicklung)
import { chromium } from 'playwright';
const ids = process.argv[2].split(','); const outDir = process.argv[3]; const mode = process.argv[4] || 'gemgrab';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 640, height: 360 } });
const errs = []; p.on('pageerror', (e) => errs.push('PAGEERR ' + e));
for (const id of ids) { await p.goto(`http://localhost:5199/brawl/?mode=${mode}&arena=${encodeURIComponent(id)}&q=low`); await p.waitForTimeout(2500); await p.screenshot({ path: `${outDir}/${id.replace(':', '_')}.png` }); }
console.log(errs.join('\n') || 'ok');
await b.close();
