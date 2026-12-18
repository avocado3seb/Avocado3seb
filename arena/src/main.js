// AVOCADO ARENA – Einstieg: Aufbau, Menüs, Hauptschleife
import * as THREE from 'three';
import { store } from './client/store.js';
import { Gfx } from './client/gfx.js';
import { Hud } from './client/hud.js';
import { Input, isTouchDevice } from './client/input.js';
import { audio } from './client/audio.js';
import { Game } from './client/game.js';
import { ui, esc, logoHtml, LOGO, frameStyle, fmt } from './ui/core.js';
import { app } from './ui/app.js';
import { Stage } from './ui/stage.js';
import './ui/screens-play.js';
import './ui/admin.js';
import './ui/screens-meta.js';
import { applyHooks } from './ui/screens-settings.js';
import { claimable } from './meta/missions.js';
import { passTier } from './meta/pass.js';
import { multiplierLabel } from './meta/events.js';
import { xpNeed } from './meta/progress.js';
import * as models from './client/models.js';
import * as cosmetics from './data/cosmetics.js';
import * as weapons from './shared/weapons.js';
import { cosOf, loadoutOf } from './meta/shop.js';
import { LocalNet } from './client/net.js';

const canvas = document.getElementById('game');
const gfx = new Gfx(canvas); const hud = new Hud(document.getElementById('hud')); const input = new Input(canvas);
const game = new Game({ canvas, gfx, hud, input, audio });
ui.init(); const stage = new Stage(gfx); app.init({ game, gfx, input, stage });
window.__arena = { game, store, gfx, app, ui, stage, THREE, models, cosmetics, weapons };

// ---------------------------------------------------------------- Einstellungen anwenden
function applySettings() {
  const S = store.settings; const mobile = isTouchDevice(); const q = S.quality === 'auto' ? (mobile ? 'medium' : 'high') : S.quality;
  gfx.setQuality(q, S.renderScale, S.quality === 'auto', { shadows: S.shadows, bloom: S.bloom, particles: S.particles });
  audio.setVolumes({ master: S.vol.master, music: S.music ? S.vol.music : 0, sfx: S.vol.sfx, ui: S.vol.ui }); hud.scale(); stage.fx && stage.fx.resize(gfx.size.h);
  if (!gfx.onResize) gfx.onResize = () => {}; input.refresh();
}
applyHooks.apply = applySettings; applySettings(); gfx.resize();
store.on(() => { if (store.profile) { /* Kopfzeile aktualisieren */ const t = document.querySelector('.topbar .slot'); if (t && ui.root.classList.contains('on') && ui.cur !== 'results') { ui.render(); } } });

// ---------------------------------------------------------------- Navigation und Kopfzeile
ui.nav = [
  { id: 'home', icon: '⌂', label: 'Start' }, { id: 'play', icon: '▶', label: 'Spielen' }, { id: 'online', icon: '◍', label: 'Online' }, { id: 'training', icon: '◎', label: 'Training' },
  { id: 'locker', icon: '✦', label: 'Ausrüstung' }, { id: 'shop', icon: '◈', label: 'Shop' }, { id: 'pass', icon: '★', label: 'Battle Pass', badge: () => { const p = store.profile; if (!p) return 0; const t = passTier(p); return t > p.pass.claimed.length ? t - p.pass.claimed.length : 0; } },
  { id: 'missions', icon: '✔', label: 'Missionen', badge: () => (store.profile ? claimable(store.profile) : 0) }, { id: 'ranks', icon: '♛', label: 'Ränge' }, { id: 'profile', icon: '☺', label: 'Profil' }, { id: 'settings', icon: '⚙', label: 'Einstellungen' },
];
ui.hooks.topbar = () => {
  const p = store.profile; if (!p) return '';
  return `<div class="chip cr" title="Credits">◎ ${fmt(p.credits)}</div>${p.tokens ? `<div class="chip tk" title="Ereignis-Marken">◈ ${p.tokens}</div>` : ''}
<div class="chip me" data-act="nav" data-to="profile"><span class="avatar" style="${frameStyle(p.eq.frame)}">${esc(p.name[0])}</span><div class="lvl"><b style="line-height:1">${esc(p.name)} · Lv ${p.level}</b><div class="bar"><i style="width:${Math.min(100, (p.xp / xpNeed(p.level)) * 100)}%"></i></div></div></div>
<button class="btn s" data-act="muteToggle" title="Musik">${store.settings.music ? '♪' : '✕'}</button><button class="btn s" data-act="fullscreen" title="Vollbild">⛶</button>`;
};
ui.hooks.footer = () => multiplierLabel();
ui.act('muteToggle', () => { store.settings.music = !store.settings.music; applySettings(); store.touch(); ui.render(); });
ui.act('fullscreen', () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => ui.toast('Vollbild nicht möglich', 'bad')); });

// ---------------------------------------------------------------- Willkommen / Profilwahl
ui.register('welcome', {
  bare: true,
  render() {
    const prof = store.profiles();
    return `<div class="center splash"><div class="logo">${LOGO}<span>AVOCADO <b>ARENA</b><small>Arena-Shooter im Browser · gebaut mit Claude Code</small></span></div>
<div class="card col" style="width:100%;text-align:left"><h3>${prof.length ? 'Profil wählen' : 'Willkommen!'}</h3>
${prof.map((q) => `<div class="lobbyp"><span class="avatar" style="${frameStyle(q.eq.frame)}">${esc(q.name[0])}</span><b>${esc(q.name)}</b><span class="dim sm">Level ${q.level}</span><span class="grow"></span><button class="btn s p" data-act="pickProfile" data-id="${q.id}">Spielen</button></div>`).join('')}
<label class="f">Neuer Spielername<input type="text" id="wname" maxlength="16" placeholder="Dein Name" value="${esc(store.settings.lastName || '')}"></label>
<div class="row wrap"><button class="btn p" data-act="createProfile">Profil erstellen</button><button class="btn" data-act="createGuest">Als Gast spielen</button></div>
<div class="muted sm">Dein Fortschritt (Level, Credits, Skins, Rang) wird automatisch im Browser gespeichert – mit Sicherungskopien und Export. Gast-Profile funktionieren genauso und können später zu einem Konto werden.</div>
${store.recovered ? '<div class="alert">Beschädigte Daten wurden aus einer Sicherung wiederhergestellt.</div>' : ''}
</div></div>`;
  },
});
const startWith = (guest) => { const el = document.getElementById('wname'); const n = (el && el.value.trim()) || (guest ? 'Gast' : ''); if (!n) { ui.toast('Bitte einen Namen eingeben', 'bad'); return; } store.settings.lastName = n; store.createProfile(n, guest); afterProfile(); };
ui.act('createProfile', () => startWith(false)); ui.act('createGuest', () => startWith(true));
ui.act('pickProfile', (el) => { store.select(el.dataset.id); afterProfile(); });

function afterProfile() {
  audio.resume(); stage.fromProfile(store.profile); const r = app.boot(); applySettings(); ui.show(true); ui.go('home');
  if (r && r.quit) ui.alert('Ranglistenspiel abgebrochen', `Du hast das letzte Ranglistenspiel nicht beendet: <b>${r.quit.delta} RP</b> Strafe und eine Niederlage.`);
  else if (r && r.login) ui.toast(`Tägliche Belohnung: +${r.login.credits} ◎, +${r.login.xp} XP · Serie ${r.login.streak}`, 'ok');
  audio.music(store.settings.music, 'menu'); handleUrl();
}
function handleUrl() {
  const q = new URLSearchParams(location.search); const code = q.get('join');
  if (code) { history.replaceState({}, '', location.pathname); ui.confirm('Einladung', `Raum <b>${esc(code.toUpperCase())}</b> beitreten?`, 'Beitreten').then((ok) => { if (ok) { const srv = q.get('server'); if (srv) app.joinServerRoom(srv, code.toUpperCase()); else app.joinP2P(code); } }); }
}

// ---------------------------------------------------------------- Hauptschleife
let last = performance.now(), acc = 0;
function loop(t) {
  requestAnimationFrame(loop); let dt = Math.min(0.1, (t - last) / 1000); const lim = store.settings.fpsLimit; if (lim) { acc += dt; if (acc < 1 / lim - 0.002) return; dt = acc; acc = 0; } last = t;
  try {
    if (game.frame(dt)) return;
    if (ui.root.classList.contains('on') || game.state === 'idle') { stage.active = true; stage.update(dt); stage.render(); audio.tick(dt); gfx.perf(dt * 0 + 1 / 60); }
  } catch (e) { console.error('frame', e); }
}
requestAnimationFrame(loop);
addEventListener('pointerdown', () => audio.resume(), { once: true }); addEventListener('keydown', () => audio.resume(), { once: true });
// Touch: Pause/Punktetafel-Tasten
document.querySelector('#touchui [data-a="pauseT"]').addEventListener('pointerdown', () => { if (game.state === 'play') game.setPaused(true); });
const sbBtn = document.querySelector('#touchui [data-a="scoreboardT"]'); sbBtn.addEventListener('pointerdown', () => { input.held.add('scoreboard'); }); sbBtn.addEventListener('pointerup', () => { input.held.delete('scoreboard'); });

// ---------------------------------------------------------------- Start
const qs = new URLSearchParams(location.search);
if (!store.profile) { ui.show(true); ui.go('welcome'); } else if (qs.get('quick')) {
  // Test-/Direktstart: ?quick=<Modus>&map=<Karte>
  stage.fromProfile(store.profile); app.boot(); app.startSolo({ modeId: qs.get('quick'), mapId: qs.get('map') || 'foundry', size: +(qs.get('size') || 3) });
} else { ui.show(true); ui.go('welcome'); }
void LocalNet; void cosOf; void loadoutOf; void logoHtml;
