// E2E-Smoketest: baut-Ergebnis (dist) per Vite-Preview ausliefern und im Browser prüfen
import { chromium } from 'playwright';
import { preview } from 'vite';
import { mkdirSync } from 'node:fs';
const PORT = 4173;
mkdirSync('e2e-out', { recursive: true });
const srv = await preview({ preview: { port: PORT, strictPort: true, host: 'localhost' } });
const wait = async () => { for (let i = 0; i < 50; i++) { try { const r = await fetch(`http://localhost:${PORT}/brawl/`); if (r.ok) return; } catch {} await new Promise((r) => setTimeout(r, 300)); } throw new Error('Server startet nicht'); };
let code = 0;
try {
  await wait();
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://localhost:${PORT}/brawl/`);
  await page.waitForFunction(() => window.__brawlReady === true, null, { timeout: 30000 });
  await page.screenshot({ path: 'e2e-out/home.png' });
  if (errors.length) { console.log('Konsolenfehler:\n' + errors.join('\n')); code = 1; }
  await browser.close();
} catch (e) { console.error(e); code = 1; }
await new Promise((r) => srv.httpServer.close(r));
process.exit(code);
