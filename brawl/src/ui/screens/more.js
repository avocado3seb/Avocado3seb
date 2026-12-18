// Mehr-Menü, Einstellungen, Profil, Replays, Kampagne
import { h, div, btn, tabs, modal, toast, bar, fmtN, promptDlg, confirmDlg, css, rewardPopup } from '../dom.js';
import { BRAWLERS, masteryLevel, MASTERY_TITLES } from '../../data/brawlers.js';
import { TITLES, BANNERS, FRAMES, BADGES, CAMPAIGN, leagueOf, accountXpNeed } from '../../data/meta.js';
import { MODE_BY_ID } from '../../data/modes.js';
import { THEME } from '../../data/world.js';
import { DEFAULT_KEYS, KEY_LABELS, isTouchDevice } from '../../controls.js';
import { Audio_ } from '../../audio.js';
import { setLang } from '../../i18n.js';
import { exportProfile, importProfile, listProfiles, switchProfile, deleteProfile, newProfile, saveProfile, restoreBackup, hasBackup, resetAll, DEFAULT_SETTINGS } from '../../meta/save.js';
import * as P from '../../meta/progress.js';
import { fmtTime } from '../../util.js';
import { portrait } from '../menu3d.js';
import { isAdmin, adminLogin, adminLogout, isAdminName, ADMIN_ACTIONS, ADMIN_NAME } from '../../meta/admin.js';

export const more = {
  nav: 'more',
  render(app) {
    const T = (ic, label, to, params) => h('button', { class: 'mtile', onclick: () => { Audio_.sfx('ui'); app.go(to, params); } }, h('i', null, ic), h('b', null, label));
    return div('screen-pane more', h('h2', null, 'Mehr'), div('mgrid', T('📜', 'Kampagne', 'campaign'), T('🛠️', 'Karten-Editor', 'editor'), T('🎨', 'Skin-Editor', 'skinEditor'), T('🎬', 'Replays', 'replays'), T('🧑', 'Profil', 'profile'), T('📰', 'News & Patchnotes', 'news'), T('❓', 'Hilfe & FAQ', 'help'), T('🎯', 'Training', 'home'), T('⚙️', 'Einstellungen', 'settings')),
      h('p', { class: 'ver' }, 'Brawl Arena · Version 1.0.0 · läuft komplett im Browser'));
  },
};

// ---------- Einstellungen ----------
export const settings = {
  nav: 'more', hideNav: false,
  render(app, params = {}) {
    const S = app.S; const tab = params.tab || app.setTab || 'audio'; app.setTab = tab; const root = div('screen-pane settings');
    root.append(div('pane-head', btn('◀', () => app.back(), 'ghost small'), h('h2', null, 'Einstellungen')), tabs([['audio', '🔊 Ton'], ['gfx', '🖥️ Grafik'], ['ctrl', '🎮 Steuerung'], ['game', '🎲 Spiel'], ['data', '💾 Daten']], tab, (t) => app.go('settings', { tab: t }), 'scroll'));
    const body = div('set-body'); root.appendChild(body);
    const save = () => { app.saveSettings(); app.applyAudio(); };
    const row = (label, el, hint) => div('srow', h('label', null, label, hint ? h('small', null, hint) : null), el);
    const slider = (k, label) => row(label, h('input', { type: 'range', min: 0, max: 100, value: Math.round((S[k] ?? 1) * 100), oninput: (e) => { S[k] = e.target.value / 100; save(); } }));
    const toggle = (k, label, hint, after) => row(label, h('input', { type: 'checkbox', class: 'sw', checked: !!S[k], onchange: (e) => { S[k] = e.target.checked; save(); after?.(); } }), hint);
    const select = (k, label, opts, after) => row(label, h('select', { class: 'sel', onchange: (e) => { S[k] = e.target.value; save(); after?.(); } }, opts.map(([v, l]) => h('option', { value: v, selected: v === S[k] }, l))));
    if (tab === 'audio') body.append(slider('master', 'Gesamtlautstärke'), slider('music', 'Musik'), slider('sfx', 'Effekte'), slider('voice', 'Stimmen'), toggle('muted', 'Stumm schalten'), row('Test', btn('🔊 Ton testen', () => { Audio_.init(); Audio_.sfx('super'); Audio_.voice(BRAWLERS[app.p.selected].voice); }, 'blue small')));
    if (tab === 'gfx') body.append(select('quality', 'Grafikqualität', [['low', 'Niedrig (schnell)'], ['medium', 'Mittel'], ['high', 'Hoch']]), select('viewMode', 'Kamera', [['angled', 'Schräg (3D)'], ['top', 'Von oben']]), toggle('showFps', 'FPS anzeigen'), toggle('minimap', 'Minimap anzeigen'), toggle('damageNumbers', 'Schadenszahlen'), toggle('reducedMotion', 'Weniger Bewegung', 'Kürzere Animationen', () => document.documentElement.classList.toggle('reduced', S.reducedMotion)), toggle('bigText', 'Große Schrift', null, () => document.documentElement.classList.toggle('big-text', S.bigText)), row('Schüttel-Effekt', h('input', { type: 'range', min: 0, max: 100, value: S.shake * 100, oninput: (e) => { S.shake = e.target.value / 100; save(); } })),
      row('Vollbild', btn('⛶ Vollbild umschalten', () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => toast('Vollbild nicht möglich')); }, 'blue small')));
    if (tab === 'ctrl') {
      body.append(select('controls', 'Eingabegerät', [['auto', 'Automatisch'], ['touch', 'Touch (Handy)'], ['keyboard', 'Tastatur & Maus']]), toggle('aimLine', 'Ziellinie anzeigen'), toggle('autoAim', 'Auto-Zielen', 'Kurzes Tippen zielt auf nächsten Gegner'), toggle('vibration', 'Vibration', 'nur auf Geräten mit Vibration'), row('Touch-Größe', h('input', { type: 'range', min: 70, max: 140, value: (S.touchScale || 1) * 100, oninput: (e) => { S.touchScale = e.target.value / 100; save(); } })));
      const keys = S.keys || { ...DEFAULT_KEYS }; const kg = div('keys'); body.appendChild(h('h3', null, 'Tastenbelegung'));
      Object.keys(KEY_LABELS).forEach((k) => { const b = h('button', { class: 'keybtn', onclick: () => { b.textContent = 'Taste drücken …'; const f = (e) => { e.preventDefault(); e.stopPropagation(); S.keys = { ...(S.keys || DEFAULT_KEYS), [k]: e.code }; save(); window.removeEventListener('keydown', f, true); b.textContent = e.code.replace('Key', ''); }; window.addEventListener('keydown', f, true); } }, (keys[k] || '').replace('Key', '')); kg.appendChild(row(KEY_LABELS[k], b)); });
      kg.appendChild(row('Zurücksetzen', btn('Standard', () => { S.keys = null; save(); app.rerender(); }, 'ghost small'))); body.appendChild(kg);
      body.appendChild(h('p', { class: 'hint' }, 'Maus: linke Taste = Angriff · rechte Taste/Leertaste = Super · 1–6 = Emotes. Gamepad: Sticks, RT/A Angriff, B Super, X Gadget, Y Hypercharge.'));
    }
    if (tab === 'game') body.append(select('lang', 'Sprache', [['de', 'Deutsch'], ['en', 'English']], () => { setLang(S.lang); app.relang(); }), row('Name ändern', btn('✏️ ' + app.p.name, async () => { const n = await promptDlg('Neuer Name:', app.p.name, 14); if (n) { app.p.name = n; app.save(); app.rerender(); } }, 'blue small')), row('Anleitung', btn('🎓 Anzeigen', () => app.tutorial(), 'ghost small')), adminRow(app));
    if (tab === 'data') dataTab(app, body);
    return root;
  },
};
function dataTab(app, body) {
  const p = app.p; const prof = listProfiles();
  body.append(div('srow', h('label', null, 'Speicherstand', h('small', null, 'Wird automatisch im Browser gespeichert (localStorage). Sichere ihn zusätzlich als Text.')), div('row', btn('📤 Exportieren', () => { const txt = exportProfile(p); const m = modal(div('exp', h('p', null, 'Kopiere diesen Text oder lade ihn als Datei herunter:'), h('textarea', { class: 'inp area', readonly: true }, txt), div('row', btn('Kopieren', () => { navigator.clipboard?.writeText(txt).then(() => toast('Kopiert ✓')).catch(() => toast('Kopieren nicht möglich')); }, 'blue'), btn('Als Datei', () => { const a = h('a', { href: URL.createObjectURL(new Blob([txt], { type: 'text/plain' })), download: `brawl-${p.name}.txt` }); a.click(); }, 'green'))), { title: 'Export' }); }, 'blue small'),
    btn('📥 Importieren', () => { const ta = h('textarea', { class: 'inp area', placeholder: 'BRAWL1.… einfügen' }); const m = modal(div('exp', ta, div('row', btn('Aus Datei …', () => { const f = h('input', { type: 'file', accept: '.txt,text/plain' }); f.onchange = async () => { ta.value = await f.files[0].text(); }; f.click(); }, 'ghost'), btn('Importieren', () => { try { const np = importProfile(ta.value, true); m.close(); app.p = switchProfile(np.id) || np; app.enter(); toast('Spielstand importiert ✓', 'good'); } catch (e) { toast(e.message, 'warn'); } }, 'green'))), { title: 'Import' }); }, 'blue small'),
    hasBackup(p.id) ? btn('♻️ Letztes Backup', async () => { if (await confirmDlg('Auf das automatische Backup zurücksetzen? Aktueller Stand geht verloren.')) { const r = restoreBackup(p.id); if (r) { app.p = r; app.enter(); toast('Backup geladen'); } } }, 'ghost small') : null)));
  body.append(div('srow col', h('label', null, 'Profile'), prof.map((x) => div('prow' + (x.id === p.id ? ' on' : ''), h('b', null, x.name + (x.guest ? ' (Gast)' : '')), h('small', null, `Stufe ${x.level} · 🏆 ${fmtN(x.trophies)}`), x.id === p.id ? h('span', null, 'aktiv') : btn('Wechseln', () => { app.p = switchProfile(x.id); app.enter(); }, 'blue small'), x.id === p.id ? null : btn('🗑', async () => { if (await confirmDlg(`Profil ${x.name} löschen?`)) { deleteProfile(x.id); app.rerender(); } }, 'red small'))), btn('➕ Neues Profil', async () => { const n = await promptDlg('Name des neuen Profils:', '', 14); if (!n) return; const np = newProfile(n); saveProfile(np); app.p = np; app.enter(); }, 'green small')));
  body.append(div('srow', h('label', null, 'Einstellungen zurücksetzen'), btn('Standard', () => { Object.assign(app.S, DEFAULT_SETTINGS); app.saveSettings(); app.applyAudio(); setLang('de'); app.rerender(); }, 'ghost small')), div('srow', h('label', null, 'Alles löschen', h('small', null, 'Löscht alle Profile unwiderruflich.')), btn('🗑 Alles löschen', async () => { if (await confirmDlg('WIRKLICH alle Spielstände löschen?', 'Löschen')) { resetAll(); location.reload(); } }, 'red small')));
}

// ---------- Profil ----------
export const profile = {
  nav: 'more',
  render(app, params = {}) {
    const p = app.p; const tr = P.totalTrophies(p); const lg = leagueOf(tr); const tab = params.tab || 'stats'; const root = div('screen-pane profile');
    const titleName = TITLES.find((t) => t.id === p.look.title)?.name; const ban = BANNERS.find((b) => b.id === p.look.banner);
    root.append(div('prof-card', div('pbanner'), div('ph', app.avatar(p, 'big'), div('pi', h('h2', null, p.name), h('div', { class: 'ptitle' }, titleName), h('small', null, `Stufe ${p.level} · ${lg.icon} ${lg.name} · 🏆 ${fmtN(tr)}`)))));
    const pb = root.querySelector('.pbanner'); pb.style.background = `linear-gradient(110deg,${ban.c1},${ban.c2})`;
    root.append(tabs([['stats', 'Statistik'], ['look', 'Aussehen'], ['hist', 'Verlauf']], tab, (t) => app.go('profile', { tab: t }), 'sub'));
    const body = div('prof-body'); root.appendChild(body);
    if (tab === 'stats') {
      const s = p.stats; const owned = P.nBrawlersOwned(p); const wr = s.matches ? Math.round((s.wins / s.matches) * 100) : 0; const best = [...BRAWLERS].sort((a, b) => p.brawlers[b.id].highest - p.brawlers[a.id].highest)[0];
      const items = [['Matches', s.matches], ['Siege', `${s.wins} (${wr} %)`], ['Besiegte Gegner', s.kills], ['Gesamtschaden', fmtN(s.dmg)], ['Geheilt', fmtN(s.heal)], ['Supers', s.supers], ['Gadgets', s.gadgets], ['Hyperchargen', s.hypers], ['Tore', s.goals], ['Bosse besiegt', s.bossKills], ['Beste Serie', s.bestStreak], ['MVPs', s.mvps], ['Spielzeit', s.playMin + ' Min'], ['Brawler', `${owned}/100`], ['Bester Brawler', `${best.name} 🏆${p.brawlers[best.id].highest}`], ['Kampagne', `${Object.keys(p.campaign.done).length}/50`]];
      body.appendChild(div('pstats', items.map(([k, v]) => div('ps', h('small', null, k), h('b', null, v)))));
      body.appendChild(div('row', btn('Brawler-Icon ändern', () => pickIcon(app), 'blue small')));
    }
    if (tab === 'look') {
      const sel = (title, list, owned, key, render) => div('look-sec', h('h3', null, title), div('look-grid', list.map((x) => h('button', { class: 'lk' + (p.look[key] === x.id ? ' on' : '') + (owned[x.id] ? '' : ' locked'), onclick: () => { if (!owned[x.id]) { buyCosmetic(app, key, x); return; } P.setLook(p, key, x.id); app.save(); app.rerender(); } }, render(x), owned[x.id] ? null : h('em', null, x.locked ? '🪙 ' + cosCost(key, x) : '')))));
      body.append(sel('Titel', TITLES, p.titles, 'title', (x) => h('span', null, x.name)), sel('Banner', BANNERS, p.banners, 'banner', (x) => h('i', { class: 'bn', style: { background: `linear-gradient(110deg,${x.c1},${x.c2})` } })), sel('Rahmen', FRAMES, p.frames, 'frame', (x) => h('i', { class: 'fr', style: { borderColor: x.color } })));
    }
    if (tab === 'hist') body.appendChild(div('hist', p.recent.length ? p.recent.map((r) => div('hrow ' + (r.win ? 'w' : r.draw ? 'd' : 'l'), h('b', null, r.win ? 'Sieg' : r.draw ? 'Remis' : 'Niederlage'), h('span', null, MODE_BY_ID[r.mode]?.icon + ' ' + MODE_BY_ID[r.mode]?.name), h('span', null, BRAWLERS[r.brawler].short), h('span', null, r.trophies ? (r.trophies > 0 ? '+' : '') + r.trophies + ' 🏆' : ''))) : [div('empty', 'Noch keine Matches gespielt.')]));
    return root;
  },
};
const cosCost = (key, x) => ({ title: 1500, banner: 800, frame: 2000 }[key]);
function buyCosmetic(app, key, x) {
  const c = cosCost(key, x); const kind = key; const r = P.unlockCosmetic(app.p, kind, x.id, c);
  if (r === true) { app.save(); toast('Freigeschaltet!', 'good'); app.rerender(); } else toast(r + ` (🪙 ${c})`, 'warn');
}
function pickIcon(app) {
  const g = div('pick-grid'); const m = modal(g, { title: 'Icon wählen', wide: true });
  BRAWLERS.filter((b) => app.p.brawlers[b.id].owned).forEach((b) => { const c = h('button', { class: 'pk', onclick: () => { app.p.look.icon = b.id; app.save(); m.close(); app.rerender(); } }, h('div', { class: 'pk-img' }), h('b', null, b.short)); portrait(b, null, (u) => { if (u) c.firstChild.style.backgroundImage = `url(${u})`; }); g.appendChild(c); });
}

// ---------- Replays ----------
export const replays = {
  nav: 'more',
  render(app) {
    const p = app.p; const root = div('screen-pane replays');
    root.append(div('pane-head', btn('◀', () => app.back(), 'ghost small'), h('h2', null, 'Replays'), h('small', null, 'Nach einem Match kannst du es speichern.')));
    const list = div('rp-list'); if (!p.replays.length) list.appendChild(div('empty', 'Keine gespeicherten Replays.'));
    p.replays.forEach((r, i) => list.appendChild(div('rp', h('b', null, `${MODE_BY_ID[r.mode]?.icon} ${MODE_BY_ID[r.mode]?.name}`), h('span', null, BRAWLERS[r.brawler].name), h('span', { class: r.win ? 'w' : 'l' }, r.win ? 'Sieg' : 'Niederlage'), h('small', null, new Date(r.t).toLocaleString('de')), btn('▶ Ansehen', () => app.playReplay(r), 'green small'), btn('🗑', () => { p.replays.splice(i, 1); app.save(); app.rerender(); }, 'red small'))));
    root.append(list); return root;
  },
};

// ---------- Kampagne ----------
export const campaign = {
  nav: 'home',
  render(app) {
    const p = app.p; const root = div('screen-pane campaign'); const done = Object.keys(p.campaign.done).length;
    root.append(div('pane-head', btn('◀', () => app.back(), 'ghost small'), h('h2', null, `Kampagne ${done}/50`), h('small', null, 'Meistere 50 Missionen in 5 Kapiteln. Bis zu 3 Sterne je Mission.')));
    for (let ch = 1; ch <= 5; ch++) {
      const sec = div('chap', h('h3', null, `Kapitel ${ch}`)); const grid = div('cm-grid');
      CAMPAIGN.filter((m) => m.chapter === ch).forEach((m) => { const open = P.campaignUnlocked(p, m.id); const st = p.campaign.done[m.id] || 0; const th = THEME[m.theme];
        grid.appendChild(h('button', { class: 'cm' + (open ? '' : ' locked') + (st ? ' done' : ''), style: { '--c': th.floor[0] }, onclick: () => { if (!open) { toast('Schließe zuerst die vorherige Mission ab', 'warn'); return; } missionDlg(app, m); } }, h('b', null, m.title), h('span', null, '★'.repeat(st) + '☆'.repeat(3 - st)), open ? null : h('em', null, '🔒'))); });
      sec.appendChild(grid); root.appendChild(sec);
    }
    return root;
  },
};
function missionDlg(app, m) {
  const mm = modal(div('mission', h('p', null, m.desc), h('small', null, `Belohnung (erstmalig): ${P.describeReward(m.reward)}`), h('small', null, `Gegnerstärke ×${m.scale.toFixed(1)} · Sterne: Sieg · max. 1 Tod · schneller Sieg/viel Leben`), btn('Mission starten', () => { mm.close(); app.playCampaign(m.id); }, 'green big')), { title: m.title });
}

// Admin (nur Spielername Avocado3seb + Code)
function adminRow(app) {
  const row = (l, ...k) => div('srow', h('label', null, l), ...k);
  if (isAdmin(app.p)) return row('👑 Admin', btn('Admin-Panel', () => adminPanel(app), 'blue small'), btn('Abmelden', () => { adminLogout(); app.rerender(); toast('Admin abgemeldet'); }, 'ghost small'));
  return row('Admin', btn('🔑 Anmelden', async () => {
    if (!isAdminName(app.p.name)) { toast(`Admin gibt es nur für den Spielernamen ${ADMIN_NAME}`, 'warn'); return; }
    const c = await promptDlg('Admin-Code:', '', 40); if (!c) return;
    if (await adminLogin(app.p, c)) { app.save(); toast('👑 Admin aktiviert'); app.rerender(); } else toast('Falscher Code', 'warn');
  }, 'ghost small'));
}
export function adminPanel(app) {
  const p = app.p; const list = div('adm');
  list.append(h('p', { class: 'hint' }, 'Gilt nur für deinen lokalen Spielstand – in Online-Matches gibt es keine Vorteile.'));
  ADMIN_ACTIONS.forEach(([label, fn]) => list.append(btn(label, () => { fn(p); app.save(); app.refreshTop?.(); toast('✓ ' + label); }, 'blue')));
  modal(list, { title: '👑 Admin-Panel', cls: 'adm-modal' });
}
