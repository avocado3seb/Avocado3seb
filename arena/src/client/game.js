// Spielclient: verbindet Netzwerk-Nachrichten mit Rendering, Eingabe, HUD und Audio
import * as THREE from 'three';
import { WEAPONS, spreadDeg, pelletDir, GUNGAME_ORDER } from '../shared/weapons.js';
import { getMap } from '../shared/maps.js';
import { getRuntime, FL } from '../shared/sim.js';
import { MODES, MUTATORS } from '../shared/modes.js';
import { MOVE, newBody, stepBody, eyeOf } from '../shared/movement.js';
import { clamp, lerp, angDiff, dirFromAngles, fmtTime } from '../shared/util.js';
import { store } from './store.js';
import { WorldView } from './world.js';
import { FX } from './fx.js';
import { buildCharacter, buildWeapon, nameSprite, animateChar, gripOf, ViewModel } from './models.js';
import { CHAR_BY_ID, EMOTES, emoteIndex } from '../data/cosmetics.js';
import { TEAM_COL } from './hud.js';

const TEAM_HEX = [0xd97757, 0x58a6e8];
const FIXED = 1 / 90;

export class Game {
  constructor({ canvas, gfx, hud, input, audio }) {
    this.canvas = canvas; this.gfx = gfx; this.hud = hud; this.input = input; this.audio = audio; this.cb = {}; this.net = null; this.state = 'idle';
    this.cam = new THREE.PerspectiveCamera(100, 1, 0.05, 420); this.cam.rotation.order = 'YXZ'; this.vm = new ViewModel(gfx);
    gfx.onResize = (w, h) => { this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.fx && this.fx.resize(h); };
    input.onLockChange = (locked) => { if (this.state === 'play' && !locked && !this.noPause) { this.setPaused(true); } };
    this.rec = null; this.lastRec = null; this.paused = false; this.hello = null;
  }
  on(name, fn) { this.cb[name] = fn; return this; }
  emit(name, ...a) { this.cb[name] && this.cb[name](...a); }

  // ------------------------------------------------------------ Netzwerk
  attach(net, hello) {
    this.detach(); this.net = net; this.hello = hello; this.isReplay = net.kind === 'replay'; net.on((m) => this.onMsg(m)); if (net.join) net.join(hello);
    if (net.onOpen) net.onOpen((re) => { if (!re && this.joinMsg) net.send(this.joinMsg); });
  }
  detach() { if (this.net) { try { this.net.send({ k: 'leave' }); } catch { /* */ } this.net.close(); this.net = null; } this.endMatch(); this.state = 'idle'; this.joinMsg = null; }
  send(m) { this.net && this.net.send(m); }
  onMsg(m) {
    switch (m.k) {
      case 'welcome': this.cid = m.you; this.isHost = m.host; this.session = { code: m.code, uid: this.hello && this.hello.uid }; if (this.net && this.net.session !== undefined) this.net.session = this.session; this.emit('welcome', m); break;
      case 'lobby': this.emit('lobby', m); break;
      case 'start': this.begin(m); break;
      case 'tick': if (this.state === 'play' || this.state === 'ended') this.onTick(m); break;
      case 'roster': this.onRoster(m.r); break;
      case 'chat': this.onChat(m); break;
      case 'vote': this.emit('vote', m); break;
      case 'kicked': this.emit('kicked', m.why); this.endMatch(); break;
      case 'full': this.emit('error', 'Raum ist voll'); break;
      case 'error': this.emit('error', m.why); break;
      case 'lobbyReturn': this.endMatch(); this.state = 'idle'; this.emit('lobbyReturn'); break;
      case 'rooms': this.emit('rooms', m.rooms); break;
      case 'netstate': this.emit('netstate', m.s); if (m.s === 'reconnecting') this.hud.sysLine('Verbindung unterbrochen – verbinde neu …'); break;
      default: break;
    }
  }

  // ------------------------------------------------------------ Matchstart
  begin(m) {
    this.endMatch(); const S = store.settings;
    this.m = m; this.mode = MODES[m.modeId]; this.map = getMap(m.mapId); this.world = getRuntime(m.mapId).world; this.mut = MUTATORS[m.mut] || MUTATORS.none; this.you = m.you;
    this.roster = new Map(m.roster.map((r) => [r.id, r])); this.me = this.roster.get(this.you);
    this.wv = new WorldView(this.map, this.gfx, { tod: S.tod, weather: S.weather }); this.fx = new FX(this.wv.scene, this.gfx.qd); this.fx.resize(this.gfx.size.h);
    this.wv.scene.add(this.cam); this.ents = new Map(); this.snap = null; this.srvOff = null; this.liveAt = 0; this.markers = []; this.pings = []; this.spec = 0; this.dead = true; this.lastHp = 100; this.hp = 100; this.maxHp = this.me ? this.me.maxHp : 100;
    this.body = newBody(0, 0, 0, 0); this.body.pitch = 0; this.ws = []; this.cur = 0; this.lt = 0; this.nextFire = 0; this.reloadEnd = 0; this.burstN = 0; this.bloom = 0; this.adsK = 0; this.recAcc = 0; this.fireHeld = false; this.fireK = 0; this.lastShotAt = -9; this.stT = 0; this.stepD = 0; this.hurt = 0; this.streak = 0; this.shake = 0; this.eyeY = 1.62; this.quickMelee = null; this.prevSlot = 0;
    this.stats = { perWeapon: {}, flags: 0, roundsWon: 0, melee: 0 }; this.cnt = { moved: 0, turned: 0, jumped: 0, slid: 0, shots: 0, hits: 0, ads: 0, reloads: 0, swaps: 0, emotes: 0, pings: 0, kills: 0 }; this.hooks = this.hooks || {}; this.score = [0, 0]; this.phase = 'freeze'; this.timeLeft = 0; this.round = 0; this.roundWins = [0, 0]; this.entries = new Map(); this.over = false; this.pt = 0; this.extra = {}; this.noPause = false; this.sprintHeld = false;
    this.vm.setCharacter(CHAR_BY_ID[(this.me && this.me.cos && this.me.cos.char)] || CHAR_BY_ID.rookie);
    for (const r of m.roster) if (r.id !== this.you) this.makeEnt(r);
    this.hud.reset({ teams: this.mode.teams, score: [0, 0], title: this.mode.name }); this.hud.show(true);
    this.gfx.onResize && this.gfx.onResize(this.gfx.size.w, this.gfx.size.h);
    this.rec = { m, ticks: [], names: m.roster.map((r) => ({ ...r })) }; this.state = 'play'; this.input.enable(true); this.input.refresh(); this.input.showTouch(true);
    const t = store.settings.touch; this.input.setTouch(t === 'on' || (t === 'auto' && matchMedia('(pointer:coarse)').matches));
    this.audio.music(S.music, 'battle'); this.paused = false;
    this.emit('start', m); this.hud.sub(this.mode.id === 'ranked' ? 'Ranglisten-Spiel' : '');
    this.hud.sysLine(`${this.mode.name} auf ${this.map.name}`);
  }
  endMatch() {
    if (this.state === 'play' || this.state === 'ended') { if (this.rec && this.rec.ticks.length > 30) this.lastRec = this.rec; }
    this.rec = null; this.state = this.state === 'idle' ? 'idle' : 'idle';
    if (this.ents) for (const e of this.ents.values()) this.wv && this.wv.scene.remove(e.rig.root);
    this.ents = null; this.wv = null; this.fx = null; this.input.enable(false); this.input.unlock(); this.input.showTouch(false); this.hud && this.hud.show(false); this.hud && this.hud.closeWheel(false);
  }
  setPaused(p) {
    if (this.paused === p) return; this.paused = p; if (this.net && this.net.kind === 'local') this.net.paused = p; if (p) this.input.unlock(); this.emit('pause', p);
    if (!p && this.state === 'play') this.input.lock();
  }
  resume() { this.setPaused(false); this.input.lock(); }

  // ------------------------------------------------------------ Entitäten
  makeEnt(r) {
    const def = r.dummy ? CHAR_BY_ID['bot' + (1 + (r.id % 6))] || CHAR_BY_ID.rookie : CHAR_BY_ID[(r.cos && r.cos.char)] || CHAR_BY_ID['bot' + (1 + (r.id % 6))] || CHAR_BY_ID.rookie;
    const ally = this.mode.teams && this.me && r.team === this.me.team; const teamColor = this.mode.teams ? TEAM_HEX[r.team] : undefined;
    const rig = buildCharacter(def, { teamColor, bigHead: (this.mut.head || 1) > 1 }); rig.root.visible = false; this.wv.scene.add(rig.root);
    if (ally && !r.dummy) { const tag = nameSprite(r.name, TEAM_COL[r.team]); tag.position.y = 2.25; rig.root.add(tag); rig.tag = tag; }
    const e = { id: r.id, r, rig, buf: [], x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fl: 0, cur: 0, w: null, wMesh: null, speed: 0, px: 0, pz: 0, alive: false, emote: 0, emoteT: 0, swing: 0, t: Math.random() * 10, lastShot: -9, hp: 100, deadT: 0, step: 0 };
    this.ents.set(r.id, e); return e;
  }
  weaponIdsOf(r) {
    const L = r.loadout || {}, m = this.mode;
    switch (m.loadout) { case 'sniper': return [WEAPONS[L.primary] && ['sniper', 'dmr'].includes(WEAPONS[L.primary].cls) ? L.primary : 'kestrel', 'knife']; case 'pistol': return [WEAPONS[L.secondary] ? L.secondary : 'pocket9', 'knife']; case 'melee': return ['knife']; case 'gungame': return [GUNGAME_ORDER[0]]; case 'random': return [null, null, 'knife']; default: return [L.primary || 'vx7', L.secondary || 'pocket9', L.melee || 'knife']; }
  }
  setEntWeapon(e, wid) {
    if (!wid || e.w === wid) return; e.w = wid; if (e.wMesh) { e.rig.hand.remove(e.wMesh); } const g = buildWeapon(wid, (e.r.cos && e.r.cos.skins && e.r.cos.skins[wid]) || 'standard'); g.scale.setScalar(0.9); g.rotation.y = Math.PI; e.rig.hand.add(g); e.wMesh = g;
  }
  onRoster(list) {
    if (!this.roster) return; const ids = new Set(list.map((r) => r.id));
    for (const r of list) { this.roster.set(r.id, r); if (r.id === this.you) this.me = r; else if (!this.ents.has(r.id)) this.makeEnt(r); }
    for (const id of [...this.roster.keys()]) if (!ids.has(id)) { this.roster.delete(id); const e = this.ents.get(id); if (e) { this.wv.scene.remove(e.rig.root); this.ents.delete(id); } }
  }
  nameOf(id) { const r = this.roster && this.roster.get(id); return r ? r.name : '?'; }
  teamOf(id) { const r = this.roster && this.roster.get(id); return r ? r.team : 0; }

  // ------------------------------------------------------------ Tick-Verarbeitung
  onTick(m) {
    const s = m.s, now = performance.now() / 1000; const off = s.t / 1000 - now; this.srvOff = this.srvOff === null || Math.abs(off - this.srvOff) > 0.5 ? off : this.srvOff + (off - this.srvOff) * 0.08;
    // Maximum gegen kurzzeitige Verzögerung: Offset darf nicht nach unten driften
    if (off > this.srvOff) this.srvOff += (off - this.srvOff) * 0.3;
    this.snap = s; this.phase = s.ph; this.pt = s.pt; this.score = s.ts; this.roundWins = s.rw; this.round = s.rd; this.extra = { fl: s.fl, hl: s.hl, wv: s.wv };
    const seen = new Set(); const sec = s.t / 1000;
    for (const p of s.p) {
      const [id, x, y, z, yaw, pitch, hp, fl, cur, emote, k, d, a, pts, ms, out] = p; seen.add(id); this.entries.set(id, { id, k, d, a, pts, ms, hp, fl, out }); 
      if (id === this.you) { this.hp = hp; this.serverAlive = !!(fl & FL.ALIVE); this.prot = !!(fl & FL.PROT); continue; }
      let e = this.ents.get(id); if (!e) { const r = this.roster.get(id); if (!r) continue; e = this.makeEnt(r); }
      e.buf.push([sec, x, y, z, yaw, pitch, fl]); if (e.buf.length > 16) e.buf.shift(); e.cur = cur; e.emote = emote; e.hp = hp; e.alive = !!(fl & FL.ALIVE);
    }
    for (const id of this.entries.keys()) if (!seen.has(id)) this.entries.delete(id);
    if (this.rec) { this.rec.ticks.push(m); if (this.rec.ticks.length > 5200) this.rec.ticks.shift(); }
    for (const ev of m.e) this.onEvent(ev);
  }
  srvNow() { return performance.now() / 1000 + (this.srvOff || 0); }
  onEvent(ev) {
    const S = store.settings, a = this.audio, you = this.you;
    switch (ev.t) {
      case 'spawn': {
        if (ev.id === you) { const b = this.body; b.x = ev.x; b.y = ev.y; b.z = ev.z; b.yaw = ev.yaw || 0; b.pitch = 0; b.vx = b.vy = b.vz = 0; b.crouch = false; b.slide = 0; b.onGround = true; this.dead = false; this.hp = ev.hp; this.maxHp = Math.max(this.maxHp, ev.hp); this.spec = 0; this.hud.killcam(false); this.streak = 0; this.recAcc = 0; this.eyeY = 1.62; this.bloom = 0; this.reloadEnd = 0; }
        const e = this.ents.get(ev.id); if (e) { e.buf.length = 0; e.alive = true; e.rig.pose.lay = 0; e.deadT = 0; }
        break;
      }
      case 'tp': if (ev.to === you) { const b = this.body; b.x = ev.x; b.y = ev.y; b.z = ev.z; b.vx = b.vz = 0; b.vy = 0; } break;
      case 'weapons': if (ev.to === you) this.setMyWeapons(ev.w, ev.cur); break;
      case 'ammo': if (ev.to === you && this.ws[ev.i]) this.ws[ev.i].mag = ev.mag; break;
      case 'sw': if (ev.id !== you) { const e = this.ents.get(ev.id); if (e) { const ids = this.weaponIdsOf(e.r); const w = ids[ev.i]; if (w) this.setEntWeapon(e, w); } if (this.state === 'play') a.swap(); } break;
      case 'reload': if (ev.id !== you) { const e = this.ents.get(ev.id); if (e) a.reload(WEAPONS[ev.w], this.spatial(e)); } break;
      case 'emote': { const e = this.ents.get(ev.id); if (e) { e.emote = ev.e; e.emoteT = 0; } break; }
      case 'shot': this.onShot(ev); break;
      case 'swing': { const e = this.ents.get(ev.id); if (e) { e.swing = 1; a.shot(WEAPONS[ev.w], this.spatial(e)); } break; }
      case 'hit': this.onHit(ev); break;
      case 'kill': this.onKill(ev); break;
      case 'phase': if (ev.ph === 'live') { this.liveAt = this.snap ? this.snap.t / 1000 : 0; this.hud.msg('LOS!', 'go', 1.2); a.count(true); } break;
      case 'round': this.hud.msg(`Runde ${ev.n}`, 'big', 2.2); a.count(false); break;
      case 'roundEnd': { const mine = this.me && ev.w === this.me.team; if (mine && this.mode.type === 'elim') this.stats.roundsWon++; this.hud.msg(ev.w < 0 ? 'Unentschieden' : mine ? 'Runde gewonnen' : 'Runde verloren', mine ? 'win' : 'lose', 3); break; }
      case 'wave': this.hud.msg(`Welle ${ev.n}`, 'big', 2.4); a.warn(); break;
      case 'waveClear': this.hud.msg('Welle geschafft!', 'win', 2.4); a.win(); break;
      case 'level': if (ev.id === you) { this.hud.msg(`Stufe ${ev.lvl + 1}: ${WEAPONS[GUNGAME_ORDER[ev.lvl]].name}`, 'go', 1.8); a.pickup(); } break;
      case 'flag': this.onFlag(ev); break;
      case 'cp': if (ev.id === you) { this.hud.msg(`Checkpoint ${ev.n}/${ev.of}`, 'go', 1.5); a.pickup(); } break;
      case 'finish': if (ev.id === you) { this.hud.msg(`Ziel! ${ev.time.toFixed(2)} s`, 'win', 4); a.win(); } break;
      case 'end': this.onEnd(ev.r); break;
      default: break;
    }
    void S;
  }
  onFlag(ev) {
    const mine = (t) => this.me && this.me.team === t; const a = this.audio;
    if (ev.s === 'taken') { this.hud.msg(mine(ev.f === 0 ? 1 : 0) ? 'Deine Flagge wurde genommen!' : 'Flagge genommen!', mine(ev.f) ? 'lose' : 'go', 2); a.warn(); }
    else if (ev.s === 'captured') { if (ev.by === this.you) this.stats.flags++; this.hud.msg(ev.team === (this.me && this.me.team) ? 'Flagge erobert!' : 'Gegner hat erobert', ev.team === (this.me && this.me.team) ? 'win' : 'lose', 2.4); a.win(); }
    else if (ev.s === 'dropped') this.hud.sysLine('Flagge fallengelassen'); else if (ev.s === 'returned') this.hud.sysLine('Flagge zurückgebracht');
  }
  setMyWeapons(ids, cur) {
    const prevIds = this.ws.map((x) => x.id).join(); this.ws = ids.map((id) => ({ id, mag: WEAPONS[id].mag })); this.cur = cur; this.nextFire = this.lt + WEAPONS[ids[cur]].equip; this.reloadEnd = 0; this.burstN = 0;
    if (prevIds !== ids.join()) { const sk = (this.me && this.me.cos && this.me.cos.skins) || {}; this.vm.setWeapons(ids.map((id) => ({ id, style: sk[id] || 'standard' }))); }
    this.vm.equip(cur);
  }
  spatial(e) { const dx = e.x - this.body.x, dz = e.z - this.body.z; const yaw = this.body.yaw; const rx = Math.cos(yaw), rz = -Math.sin(yaw); const d = Math.hypot(dx, dz) || 1; return { p: clamp((dx * rx + dz * rz) / d, -1, 1) * 0.8, g: Math.max(0, 1 - Math.hypot(dx, dz) / 70) ** 2 }; }
  muzzleOf(ent) { const w = ent && ent.wMesh && ent.wMesh.userData.parts && ent.wMesh.userData.parts.muzzle; if (w) { const v = new THREE.Vector3(); w.getWorldPosition(v); return v; } return null; }
  onShot(ev) {
    const w = WEAPONS[ev.w]; if (!w) return; const own = ev.id === this.you; const e = this.ents.get(ev.id);
    if (e) { this.setEntWeapon(e, ev.w); e.lastShot = e.t; }
    if (own) return; // eigene Schüsse wurden sofort lokal gezeigt
    const o = ev.o, d = { x: ev.d[0], y: ev.d[1], z: ev.d[2] }; const mz = this.muzzleOf(e) || { x: o[0], y: o[1] - 0.15, z: o[2] };
    this.audio.shot(w, this.spatial(e || { x: o[0], z: o[2] }), false); this.fx.muzzle(mz, w.energy ? w.tracer : 0xffd9a0, w.cls === 'sg' ? 0.5 : 0.3);
    for (let i = 0; i < w.pellets; i++) { const pd = pelletDir(d, ev.seed, i, ev.sp); const h = this.world.ray(o[0], o[1], o[2], pd.x, pd.y, pd.z, w.range); const t = h ? h.t : Math.min(w.range, 90); const end = { x: o[0] + pd.x * t, y: o[1] + pd.y * t, z: o[2] + pd.z * t }; if (i < 3 || w.pellets <= 3) this.fx.tracer(mz, end, w.tracer, w.energy ? 0.02 : 0.01); if (h) this.fx.impact(end, { x: h.nx, y: h.ny, z: h.nz }, w.energy ? 'energy' : 'wall'); }
    if (this.mode.type !== 'aim' || true) { const e2 = this.entries.get(this.you); void e2; }
    const dist = Math.hypot(o[0] - this.body.x, o[2] - this.body.z); if (dist < 25 && this.world.los(o[0], o[1], o[2], this.body.x, this.body.y + 1.2, this.body.z)) this.spotted(ev.id);
  }
  spotted(id) { this.spot ||= new Map(); this.spot.set(id, 1.2); }
  onHit(ev) {
    const you = this.you, S = store.settings; const head = ev.z === 'head'; const killed = ev.hp <= 0;
    if (ev.p) { const e = this.ents.get(ev.v); this.fx.hit({ x: ev.p[0], y: ev.p[1], z: ev.p[2] }, head, e && this.mode.teams && e.r.team === 0 ? 0xff5a30 : 0xff4a3a); }
    if (ev.a === you && ev.v !== you) {
      this.hud.hitmarker(head, killed); this.cnt.hits++; if (killed) this.cnt.kills++; if (S.hitSound !== false) this.audio.hit(head);
      if (ev.p) { const s = this.toScreen(ev.p[0], ev.p[1], ev.p[2]); if (s.vis) this.hud.damageNumber(s.x, s.y, ev.d, head); }
    }
    if (ev.v === you) {
      this.hurt = Math.min(0.5, 0.2 + ev.d / 150); this.shake = Math.min(1, 0.3 + ev.d / 80); this.audio.hurt(ev.d);
      const att = this.ents.get(ev.a); if (att) { const dx = att.x - this.body.x, dz = att.z - this.body.z; const ang = Math.atan2(dx, -dz) - this.body.yaw * -1; void ang; const yaw = Math.atan2(-dx, -dz); this.hud.damageDir(angDiff(this.body.yaw, yaw) * -1 + Math.PI); }
    }
  }
  onKill(ev) {
    const you = this.you; this.hud.killfeed(ev, (id) => this.nameOf(id), (id) => this.teamOf(id), you);
    const v = this.ents.get(ev.v), pos = { x: ev.p[0], y: ev.p[1], z: ev.p[2] }; const killer = this.roster.get(ev.a); const fxId = killer && killer.cos && killer.cos.fx;
    this.fx.killFx(fxId || 'none', pos); if (v) { v.alive = false; v.deadT = 0; }
    if (ev.a === you && ev.v !== you) { const W = WEAPONS[ev.w]; if (W && !(this.roster.get(ev.v) || {}).dummy) { this.stats.perWeapon[ev.w] = (this.stats.perWeapon[ev.w] || 0) + 1; if (W.slot === 'melee') this.stats.melee++; } }
    if (ev.a === you) { this.audio.kill(); this.streak = ev.st; const msgs = { 2: 'Doppel-Kill', 3: 'Dreifach-Kill', 4: 'Vierfach-Kill', 5: 'Serie ×5 – unaufhaltsam!' }; this.hud.msg(ev.hs ? 'Kopfschuss!' : this.nameOf(ev.v) + ' ausgeschaltet', ev.hs ? 'head' : '', 1.4); if (msgs[ev.st]) this.hud.sub(msgs[ev.st]); if (this.mode.type === 'aim' && ev.v) { /* Ziel getroffen */ } }
    if (ev.v === you) { this.dead = true; this.audio.death(); this.killerId = ev.a; this.spec = ev.a && this.ents.has(ev.a) ? ev.a : 0; this.deathAt = this.lt; this.hud.closeWheel(false); if (this.mode.training) this.hud.killcam(true, 'Du wurdest ausgeschaltet'); else this.hud.killcam(true, ev.a ? `<b>${this.nameOf(ev.a)}</b> hat dich mit <b>${(WEAPONS[ev.w] || {}).name || '–'}</b> ausgeschaltet<small>Klick: anderen Spieler beobachten</small>` : 'Du bist gestürzt'); }
  }
  onEnd(r) {
    if (this.over || this.isReplay) return; this.over = true; this.state = 'ended'; this.audio.music(false); const me = this.me; let win = false, draw = r.winner < 0;
    if (r.teams && me) win = r.winner === me.team; else win = r.winner === this.you;
    if (r.parkour || (r.aim && !r.teams)) win = true; if (this.mode.type === 'survival') win = r.wave >= 3;
    this.hud.msg(draw ? 'Unentschieden' : win ? 'SIEG' : 'NIEDERLAGE', draw ? 'big' : win ? 'win' : 'lose', 4); win ? this.audio.win() : this.audio.lose();
    this.result = { ...r, win, draw, you: this.you, replay: !!this.rec, extra: this.stats }; setTimeout(() => { if (this.state === 'ended') { this.input.unlock(); if (this.rec && this.rec.ticks.length > 30 && !this.isReplay) this.lastRec = this.rec; this.emit('end', this.result); } }, 3200);
  }
  onChat(m) {
    const p = store.profile; if (p && p.blocked && p.blocked.includes(m.uid)) return;
    if (m.text.startsWith('@@P:')) { if (!this.pings) return; const [x, y, z] = m.text.slice(4).split(',').map(Number); if ([x, y, z].every(Number.isFinite)) { this.pings.push({ x, y, z, t: 6, from: m.from, key: 'ping' + Math.random() }); this.audio.ping(); } return; }
    if (this.state === 'play' || this.state === 'ended') this.hud.chatLine(m.adm ? '🛡 ' + m.from : m.from, m.text, m.team, m.adm ? '#D97757' : this.mode && this.mode.teams ? TEAM_COL[m.tm] : undefined); this.audio.chat(); this.emit('chat', m);
  }
  toScreen(x, y, z) { const v = new THREE.Vector3(x, y, z).project(this.cam); return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight, vis: v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 }; }

  // ------------------------------------------------------------ Frame
  frame(dt) {
    if (this.state !== 'play' && this.state !== 'ended') return false;
    dt = Math.min(dt, 0.1); const S = store.settings; this.fps = this.fps ? this.fps + (1 / Math.max(dt, 0.001) - this.fps) * 0.1 : 60;
    if (!this.paused) { this.lt += dt; this.control(dt); }
    this.hooks.frame && this.hooks.frame(dt); this.updateEnts(dt); this.updateCamera(dt); this.wv.update && this.wv.update(dt, this.cam); this.fx.update(dt); this.updateHud(dt);
    this.audio.tick(dt); this.gfx.perf(dt);
    this.gfx.render({ scene: this.wv.scene, camera: this.cam }, this.showVm ? this.vm : null); void S; return true;
  }
  get alive() { return !this.dead && this.serverAlive !== false; }
  weapon() { const ws = this.ws[this.cur]; return ws ? WEAPONS[ws.id] : null; }

  // ---- Eigene Steuerung
  control(dt) {
    const input = this.input, S = store.settings; const w = this.weapon(); const ads0 = this.adsK;
    const chat = input.chatOpen; if (this.hud.wheelOn) { this.hud.wheelMove(input.dx, input.dy); input.dx = input.dy = 0; }
    const ctx = { ads: ads0 > 0.4, zoom: w ? 1 / w.zoom : 1 }; const inp = input.poll(dt, ctx); const b = this.body; const frozen = this.phase === 'freeze' && !this.mode.training;
    if (!this.alive || chat) { inp.mx = inp.mz = 0; inp.jump = false; inp.fire = false; inp.ads = false; inp.lookX = inp.lookY = 0; }
    if (this.hud.wheelOn) { inp.lookX = inp.lookY = 0; }
    if (this.alive) {
      b.yaw -= inp.lookX; b.pitch = clamp(b.pitch - inp.lookY, -1.5, 1.5); this.cnt.turned += Math.abs(inp.lookX) + Math.abs(inp.lookY); const px = b.x, pz = b.z;
      const mod = { speed: (w ? w.speed : 1) * (this.mut.speed || 1), grav: this.mut.grav || 1, frozen };
      let rem = dt; const wasGround = b.onGround; let landed = 0; const speedBefore = Math.hypot(b.vx, b.vz);
      while (rem > 1e-5) { const h = Math.min(FIXED, rem); rem -= h; stepBody(this.world, b, { mx: inp.mx, mz: inp.mz, jump: inp.jump, crouch: inp.crouch, sprint: inp.sprint, ads: this.adsK > 0.5 }, h, mod); if (b.landed) landed = Math.max(landed, b.landed); }
      this.cnt.moved += Math.hypot(b.x - px, b.z - pz); if (wasGround && !b.onGround && b.vy > 3) this.cnt.jumped++; if (b.slide > 0) this.cnt.slid += dt; if (this.adsK > 0.8) this.cnt.ads += dt; if (landed > 4) this.audio.land(landed); if (wasGround && !b.onGround && b.vy > 3) this.audio.jump();
      const sp = Math.hypot(b.vx, b.vz); if (b.onGround && sp > 1.5 && !b.slide) { this.stepD += sp * dt; const stride = b.sprint ? 2.5 : b.crouch ? 1.6 : 2.0; if (this.stepD > stride) { this.stepD = 0; this.audio.step(null, 'hard', b.crouch ? 0.04 : 0.1); } }
      if (b.slide > 0 && !this.wasSlide) this.audio.slide(); this.wasSlide = b.slide > 0; void speedBefore;
      if (b.y < this.map.killY + 4 && this.mode.type !== 'parkour') { /* Server entscheidet */ }
    }
    // Waffen
    this.ads(inp, dt, w); this.weaponControl(inp, dt, w);
    // State an den Server (30 Hz)
    this.stT -= dt; if (this.stT <= 0) { this.stT = 1 / 30; let fl = 0; if (this.alive) { if (b.crouch) fl |= FL.CROUCH; if (b.slide > 0) fl |= FL.SLIDE; if (b.sprint) fl |= FL.SPRINT; if (b.onGround) fl |= FL.GROUND; if (this.adsK > 0.5) fl |= FL.ADS; } this.send({ k: 'st', x: +b.x.toFixed(3), y: +b.y.toFixed(3), z: +b.z.toFixed(3), yaw: +b.yaw.toFixed(4), pitch: +b.pitch.toFixed(4), fl }); }
    // Scoreboard/Emote/Chat
    this.hud.showBoard(!!(inp.sb && this.state === 'play'), null, null); if (inp.sb) this.hud.fillBoard(this.boardRows(), this.boardInfo(), this.you);
    if (input.take('chat') && !chat) this.openChat(false); else if (input.take('teamchat') && !chat) this.openChat(true);
    if (input.down('emote') && this.alive && !this.hud.wheelOn && !chat && S.emoteSlots !== false) this.openWheel(); else if (!input.down('emote') && this.hud.wheelOn) this.hud.closeWheel(true);
    if (input.take('ping') && this.alive) this.doPing();
    if (!this.alive && (inp.fire && !this.fireHeld)) this.cycleSpec(1); this.fireHeld = inp.fire;
    this.hurt = Math.max(0, this.hurt - dt * 1.4); this.shake = Math.max(0, this.shake - dt * 3.5); this.fireK = Math.max(0, this.fireK - dt * 8);
    for (const p of this.pings) p.t -= dt; this.pings = this.pings.filter((p) => p.t > 0); if (this.spot) for (const [k, v] of this.spot) { if (v - dt <= 0) this.spot.delete(k); else this.spot.set(k, v - dt); }
    this.lastInp = inp;
  }
  ads(inp, dt, w) {
    const target = this.alive && w && inp.ads && w.slot !== 'melee' && !this.reloading() && !inp.sprint ? 1 : 0; const spd = 1 / Math.max(0.08, w ? w.adsTime : 0.18);
    this.adsK = clamp(this.adsK + (target > this.adsK ? 1 : -1) * dt * spd, 0, 1);
    this.zoomK = w ? lerp(1, w.zoom, this.adsK) : 1;
  }
  reloading() { return this.reloadEnd > this.lt; }
  weaponControl(inp, dt, w) {
    const input = this.input; if (!this.alive) { this.vm.visible = false; return; }
    if (this.quickMelee && this.lt > this.quickMelee.until) { this.switchTo(this.quickMelee.back); this.quickMelee = null; }
    // Waffenwechsel
    const slot = (i) => { if (this.ws[i] && i !== this.cur) this.switchTo(i); };
    if (input.take('slot1')) slot(0); if (input.take('slot2')) slot(1); if (input.take('slot3')) slot(this.ws.length - 1 >= 2 ? 2 : this.ws.length - 1);
    if (input.take('last') || input.take('slotPrev')) { const n = this.ws.length; if (n > 1) this.switchTo(input.take('slotPrev') ? (this.cur + n - 1) % n : this.prevSlot < n ? this.prevSlot : 0); }
    if (input.take('slotNext')) { const n = this.ws.length; if (n > 1) this.switchTo((this.cur + 1) % n); }
    if (inp.wheel) { const n = this.ws.length; if (n > 1) this.switchTo((this.cur + (inp.wheel > 0 ? 1 : n - 1)) % n); }
    if (input.take('melee') && !this.quickMelee) { const mi = this.ws.findIndex((x) => WEAPONS[x.id].slot === 'melee'); if (mi >= 0 && mi !== this.cur) { this.quickMelee = { back: this.cur, until: this.lt + 0.6 }; this.switchTo(mi); this.nextFire = this.lt + 0.12; this.pendingMelee = true; } }
    const cw = this.weapon(); if (!cw) return; const ws = this.ws[this.cur];
    if (input.take('reload')) this.startReload();
    if (this.reloadEnd && this.lt >= this.reloadEnd) { ws.mag = cw.mag; this.reloadEnd = 0; }
    // Schießen
    const wantFire = (inp.fire || this.pendingMelee) && !this.hud.wheelOn && !this.input.chatOpen; const fp = wantFire && !this.firePrev; this.firePrev = wantFire;
    let trig = false; if (wantFire) { if (cw.mode === 'auto') trig = true; else if (fp) trig = true; else if (cw.mode === 'burst' && this.burstN > 0) trig = true; }
    if (trig && this.lt >= this.nextFire && !(this.phase === 'freeze' && !this.mode.training) && this.phase !== 'over' && this.phase !== 'roundEnd') {
      if (cw.slot === 'melee') this.shootNow(cw, ws); else if (this.reloading() && !(cw.pump && ws.mag > 0)) { /* nachladen */ } else if (ws.mag <= 0) { if (fp) this.audio.empty(); this.startReload(); } else this.shootNow(cw, ws);
    }
    if (!wantFire) { this.recAcc *= Math.max(0, 1 - dt * 6); if (cw.mode === 'burst') this.burstN = 0; }
    this.pendingMelee = false; this.bloom = Math.max(0, this.bloom - dt * 5);
    this.vm.visible = true;
  }
  switchTo(i) { if (i === this.cur || !this.ws[i]) return; this.prevSlot = this.cur; this.cur = i; this.reloadEnd = 0; this.burstN = 0; this.nextFire = this.lt + WEAPONS[this.ws[i].id].equip; this.vm.equip(i); this.send({ k: 'sw', i }); this.audio.swap(); this.cnt.swaps++; }
  startReload() { const w = this.weapon(), ws = this.ws[this.cur]; if (!w || w.slot === 'melee' || ws.mag >= w.mag || this.reloading()) return; this.reloadEnd = this.lt + w.reload; this.send({ k: 'rl' }); this.audio.reload(w, null); this.cnt.reloads++; }
  eyePos() { const b = this.body; return { x: b.x, y: this.eyeY, z: b.z }; }
  shootNow(w, ws) {
    const b = this.body, o = this.eyePos(); const dirv = dirFromAngles(b.yaw, b.pitch); const d = [dirv.x, dirv.y, dirv.z];
    this.nextFire = Math.max(this.nextFire, this.lt - 0.05) + w.rate; if (w.mode === 'burst') { this.burstN++; if (this.burstN >= w.burst) { this.burstN = 0; this.nextFire += w.burstGap; } }
    const seed = (Math.random() * 2147483647) | 0; this.send({ k: 'fire', seed, o: [o.x, o.y, o.z], d, rt: this.srvNow() - this.interp() });
    if (w.slot === 'melee') { this.vm.swing(); this.audio.shot(w, null, true); return; }
    ws.mag--; const st = { ads: this.adsK > 0.5, moving: Math.min(1, Math.hypot(b.vx, b.vz) / 6), air: !b.onGround, crouch: b.crouch, bloom: this.bloom }; const sp = spreadDeg(w, st); this.bloom = Math.min(w.bloomMax * 2, this.bloom + 1);
    const mz = new THREE.Vector3(); const hasM = this.vm.muzzleWorld(mz); if (hasM) { mz.applyMatrix4(this.cam.matrixWorld); } const from = hasM ? mz : { x: o.x + d[0] * 0.5, y: o.y - 0.12 + d[1] * 0.5, z: o.z + d[2] * 0.5 };
    for (let i = 0; i < w.pellets; i++) { const pd = pelletDir({ x: d[0], y: d[1], z: d[2] }, seed, i, sp); const h = this.world.ray(o.x, o.y, o.z, pd.x, pd.y, pd.z, w.range); const t = h ? h.t : Math.min(w.range, 110); const end = { x: o.x + pd.x * t, y: o.y + pd.y * t, z: o.z + pd.z * t }; if (i < 3 || w.pellets <= 3) this.fx.tracer(from, end, w.tracer, w.energy ? 0.02 : 0.012); if (h) this.fx.impact(end, { x: h.nx, y: h.ny, z: h.nz }, w.energy ? 'energy' : 'wall'); }
    this.cnt.shots++; this.vm.kick(w); this.audio.shot(w, null, true); this.fireK = 1; this.lastShotAt = this.lt;
    const rs = (this.adsK > 0.5 ? 0.7 : 1) * 0.0065; b.pitch = clamp(b.pitch + w.recoilP * rs, -1.5, 1.5); b.yaw += (Math.random() - 0.5) * w.recoilY * rs * 2; this.recAcc += w.recoilP * rs; this.shake = Math.max(this.shake, Math.min(0.5, w.recoilP * 0.06));
    if (ws.mag <= 0 && w.mode !== 'bolt') setTimeout(() => { if (this.state === 'play' && this.alive) this.startReload(); }, 140);
    if (w.mode === 'bolt' && ws.mag > 0) this.vm.pumpT = 0.6;
  }
  interp() { return this.net && this.net.kind === 'local' ? 0.07 : 0.1; }
  openChat(team) { if (!store.settings.chat) return; this.input.chatOpen = true; this.input.held.clear(); this.hud.openChat(team, (t) => { this.input.chatOpen = false; if (t) this.send({ k: 'chat', text: t, team }); }); }
  openWheel() { const p = store.profile; const slots = (p && p.eq.emotes.filter(Boolean)) || ['wave']; if (!slots.length) return; this.hud.openWheel(slots, (id) => { this.send({ k: 'em', e: emoteIndex(id) }); this.cnt.emotes++; }); }
  doPing() {
    const o = this.eyePos(), d = dirFromAngles(this.body.yaw, this.body.pitch); const h = this.world.ray(o.x, o.y, o.z, d.x, d.y, d.z, 150); if (!h) return; const x = o.x + d.x * h.t, y = o.y + d.y * h.t, z = o.z + d.z * h.t;
    if (this.pingCd && this.lt < this.pingCd) return; this.pingCd = this.lt + 0.8; this.cnt.pings++; this.send({ k: 'chat', text: `@@P:${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(1)}`, team: this.mode.teams });
  }
  cycleSpec(dir) {
    const list = [...this.ents.values()].filter((e) => e.alive && (!this.mode.teams || !this.me || e.r.team === this.me.team || this.allDead())).map((e) => e.id); if (!list.length) { this.spec = 0; return; }
    const i = list.indexOf(this.spec); this.spec = list[(i + dir + list.length) % list.length];
  }
  allDead() { return false; }

  // ---- Entitäten aktualisieren (Interpolation, Animation)
  updateEnts(dt) {
    const rt = this.srvNow() - this.interp();
    for (const e of this.ents.values()) {
      const b = e.buf; if (!b.length) { e.rig.root.visible = false; continue; }
      let i = b.length - 1; while (i > 0 && b[i][0] > rt) i--; const A = b[i], C = b[Math.min(i + 1, b.length - 1)]; let k = C[0] > A[0] ? clamp((rt - A[0]) / (C[0] - A[0]), 0, 1) : 1;
      const jump = Math.hypot(C[1] - A[1], C[3] - A[3]) > 6; if (jump) k = rt >= C[0] ? 1 : 0;
      e.x = lerp(A[1], C[1], k); e.y = lerp(A[2], C[2], k); e.z = lerp(A[3], C[3], k); e.yaw = A[4] + angDiff(A[4], C[4]) * k; e.pitch = lerp(A[5], C[5], k); e.fl = k > 0.5 ? C[6] : A[6];
      const sp = Math.hypot(e.x - e.px, e.z - e.pz) / Math.max(dt, 0.001); e.speed += (Math.min(sp, 14) - e.speed) * Math.min(1, dt * 12); e.px = e.x; e.pz = e.z; e.t += dt; e.swing = Math.max(0, e.swing - dt * 3);
      const rig = e.rig, alive = !!(e.fl & FL.ALIVE) && e.alive; rig.root.visible = true; rig.root.position.set(e.x, e.y, e.z); rig.root.rotation.y = e.yaw + Math.PI;
      if (!e.w) { const ids = this.weaponIdsOf(e.r); const w = ids[e.cur] || ids.find(Boolean); if (w) this.setEntWeapon(e, w); }
      else if (!e.wLocked) { const ids = this.weaponIdsOf(e.r); const w = ids[e.cur]; if (w && w !== e.w && this.mode.loadout !== 'random' && this.mode.loadout !== 'gungame') this.setEntWeapon(e, w); }
      const wd = e.w ? WEAPONS[e.w] : null; const grip = wd ? gripOf(wd) : 'rifle';
      animateChar(rig, { speed: e.speed, crouch: !!(e.fl & FL.CROUCH), slide: !!(e.fl & FL.SLIDE), air: !(e.fl & FL.GROUND), pitch: e.pitch, grip, swing: Math.sin(e.swing * Math.PI), emote: alive && e.emote && this.snap ? e.emote : 0, dead: !alive, t: e.t, ads: !!(e.fl & FL.ADS) }, dt);
      if (e.speed > 2 && (e.fl & FL.GROUND) && alive) { e.step += e.speed * dt; if (e.step > 2.2) { e.step = 0; const sp2 = this.spatial(e); if (sp2.g > 0.02) this.audio.step(sp2, 'hard', 0.1); } }
      rig.root.visible = !(e === this.ents.get(this.spec) && this.firstPersonSpec) ; if (rig.tag) rig.tag.visible = alive;
      if (!alive && e.deadT > 6) rig.root.visible = false; if (!alive) e.deadT += dt;
    }
  }
  updateCamera(dt) {
    const S = store.settings, b = this.body, cam = this.cam; let yaw, pitch, x, y, z; this.firstPersonSpec = false; this.showVm = false;
    const baseFov = S.fov; const fov = baseFov * this.zoomK;
    if (this.alive) { const eyeT = b.crouch ? MOVE.eyeCrouch : MOVE.eyeStand; this.eyeY += (b.y + eyeT - this.eyeY) * Math.min(1, dt * 18); if (Math.abs(this.eyeY - (b.y + eyeT)) > 1.2) this.eyeY = b.y + eyeT; x = b.x; y = this.eyeY; z = b.z; yaw = b.yaw; pitch = b.pitch; this.showVm = this.adsK < 0.9 || !(this.weapon() && this.weapon().scope); if (this.weapon() && this.weapon().scope && this.adsK > 0.9) this.showVm = false; }
    else {
      let t = this.ents.get(this.spec); if (!t || !t.alive) { this.cycleSpec(1); t = this.ents.get(this.spec); }
      if (t) { this.firstPersonSpec = true; yaw = t.yaw; pitch = t.pitch; x = t.x; y = t.y + ((t.fl & FL.CROUCH) ? MOVE.eyeCrouch : MOVE.eyeStand); z = t.z; }
      else { x = b.x; y = b.y + 2.6; z = b.z + 1.2; yaw = b.yaw; pitch = -0.35; }
    }
    const sh = S.camShake ? this.shake : 0; const tt = this.lt;
    cam.position.set(x + (sh ? Math.sin(tt * 55) * sh * 0.012 : 0), y + (sh ? Math.cos(tt * 47) * sh * 0.012 : 0), z); cam.rotation.set(pitch + (sh ? Math.sin(tt * 61) * sh * 0.006 : 0), yaw, (sh ? Math.sin(tt * 43) * sh * 0.008 : 0) + (this.alive && b.slide > 0 ? 0.02 : 0)); cam.fov = fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    if (this.alive && this.vm) {
      const w = this.weapon(); const lookX = this.lastInp ? this.lastInp.lookX * 900 : 0, lookY = this.lastInp ? this.lastInp.lookY * 900 : 0; const progress = this.reloading() && w ? 1 - (this.reloadEnd - this.lt) / w.reload : -1;
      this.vm.update(dt, { speed: Math.hypot(b.vx, b.vz) * (b.onGround ? 1 : 0.3), ads: this.adsK, sprint: b.sprint, slide: b.slide > 0, crouch: b.crouch, air: !b.onGround, reload: progress, look: { dx: lookX, dy: lookY }, bob: S.viewBob }, cam.aspect, 64 - 14 * this.adsK);
    }
  }
  boardRows() {
    const rows = []; for (const [id, r] of this.roster) { if (r.dummy) continue; const e = this.entries.get(id) || { k: 0, d: 0, a: 0, pts: 0 }; rows.push({ id, name: r.name, bot: r.bot, team: r.team, k: e.k, d: e.d, a: e.a, pts: e.pts, ping: r.bot ? '' : id === this.you ? (this.net ? this.net.ping : 0) : '' }); }
    return rows.sort((a, b) => b.pts - a.pts);
  }
  boardInfo() { return { teams: this.mode.teams, score: this.score, title: this.mode.name + ' · ' + this.map.name }; }

  // ---- HUD
  updateHud(dt) {
    const m = this.mode, w = this.weapon(), ws = this.ws[this.cur]; const sn = this.snap || { ph: 'freeze', pt: 0 }; const e = this.entries.get(this.you);
    let timer = '', subtitle = '', objective = '', score = this.score;
    if (this.phase === 'freeze') { timer = this.pt > 0 ? String(Math.ceil(this.pt)) : '–'; subtitle = this.pt > 0 ? 'Vorbereitung' : ''; if (this.pt > 0 && Math.ceil(this.pt) !== this.lastCount && this.pt <= 3.01 && !m.training) { this.lastCount = Math.ceil(this.pt); this.audio.count(false); } }
    else if (m.type === 'parkour') { const el = Math.max(0, (this.srvNow() - this.liveAt)); timer = el.toFixed(1); subtitle = `Checkpoint`; }
    else if (m.time === 0 && !this.mode.training) timer = '∞'; else if (this.mode.training && !this.pt) timer = m.type === 'aim' ? '' : 'Training'; else timer = fmtTime(this.pt);
    if (m.type === 'elim') { subtitle = `Runde ${this.round}`; score = this.roundWins; }
    else if (!m.teams) { const others = [...this.entries.values()].filter((x) => x.id !== this.you); const best = others.reduce((a, c) => Math.max(a, c.ms), 0); score = [e ? e.ms : 0, best]; subtitle = m.type === 'aim' ? 'Punkte' : m.type === 'gungame' ? 'Stufe' : 'Du vs. Bester'; }
    else subtitle = subtitle || (m.type === 'koth' ? 'Hügel' : m.type === 'ctf' ? 'Flaggen' : '');
    if (m.type === 'koth' && this.extra.hl) { const [own, cont] = this.extra.hl; objective = cont ? '<b class="ct">Umkämpft</b>' : own < 0 ? 'Hügel frei' : `Hügel: <b style="color:${TEAM_COL[own]}">${own === (this.me && this.me.team) ? 'Dein Team' : 'Gegner'}</b>`; }
    if (m.type === 'ctf' && this.extra.fl) objective = this.extra.fl.map((f, i) => `<span style="color:${TEAM_COL[i]}">⚑ ${f[0] === 'base' ? 'Basis' : f[0] === 'carried' ? 'getragen' : 'liegt'}</span>`).join(' · ');
    if (m.type === 'survival') { objective = `Welle ${this.extra.wv || 0}`; }
    if (m.type === 'gungame' && e) { objective = `Stufe ${e.ms + 1}/${GUNGAME_ORDER.length}`; }
    if (m.type === 'parkour' && this.map.checkpoints) { const cp = e ? e.ms : 0; void cp; }
    const mine = this.me; const hint = !this.alive && !this.dead ? '' : this.hintText(); void mine;
    this.hud.update(dt, {
      hp: this.alive ? this.hp : 0, maxHp: this.maxHp, alive: this.alive, hurt: this.hurt, weapon: w, mag: ws ? ws.mag : 0, reloading: this.reloading(), skinName: '', slots: this.ws.map((x) => WEAPONS[x.id].name), slotsKey: this.ws.map((x) => x.id).join(), cur: this.cur,
      fps: this.fps, ping: this.net ? this.net.ping : 0, timer, subtitle, score, objective, streak: this.streak, hint, spread: w ? spreadDeg(w, { ads: this.adsK > 0.5, moving: Math.min(1, Math.hypot(this.body.vx, this.body.vz) / 6), air: !this.body.onGround, crouch: this.body.crouch, bloom: this.bloom }) : 0,
      ads: this.adsK > 0.5, scope: !!(w && w.scope && this.adsK > 0.9 && this.alive), fireK: this.fireK,
    });
    if (!this.alive && this.spec) { const t = this.ents.get(this.spec); this.hud.sub(t ? `Zuschauen: ${t.r.name}` : ''); } else if (this.alive && sn.ph === 'live' && this.hud.el.sub2.textContent.startsWith('Zuschauen')) this.hud.sub('');
    // Marker
    const mk = [];
    const add = (key, x, y, z, html, cls) => { const s = this.toScreen(x, y, z); mk.push({ key, x: s.x, y: s.y, vis: s.vis, html, cls }); };
    if (m.type === 'koth') { const h = this.map.pts.hill; if (h) add('hill', h.x, (h.y || 0) + 3, h.z, '<i>◎</i>Hügel', 'obj'); }
    if (m.type === 'ctf' && this.map.pts.flags) for (const f of this.map.pts.flags) add('flag' + f.t, f.x, 3, f.z, `<i style="color:${TEAM_COL[f.t]}">⚑</i>`, 'obj');
    if (m.type === 'parkour') { const cps = this.map.checkpoints, ci = e ? e.ms : 0; void ci; const nx = this.nextCp || 1; if (cps[nx]) add('cp', cps[nx].x, cps[nx].y + 2, cps[nx].z, '<i>▲</i>Checkpoint', 'obj'); if (this.map.pts.finish) add('fin', this.map.pts.finish.x, (this.map.pts.finish.y || 0) + 3, this.map.pts.finish.z, '<i>⚑</i>Ziel', 'obj'); }
    for (const p of this.pings) add(p.key, p.x, p.y + 0.8, p.z, `<i>◆</i>${p.from}`, 'ping');
    if (this.mode.teams && this.me && this.alive) for (const en of this.ents.values()) if (en.r.team === this.me.team && en.alive && !en.r.dummy && !en.r.bot) { const d = Math.hypot(en.x - this.body.x, en.z - this.body.z); if (d > 6) add('al' + en.id, en.x, en.y + 2.55, en.z, `<i class="al" style="color:${TEAM_COL[en.r.team]}">▼</i>`, 'ally'); }
    this.hud.setMarkers(mk);
    // Minimap
    if (store.settings.minimap) {
      const others = []; for (const en of this.ents.values()) { if (!en.alive || !en.buf.length) continue; const ally = !this.mode.teams ? false : this.me && en.r.team === this.me.team; const sp = this.spot && this.spot.has(en.id); if (ally || sp || m.training) others.push({ x: en.x, z: en.z, c: ally ? TEAM_COL[en.r.team] : '#e5484d', yaw: en.yaw }); }
      const objs = []; if (m.type === 'koth' && this.map.pts.hill) objs.push({ x: this.map.pts.hill.x, z: this.map.pts.hill.z, r: this.map.pts.hill.r, c: '#9bbf3c' }); if (m.type === 'ctf' && this.map.pts.flags) for (const f of this.map.pts.flags) objs.push({ x: f.x, z: f.z, r: 2, c: TEAM_COL[f.t] });
      const you = this.alive ? this.body : (this.ents.get(this.spec) || this.body); this.hud.drawMap({ map: this.map, you: { x: you.x, z: you.z, yaw: this.alive ? this.body.yaw : you.yaw || 0 }, others, objs });
    }
  }
  hintText() {
    const m = this.mode; if (this.phase === 'freeze' && !m.training) return ''; if (!this.hintT) this.hintT = 0; const k = store.settings.keys; const n = (c) => c.replace('Key', '').replace('Digit', '').replace('Left', '');
    if (m.type === 'range' || m.type === 'aim') return `${n(k.reload)} Nachladen · ${n(k.slot1)}/${n(k.slot2)}/${n(k.slot3)} Waffe · ${m.id === 'testarena' ? 'Waffenwahl im Menü (Esc)' : ''}`; return '';
  }
  /** Eine bestimmte Testwaffe nehmen */
  give(wid) { this.send({ k: 'give', w: wid }); }
  destroy() { this.detach(); }
}
