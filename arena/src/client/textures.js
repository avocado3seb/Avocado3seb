// Prozedurale Texturen (Canvas) – keine externen Assets
import * as THREE from 'three';
import { mulberry32 } from '../shared/util.js';

const cache = new Map();
const css = (c, f = 1) => { const r = Math.min(255, ((c >> 16) & 255) * f) | 0, g = Math.min(255, ((c >> 8) & 255) * f) | 0, b = Math.min(255, (c & 255) * f) | 0; return `rgb(${r},${g},${b})`; };
const cssA = (c, a, f = 1) => { const r = Math.min(255, ((c >> 16) & 255) * f) | 0, g = Math.min(255, ((c >> 8) & 255) * f) | 0, b = Math.min(255, (c & 255) * f) | 0; return `rgba(${r},${g},${b},${a})`; };
function canvas(n) { const c = document.createElement('canvas'); c.width = c.height = n; return c; }
function speckle(g, n, rnd, size, c, amp, count) { for (let i = 0; i < count; i++) { const v = (rnd() - 0.5) * amp; g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`; g.fillRect(rnd() * n, rnd() * n, size, size); } }

const DRAW = {
  none(g, n, c) { g.fillStyle = css(c); g.fillRect(0, 0, n, n); },
  concrete(g, n, c, r) { g.fillStyle = css(c); g.fillRect(0, 0, n, n); speckle(g, n, r, 2, c, 0.18, 2200); speckle(g, n, r, 6, c, 0.05, 160); g.strokeStyle = 'rgba(0,0,0,.12)'; g.lineWidth = 1; for (let i = 0; i < 4; i++) { g.beginPath(); let x = r() * n, y = r() * n; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 50; y += (r() - 0.5) * 50; g.lineTo(x, y); } g.stroke(); } },
  tiles(g, n, c, r) { const k = 4, s = n / k; for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) { g.fillStyle = css(c, 0.9 + r() * 0.2); g.fillRect(x * s, y * s, s, s); } g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 3; for (let i = 0; i <= k; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, n); g.moveTo(0, i * s); g.lineTo(n, i * s); g.stroke(); } speckle(g, n, r, 2, c, 0.12, 900); },
  panels(g, n, c, r) { g.fillStyle = css(c); g.fillRect(0, 0, n, n); const k = 2, s = n / k; for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) { g.fillStyle = css(c, 0.92 + r() * 0.16); g.fillRect(x * s + 3, y * s + 3, s - 6, s - 6); g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 2; g.strokeRect(x * s + 4, y * s + 4, s - 8, s - 8); g.strokeStyle = 'rgba(0,0,0,.35)'; g.strokeRect(x * s + 1.5, y * s + 1.5, s - 3, s - 3); g.fillStyle = 'rgba(0,0,0,.4)'; for (const [dx, dy] of [[12, 12], [s - 12, 12], [12, s - 12], [s - 12, s - 12]]) { g.beginPath(); g.arc(x * s + dx, y * s + dy, 3, 0, 7); g.fill(); } } speckle(g, n, r, 2, c, 0.1, 700); },
  grid(g, n, c, r) { g.fillStyle = css(c, 0.8); g.fillRect(0, 0, n, n); g.strokeStyle = css(c, 1.7); g.lineWidth = 2; const k = 4, s = n / k; for (let i = 0; i <= k; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, n); g.moveTo(0, i * s); g.lineTo(n, i * s); g.stroke(); } speckle(g, n, r, 2, c, 0.1, 700); },
  stripes(g, n, c) { g.fillStyle = css(c, 0.55); g.fillRect(0, 0, n, n); g.fillStyle = css(c, 1.1); for (let i = -n; i < n * 2; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 32, 0); g.lineTo(i + 32 - n, n); g.lineTo(i - n, n); g.fill(); } },
  bricks(g, n, c, r) { g.fillStyle = css(c, 0.55); g.fillRect(0, 0, n, n); const rows = 8, bh = n / rows, bw = n / 4; for (let y = 0; y < rows; y++) for (let x = -1; x < 5; x++) { g.fillStyle = css(c, 0.85 + r() * 0.3); g.fillRect(x * bw + (y % 2 ? bw / 2 : 0) + 2, y * bh + 2, bw - 4, bh - 4); } speckle(g, n, r, 2, c, 0.14, 1200); },
  sand(g, n, c, r) { g.fillStyle = css(c); g.fillRect(0, 0, n, n); speckle(g, n, r, 2, c, 0.14, 2500); g.strokeStyle = 'rgba(0,0,0,.07)'; g.lineWidth = 2; for (let i = 0; i < 9; i++) { g.beginPath(); const y = r() * n; g.moveTo(0, y); g.bezierCurveTo(n * 0.3, y - 14, n * 0.6, y + 14, n, y + (r() - 0.5) * 20); g.stroke(); } },
  snow(g, n, c, r) { g.fillStyle = css(c); g.fillRect(0, 0, n, n); speckle(g, n, r, 3, c, 0.12, 1500); g.fillStyle = 'rgba(150,190,230,.12)'; for (let i = 0; i < 40; i++) g.fillRect(r() * n, r() * n, 20 + r() * 30, 4); },
  rock(g, n, c, r) { g.fillStyle = css(c); g.fillRect(0, 0, n, n); for (let i = 0; i < 14; i++) { g.fillStyle = css(c, 0.7 + r() * 0.5); const y = r() * n; g.fillRect(0, y, n, 6 + r() * 26); } speckle(g, n, r, 3, c, 0.2, 2200); g.strokeStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i < 6; i++) { g.beginPath(); let x = r() * n, y = r() * n; g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 60; y += r() * 40; g.lineTo(x, y); } g.stroke(); } },
  wood(g, n, c, r) { g.fillStyle = css(c); g.fillRect(0, 0, n, n); for (let i = 0; i < 6; i++) { g.fillStyle = css(c, 0.8 + r() * 0.35); g.fillRect(i * (n / 6), 0, n / 6 - 2, n); } g.strokeStyle = 'rgba(0,0,0,.2)'; for (let i = 0; i < 40; i++) { g.beginPath(); const x = r() * n; g.moveTo(x, 0); g.lineTo(x + (r() - 0.5) * 8, n); g.stroke(); } },
  metalplate(g, n, c, r) { g.fillStyle = css(c); g.fillRect(0, 0, n, n); const k = 8, s = n / k; g.fillStyle = css(c, 1.35); for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) { g.save(); g.translate(x * s + s / 2, y * s + s / 2); g.rotate(((x + y) % 2 ? 1 : -1) * 0.7); g.fillRect(-s * 0.3, -2, s * 0.6, 4); g.restore(); } speckle(g, n, r, 1, c, 0.2, 1500); g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 3; g.strokeRect(1, 1, n - 2, n - 2); },
  hex(g, n, c, r) { g.fillStyle = css(c); g.fillRect(0, 0, n, n); g.strokeStyle = css(c, 1.6); g.lineWidth = 2; const s = n / 6; for (let y = -1; y < 8; y++) for (let x = -1; x < 8; x++) { const cx = x * s * 1.5, cy = y * s * 1.732 + (x % 2 ? s * 0.866 : 0); g.beginPath(); for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; g.lineTo(cx + Math.cos(a) * s * 0.9, cy + Math.sin(a) * s * 0.9); } g.closePath(); g.stroke(); g.fillStyle = css(c, 0.85 + r() * 0.3); g.fill(); } },
  crate(g, n, c, r) { g.fillStyle = css(c, 0.85); g.fillRect(0, 0, n, n); for (let i = 0; i < 5; i++) { g.fillStyle = css(c, 0.9 + r() * 0.25); g.fillRect(8, 8 + i * ((n - 16) / 5), n - 16, (n - 16) / 5 - 2); } g.strokeStyle = css(c, 0.5); g.lineWidth = 12; g.strokeRect(6, 6, n - 12, n - 12); g.lineWidth = 9; g.beginPath(); g.moveTo(10, 10); g.lineTo(n - 10, n - 10); g.moveTo(n - 10, 10); g.lineTo(10, n - 10); g.stroke(); g.fillStyle = 'rgba(0,0,0,.45)'; for (const [x, y] of [[14, 14], [n - 14, 14], [14, n - 14], [n - 14, n - 14]]) { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); } },
  hazard(g, n) { g.fillStyle = '#e0b020'; g.fillRect(0, 0, n, n); g.fillStyle = '#1a1a1a'; for (let i = -n; i < n * 2; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 32, 0); g.lineTo(i + 32 - n, n); g.lineTo(i - n, n); g.fill(); } },
  ice(g, n, c, r) { g.fillStyle = css(c); g.fillRect(0, 0, n, n); speckle(g, n, r, 4, c, 0.15, 400); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.5; for (let i = 0; i < 9; i++) { g.beginPath(); let x = r() * n, y = r() * n; g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 70; y += (r() - 0.5) * 70; g.lineTo(x, y); } g.stroke(); } },
  grass(g, n, c, r) { g.fillStyle = css(c); g.fillRect(0, 0, n, n); for (let i = 0; i < 2600; i++) { g.strokeStyle = css(c, 0.7 + r() * 0.7); g.lineWidth = 1; const x = r() * n, y = r() * n; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 4, y - 3 - r() * 5); g.stroke(); } },
};

/** liefert {map, bump} für Textur-Art kind mit Grundfarbe c */
export function getTex(kind, c, repeatSize = 256) {
  const key = kind + ':' + c; if (cache.has(key)) return cache.get(key);
  const n = repeatSize, cv = canvas(n), g = cv.getContext('2d'); const rnd = mulberry32(c ^ (kind.length * 977));
  (DRAW[kind] || DRAW.none)(g, n, c, rnd);
  const map = new THREE.CanvasTexture(cv); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const out = { map, bump: kind === 'none' ? null : map }; cache.set(key, out); return out;
}

// ---------------------------------------------------------------- Waffen-Skin-Texturen
const skinCache = new Map();
const SK = {
  solid(g, n, s) { g.fillStyle = css(s.c1); g.fillRect(0, 0, n, n); const gr = g.createLinearGradient(0, 0, n, n); gr.addColorStop(0, 'rgba(255,255,255,.12)'); gr.addColorStop(1, 'rgba(0,0,0,.2)'); g.fillStyle = gr; g.fillRect(0, 0, n, n); },
  carbon(g, n, s) { g.fillStyle = css(s.c1); g.fillRect(0, 0, n, n); const k = 16, q = n / k; for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) { g.fillStyle = (x + y) % 2 ? css(s.c2) : css(s.c1, 0.8); g.fillRect(x * q, y * q, q, q); g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(x * q, y * q, q, 2); } },
  brushed(g, n, s, r) { g.fillStyle = css(s.c1); g.fillRect(0, 0, n, n); for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(255,255,255,${r() * 0.12})`; g.fillRect(0, r() * n, n, 1); g.fillStyle = `rgba(0,0,0,${r() * 0.12})`; g.fillRect(0, r() * n, n, 1); } },
  camo(g, n, s, r) { g.fillStyle = css(s.c1); g.fillRect(0, 0, n, n); for (const col of [s.c2, s.c3 ?? s.c2]) { g.fillStyle = css(col); for (let i = 0; i < 26; i++) { g.beginPath(); const x = r() * n, y = r() * n; g.ellipse(x, y, 14 + r() * 38, 8 + r() * 24, r() * 3, 0, 7); g.fill(); } } },
  stripes(g, n, s) { g.fillStyle = css(s.c1); g.fillRect(0, 0, n, n); g.fillStyle = css(s.c2); for (let i = -n; i < n * 2; i += 48) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 24, 0); g.lineTo(i + 24 - n, n); g.lineTo(i - n, n); g.fill(); } },
  hex(g, n, s) { g.fillStyle = css(s.c1); g.fillRect(0, 0, n, n); g.strokeStyle = css(s.c2); g.lineWidth = 3; const r = n / 8; for (let y = -1; y < 10; y++) for (let x = -1; x < 10; x++) { const cx = x * r * 1.5, cy = y * r * 1.732 + (x % 2 ? r * 0.866 : 0); g.beginPath(); for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; g.lineTo(cx + Math.cos(a) * r * 0.92, cy + Math.sin(a) * r * 0.92); } g.closePath(); g.stroke(); } },
  circuit(g, n, s, r) { g.fillStyle = css(s.c1); g.fillRect(0, 0, n, n); g.strokeStyle = css(s.c2); g.lineWidth = 3; g.fillStyle = css(s.c2); for (let i = 0; i < 22; i++) { let x = Math.floor(r() * 16) * 16, y = Math.floor(r() * 16) * 16; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) { if (r() > 0.5) x += (r() > 0.5 ? 1 : -1) * 16 * (1 + Math.floor(r() * 3)); else y += (r() > 0.5 ? 1 : -1) * 16 * (1 + Math.floor(r() * 3)); g.lineTo(x, y); } g.stroke(); g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); } },
  noise(g, n, s, r) { g.fillStyle = css(s.c1); g.fillRect(0, 0, n, n); for (let i = 0; i < 90; i++) { g.fillStyle = cssA(s.c2, 0.1 + r() * 0.25); g.beginPath(); g.ellipse(r() * n, r() * n, 6 + r() * 34, 4 + r() * 22, r() * 3, 0, 7); g.fill(); } },
  gradient(g, n, s) { const gr = g.createLinearGradient(0, 0, n, n); gr.addColorStop(0, css(s.c1)); gr.addColorStop(1, css(s.c2)); g.fillStyle = gr; g.fillRect(0, 0, n, n); g.fillStyle = 'rgba(255,255,255,.08)'; for (let i = 0; i < n; i += 18) g.fillRect(0, i, n, 2); },
  ice(g, n, s, r) { const gr = g.createLinearGradient(0, 0, n, n); gr.addColorStop(0, css(s.c1)); gr.addColorStop(1, css(s.c2)); g.fillStyle = gr; g.fillRect(0, 0, n, n); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1.5; for (let i = 0; i < 14; i++) { g.beginPath(); let x = r() * n, y = r() * n; g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 80; y += (r() - 0.5) * 80; g.lineTo(x, y); } g.stroke(); } },
  flames(g, n, s, r) { g.fillStyle = css(s.c1); g.fillRect(0, 0, n, n); for (let i = 0; i < 40; i++) { const x = r() * n, h = 40 + r() * 120, w = 14 + r() * 24; const gr = g.createLinearGradient(0, n, 0, n - h); gr.addColorStop(0, '#ffdd55'); gr.addColorStop(0.4, css(s.c2)); gr.addColorStop(1, 'rgba(255,40,0,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(x - w, n); g.quadraticCurveTo(x - w / 2, n - h * 0.6, x, n - h); g.quadraticCurveTo(x + w / 2, n - h * 0.5, x + w, n); g.fill(); } },
  stars(g, n, s, r) { const gr = g.createRadialGradient(n / 2, n / 2, 10, n / 2, n / 2, n); gr.addColorStop(0, css(s.c2, 0.6)); gr.addColorStop(1, css(s.c1)); g.fillStyle = gr; g.fillRect(0, 0, n, n); for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.7})`; const q = r() > 0.92 ? 2.4 : 1.2; g.fillRect(r() * n, r() * n, q, q); } },
  facets(g, n, s, r) { g.fillStyle = css(s.c1); g.fillRect(0, 0, n, n); for (let i = 0; i < 70; i++) { const x = r() * n, y = r() * n, a = r() * 6.28, d = 20 + r() * 50; g.fillStyle = r() > 0.5 ? cssA(0xffffff, 0.25) : cssA(s.c2, 0.4); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); g.lineTo(x + Math.cos(a + 1.3) * d, y + Math.sin(a + 1.3) * d); g.fill(); } },
};
export function skinTexture(style) {
  if (skinCache.has(style.id)) return skinCache.get(style.id);
  const n = 256, cv = canvas(n), g = cv.getContext('2d'); (SK[style.tex] || SK.solid)(g, n, style, mulberry32(style.c1 ^ 0x9e37));
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  skinCache.set(style.id, t); return t;
}
export function glowSprite(color = 0xffffff) { // weiche Lichtscheibe
  const key = 'glow' + color; if (cache.has(key)) return cache.get(key);
  const n = 64, cv = canvas(n), g = cv.getContext('2d'); const gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, n, n);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; cache.set(key, t); return t;
}
