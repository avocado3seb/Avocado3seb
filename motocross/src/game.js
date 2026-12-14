// Spielkern: Start, Hauptschleife, Freie Fahrt, Pause, Einstellungen
import * as THREE from 'three';
import { G } from './state.js';
import { Renderer, QUALITY } from './post.js';
import { Environment } from './sky.js';
import { Terrain } from './terrain.js';
import { Deform } from './deform.js';
import { FX } from './fx.js';
import { Audio } from './audio.js';
import { Input, buildTouch } from './input.js';
import { CamRig, CAM_NAMES } from './camera.js';
import { UI, h, drawMinimap } from './ui.js';
import { Entity } from './entity.js';
import { initWorld } from './worldgen.js';
import { W, REGIONS, NREG, regionAt, regionWeights, sampleHeight, heightWithDeform } from './world.js';
import { loadSave, writeSave, SAVE, activeBike, setSaveKey } from './save.js';
import { ensureLogin, saveKeyFor, logout } from './account.js';
import { SURF } from './surfaces.js';
import { clamp, lerp, fmtMoney, fmtTime, dampAngle, TAU } from './util.js';
import { bikeById, computeSpec } from './bikeData.js';
import { TrackRef } from './track.js';
G.TrackRefCls = TrackRef;

const V3 = THREE.Vector3;
const ASSISTS = { beginner: { traction: 0.85, wheelie: 0.9, brake: 0.85, stability: 1 }, normal: { traction: 0.45, wheelie: 0.6, brake: 0.45, stability: 0.6 }, pro: { traction: 0.1, wheelie: 0.15, brake: 0, stability: 0.15 }, sim: { traction: 0, wheelie: 0, brake: 0, stability: 0 } };
export const assistFor = (n) => ({ ...(ASSISTS[n] || ASSISTS.normal) });

export function setLoading(p, msg) { const l = document.getElementById('loading'); if (!l) return; l.querySelector('i').style.width = Math.round(p * 100) + '%'; if (msg) l.querySelector('.lm').textContent = msg; }
function removeLoading() { const l = document.getElementById('loading'); if (l) { l.style.opacity = 0; l.style.transition = 'opacity .5s'; setTimeout(() => l.remove(), 600); } }

export async function boot() {
  const q = new URLSearchParams(location.search); G.query = q; if (q.get('simfast')) { G.maxDt = 0.25; G.maxSteps = 70; }
  const loading = h('div', { class: 'loading', id: 'loading' }, h('div', { class: 'lt' }, 'ULTRA ', h('b', null, 'MOTOCROSS')), h('div', { class: 'ls' }, 'S I M U L A T O R'), h('div', { class: 'lm' }, 'Welt wird erzeugt …'), h('div', { class: 'lbar' }, h('i')));
  document.body.append(loading); await new Promise((r) => setTimeout(r, 30));
  // Anmeldung (Name + Passwort); Debug/Tests melden automatisch an
  let who; if (q.get('debug') || q.get('user')) who = { name: q.get('user') || 'Tester', first: false }; else { who = await ensureLogin(h); }
  G.user = who.name; setSaveKey(saveKeyFor(G.user)); G.save = loadSave(!!who.first); if (!G.save.accountInit) { G.save.accountInit = true; G.save.name = G.user; } G.save.settings.mp = { ...(G.save.settings.mp || {}), name: G.user }; const st = G.save.settings;
  const mobile = /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent)); const weak = mobile || (navigator.hardwareConcurrency || 4) <= 4 || (navigator.deviceMemory || 8) <= 4; G.mobile = mobile;
  let qn = q.get('q') || st.quality; if (qn === 'auto') qn = weak ? 'low' : (navigator.hardwareConcurrency || 4) >= 8 ? 'high' : 'medium'; if (!QUALITY[qn]) qn = 'medium';
  G.qname = qn; const Q = QUALITY[qn];
  // WebGL prüfen, damit ein fehlendes WebGL nicht als „lädt nicht“ endet
  { const tc = document.createElement('canvas'); if (!(tc.getContext('webgl2') || tc.getContext('webgl'))) throw new Error('WebGL ist in diesem Browser nicht verfügbar oder deaktiviert. Bitte Hardwarebeschleunigung aktivieren oder einen anderen Browser (Chrome, Edge, Firefox, Safari 15+) verwenden.'); }
  const R = G.R = new Renderer(document.getElementById('game'), qn); R.auto = st.quality === 'auto'; G.scene = R.scene; G.camera = R.camera; R.applySize(); R.buildComposer();
  addEventListener('resize', () => R.applySize());
  setLoading(0.05, 'Welt wird erzeugt …'); await new Promise((r) => setTimeout(r, 30));
  const t0 = performance.now(); initWorld(); G.worldMs = performance.now() - t0;
  setLoading(0.15, 'Himmel & Licht …');
  G.env = new Environment(R.renderer, R.scene, R.camera, { ...Q, fogScale: Q.fogScale });
  G.env.setTime(G.save.time || 10.5);
  G.terrain = new Terrain(R.scene, { rings: Q.rings, workers: Q.workers, veg: Q.veg, aniso: Q.aniso, texScale: st.texq === 'high' ? 2 : st.texq === 'normal' ? 1 : qn === 'low' ? 0.5 : qn === 'ultra' ? 2 : 1 });
  await G.terrain.init((p) => setLoading(0.15 + p * 0.5, 'Texturen & Terrain …'));
  G.deform = new Deform(1024); G.deform.attach(G.terrain);
  G.fx = new FX(R.scene, Q, (x, z) => heightWithDeform(x, z)); G.fx.surfRef = SURF;
  G.audio = new Audio(); G.input = new Input(); G.input.sens = st.sens || 1; G.cam = new CamRig(R.camera); G.cam.fovBase = st.fov || 65;
  G.ui = new UI(document.getElementById('ui'), G); buildTouch(G.input, G.ui.root, h); if (st.touch === 'on') G.input.showTouch(true);
  G.acc = { t: 0 };
  // Eingaben (Einzeltasten)
  const I = G.input;
  I.on('Escape', () => G.onEscape()); I.on('KeyC', () => { if (isDriving()) { const m = G.cam.cycle(); G.ui.E.cam.textContent = 'Kamera: ' + CAM_NAMES[m]; G.save.settings.camera = m; } });
  I.on('KeyV', () => { G.cam.lookBack = true; }); addEventListener('keyup', (e) => { if (e.code === 'KeyV') G.cam.lookBack = false; });
  I.on('KeyR', () => { if (isDriving() && G.session?.canReset !== false) G.resetPlayer(); });
  I.on('KeyL', () => { G.forceLights = !G.forceLights; });
  I.on('KeyM', () => { if (isDriving() && G.modules.map) G.modules.map.open(); });
  I.on('Tab', () => { G.showBoard = !G.showBoard; G.ui.E.board.style.display = G.showBoard && G.session?.board ? '' : 'none'; });
  I.on('KeyP', () => { if (isDriving() && G.modules.photo) G.modules.photo.open(); });
  I.on('KeyH', () => { G.audio.tone(420, 0.25, 0.2, 'square'); });
  I.on('KeyG', () => { if (G.player) G.player.bike.c.autoShift = !G.player.bike.c.autoShift; G.ui.toast(G.player?.bike.c.autoShift ? 'Automatik-Schaltung' : 'Manuelle Schaltung (X hoch / Y runter)'); });
  addEventListener('pointerdown', () => { G.audio.init().then(() => { if (G.save.settings.music > 0 && G.mode === 'menu') G.audio.music(true); }); }, { once: false });
  addEventListener('visibilitychange', () => { if (document.hidden) { writeSave(); if (isDriving() && !G.ui.blocking && G.session?.pausable !== false) G.pauseMenu(); } });
  addEventListener('beforeunload', () => { savePos(); writeSave(); });
  // Module laden (optional, je nach Verfügbarkeit)
  setLoading(0.7, 'Systeme laden …');
  for (const f of G.moduleLoaders || []) { try { await f(); } catch (e) { console.error('Modul-Fehler', e); } }
  setLoading(0.9, 'Gelände wird gestreamt …');
  // Spielerrad im Hauptmenü
  G.mode = 'menu'; const start = { x: W.hq?.x ?? 0, z: (W.hq?.z ?? 0) + 60 };
  G.camera.position.set(start.x, sampleHeight(start.x, start.z) + 6, start.z + 14);
  G.menuPos = start; G.t = 0;
  loop(); G.R.camera.position.set(start.x - 8, sampleHeight(start.x, start.z) + 3, start.z - 8);
  // warten bis das Gelände da ist
  const t1 = performance.now(); while (performance.now() - t1 < 9000 && G.terrain.loadedFraction(start.x, start.z) < 0.9) { await new Promise((r) => setTimeout(r, 120)); setLoading(0.9 + 0.1 * G.terrain.loadedFraction(start.x, start.z)); }
  setLoading(1, 'Bereit'); removeLoading();
  if (q.get('race') != null) { setTimeout(() => G.modules.race.start({ circuit: W.circuits[+q.get('race') || 0], laps: +q.get('laps') || 2, cls: +q.get('cls') || 1, field: +q.get('field') || 8, night: q.get('night') === '1', time: q.get('t') ? +q.get('t') : undefined, weather: q.get('w') || undefined, dynWeather: q.get('dyn') === '1' }), 100); } else if (q.get('ride')) G.startRide({ x: parseFloat(q.get('x')) || undefined, z: parseFloat(q.get('z')) || undefined }); else G.showMainMenu();
  if (q.get('debug')) { window.G = G; G.W = W; } window.__G = G;
}
const isDriving = () => (G.mode === 'ride' || G.mode === 'race' || G.mode === 'training') && !G.ui.blocking;
G.isDriving = isDriving;
function savePos() { if (G.player && G.mode === 'ride') { G.save.pos = { x: G.player.bike.p.x, z: G.player.bike.p.z, yaw: G.player.bike.yaw }; G.save.time = G.env.time; } }

// ------------------------------------------------------------------ Spieler/Entitäten
G.makePlayer = (x, z, yaw) => {
  const own = activeBike(G.save); const as = assistFor(G.save.settings.assist);
  if (G.player) { G.removeEntity(G.player); }
  const e = new Entity(G, own, { kind: 'player', name: G.save.name, kit: G.save.kit, assist: as, x, z, yaw, detail: true }); e.acc = { t: 0 };
  e.engine = G.audio.makeEngine('player'); G.player = e; G.ents.push(e); G.cam.init = false; e.bike.c.autoShift = true;
  return e;
};
G.removeEntity = (e) => { const i = G.ents.indexOf(e); if (i >= 0) G.ents.splice(i, 1); e.dispose(); if (G.player === e) G.player = null; };
G.clearEntities = () => { for (const e of [...G.ents]) G.removeEntity(e); G.ents.length = 0; G.player = null; };
G.resetPlayer = () => {
  const p = G.player; if (!p) return; const lg = p.bike.lastGood || { x: p.bike.p.x, z: p.bike.p.z, yaw: p.bike.yaw };
  if (G.session?.resetPos) { const rp = G.session.resetPos(p); if (rp) { p.spawnAt(rp.x, rp.z, rp.yaw); G.cam.init = false; return; } }
  p.spawnAt(lg.x, lg.z, lg.yaw); G.cam.init = false; G.deform.follow(lg.x, lg.z);
};
G.activeOwned = () => activeBike(G.save);
G.toast = (m, k, ms) => G.ui.toast(m, k, ms);

// ------------------------------------------------------------------ Hauptmenü
G.showMainMenu = () => {
  G.mode = 'menu'; if (G.session) G.stopSession(); G.clearEntities();
  const s = G.save; const hq = W.hq; G.menuT = 0; G.menuBike = null;
  G.menuBike = new Entity(G, activeBike(s), { kind: 'show', name: 'Menü', kit: s.kit, x: hq.x + 8, z: hq.z + 30, yaw: 2.4, detail: false }); G.menuBike.noAudio = true; G.menuBike.bike.c.brake = 0.3; G.ents.push(G.menuBike);
  const hasMods = G.modules; const M = () => G.modules; const soon = (n) => () => G.toast(n + ' wird geladen …');
  const tiles = [
    ['🏆', 'Karriere', 'Anfänger → Elite · Meisterschaften', () => (M().career ? M().career.open() : G.startRide())],
    ['🏍', 'Freie Fahrt', 'Offene Welt · 100 Strecken', () => G.startRide()],
    ['⏱', 'Zeitfahren', 'Bestzeiten jagen · Geisterfahrer', () => (M().modes ? M().modes.openTimeTrial() : soon('Zeitfahren')())],
    ['🏁', 'Schnelles Rennen', 'Strecke, Wetter & Feld wählen', () => (M().career ? M().career.open('quick') : soon('Rennen')())],
    ['🌐', 'Mehrspieler', 'Bis 20 Spieler · Lobbys · Teams', () => (M().net ? M().net.open() : soon('Mehrspieler')())],
    ['🥇', 'Turniere', 'K.-o.-Cups um Preisgeld', () => (M().modes ? M().modes.openTournaments() : soon('Turniere')())],
    ['📅', 'Saison', 'Neue Events jede Woche', () => (M().modes ? M().modes.openSeason() : soon('Saison')())],
    ['🎯', 'Herausforderungen', 'Sprünge, Wheelies, Speed …', () => (M().modes ? M().modes.openChallenges() : soon('Herausforderungen')())],
    ['🤸', 'Stunt-Modus', 'Combos, Flips & Highscores', () => (M().modes ? M().modes.openStunt() : soon('Stunt-Modus')())],
    ['🎓', 'Training', 'Rennakademie · 13 Lektionen', () => (M().training ? M().training.open() : G.startRide())],
    ['🏭', 'Garage & Shop', '100 Bikes · Tuning · Werkstatt', () => (M().garage ? M().garage.open() : G.toast('Garage nicht verfügbar'))],
    ['🎨', 'Motorrad-Editor', 'Lack, Aufkleber, Helm, Gear', () => (M().garage ? M().garage.open('work', 'design') : G.toast('Garage nicht verfügbar'))],
    ['🛠', 'Streckeneditor', 'Bauen · Testen · Teilen', () => (M().editor ? M().editor.open() : G.toast('Editor nicht verfügbar'))],
    ['📷', 'Foto-Modus', 'Kameras, Licht, Fokus', () => G.startRide({ photo: true })],
    ['🏅', 'Profil & Trophäen', 'Statistik · Pokale · Freunde', () => (M().modes ? M().modes.openProfile() : soon('Profil')())],
    ['⚙', 'Einstellungen', 'Grafik · Sound · Steuerung · Sim', () => G.openSettings()],
    ['❓', 'Hilfe', 'Steuerung & Tipps', () => G.openHelp()],
  ];
  const play = h('button', { class: 'btn big playbtn', onclick: () => { G.audio.ui('ok'); tiles[0][3](); } }, '▶  SPIELEN');
  const menu = h('div', { class: 'mainmenu' },
    h('div', { class: 'mmtop' }, h('div', { class: 'title' }, 'ULTRA ', h('b', null, 'MOTOCROSS')), h('div', { class: 'title2' }, 'S I M U L A T O R'), h('div', { class: 'sub' }, '3D-Motocross · 100 Strecken · 100 Bikes · Wetter · Online'), play,
      h('div', { class: 'dim', style: { fontSize: '12px', marginTop: '8px' } }, `👤 ${G.user} · ${fmtMoney(s.money)} · Level ${s.level} · ${['Anfänger', 'Amateur', 'Profi', 'Elite'][s.cls] || ''}-Lizenz · `, h('a', { style: { color: 'var(--acc2)', cursor: 'pointer', pointerEvents: 'auto' }, onclick: () => G.ui.confirm('Abmelden?', 'Dein Spielstand bleibt gespeichert.', () => { writeSave(); logout(); location.reload(); }) }, 'Abmelden'))),
    h('div', { class: 'tiles' }, ...tiles.map(([ic, t, d, fn]) => h('button', { class: 'tile', onclick: () => { G.audio.ui('click'); fn(); } }, h('span', { class: 'ti' }, ic), h('span', { class: 'tt' }, t), h('span', { class: 'td' }, d)))));
  G.ui.open(menu, { hideHud: true }); G.ui.layer.classList.remove('on'); G.ui.layer.style.pointerEvents = 'none'; menu.style.pointerEvents = 'none'; for (const b of menu.querySelectorAll('button')) b.style.pointerEvents = 'auto';
  G.ui.root.classList.add('menuMode'); G.input.enabled = false; if (s.settings.music > 0) G.audio.music(true);
  const d = hq; G.cam.setMode('chase'); G.menuOrbit = { x: G.menuBike.bike.p.x, z: G.menuBike.bike.p.z };
};
G.hideMenu = () => { G.ui.close(); G.ui.layer.style.pointerEvents = ''; G.ui.root.classList.remove('menuMode'); G.input.enabled = true; G.audio.music(false); };

G.openHelp = () => {
  const rows = [['W / S', 'Gas / Bremse (vorn+hinten)'], ['A / D  oder ← →', 'Lenken / Schräglage'], ['↑ / ↓', 'Fahrer vor / zurück (Luft: Nick-Kontrolle, Wheelie/Stoppie)'], ['Leertaste', 'Kupplung (kurz ziehen + Gas = Wheelie)'], ['Shift', 'Nur Hinterradbremse (Slide)'], ['Strg / Z', 'Vorspannung (Preload) – vor der Kuppe halten, am Absprung loslassen'], ['Q / E', 'Fahrer seitlich verlagern (Luft: Whip/Scrub)'], ['F + A/D', 'Hände weg / Trick in der Luft'], ['X / Y', 'Hoch- / Runterschalten (G = Automatik an/aus)'], ['C', 'Kamera wechseln (Verfolger, Weit, Helm, Lenker, TV, Heli)'], ['V', 'Zurückschauen'], ['R', 'Zurück auf die Strecke'], ['M', 'Weltkarte'], ['P', 'Foto-Modus'], ['L', 'Licht'], ['Tab', 'Platzierung / Rangliste'], ['Esc', 'Pause']];
  const el = G.ui.panel('Steuerung & Hilfe', h('div', null, h('table', null, ...rows.map((r) => h('tr', null, h('td', { class: 'acc' }, r[0]), h('td', null, r[1])))), h('p', { class: 'dim' }, 'Gamepad: Linker Stick lenken, RT Gas, LT Bremse, Rechter Stick Fahrerposition, A Kupplung, B Hinterbremse, X Preload, Y Kamera, LB/RB schalten. Touch-Steuerung erscheint automatisch auf Mobilgeräten.'), h('p', null, 'Tipps: Vor Sprüngen Gas stabil halten, in der Luft mit ↑/↓ die Landung ausrichten (Hinterrad auf die Landerampe). In Kurven früh bremsen, Berme (Kurvenüberhöhung) nutzen. Ruinierte Spuren verändern das Fahrverhalten – wähle die Linie klug.')), { cls: 'narrow', onBack: () => { G.ui.close(); if (G.mode === 'menu') G.showMainMenu(); else G.pauseMenu(); } });
  G.ui.open(el); G.ui.layer.classList.add('on'); G.ui.layer.style.pointerEvents = 'auto';
};
G.openSettings = (back) => {
  const s = G.save.settings; const row = (label, input) => h('div', { class: 'row', style: { margin: '8px 0' } }, h('div', { style: { width: '170px' } }, label), input);
  const sel = (key, opts, cb) => { const e = h('select', { onchange: () => { s[key] = e.value; cb && cb(e.value); writeSave(); } }, ...opts.map(([v, l]) => h('option', { value: v, selected: s[key] === v }, l))); return e; };
  const rng = (key, min, max, step, cb) => h('input', { type: 'range', min, max, step, value: s[key], oninput: (ev) => { s[key] = parseFloat(ev.target.value); cb && cb(s[key]); }, onchange: writeSave });
  const el = G.ui.panel('Einstellungen', h('div', null,
    row('Texturdetail (nach Neustart)', sel('texq', [['auto', 'Automatisch (nach Qualität)'], ['normal', 'Normal (512 px)'], ['high', 'Hoch (1024 px, schärfere Böden)']], () => G.toast('Gilt nach dem nächsten Start', 'good'))),
    row('Grafikqualität', sel('quality', [['auto', 'Automatisch'], ['low', 'Niedrig'], ['medium', 'Mittel'], ['high', 'Hoch'], ['ultra', 'Ultra']], (v) => { G.applyQuality(v === 'auto' ? 'high' : v); G.R.auto = v === 'auto'; })),
    row('Fahrhilfen', sel('assist', [['beginner', 'Einsteiger (viel Hilfe)'], ['normal', 'Normal'], ['pro', 'Profi'], ['sim', 'Simulation (keine Hilfe)']], (v) => { if (G.player) G.player.bike.assist = assistFor(v); })),
    row('Gesamtlautstärke', rng('master', 0, 1, 0.05, () => G.audio.setVolumes(s))), row('Motor', rng('engine', 0, 1.5, 0.05, () => G.audio.setVolumes(s))), row('Effekte', rng('sfx', 0, 1.5, 0.05, () => G.audio.setVolumes(s))), row('Musik', rng('music', 0, 1, 0.05, () => { G.audio.setVolumes(s); G.audio.music(s.music > 0 && G.mode === 'menu'); })),
    row('Lenk-Empfindlichkeit', rng('sens', 0.5, 2, 0.05, (v) => (G.input.sens = v))), row('Sichtfeld (FOV)', rng('fov', 50, 90, 1, (v) => (G.cam.fovBase = v))),
    row('Einheiten', sel('units', [['kmh', 'km/h'], ['mph', 'mph']])), row('Touch-Steuerung', sel('touch', [['auto', 'Automatisch'], ['on', 'Immer an'], ['off', 'Aus']], (v) => G.input.showTouch(v === 'on'))),
    row('Kameraschütteln', rng('shake', 0, 1.5, 0.1)),
    h('div', { class: 'row', style: { marginTop: '16px' } }, h('button', { class: 'btn small', onclick: () => { navigator.clipboard?.writeText(exportSaveStr()); G.toast('Spielstand-Code kopiert'); } }, 'Spielstand exportieren'), h('button', { class: 'btn small ghost', onclick: () => { const c = prompt('Spielstand-Code einfügen:'); if (c && importSaveStr(c)) { G.toast('Importiert – Seite wird neu geladen'); setTimeout(() => location.reload(), 600); } else if (c) G.toast('Ungültiger Code', 'bad'); } }, 'Importieren'), h('button', { class: 'btn small red', onclick: () => G.ui.confirm('Alles zurücksetzen?', 'Der komplette Spielstand wird gelöscht.', () => { localStorage.removeItem('ultramx_save_v1'); localStorage.removeItem('dirtking_save_v1'); location.reload(); }) }, 'Zurücksetzen'))),
    { cls: 'narrow', onBack: () => { writeSave(); G.ui.close(); if (G.mode === 'menu') G.showMainMenu(); else G.pauseMenu(); } });
  G.ui.open(el); G.ui.layer.classList.add('on'); G.ui.layer.style.pointerEvents = 'auto';
};
import('./save.js').then((m) => { window.__save = m; });
const exportSaveStr = () => { const m = window.__save; return m.exportSave(); }; const importSaveStr = (c) => window.__save.importSave(c);
G.applyQuality = (name) => {
  const Q = QUALITY[name]; G.qname = name; G.R.setQuality(name); G.env.q = { ...Q, fogScale: Q.fogScale }; G.env.setShadowQuality(Q.shadow, Q.shadowDist); G.terrain.q.rings = Q.rings; G.terrain.q.veg = Q.veg; G.fx.q = Q.particles; G.fx.setRes(G.R.renderer.getPixelRatio());
};

// ------------------------------------------------------------------ Sessions
G.startSession = (sess) => { G.stopSession(); G.session = sess; sess.start && sess.start(); };
G.stopSession = () => { if (G.session) { G.session.stop && G.session.stop(); G.session = null; } G.ui.E.race.style.display = 'none'; G.ui.E.board.style.display = 'none'; G.ui.E.obj.style.display = 'none'; G.ui.setPrompt(null); };

class RideSession {
  constructor(opts) { this.opts = opts; this.name = 'ride'; this.regionIdx = -1; this.mapT = 0; this.saveT = 0; this.canReset = true; this.trick = { t: 0, text: '' }; this.poiT = 0; }
  start() {
    const o = this.opts; const s = G.save; const sp = s.pos; const x = o.x ?? sp?.x ?? W.hq.x + 4, z = o.z ?? sp?.z ?? W.hq.z + 40; const yaw = o.yaw ?? sp?.yaw ?? 0;
    G.clearEntities(); G.hideMenu(); G.mode = 'ride'; const p = G.makePlayer(x, z, yaw); G.deform.mode = 'follow'; G.deform.enabled = true; G.deform.follow(x, z);
    G.cam.setMode(s.settings.camera || 'chase'); G.ui.E.net.style.display = 'none'; G.env.dayLen = 1500; G.env.paused = false; if (s.time != null) G.env.setTime(s.time);
    G.ui.setHint('Willkommen! W Gas · S Bremse · A/D lenken · C Kamera · M Karte · Esc Pause');
    G.modules.world?.onRideStart?.(this); if (o.photo) setTimeout(() => G.modules.photo?.open(), 600);
  }
  stop() { savePos(); G.modules.world?.onRideStop?.(this); }
  update(dt) {
    const p = G.player; if (!p) return; const b = p.bike; this.mapT -= dt; this.saveT += dt;
    if (b.crashed && b.crashT > 2.6) { G.resetPlayer(); G.ui.toast('Zurück auf den Weg …'); }
    if (b.alive && !b.crashed && b.inWater && b.hWater > 0.6) { b.crash('water'); }
    // Region
    const rb = regionWeights(b.p.x, b.p.z); if (rb !== this.regionIdx) { this.regionIdx = rb; const r = REGIONS[rb]; G.ui.E.region.textContent = r.name; G.ui.toast('📍 ' + r.name, 'gold', 2600); if (!G.save.found.regions.includes(r.id)) { G.save.found.regions.push(r.id); G.ui.toast(`Neue Region entdeckt (${G.save.found.regions.length}/10)`, 'good'); G.save.xp += 120; } }
    let rf = 0; { const rw = regionWeights(b.p.x, b.p.z, this._rw || (this._rw = new Float32Array(NREG))); for (let i = 0; i < NREG; i++) rf += this._rw[i] * REGIONS[i].fog; } G.env.regionFog = lerp(G.env.regionFog, rf, 0.02);
    this.updateTricks(dt, b);
    if (this.saveT > 30) { this.saveT = 0; savePos(); writeSave(); }
    G.modules.world?.update?.(dt, this);
    // Karte
    this.drawMap(b);
  }
  onEvents(ev) { this._pev = ev.slice(); }
  updateTricks(dt, b) {
    const t = this.trick; const E = G.ui.E; t.t -= dt; if (t.t < 0) E.trick.textContent = '';
    const evs = this._pev || []; this._pev = [];
    for (const e of evs) {
      if (e.t === 'land' && e.time > 0.6) {
        const pts = Math.round(e.time * 100 + e.dist * 12 + Math.abs(e.spin.x) * 40 + Math.abs(e.spin.z) * 60); const good = e.v < 12 && !b.crashed; const spinFlip = Math.abs(e.spin.x) > 5.5;
        if (good) { E.trick.textContent = `${spinFlip ? (e.spin.x > 0 ? 'BACKFLIP ' : 'FRONTFLIP ') : ''}${e.dist.toFixed(0)} m · ${e.time.toFixed(1)} s · +${pts}`; t.t = 2.8; G.save.xp += Math.round(pts / 10); G.save.stats.jumps++; G.save.stats.airTime += e.time; G.save.stats.bestJump = Math.max(G.save.stats.bestJump, e.dist); G.audio.cheer(0.15); }
      }
    }
  }
  drawMap(b) {
    if (this.mapT > 0) return; this.mapT = 0.1; const pois = []; const fnd = G.save.found;
    for (const p of W.pois) { if (p.type === 'event' && !G.save.found.events.includes(p.id)) { } const col = { city: '#ff8fd0', hq: '#ff6a00', camp: '#ffd400', track: '#4af', train: '#3ddc84', editor: '#c6f', event: '#fff', view: '#8cf' }[p.type] || '#fff'; pois.push({ x: p.x, z: p.z, col, r: p.type === 'hq' ? 6 : 4 }); }
    for (const hd of W.hidden) if (fnd.hidden.includes(hd.id)) pois.push({ x: hd.x, z: hd.z, col: '#f0f', r: 3 });
    drawMinimap(G.ui.mapCtx, null, b.p.x, b.p.z, -b.yaw + Math.PI, pois, null, { range: 300, others: G.session?.mapOthers?.() });
  }
}
G.startRide = (opts = {}) => { G.startSession(new RideSession(opts)); };
G.RideSession = RideSession;

// ------------------------------------------------------------------ Pause
G.onEscape = () => {
  if (G.ui.blocking) { if (G.ui.current?.dataset?.pause) { G.resume(); } else if (G.mode === 'menu') { } return; }
  if (G.mode === 'ride' || G.mode === 'race' || G.mode === 'training') G.pauseMenu();
};
G.pauseMenu = () => {
  if (G.paused) return; G.paused = true; G.timeScale = 0; G.audio.ctx?.suspend();
  const btn = (l, fn, c = '') => h('button', { class: 'btn ' + c, style: { width: '100%' }, onclick: () => { G.audio.ui('click'); fn(); } }, l);
  const items = [btn('▶ Weiter', () => G.resume()), G.session?.pauseExtra?.() || null, btn('📍 Weltkarte', () => { G.resume(); G.modules.map?.open(); }, 'ghost'), btn('📷 Foto-Modus', () => { G.resume(); G.modules.photo?.open(); }, 'ghost'), btn('⚙ Einstellungen', () => G.openSettings(), 'ghost'), btn('❓ Hilfe', () => G.openHelp(), 'ghost'), G.session?.name === 'ride' && G.modules.world ? btn('🔧 Zur Werkstatt teleportieren', () => { G.resume(); G.teleport(W.hq.x + 2, W.hq.z + 40); }, 'ghost') : null, btn('🏠 Hauptmenü', () => { G.resume(); G.stopSession(); G.showMainMenu(); }, 'red')].filter(Boolean);
  const el = G.ui.panel('Pause', h('div', { class: 'grid', style: { gap: '8px' } }, ...items), { cls: 'narrow', back: false }); el.dataset.pause = 1; G.ui.open(el, { hideHud: false });
};
G.resume = () => { G.paused = false; G.timeScale = 1; G.ui.close(); G.audio.ctx?.resume(); };
G.teleport = (x, z, yaw = 0) => { if (!G.player) return; G.player.spawnAt(x, z, yaw); G.deform.follow(x, z); G.cam.init = false; G.terrain.update(x, z); };

// ------------------------------------------------------------------ Hauptschleife
let last = performance.now(), fpsT = 0, fpsN = 0;
function loop() {
  requestAnimationFrame(loop);
  const now = performance.now(); const rdt = Math.min(G.maxDt || 0.05, (now - last) / 1000); last = now; const dt = rdt * (G.timeScale ?? 1); G.t += dt; G.frame++;
  fpsT += rdt; fpsN++; if (fpsT > 0.5) { G.fps = fpsN / fpsT; if (G.ui) G.ui.E.fps.textContent = G.query?.get('fps') ? Math.round(G.fps) + ' fps · ' + G.terrain.stats.chunks + ' ch · x' + G.R.scale.toFixed(1) : ''; fpsT = 0; fpsN = 0; G.R.adapt(G.fps); }
  try { frame(dt, rdt); } catch (e) { console.error(e); window.__err = (window.__err || 0) + 1; if (window.__err < 4) document.body.append(h('div', { class: 'err' }, String(e.stack || e).slice(0, 500))); }
}
const campos = new V3();
function frame(dt, rdt) {
  const mode = G.mode; const p = G.player; const cam = G.camera;
  // Menü: Orbit um das Menürad
  if (mode === 'menu') {
    G.menuT = (G.menuT || 0) + rdt; const mb = G.menuBike; if (mb) { const a = G.menuT * 0.12 + 0.8; const o = mb.bike.p; cam.position.set(o.x + Math.cos(a) * 5.2, o.y + 1.4, o.z + Math.sin(a) * 5.2); cam.lookAt(o.x, o.y + 0.1, o.z); if (cam.fov !== 48) { cam.fov = 48; cam.updateProjectionMatrix(); } mb.stepPhysics(rdt, G.acc); mb.update(rdt, cam.position); }
    G.terrain.update(G.menuBike?.bike.p.x ?? 0, G.menuBike?.bike.p.z ?? 0); G.env.update(rdt, cam.position, false, G.menuBike?.bike.p); G.fx.update(rdt); renderNow(rdt); return;
  }
  if (G.customLoop && G.customLoop(dt, rdt)) return; // Garage/Editor/Foto etc. übernehmen
  const sess = G.session;
  if (p && G.input.enabled && !G.ui.blocking) { G.input.apply(p.bike.c, rdt, { speed: p.bike.speed }); }
  else if (p) { p.bike.c.thr = 0; }
  sess?.preUpdate && sess.preUpdate(dt);
  if (dt > 0) {
    for (const e of G.ents) { if (e.kind === 'remote') continue; e.acc ??= { t: 0 }; e.stepPhysics(dt, e.acc, G.maxSteps || 8); }
    if (p) handleEvents(p);
    for (const e of G.ents) { if (e !== p && e.bike.events.length) { for (const ev of e.bike.events) { if (ev.t === 'crash') G.modules.race?.onCrash?.(e); } if (sess?.onOtherEvents) sess.onOtherEvents(e); e.bike.events.length = 0; } }
    sess && sess.update(dt);
    G.modules.spectators?.update?.(dt); G.modules.props?.update?.(dt);
  }
  for (const f of G.hooks.frame) f(rdt);
  G.cam.shakeK = G.save.settings.shake ?? 1;
  const camTarget = p || G.ents[0];
  for (const e of G.ents) e.update(dt, G.camera.position);
  if (sess?.camera && sess.camera(rdt)) { } else if (camTarget && !G.photoMode) { G.cam.update(rdt, camTarget.bike, { rider: camTarget.rider, pos: camTarget.bike.p }); }
  campos.copy(G.camera.position);
  const fp = camTarget ? camTarget.bike.p : campos;
  if (G.deform.mode === 'follow') G.deform.follow(fp.x, fp.z); G.deform.update(dt);
  G.terrain.update(fp.x, fp.z); G.terrain.uniforms.uTime.value += dt; G.terrain.uniforms.uWet.value = G.env.wet; W.wet = G.env.wet; G.terrain.uniforms.uSnow.value = G.env.snow; W.snow = G.env.snow; if (G.R.grade) G.R.grade.uniforms.uFlash.value = G.env.flash * 0.35;
  G.env.update(dt, G.camera.position, false, fp); G.R.sun = { dir: G.env.sunDir, vis: G.env.indoor ? 0 : Math.max(0, G.env.sunDir.y) * (1 - Math.min(1, G.env.weather.cloud * 0.9 + G.env.weather.rain * 0.5)) * (1 - G.env.nightFactor) };
  G.fx.setFog(G.env.fogColor, G.env.scene.fog.density, 0.35 + 0.65 * (1 - G.env.nightFactor)); G.fx.update(dt);
  { const vu = G.terrain; }
  // Audio
  const au = G.audio; if (au.ok && p) {
    if (!p.engine && au.worklet) p.engine = au.makeEngine('player');
    for (const e of G.ents) { if (!e.engine && e.kind !== 'player' && !e.noAudio && e.dist < 60 && au.engines.length < 7) e.engine = au.makeEngine('e' + e.id, true); }
    for (const e of G.ents) { if (!e.engine) continue; if (e.kind === 'player') au.engine(e.engine, e.bike, 0, 1); else { if (e.dist > 90 || e.noAudio) { au.removeEngine(e.engine); e.engine = null; } else { au.setEnginePos(e.engine, e.bike.p); au.engine(e.engine, e.bike, e.dist, 1.3); } } }
    camTarget && au.setListener(G.camera.position, new V3(0, 0, -1).applyQuaternion(G.camera.quaternion)); au.ambience(p.bike, dt, { helmet: G.cam.mode === 'helmet', rain: G.env.weather.rain, crowd: G.session?.crowd ?? 0 });
  }
  // HUD
  if (p && G.ui && mode !== 'menu') {
    G.ui.updateHud(p.bike, { mph: G.save.settings.units === 'mph' });
    const E = G.ui.E; if (G.frame % 10 === 0) { E.clock.textContent = `${String(Math.floor(G.env.time)).padStart(2, '0')}:${String(Math.floor((G.env.time % 1) * 60)).padStart(2, '0')} · ${G.env.indoor ? 'Halle' : weatherName(G.env.weather.target)}`; E.money.textContent = fmtMoney(G.save.money); E.assistTxt.textContent = p.bike.c.autoShift ? '' : 'MANUELL'; if (G.session?.name === 'ride') { const w = p.own.wear; const worst = Math.max(w.tire, w.brake, w.engine, w.susp, w.chain, w.filter); E.wear.textContent = worst > 0.6 ? '🔧 Wartung empfohlen (' + Math.round(worst * 100) + ' %)' : ''; } }
  }
  G.input.endFrame();
  renderNow(rdt, p);
}
const weatherName = (w) => ({ clear: 'Sonnig', cloudy: 'Bewölkt', rain: 'Regen', heavy: 'Starkregen', fog: 'Nebel', storm: 'Gewitter', snow: 'Schnee', dust: 'Sandsturm' }[w] || w);
function handleEvents(p) {
  const b = p.bike; const au = G.audio, cam = G.cam, k = G.save.settings.shake ?? 1;
  for (const e of b.events) {
    if (e.t === 'land') { au.land(e.v); cam.addShake(clamp(e.v / 18, 0, 0.8) * k); G.fx.landing(b, e.v); }
    else if (e.t === 'bottom') { au.bottom(); cam.addShake(0.15 * k); }
    else if (e.t === 'crash') { au.crash(); cam.addShake(0.9 * k); G.save.stats.crashes++; if (G.session?.onCrash) G.session.onCrash(p, e); if (e.why === 'water') au.splash(); G.fx.sparks(b.p, 14, b.v); }
    else if (e.t === 'thud') { cam.addShake(clamp(e.v / 25, 0, 0.4) * k); }
    else if (e.t === 'hit') { cam.addShake(0.6 * k); }
  }
  G.session?.onEvents && G.session.onEvents(b.events, p);
  b.events.length = 0;
}
function renderNow(rdt, p) {
  const sp = p ? clamp((p.bike.speed - 14) / 28, 0, 1) : 0; G.R.render(rdt, sp * (G.cam.mode === 'helmet' ? 0.6 : 1), G.env.nightFactor);
}
