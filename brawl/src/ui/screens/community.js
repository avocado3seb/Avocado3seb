// Community (simuliert): Freunde, Clan, Ranglisten, Turniere, News, Hilfe
import { h, div, btn, tabs, modal, toast, bar, fmtN, promptDlg, confirmDlg, rewardPopup, css } from '../dom.js';
import { BRAWLERS } from '../../data/brawlers.js';
import { fakePlayer, CLAN_NAMES, BOT_NAMES } from '../../data/social.js';
import { NEWS, PATCH_NOTES, FAQ, TIPS, leagueOf } from '../../data/meta.js';
import { MODE_BY_ID } from '../../data/modes.js';
import { portrait } from '../menu3d.js';
import { RNG, hashStr, dayNum } from '../../util.js';
import { Audio_ } from '../../audio.js';
import * as P from '../../meta/progress.js';

const NOTE = div('sim-note', '🔌 Hinweis: Dieses Spiel läuft komplett offline im Browser. Spieler, Freunde, Clans und Ranglisten hier sind simuliert – es gibt keine echten Online-Verbindungen.');
const tagOf = (i) => '#' + (hashStr('t' + i) % 0xfffff).toString(36).toUpperCase().padStart(4, '0');

export const social = {
  nav: 'social',
  render(app, params = {}) {
    const tab = params.tab || app.socTab || 'friends'; app.socTab = tab; const root = div('screen-pane social');
    root.append(tabs([['friends', '👥 Freunde'], ['clan', '🛡️ Clan'], ['rank', '📊 Ranglisten'], ['events', '🏟️ Turnier']], tab, (t) => app.go('social', { tab: t }), 'scroll'), NOTE.cloneNode(true));
    const body = div('soc-body'); root.appendChild(body); ({ friends, clan, rank, events: eventsTab }[tab])(app, body); return root;
  },
};
function friendRow(app, f) {
  const pl = fakePlayer(f); const on = (hashStr('on' + f + Math.floor(Date.now() / 600000)) % 3) === 0; const b = BRAWLERS[pl.brawler]; const img = div('fr-img'); portrait(b, null, (u) => { if (u) img.style.backgroundImage = `url(${u})`; });
  return div('fr', img, div('fr-i', h('b', null, pl.name), h('small', null, `${tagOf(f)} · 🏆 ${fmtN(pl.trophies)} · ${b.short}`)), h('span', { class: 'on ' + (on ? 'y' : 'n') }, on ? '● online' : '○ offline'),
    btn('Einladen', () => { toast(`Einladung an ${pl.name} gesendet (simuliert) – Raumcode wird erstellt`); app.go('modes'); }, 'blue small'), btn('✕', async () => { if (await confirmDlg(`${pl.name} entfernen?`)) { app.p.friends = app.p.friends.filter((x) => x !== f); app.save(); app.rerender(); } }, 'ghost small'));
}
function friends(app, body) {
  const p = app.p; if (!p.friends.length) { const r = new RNG(hashStr(p.id)); for (let i = 0; i < 5; i++) p.friends.push(r.int(900) + 10); app.save(); }
  body.appendChild(div('fr-add', h('b', null, 'Dein Spielercode: '), h('code', null, '#' + (hashStr(p.id) % 0xfffff).toString(36).toUpperCase().padStart(4, '0')), btn('Freund hinzufügen', async () => { const v = await promptDlg('Spielercode oder Name eines Freundes:', '#', 12); if (!v) return; const id = 10 + (hashStr(v.toLowerCase()) % 990); if (!p.friends.includes(id)) { p.friends.push(id); app.save(); toast('Freund hinzugefügt (simuliert)'); app.rerender(); } else toast('Schon in der Liste'); }, 'green small')));
  body.appendChild(div('fr-list', p.friends.map((f) => friendRow(app, f))));
}
// ---- Clan ----
const CHAT = ['Wer spielt Juwelenjagd?', 'GG! 👏', 'Bin gleich da', 'Hat jemand einen Tipp für den Boss?', 'Neue Saison, neue Ziele!', 'Wer macht Showdown?', 'Mein Super war perfekt getimed 😎', 'Brawl-Ball ist so spannend', 'Suche Teampartner', 'Danke fürs Mitspielen!'];
function clanData(name) { const r = new RNG(hashStr('clan' + name)); return { name, members: 8 + r.int(42), trophies: 20000 + r.int(900000), req: r.int(6) * 500, desc: ['Freundlich & aktiv', 'Nur für Profis', 'Familie & Spaß', 'Täglich dabei', 'Casual Spieler'][r.int(5)] }; }
function clan(app, body) {
  const p = app.p;
  if (!p.clan) {
    body.appendChild(div('clan-top', h('b', null, 'Du bist in keinem Clan.'), btn('Clan gründen (🪙 1000)', async () => { const n = await promptDlg('Clan-Name:', '', 16); if (!n) return; if (p.coins < 1000) { toast('Nicht genug Münzen', 'warn'); return; } p.coins -= 1000; p.clan = { name: n, role: 'Präsident', joined: Date.now(), xp: 0, msgs: [] }; app.save(); app.rerender(); }, 'green small')));
    body.appendChild(div('clan-list', CLAN_NAMES.map((n) => { const c = clanData(n); const ok = P.totalTrophies(p) >= c.req; return div('cl', h('b', null, c.name), h('small', null, `${c.desc} · 👥 ${c.members}/50 · 🏆 ${fmtN(c.trophies)} · ab ${fmtN(c.req)} 🏆`), btn(ok ? 'Beitreten' : '🔒', () => { if (!ok) { toast('Zu wenige Trophäen', 'warn'); return; } p.clan = { name: n, role: 'Mitglied', joined: Date.now(), xp: 0, msgs: [] }; app.save(); app.rerender(); }, ok ? 'blue small' : 'dim small')); })));
    return;
  }
  const c = clanData(p.clan.name); const lvl = 1 + Math.floor(p.clan.xp / 500);
  body.appendChild(div('clan-top', h('h3', null, '🛡️ ' + p.clan.name), h('span', null, `${p.clan.role} · Clanstufe ${lvl}`), bar(p.clan.xp % 500, 500, 'xp', `${p.clan.xp % 500}/500`), btn('Spenden 🪙 200', () => { if (p.coins < 200) { toast('Nicht genug Münzen', 'warn'); return; } p.coins -= 200; p.clan.xp += 100; p.pp += 20; app.save(); toast('Danke für die Spende! +20 ⚡', 'good'); app.rerender(); }, 'gold small'), btn('Verlassen', async () => { if (await confirmDlg('Clan wirklich verlassen?')) { p.clan = null; app.save(); app.rerender(); } }, 'red small')));
  const r = new RNG(hashStr('cm' + p.clan.name)); const members = Array.from({ length: Math.min(12, c.members) }, (_, i) => fakePlayer(100 + r.int(800)));
  const chat = div('chat'); const msgs = p.clan.msgs; const base = Math.floor(Date.now() / 3600000);
  const seed = [...Array(6)].map((_, i) => ({ n: members[i % members.length].name, t: CHAT[(hashStr('cc' + p.clan.name + base + i)) % CHAT.length] }));
  [...seed, ...msgs].forEach((m) => chat.appendChild(div('msg' + (m.me ? ' me' : ''), h('b', null, (m.me ? p.name : m.n) + ': '), m.t)));
  const inp = h('input', { class: 'inp', placeholder: 'Nachricht …', maxlength: 80 }); const send = () => { const v = inp.value.trim(); if (!v) return; msgs.push({ me: true, t: v }); if (msgs.length > 30) msgs.shift(); chat.appendChild(div('msg me', h('b', null, p.name + ': '), v)); inp.value = ''; app.save(); setTimeout(() => { const m = members[Math.floor(Math.random() * members.length)]; chat.appendChild(div('msg', h('b', null, m.name + ': '), CHAT[Math.floor(Math.random() * CHAT.length)])); chat.scrollTop = 1e6; }, 1200); chat.scrollTop = 1e6; };
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });
  body.appendChild(div('clan-cols', div('members', h('b', null, 'Mitglieder'), members.map((m, i) => div('mem', h('span', null, `${i + 1}. ${m.name}`), h('small', null, '🏆 ' + fmtN(m.trophies))))), div('chatbox', h('b', null, 'Clan-Chat (simuliert)'), chat, div('row', inp, btn('Senden', send, 'blue small')))));
  setTimeout(() => { chat.scrollTop = 1e6; }, 20);
}
// ---- Ranglisten ----
let RANK = null; const rankList = () => RANK ||= Array.from({ length: 1500 }, (_, i) => fakePlayer(i)).sort((a, b) => b.trophies - a.trophies);
function rank(app, body) {
  const p = app.p; const st = app.rankSt ||= { kind: 'players', b: 0 }; const tr = P.totalTrophies(p);
  body.appendChild(tabs([['players', 'Spieler'], ['brawler', 'Brawler'], ['clans', 'Clans']], st.kind, (k) => { st.kind = k; app.rerender(); }, 'sub'));
  const list = div('rank-list'); body.appendChild(list);
  const row = (i, name, sub, val, me) => div('rk' + (me ? ' me' : '') + (i < 3 ? ' top' : ''), h('b', { class: 'pos' }, i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1), h('span', { class: 'nm' }, name), h('small', null, sub), h('b', { class: 'val' }, val));
  if (st.kind === 'players') {
    const L = rankList(); const myPos = L.filter((x) => x.trophies > tr).length; const total = 1500;
    list.appendChild(row(myPos, p.name + ' (Du)', leagueOf(tr).name, '🏆 ' + fmtN(tr), true));
    L.slice(0, 100).forEach((x, i) => list.appendChild(row(i, x.name, `${BRAWLERS[x.brawler].short} · ${leagueOf(x.trophies).name}`, '🏆 ' + fmtN(x.trophies))));
    body.insertBefore(h('small', { class: 'cnt' }, `Deine Platzierung: ${myPos + 1} von ${total} simulierten Spielern`), list);
  } else if (st.kind === 'brawler') {
    body.insertBefore(h('select', { class: 'sel', onchange: (e) => { st.b = +e.target.value; app.rerender(); } }, BRAWLERS.map((b) => h('option', { value: b.id, selected: b.id === st.b }, b.name))), list);
    const b = BRAWLERS[st.b]; const mine = p.brawlers[st.b].trophies; const r = new RNG(hashStr('br' + st.b));
    const L = Array.from({ length: 100 }, (_, i) => ({ name: BOT_NAMES[(i * 17 + st.b * 3) % BOT_NAMES.length], v: Math.round(1500 + (1 - i / 100) ** 1.6 * 2200 + r.int(200)) })).sort((a, c) => c.v - a.v);
    list.appendChild(row(L.filter((x) => x.v > mine).length, p.name + ' (Du)', b.name, '🏆 ' + mine, true)); L.forEach((x, i) => list.appendChild(row(i, x.name, b.name, '🏆 ' + x.v)));
  } else {
    CLAN_NAMES.map((n) => clanData(n)).sort((a, c) => c.trophies - a.trophies).forEach((c, i) => list.appendChild(row(i, c.name, `👥 ${c.members}`, '🏆 ' + fmtN(c.trophies), p.clan?.name === c.name)));
  }
}
// ---- Turnier ----
const ROUND_MODES = ['knockout', 'gemgrab', 'brawlball'];
const ROUND_NAMES = ['Viertelfinale', 'Halbfinale', 'Finale'];
export function eventsTab(app, body) {
  const p = app.p; const tn = p.tournament; const price = 200;
  body.appendChild(div('tn-head', h('h3', null, '🏟️ Turnier (8 Teilnehmer)'), h('p', null, 'Gewinne drei Matches nacheinander: Knockout, Juwelenjagd und Brawl-Ball. Gegnerische Matches werden simuliert. Der Sieger erhält 💎 und einen Titel.')));
  if (!tn) { body.appendChild(btn(`Turnier starten (🪙 ${price})`, () => { if (p.coins < price) { toast('Nicht genug Münzen', 'warn'); return; } p.coins -= price; const r = new RNG(Date.now() & 0xffff); const names = r.shuffle([...BOT_NAMES]).slice(0, 7); p.tournament = { round: 0, names, out: [], alive: true }; app.save(); app.rerender(); }, 'green big')); return; }
  const lines = [...tn.names]; const all = [p.name, ...lines];
  body.appendChild(div('bracket', all.map((n, i) => div('bk' + (i === 0 ? ' me' : tn.out.includes(n) ? ' out' : ''), n + (i === 0 && !tn.alive ? ' ❌' : '')))));
  if (!tn.alive) body.appendChild(div('tn-over', h('b', null, 'Ausgeschieden.'), btn('Beenden', () => { p.tournament = null; app.save(); app.rerender(); }, 'blue')));
  else if (tn.round > 2) { body.appendChild(div('tn-over', h('b', null, '🏆 Turniersieger!'), btn('Beenden', () => { p.tournament = null; app.save(); app.rerender(); }, 'green'))); }
  else body.appendChild(div('tn-next', h('b', null, `${ROUND_NAMES[tn.round]}: ${MODE_BY_ID[ROUND_MODES[tn.round]].name}`), btn('Match spielen', () => app.play(ROUND_MODES[tn.round], { tournament: (out) => advance(app, out), noRate: true, back: 'social' }), 'green big')));
}
function advance(app, out) {
  const p = app.p; const tn = p.tournament; if (!tn) return;
  const r = new RNG(Date.now() & 0xffff); const pool = tn.names.filter((n) => !tn.out.includes(n));
  const losers = out.win ? Math.ceil(pool.length / 2) : 0; r.shuffle(pool).slice(0, losers).forEach((n) => tn.out.push(n));
  if (out.win) { tn.round++; if (tn.round > 2) { P.grant(p, { gems: 40, coins: 800, pp: 200, title: 't25' }); p.stats.tournamentsWon = (p.stats.tournamentsWon || 0) + 1; setTimeout(() => rewardPopup('Turniersieger! 🏆', [P.describeReward({ gems: 40, coins: 800, pp: 200, title: 't25' })]), 800); } } else tn.alive = false;
  app.save();
}
// ---- News / Hilfe ----
export const news = {
  nav: 'more',
  render(app) {
    const root = div('screen-pane news');
    root.append(div('pane-head', btn('◀', () => app.back(), 'ghost small'), h('h2', null, 'Neuigkeiten')), div('news-list', NEWS.map((n) => div('nw', h('i', null, n.icon), h('div', null, h('b', null, n.title), h('p', null, n.text))))));
    root.append(h('h3', null, 'Patchnotes'), div('news-list', PATCH_NOTES.map((v) => div('nw', h('i', null, '📝'), h('div', null, h('b', null, `Version ${v.v} (${v.date})`), h('ul', null, v.items.map((x) => h('li', null, x))))))));
    return root;
  },
};
export const help = {
  nav: 'more',
  render(app) {
    const root = div('screen-pane help');
    root.append(div('pane-head', btn('◀', () => app.back(), 'ghost small'), h('h2', null, 'Hilfe & FAQ'), btn('🎓 Anleitung', () => app.tutorial(), 'blue small')));
    root.append(div('faq', FAQ.map(([q, a]) => h('details', null, h('summary', null, q), h('p', null, a)))));
    root.append(h('h3', null, 'Tipps'), div('tips', TIPS.map((t) => div('tip', '💡 ' + t))));
    return root;
  },
};
