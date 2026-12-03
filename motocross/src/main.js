import './style.css';
import { G } from './state.js';
import { boot } from './game.js';

G.moduleLoaders = [];
// optionale Module (werden nacheinander angebunden)
const mods = import.meta.glob('./mod_*.js');
G.moduleLoaders.push(async () => { for (const k of Object.keys(mods).sort()) { try { const m = await mods[k](); m.install && m.install(G); } catch (e) { console.error('Modul', k, e); } } });
boot().catch((e) => { console.error(e); document.body.insertAdjacentHTML('beforeend', '<div class="err">Startfehler: ' + String(e.stack || e).slice(0, 600).replace(/</g, '&lt;') + '</div>'); });
