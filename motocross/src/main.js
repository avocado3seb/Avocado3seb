import './style.css';
import { G } from './state.js';
import { boot } from './game.js';

G.moduleLoaders = [];
// optionale Module (werden nacheinander angebunden)
const mods = import.meta.glob('./mod_*.js');
G.moduleLoaders.push(async () => { for (const k of Object.keys(mods).sort()) { try { const m = await mods[k](); m.install && m.install(G); } catch (e) { console.error('Modul', k, e); } } });
// Sichtbare Fehlermeldungen und ein Lade-Wächter: hängt der Start, kann man im einfachen Modus neu starten
let bootT0 = Date.now();
const showBootError = (msg) => { const l = document.getElementById('loading'); const box = document.createElement('div'); box.className = 'booterr'; box.innerHTML = '<b>Fehler beim Start:</b> ' + String(msg).slice(0, 400).replace(/</g, '&lt;') + '<br><button onclick="location.href=location.pathname+\'?q=low\'">Im einfachen Modus neu starten</button>'; (l || document.body).append(box); };
addEventListener('error', (e) => { if (document.getElementById('loading')) showBootError(e.message || e.error); });
addEventListener('unhandledrejection', (e) => { if (document.getElementById('loading')) showBootError(e.reason?.message || e.reason); });
const watch = setInterval(() => { const l = document.getElementById('loading'); if (!l) { clearInterval(watch); return; } if (document.querySelector('.loginscreen')) { bootT0 = Date.now(); return; } if (Date.now() - bootT0 > 40000 && !l.querySelector('.bootslow') && !document.querySelector('.loginscreen')) { const d = document.createElement('div'); d.className = 'bootslow'; d.innerHTML = 'Das Laden dauert auf diesem Gerät sehr lange.<br><button onclick="location.href=location.pathname+\'?q=low\'">Einfacher Modus (schneller)</button>'; l.append(d); } }, 2000);
boot().catch((e) => { console.error(e); showBootError(e.message || e); });
