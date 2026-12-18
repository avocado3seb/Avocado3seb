// App-Rahmen: Profil, Navigation, Menü-Bühne, Spielstart, Ergebnisse
import { h, div, btn, modal, toast, rewardPopup, promptDlg, confirmDlg, fmtN, bar, css } from './dom.js';
import { Menu3D, disposePortraits, clearPortraitQueue, portrait } from './menu3d.js';
import { Audio_ } from '../audio.js';
import { setLang, t } from '../i18n.js';
import { BRAWLERS, masteryLevel, MASTERY_TITLES } from '../data/brawlers.js';
import { MODE_BY_ID, MODES } from '../data/modes.js';
import { THEME } from '../data/world.js';
import { TIPS, DAILY_LOGIN, SKIN_BY_ID, EMOTE_BY_ID, PIN_BY_ID, EMOTES, PINS, CAMPAIGN, leagueOf, accountXpNeed, currentEvent } from '../data/meta.js';
import { loadSettings, saveSettings, loadActive, newProfile, saveProfile, storageOk } from '../meta/save.js';
import * as P from '../meta/progress.js';
import { buildMatch } from '../sim/setup.js';
import { Match } from '../game.js';
import { dayNum, fmtTime } from '../util.js';
import { SCREENS, NAV } from './screens/index.js';

export class App {
  constructor(root) {
    this.root = root; this.S = loadSettings(); setLang(this.S.lang); this.applyAudio(); this.cur = null; this.curParams = null; this.match = null; this.lastPlay = null; this.history = [];
    document.documentElement.classList.toggle('big-text', !!this.S.bigText); document.documentElement.classList.toggle('reduced', !!this.S.reducedMotion);
    window.addEventListener('resize', () => this.layout()); this.layout();
    document.addEventListener('pointerdown', () => Audio_.init(), { once: true });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !this.match) { const m = this.root.querySelector('.modal-back:last-child .modal-x'); if (m) m.click(); else this.back(); } });
  }
  layout() { document.documentElement.style.setProperty('--vh', window.innerHeight * 0.01 + 'px'); }
  applyAudio() { Audio_.setVolumes({ master: this.S.master, music: this.S.music, sfx: this.S.sfx }); Audio_.setMuted(!!this.S.muted); }
  saveSettings() { saveSettings(this.S); }
  save() { if (this.p) saveProfile(this.p); this.refreshTop(); }

  async boot(o = {}) {
    this.p = loadActive();
    if (!this.p && o.guest) { this.p = newProfile('Gast', true); saveProfile(this.p); this.enter(false); return; }
    if (!this.p) { await this.welcome(); } else { this.enter(); }
  }
  welcome() {
    return new Promise((res) => {
      const inp = h('input', { class: 'inp', maxlength: 14, placeholder: 'Dein Name', value: '' });
      const wrap = div('welcome', div('wl-logo', h('div', { class: 'logo' }, 'BRAWL ARENA'), h('div', { class: 'logo-sub' }, 'Die Arena wartet auf dich!')),
        div('wl-card', h('p', null, '100 Brawler · 240 Arenen · 37 Spielmodi · alles direkt im Browser, ohne Anmeldung.'), h('label', null, 'Wie heißt du?'), inp,
          btn('Los geht\'s!', () => { const name = inp.value.trim() || 'Spieler'; this.p = newProfile(name, false); saveProfile(this.p); this.p.flags.intro = true; wrap.remove(); this.enter(true); res(); }, 'green big'),
          btn('Als Gast spielen', () => { this.p = newProfile('Gast', true); saveProfile(this.p); wrap.remove(); this.enter(true); res(); }, 'ghost'),
          storageOk ? null : h('p', { class: 'warn' }, '⚠️ Speichern im Browser ist nicht möglich – dein Fortschritt geht beim Schließen verloren.')));
      this.root.appendChild(wrap); setTimeout(() => inp.focus(), 100);
    });
  }
  enter(first) {
    const ev = P.ensureFresh(this.p); this.save();
    this.buildShell(); this.go('home');
    if (first) setTimeout(() => this.tutorial(), 400);
    else this.dailyPopups(ev);
  }
  dailyPopups(ev) {
    const p = this.p;
    if (p.season.pending) { const s = P.claimSeason(p); this.save(); rewardPopup(`Saison ${s.from + 1} beendet – ${leagueOf(s.trophies).name}-Liga`, [P.describeReward(s.reward)]); }
    if (P.canClaimLogin(p)) setTimeout(() => this.loginPopup(), 300);
  }
  loginPopup() {
    const p = this.p; if (!P.canClaimLogin(p)) return;
    const cells = DAILY_LOGIN.map((r, i) => div('day' + (i === (p.login.streak - 1) % 7 ? ' now' : i < (p.login.streak - 1) % 7 ? ' past' : '') + (r.big ? ' big' : ''), h('b', null, 'Tag ' + (i + 1)), h('span', null, P.describeReward(r))));
    const m = modal(div('login', h('p', null, `Du bist seit ${p.login.streak} Tag(en) dabei!`), div('days', cells), btn('Abholen', () => { const r = P.claimLogin(p); this.save(); m.close(); rewardPopup('Tagesbelohnung', [P.describeReward(r)]); }, 'green big')), { title: '📅 Tägliche Belohnung', noClose: true });
  }
  tutorial() {
    const steps = [
      ['Willkommen!', 'Du steuerst einen Brawler und kämpfst mit Bots in kurzen Matches. Besiege Gegner, erfülle Ziele und sammle Trophäen.'],
      ['Steuerung (Computer)', 'WASD bewegen · Maus zielen · linke Maustaste schießen · Leertaste oder rechte Maustaste = Super · Q Gadget · E Hypercharge · T Emote-Rad · Esc Pause.'],
      ['Steuerung (Handy)', 'Linker Daumen: bewegen. Rechts: Angriff und Super – ziehen zum Zielen, kurz tippen zielt automatisch auf den nächsten Gegner.'],
      ['Büsche & Wände', 'In Büschen bist du versteckt. Kisten und manche Wände lassen sich zerstören. Teleporter und Sprungfelder bringen dich schnell voran.'],
      ['Fortschritt', 'Mit Münzen und Kraftpunkten verbesserst du Brawler (Gadgets ab Stufe 4, Star Powers ab 7, Hypercharge ab 9). Aufgaben, Trophäenpfad und Battle Pass liefern Belohnungen.'],
    ];
    let i = 0; const body = div('tut'); const m = modal(body, { title: '🎓 Kurzanleitung', noClose: true });
    const draw = () => { body.replaceChildren(h('h3', null, steps[i][0]), h('p', null, steps[i][1]), div('row', i ? btn('Zurück', () => { i--; draw(); }, 'ghost') : null, i < steps.length - 1 ? btn('Weiter', () => { i++; draw(); }, 'blue') : btn('Zum Training', () => { m.close(); this.p.flags.tutorial = true; this.save(); this.play('training', { noRate: true }); }, 'green'), i === steps.length - 1 ? btn('Überspringen', () => { m.close(); this.p.flags.tutorial = true; this.save(); this.dailyPopups([]); }, 'ghost') : btn('Überspringen', () => { m.close(); this.dailyPopups([]); }, 'ghost'))); };
    draw();
  }

  // ---------- Rahmen ----------
  buildShell() {
    if (this.shell) this.shell.remove();
    const shell = div('shell'); this.shell = shell;
    this.menu = new Menu3D(shell);
    const top = div('topbar'); this.top = top;
    this.screenEl = div('screen'); this.nav = div('nav');
    shell.append(top, this.screenEl, this.nav); this.root.appendChild(shell);
    this.nav.append(...NAV.map(([id, ic, label]) => h('button', { class: 'nav-b', data: { id }, onclick: () => { Audio_.sfx('ui'); this.go(id); } }, h('i', null, ic), h('span', null, label), h('b', { class: 'dot hidden' }))));
    this.refreshTop(); this.refreshBrawler();
  }
  refreshBrawler() { const b = BRAWLERS[this.p.selected]; this.menu?.show(b, this.skinObj(b.id)); }
  skinObj(bid) { const sid = this.p.brawlers[bid].skin; if (!sid) return null; return this.p.customSkins[sid] || (this.p.skins[sid] ? SKIN_BY_ID[sid] : null); }
  refreshTop() {
    if (!this.top) return; const p = this.p; const tr = P.totalTrophies(p); const lg = leagueOf(tr); const need = accountXpNeed(p.level);
    this.top.replaceChildren(
      h('button', { class: 'prof', onclick: () => { Audio_.sfx('ui'); this.go('profile'); } }, this.avatar(p), div('pn', h('b', null, p.name), div('lv', `Stufe ${p.level}`, bar(p.xp, need, 'xp')))),
      div('res', this.chip('🏆', fmtN(tr), 'tro', () => this.go('path', { tab: 'road' })), this.chip(lg.icon, lg.name, 'lg', () => this.go('path', { tab: 'league' })), div('sp'), this.chip('⚡', fmtN(p.pp), 'pp'), this.chip('🪙', fmtN(p.coins), 'coins', () => this.go('shop', { tab: 'packs' })), this.chip('💎', fmtN(p.gems), 'gems', () => this.go('shop', { tab: 'packs' })),
        h('button', { class: 'chip ic', onclick: () => { Audio_.sfx('ui'); this.go('settings'); } }, '⚙️')));
    const badges = { path: P.claimableCount(p) + p.daily.list.filter((q) => q.prog >= q.n && !q.claimed).length + p.weekly.list.filter((q) => q.prog >= q.n && !q.claimed).length + (P.roadState(p).filter((r) => r.reached && !r.claimed).length), shop: P.shopOffers(p).filter((o) => o.free && !p.shop.bought[o.id]).length };
    this.nav.querySelectorAll('.nav-b').forEach((b) => { const n = badges[b.dataset.id]; const d = b.querySelector('.dot'); d.classList.toggle('hidden', !n); d.textContent = n > 99 ? '99+' : n || ''; });
  }
  chip(ic, txt, cls, on) { return h('button', { class: 'chip ' + cls, onclick: on ? () => { Audio_.sfx('ui'); on(); } : null, disabled: on ? null : true }, h('i', null, ic), txt); }
  avatar(p, size) {
    const a = h('div', { class: 'avatar' + (size ? ' ' + size : ''), style: { borderColor: this.frameColor(p) } }, h('span', null, BRAWLERS[p.look.icon]?.short?.[0] || '?'));
    const b = BRAWLERS[p.look.icon]; if (b) portrait(b, null, (u) => { if (u) { a.style.backgroundImage = `url(${u})`; a.firstChild.style.display = 'none'; } }); a.style.background = `linear-gradient(135deg,${css(b.colors.c1)},${css(b.colors.c2)})`;
    return a;
  }
  frameColor(p) { return 'var(--frame-' + p.look.frame + ',' + ({ f0: '#fff' }[p.look.frame] || '#ffd23c') + ')'; }

  // ---------- Navigation ----------
  go(id, params = {}) {
    if (!SCREENS[id]) return; Audio_.init();
    if (this.cur && this.cur !== id) this.history.push([this.cur, this.curParams]); if (this.history.length > 20) this.history.shift();
    this.cur = id; this.curParams = params; clearPortraitQueue();
    this.screenEl.replaceChildren(); this.screenEl.className = 'screen s-' + id;
    const def = SCREENS[id]; const el = def.render(this, params); if (el) this.screenEl.appendChild(el);
    const stg = typeof def.stage === 'function' ? def.stage(params) : def.stage; const need3d = !!stg; this.shell.classList.toggle('stage', need3d); this.menu.canvas.style.visibility = need3d ? 'visible' : 'hidden';
    if (need3d) { this.menu.setOffset(stg === 'left' ? 0.18 : stg === 'right' ? -0.2 : 0, stg === 'right' ? 0.27 : 0.1); this.menu.zoom = (typeof def.zoom === 'function' ? def.zoom(params) : def.zoom) || 1; this.menu.start(); } else this.menu.stop();
    const navId = def.nav || id; this.nav.querySelectorAll('.nav-b').forEach((b) => b.classList.toggle('on', b.dataset.id === navId)); this.nav.classList.toggle('hidden', !!def.hideNav);
    Audio_.stopMusic(); if (this.S.music > 0 && this.p) Audio_.playMusic('menu', 'calm');
  }
  relang() { const [c, pr] = [this.cur, this.curParams]; this.buildShell(); this.cur = null; this.history = []; this.go(c || 'home', pr); }
  back() { const prev = this.history.pop(); if (prev) { this.cur = null; this.go(prev[0], prev[1]); this.history.pop(); } else this.go('home'); }
  rerender() { const [c, pr] = [this.cur, this.curParams]; this.cur = null; this.history.pop?.(); this.go(c, pr); this.history.pop?.(); if (this.history.length && this.history[this.history.length - 1][0] === c) this.history.pop(); }

  // ---------- Spielen ----------
  eventMode() { const d = dayNum(); const pool = MODES.filter((m) => m.trophy !== 'none' && !m.coop); return pool[d % pool.length]; }
  matchCtx(extra = {}) {
    const p = this.p; const slots = p.loadout.emotes.map((id) => ({ id, glyph: EMOTE_BY_ID[id]?.glyph || '😀' }));
    return { settings: this.S, emotes: slots, glyph: (id) => EMOTE_BY_ID[id]?.glyph || PIN_BY_ID[id]?.glyph || '😀', night: dayNum() % 5 === 0 ? 0.6 : 0, ...extra };
  }
  buildCfg(modeId, o = {}) {
    const p = this.p; const skin = this.skinObj(p.selected);
    const prof = { selected: o.brawler ?? p.selected, name: p.name, brawlers: p.brawlers };
    const cfg = buildMatch(modeId, { seed: o.seed, profile: prof, arenaId: o.arenaId, diff: o.diff, custom: o.custom, customName: o.customName, boss: o.boss, pveOpts: o.pveOpts, scale: o.scale, theme: o.theme, spectate: o.spectate, skinObj: skin, opts: o.opts, allUnlocked: o.allUnlocked });
    return cfg;
  }
  async play(modeId, o = {}) {
    const mode = MODE_BY_ID[modeId]; if (!mode) return; const p = this.p;
    if (mode.minLevel > p.level) { toast(`Ab Kontostufe ${mode.minLevel} verfügbar`, 'warn'); return; }
    if (!p.brawlers[p.selected].owned && !o.spectate) { toast('Wähle zuerst einen freigeschalteten Brawler', 'warn'); this.go('brawlers'); return; }
    this.lastPlay = { modeId, o: { ...o, seed: undefined } };
    if (o.replayCfg) { this.launch(o.replayCfg, mode, o); return; }
    let cfg; try { cfg = this.buildCfg(modeId, o); } catch (e) { console.error(e); toast('Karte konnte nicht gebaut werden', 'warn'); return; }
    if (!(await this.loadingScreen(cfg, mode, o))) return;
    this.launch(cfg, mode, o);
  }
  // Online-Match (Lockstep): Konfiguration kommt aus der Lobby, gleiche Simulation auf allen Geräten
  playNet(cfg, mode, o) {
    this.lastPlay = null;
    this.launch(cfg, mode, { ...o, private: true, online: true, noRate: true, back: 'modes' });
  }
  loadingScreen(cfg, mode, o) {
    return new Promise((res) => {
      const th = THEME[cfg.arena.theme]; const names = div('ld-list'); let done = false;
      const ov = div('loading', div('ld-card', h('div', { class: 'ld-title' }, mode.icon + ' ' + t(mode.name)), h('div', { class: 'ld-sub' }, `${cfg.arena.name} · ${th?.name || ''}`), div('ld-search', o.spectate ? 'Zuschauer-Match wird vorbereitet …' : o.private ? 'Privater Raum …' : 'Suche Mitspieler …'), names, bar(0, 1, 'ld-bar'), h('p', { class: 'ld-tip' }, '💡 ' + TIPS[Math.floor(Math.random() * TIPS.length)]), btn('Abbrechen', () => { done = true; clearInterval(tick); ov.remove(); res(false); }, 'ghost')));
      this.root.appendChild(ov);
      let i = 0; const total = cfg.players.length;
      const tick = setInterval(() => {
        if (done) return; const pl = cfg.players[i++];
        if (pl) names.appendChild(h('div', { class: 'ld-p t' + pl.team }, h('b', null, pl.name), h('span', null, BRAWLERS[pl.brawler].short)));
        ov.querySelector('.ld-bar i').style.width = Math.min(100, (i / total) * 100) + '%';
        if (i > total + 1) { done = true; clearInterval(tick); setTimeout(() => { ov.remove(); res(true); }, 200); }
      }, this.S.reducedMotion ? 40 : 150);
    });
  }
  launch(cfg, mode, o) {
    this.menu.stop(); this.shell.classList.add('hidden'); Audio_.stopMusic(); disposePortraits();
    const rec = !o.spectate && !o.replay && !o.net;
    const ctx = this.matchCtx({ title: t(mode.name), rec, replay: o.replay, net: o.net || null, cb: {
      onEnd: (res, sim, recd) => { this.match = null; this.afterMatch(cfg, mode, o, res, sim, recd); },
      onQuit: (forfeit) => { this.match = null; this.afterQuit(cfg, mode, o, forfeit); },
      onVolume: (k, v) => { this.S[k] = v; this.saveSettings(); },
    } });
    if (this.S.fullscreen && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
    this.match = new Match(this.root, cfg, ctx);
    window.__match = this.match;
  }
  showShell() { this.shell.classList.remove('hidden'); this.rerender(); }
  afterQuit(cfg, mode, o, forfeit) {
    if (o.replay || o.spectate) { this.showShell(); return; }
    let d = 0; if (forfeit && !o.custom && !o.private && !o.noRate) { d = P.applyForfeit(this.p, cfg, this.p.selected); } this.p.stats.streak = forfeit ? 0 : this.p.stats.streak; this.save(); this.showShell(); if (d) toast(`Aufgegeben: ${d} 🏆`, 'warn');
  }
  afterMatch(cfg, mode, o, res, sim, rec) {
    this.showShell(); if (o.replay) { return; } if (o.spectate) { return; }
    if (o.net) for (const x of res.players) x.human = x.slot === o.net.slot; // lokaler Spieler
    const out = P.applyMatch(this.p, res, cfg, { sim, online: !!o.online, custom: !!o.custom || !!o.noRate, private: !!o.private, campaignId: o.campaignId, eventBonus: this.eventMode().id === mode.id });
    if (!out) return; this.pendingRec = rec; this.save();
    if (o.tournament) o.tournament(out, res);
    this.results(cfg, mode, o, res, out, rec);
  }
  results(cfg, mode, o, res, out, rec) {
    const p = this.p; const me = res.players.find((x) => x.human); const win = out.win; const b = BRAWLERS[me.brawler];
    Audio_.jingle(win ? 'win' : out.draw ? 'draw' : 'lose');
    const head = div('rs-head ' + (win ? 'win' : out.draw ? 'draw' : 'lose'), h('div', { class: 'rs-title' }, mode.trophy === 'place' && me.place ? `Platz ${me.place}` : win ? 'SIEG!' : out.draw ? 'UNENTSCHIEDEN' : 'NIEDERLAGE'), h('div', { class: 'rs-sub' }, `${mode.icon} ${t(mode.name)} · ${res.extra?.score ? '' : ''}${fmtTime(res.time || 0)}`));
    const rw = div('rs-rewards');
    const R = (ic, v, cls = '') => v ? h('div', { class: 'rw ' + cls }, h('i', null, ic), h('b', null, (typeof v === 'number' && v > 0 ? '+' : '') + v)) : null;
    rw.append(R('🏆', out.trophies, out.trophies < 0 ? 'neg' : ''), R('🪙', out.coins), R('✨', out.xp), R('⚡', out.pp), R('🎫', out.pass));
    const ml = masteryLevel(p.brawlers[me.brawler].mastery);
    const mast = div('rs-mast', h('b', null, `${b.name} · Mastery ${MASTERY_TITLES[ml.level]}`), bar(ml.into, ml.need, 'mast', `+${out.mastery}`));
    const grp = (team) => res.players.filter((x) => x.team === team);
    const teams = [...new Set(res.players.map((x) => x.team))];
    const rows = (list) => list.map((x) => div('rs-row' + (x.human ? ' me' : '') + (res.mvp === x.slot ? ' mvp' : ''), h('span', { class: 'nm' }, (res.mvp === x.slot ? '⭐ ' : '') + x.name), h('span', { class: 'br' }, BRAWLERS[x.brawler].short), h('span', null, `⚔️ ${x.stats.kills}`), h('span', null, `💥 ${fmtN(Math.round(x.stats.dmg))}`), h('span', null, `💚 ${fmtN(Math.round(x.stats.heal))}`)));
    const table = div('rs-table', mode.trophy === 'place' || teams.length > 4 ? rows([...res.players].sort((a, c) => (a.place || 99) - (c.place || 99)).slice(0, 10)) : teams.map((tm) => div('rs-team t' + tm, h('div', { class: 'rs-th' }, tm === me.team ? 'Dein Team' : 'Gegner'), rows(grp(tm)))));
    const extra = div('rs-extra');
    out.levelUps.forEach((u) => extra.appendChild(div('rs-note up', `⬆️ Kontostufe ${u.level}! ${P.describeReward(u.reward)}`)));
    if (out.masteryUp) extra.appendChild(div('rs-note up', `🎖️ ${b.name}: Mastery ${MASTERY_TITLES[out.masteryUp]}`));
    out.newDone.forEach((n) => extra.appendChild(div('rs-note', `${n.icon} ${n.type}: ${n.name}`)));
    if (out.campaign) extra.appendChild(div('rs-note up', 'Kampagne: ' + '★'.repeat(out.campaign) + '☆'.repeat(3 - out.campaign)));
    const next = [];
    if (rec && rec.inputs.length > 4 && !o.custom) next.push(btn('🎬 Replay speichern', (e) => { this.saveReplay(cfg, mode, win, rec); e.target.disabled = true; }, 'ghost'));
    next.push(btn('Menü', () => { ov.remove(); this.go(o.back || 'home'); }, 'blue'));
    if (win && o.nextCampaign != null) next.push(btn('Nächste Mission ▶', () => { ov.remove(); this.playCampaign(o.nextCampaign); }, 'green big'));
    else if (!o.net) next.push(btn('Nochmal', () => { ov.remove(); this.play(this.lastPlay.modeId, this.lastPlay.o); }, 'green big'));
    const ov = div('results', div('rs-card', head, div('rs-hero', h('div', { class: 'rs-b' }, b.name), rw), mast, table, extra, div('row', next)));
    this.root.appendChild(ov); this.refreshTop();
  }
  saveReplay(cfg, mode, win, rec) {
    const p = this.p; const r = { id: Date.now().toString(36), t: Date.now(), mode: mode.id, win, brawler: p.selected, cfg: rec.cfg, inputs: rec.inputs, human: rec.human, dur: rec.inputs.at(-1)?.[0] || 0 };
    p.replays.unshift(r); while (p.replays.length > 6) p.replays.pop(); p.stats.replaysSaved++; this.save(); toast('Replay gespeichert ✓');
  }
  playReplay(r) { this.play(r.mode, { replay: { inputs: r.inputs, human: r.human }, replayCfg: r.cfg, seedFix: true }); }
  playCampaign(id) {
    const m = CAMPAIGN[id]; if (!m) return; const nextId = id + 1 < CAMPAIGN.length ? id + 1 : null;
    return this.play(m.mode, { campaignId: id, theme: m.theme, pveOpts: m.opts, scale: m.scale, boss: m.opts.boss, nextCampaign: nextId, back: 'campaign', seed: 1000 + id, noRate: true });
  }
}
