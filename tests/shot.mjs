import { chromium } from 'playwright';
const url = process.argv[2], out = process.argv[3], wait = +process.argv[4] || 3000;
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +(process.argv[5] || 1280), height: +(process.argv[6] || 720) } });
const errs = []; p.on('pageerror', (e) => errs.push('PAGEERR ' + e)); p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errs.push(m.type() + ' ' + m.text()); });
await p.goto(url); await p.waitForTimeout(wait);
await p.screenshot({ path: out });
console.log('frames', await p.evaluate(() => window.__frames), errs.slice(0, 8).join('\n'));
await b.close();
