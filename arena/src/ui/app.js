// Sitzungssteuerung: Match starten (lokal/online), Ergebnisse buchen, Pause, Lobby, Replay
import { store } from '../client/store.js';
import { OFFICIAL_SERVER } from '../meta/profile.js';
import { audio } from '../client/audio.js';
import { LocalNet, WSNet, P2PHost, P2PClient, ReplayNet } from '../client/net.js';
import { MODES } from '../shared/modes.js';
import { cosOf, loadoutOf } from '../meta/shop.js';
import { processMatch, settleQuit, dailyLogin } from '../meta/rewards.js';
import { ensureSeason } from '../meta/pass.js';
import { ensureMissions } from '../meta/missions.js';
import { syncWeapons, addXp } from '../meta/progress.js';
import { checkAchievements } from '../meta/achievements.js';
import { diffForRank } from '../meta/ranks.js';
import { newCode } from '../shared/room.js';
import { ui, esc } from './core.js';

export const DEFAULT_SETUP = { modeId: 'tdm', mapId: 'foundry', size: 3, bots: true, diff: 1, mutator: 'none', scoreLimit: 0, timeLimit: 0, randomTeams: false, aimVariant: 'flick', tod: 'default', isPublic: true };

export const app = {
  game: null, gfx: null, input: null, stage: null, lobby: null, rooms: [], chat: [], ctx: null, tut: null, conn: null, netErr: '', vote: null, result: null, summary: null,
  init({ game, gfx, input, stage }) {
    Object.assign(this, { game, gfx, input, stage });
    game.on('start', (m) => this.onStart(m)).on('end', (r) => this.onEnd(r)).on('pause', (p) => this.onPause(p)).on('welcome', (m) => this.onWelcome(m)).on('lobby', (m) => { this.lobby = { ...this.lobby, ...m }; this.refresh(['lobby', 'online']); })
      .on('lobbyReturn', () => { this.vote = null; this.result = null; if (this.net && this.net.kind !== 'local') this.goLobby(); else ui.go('play'); })
      .on('vote', (m) => { this.vote = { ...m, at: Date.now(), picked: -1 }; this.refresh(['results']); })
      .on('kicked', (why) => { ui.toast(why || 'Aus dem Raum entfernt', 'bad'); this.leave(); })
      .on('error', (why) => { this.netErr = why; ui.toast(why, 'bad'); this.refresh(['online']); })
      .on('rooms', (r) => { this.rooms = r; this.refresh(['online']); })
      .on('chat', (m) => { this.chat.push(m); if (this.chat.length > 60) this.chat.shift(); this.refresh(['lobby']); })
      .on('netstate', (s) => { if (s === 'failed') { ui.toast('Verbindung verloren', 'bad'); this.leave(); } });
  },
  get profile() { return store.profile; },
  get net() { return this.game.net; },
  refresh(screens) { if (ui.root.classList.contains('on') && screens.includes(ui.cur)) ui.render(); },
  /** Admin-Schlüssel nur an den offiziellen Server bzw. localhost senden – nie an fremde Server oder P2P-Hosts */
  adminFor(url) { const k = store.settings.adminKey; if (!k) return {}; const safe = url === OFFICIAL_SERVER.url || /^ws:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(url); return safe ? { adminKey: k } : {}; },
  hello() { const p = store.profile; return { name: p.name, uid: p.uid, loadout: loadoutOf(p), cos: cosOf(p) }; },
  // ---------------------------------------------------------------- Einstieg / Tagesroutine
  boot() {
    const p = store.profile; if (!p) return null; const out = {};
    const sv = store.settings.servers || (store.settings.servers = []); if (!sv.some((x) => x.url === OFFICIAL_SERVER.url)) sv.unshift({ ...OFFICIAL_SERVER });
    ensureSeason(p); ensureMissions(p); syncWeapons(p); checkAchievements(p);
    out.quit = settleQuit(p); out.login = dailyLogin(p); store.save(); store.touch(); return out;
  },
  // ---------------------------------------------------------------- Match starten
  setupOf(over = {}) { const p = store.profile; return { ...DEFAULT_SETUP, ...(p && p.lastSetup || {}), ...over }; },
  startSolo(over = {}) {
    const p = store.profile; const s = this.setupOf(over); const mode = MODES[s.modeId]; if (!mode) return;
    if (mode.ranked) { s.diff = diffForRank(p.rank.rp); s.bots = true; s.mutator = 'none'; }
    if (!mode.training) { p.lastSetup = { ...s }; }
    this.ctx = { modeId: s.modeId, mapId: s.mapId, diff: s.diff, ranked: !!mode.ranked, aimVariant: s.aimVariant, solo: true };
    if (mode.ranked) { p.activeRanked = { t: Date.now(), mode: s.modeId }; store.save(); }
    const net = new LocalNet({ ...s, isPublic: false, ranked: !!mode.ranked }); this.autostart = true; this.game.attach(net, this.hello()); this.chat = []; ui.show(false);
  },
  /** Training und Tutorial */
  startTraining(modeId, extra = {}) { this.tut = null; this.startSolo({ modeId, bots: modeId === 'testarena' ? false : true, ...extra }); },
  startTutorial() { this.startSolo({ modeId: 'range', size: 1 }); this.tutorialPending = true; },
  // ---------------------------------------------------------------- Online
  openServer(url, first) {
    this.leaveSilently(); this.netErr = ''; const net = new WSNet(url); this.game.attach(net, this.hello()); this.game.joinMsg = { ...first, ...this.hello(), ...this.adminFor(url) }; this.conn = { kind: 'ws', url }; this.lobby = null; this.rooms = [];
    net.onOpen((re) => { if (!re) this.refresh(['online']); }); this.ctx = { online: true };
  },
  listRooms(url) { this.openServer(url, { k: 'list' }); },
  quickplay(url, s) { this.ctx = { online: true }; this.openServer(url, { k: 'quick', settings: { modeId: s.modeId, size: s.size, ranked: !!MODES[s.modeId].ranked, mapId: s.mapId } }); },
  createServerRoom(url, s) { this.openServer(url, { k: 'create', settings: { ...s, isPublic: s.isPublic } }); },
  joinServerRoom(url, code) { if (this.game.net && this.game.net.kind === 'ws' && this.game.net.url === url && this.game.net.up) { this.game.send({ k: 'join', code, ...this.hello() }); return; } this.openServer(url, { k: 'join', code }); },
  async hostP2P(s) {
    this.leaveSilently(); this.netErr = ''; const code = newCode(); const net = new P2PHost({ ...s, ranked: false }, code); this.game.attach(net, this.hello()); this.conn = { kind: 'p2p', code }; this.chat = [];
    ui.toast('Raum wird erstellt …'); try { await net.open(); } catch (e) { this.netErr = e.message; this.leaveSilently(); ui.toast(e.message, 'bad'); ui.go('online'); }
  },
  async joinP2P(code) {
    code = String(code || '').trim().toUpperCase(); if (code.length < 4) { ui.toast('Bitte einen gültigen Code eingeben', 'bad'); return; }
    this.leaveSilently(); this.netErr = ''; const net = new P2PClient(code, this.hello()); this.game.attach(net, this.hello()); this.conn = { kind: 'p2p-client', code }; this.chat = []; ui.toast('Verbinde …');
    try { await net.open(); } catch (e) { this.netErr = e.message; this.leaveSilently(); ui.toast(e.message, 'bad'); ui.go('online'); }
  },
  onWelcome(m) {
    this.game.isAdmin = !!m.admin; this.lobby = { code: m.code, host: m.host || !!m.admin, admin: !!m.admin, settings: m.settings, players: m.lobby || [], phase: m.phase };
    if (this.autostart) { this.autostart = false; this.game.send({ k: 'start' }); return; }
    if (m.phase === 'lobby') this.goLobby();
  },
  goLobby() { ui.show(true); ui.go('lobby'); },
  leaveSilently() { this.game.detach(); this.lobby = null; this.conn = null; this.vote = null; },
  leave() {
    const wasMatch = this.game.state === 'play' || this.game.state === 'ended'; if (wasMatch && this.ctx && this.ctx.ranked && store.profile.activeRanked) { const q = settleQuit(store.profile); if (q) ui.toast(`Ranglistenspiel verlassen: ${q.delta} RP`, 'bad'); }
    this.leaveSilently(); this.tut = null; this.stage.fromProfile(store.profile); ui.show(true); ui.go(this.afterLeave || 'home'); this.afterLeave = null; store.save();
  },
  // ---------------------------------------------------------------- Callbacks
  onStart(m) {
    if (this.game.isReplay) { ui.show(false); return; }
    this.result = null; this.summary = null; this.vote = null; ui.show(false); audio.resume();
    const ctx = this.ctx || (this.ctx = {}); ctx.modeId = m.modeId; ctx.mapId = m.mapId; ctx.ranked = !!m.ranked; ctx.diff = m.opt.diff; ctx.aimVariant = m.opt.aimVariant; ctx.size = m.size;
    if (m.ranked && !store.profile.activeRanked) { store.profile.activeRanked = { t: Date.now(), mode: m.modeId }; store.save(); }
    if (this.tutorialPending) { this.tutorialPending = false; this.beginTutorial(); } else if (this.tut) this.tut = null;
    this.game.input.lock(); setTimeout(() => { if (this.game.state === 'play' && !this.input.locked && !this.game.paused) this.game.setPaused(true); }, 700);
  },
  onEnd(r) {
    if (this.game.isReplay) return; const p = store.profile; const ctx = { ...this.ctx, extra: r.extra };
    // Spieler-Ergebnis buchen
    let summary = null; try { summary = processMatch(p, r, ctx); } catch (e) { console.error('processMatch', e); } store.save(); store.touch();
    this.result = r; this.summary = summary; ui.show(true, 'clear'); ui.go('results'); if (summary && summary.ups.length) audio.levelUp();
  },
  onPause(paused) {
    if (this.game.isReplay) { if (paused) { ui.show(true, 'pausebg'); ui.go('replayPause'); } else ui.show(false); return; }
    if (paused) { ui.show(true, 'pausebg'); ui.go('pause'); } else { ui.show(false); }
  },
  // ---------------------------------------------------------------- Replay
  startReplay() {
    const rec = this.game.lastRec; if (!rec) { ui.toast('Keine Aufzeichnung vorhanden', 'bad'); return; }
    this.replayRec = rec; const net = new ReplayNet(rec); this.game.attach(net, this.hello()); ui.show(false);
  },
  // ---------------------------------------------------------------- Tutorial
  beginTutorial() {
    const k = store.settings.keys; const n = (c) => String(c).replace('Key', '').replace('Digit', '').replace('Left', '').replace('Space', 'Leertaste');
    const C = () => this.game.cnt; const steps = [
      { t: `Bewege dich (${n(k.forward)}${n(k.left)}${n(k.back)}${n(k.right)})`, ok: () => C().moved > 6 }, { t: 'Sieh dich mit der Maus um', ok: () => C().turned > 4 },
      { t: `Springe (${n(k.jump)})`, ok: () => C().jumped >= 2 }, { t: `Sprinte (${n(k.sprint)}) und rutsche mit ${n(k.crouch)}`, ok: () => C().slid > 0.2 },
      { t: 'Schieße auf Zielscheiben (Linksklick)', ok: () => C().hits >= 5 }, { t: 'Ziele mit Rechtsklick (ADS)', ok: () => C().ads > 1.2 },
      { t: `Lade nach (${n(k.reload)})`, ok: () => C().reloads >= 1 }, { t: `Wechsle die Waffe (${n(k.slot1)}/${n(k.slot2)}/${n(k.slot3)})`, ok: () => C().swaps >= 2 },
      { t: `Emote-Rad (${n(k.emote)} halten)`, ok: () => C().emotes >= 1 }, { t: `Markierung setzen (${n(k.ping)})`, ok: () => C().pings >= 1 },
    ];
    this.tut = { steps, done: steps.map(() => false), finished: false };
    const el = document.createElement('div'); el.className = 'tut'; el.id = 'tut'; document.body.appendChild(el);
    this.game.hooks.frame = () => {
      const T = this.tut; if (!T) { el.remove(); this.game.hooks.frame = null; return; } let all = true;
      steps.forEach((s, i) => { if (!T.done[i] && s.ok()) { T.done[i] = true; audio.pickup(); } if (!T.done[i]) all = false; });
      el.innerHTML = `<b>Tutorial</b> – Schritt ${T.done.filter(Boolean).length}/${steps.length}<ul>${steps.map((s, i) => `<li class="${T.done[i] ? 'ok' : ''}">${T.done[i] ? '✓' : '○'} ${esc(s.t)}</li>`).join('')}</ul>`;
      if (all && !T.finished) { T.finished = true; const p = store.profile; const first = !p.tutorialDone; p.tutorialDone = true; if (first) { p.credits += 200; addXp(p, 300); } checkAchievements(p); store.save(); this.game.hud.msg('Tutorial abgeschlossen!', 'win', 3); audio.win(); if (first) ui.toast('+200 Credits, +300 XP', 'ok'); setTimeout(() => { el.remove(); }, 4000); }
    };
  },
};
