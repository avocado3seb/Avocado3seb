// Pfad: Trophäenpfad, Battle Pass, Aufgaben, Herausforderungen, Erfolge, Liga & Saison
import { h, div, btn, tabs, toast, bar, fmtN, debounce, rewardPopup, countdown } from '../dom.js';
import { BRAWLERS } from '../../data/brawlers.js';
import { CHALLENGES, ACHIEVEMENTS, LEAGUES, leagueOf, TROPHY_ROAD, PASS_TIERS, PASS_XP_PER_TIER, PASS_PRICE, SEASON_REWARDS, DAILY_LOGIN, currentEvent, SEASON_EVENTS } from '../../data/meta.js';
import { Audio_ } from '../../audio.js';
import { seasonDay, SEASON_DAYS, dayNum } from '../../util.js';
import * as P from '../../meta/progress.js';

export const path = {
  nav: 'path',
  render(app, params = {}) {
    const p = app.p; const tab = params.tab || app.pathTab || 'quests'; app.pathTab = tab; const root = div('screen-pane path');
    const dq = p.daily.list.filter((q) => q.prog >= q.n && !q.claimed).length + p.weekly.list.filter((q) => q.prog >= q.n && !q.claimed).length;
    root.append(tabs([['quests', '📋 Aufgaben', dq], ['road', '🏆 Trophäenpfad', P.roadState(p).filter((r) => r.reached && !r.claimed).length], ['pass', '🎫 Battle Pass', Math.max(0, P.passTier(p) - Object.keys(p.pass.free).length)], ['challenges', '🎯 Herausforderungen', P.claimableCount(p)], ['ach', '🏅 Erfolge'], ['league', '👑 Liga & Saison']], tab, (t) => app.go('path', { tab: t }), 'scroll'));
    const body = div('path-body'); root.appendChild(body);
    ({ quests, road, pass, challenges, ach, league }[tab])(app, body); return root;
  },
};
const rewardBtn = (app, r, can, done, fn) => done ? h('span', { class: 'sold' }, '✓') : btn(can ? 'Abholen' : P.describeReward(r), () => { if (!can) return; const x = fn(); if (x) { Audio_.sfx('pickup'); app.save(); rewardPopup('Belohnung', [P.describeReward(x)], () => app.rerender()); } }, can ? 'green small' : 'dim small');
function quests(app, body) {
  const p = app.p; const day = p.login;
  body.appendChild(div('login-row', h('b', null, `📅 Login-Serie: ${p.login.streak} Tag(e)`), div('days', DAILY_LOGIN.map((r, i) => div('day' + (i === (p.login.streak - 1) % 7 ? ' now' : i < (p.login.streak - 1) % 7 ? ' past' : ''), h('b', null, i + 1), h('span', null, P.describeReward(r))))), P.canClaimLogin(p) ? btn('Heute abholen', () => { const r = P.claimLogin(p); app.save(); rewardPopup('Tagesbelohnung', [P.describeReward(r)], () => app.rerender()); }, 'green') : h('small', null, 'Heute bereits abgeholt ✓')));
  const sec = (title, list, kind, hint) => body.appendChild(div('q-sec', h('h3', null, title, h('small', null, hint)), list.map((q, i) => div('qrow' + (q.claimed ? ' done' : q.prog >= q.n ? ' ready' : ''), h('span', { class: 'qt' }, q.text), bar(q.prog, q.n, '', `${Math.min(q.prog, q.n).toLocaleString('de')}/${q.n.toLocaleString('de')}`), h('span', { class: 'qr' }, P.describeReward(q.reward)), rewardBtn(app, q.reward, q.prog >= q.n, q.claimed, () => P.claimQuest(p, kind, i))))));
  sec('Tagesaufgaben', p.daily.list, 'daily', 'wechseln täglich'); sec('Wochen-Herausforderungen', p.weekly.list, 'weekly', 'wechseln montags');
  body.appendChild(div('note', h('p', null, `Aktuelles Saison-Event: ${currentEvent(dayNum()).name} – Saison-Skins gibt es in Skin-Shop und Battle Pass.`)));
}
function road(app, body) {
  const p = app.p; const st = P.roadState(p); const tr = P.totalTrophies(p); const next = st.find((r) => !r.reached);
  body.appendChild(div('road-head', h('b', null, `🏆 ${fmtN(tr)} Trophäen`), next ? h('span', null, `Nächste Belohnung bei ${fmtN(next.at)}`) : null, btn('Alle abholen', () => { const n = P.claimAllRoad(p); app.save(); toast(n ? `${n} Belohnungen abgeholt` : 'Nichts abzuholen', n ? 'good' : ''); app.rerender(); }, 'green small')));
  const per = 60; const page = Math.min(app.roadPage ?? Math.max(0, Math.floor((st.findIndex((r) => !r.claimed) < 0 ? 0 : st.findIndex((r) => !r.claimed)) / per)), Math.ceil(st.length / per) - 1); app.roadPage = page;
  const list = div('road-list');
  st.slice(page * per, page * per + per).forEach((r) => list.appendChild(div('rd' + (r.reached ? ' reached' : '') + (r.claimed ? ' claimed' : ''), h('b', null, '🏆 ' + fmtN(r.at)), h('span', null, P.describeReward(r.reward)), rewardBtn(app, r.reward, r.reached && !r.claimed, r.claimed, () => P.claimRoad(p, r.i)))));
  body.appendChild(list);
  body.appendChild(div('pager', btn('◀', () => { app.roadPage = Math.max(0, page - 1); app.rerender(); }, 'ghost small'), h('span', null, `Seite ${page + 1}/${Math.ceil(st.length / per)}`), btn('▶', () => { app.roadPage = Math.min(Math.ceil(st.length / per) - 1, page + 1); app.rerender(); }, 'ghost small')));
}
function pass(app, body) {
  const p = app.p; const tier = P.passTier(p); const list = P.passList(p); const left = SEASON_DAYS - seasonDay();
  body.appendChild(div('pass-head', h('b', null, `🎫 Battle Pass · Stufe ${tier}/${PASS_TIERS}`), bar(p.pass.xp % PASS_XP_PER_TIER, PASS_XP_PER_TIER, 'xp', tier >= PASS_TIERS ? 'MAX' : `${p.pass.xp % PASS_XP_PER_TIER}/${PASS_XP_PER_TIER}`), h('small', null, `Noch ${left} Tage`),
    p.pass.premium ? h('span', { class: 'prem' }, '⭐ Premium aktiv') : btn(`⭐ Premium 💎 ${PASS_PRICE}`, () => { const r = P.buyPass(p); if (r === true) { app.save(); toast('Premium-Pass aktiv!', 'good'); app.rerender(); } else toast(r, 'warn'); }, 'gold'),
    btn('+1 Stufe 💎 25', () => { const r = P.buyPassTier(p); if (r === true) { app.save(); app.rerender(); } else toast(r, 'warn'); }, 'blue small'), btn('Alle abholen', () => { const n = P.claimAllPass(p); app.save(); toast(n ? `${n} Belohnungen` : 'Nichts abzuholen'); app.rerender(); }, 'green small')));
  const strip = div('pass-strip'); const cell = (e, which) => { const r = e[which]; const got = (which === 'prem' ? p.pass.prem : p.pass.free)[e.tier]; const can = e.tier <= tier && !got && (which === 'free' || p.pass.premium);
    return h('button', { class: 'pc ' + which + (got ? ' got' : can ? ' can' : e.tier <= tier ? ' open' : ''), onclick: () => { if (can) { const x = P.claimPass(p, e.tier, which); app.save(); Audio_.sfx('pickup'); toast(P.describeReward(x), 'good'); app.rerender(); } else if (which === 'prem' && !p.pass.premium) toast('Premium nötig', 'warn'); } }, h('span', null, P.describeReward(r)), got ? h('i', null, '✓') : which === 'prem' && !p.pass.premium ? h('i', null, '🔒') : null); };
  list.forEach((e) => strip.appendChild(div('pcol' + (e.tier === tier ? ' cur' : ''), h('b', null, e.tier), cell(e, 'free'), cell(e, 'prem'))));
  body.appendChild(div('pass-wrap', div('pass-side', h('i', null, 'Gratis'), h('i', null, '⭐ Premium')), strip));
  setTimeout(() => { const c = strip.querySelector('.cur'); if (c) strip.scrollLeft = c.offsetLeft - 120; }, 30);
}
function challenges(app, body) {
  const p = app.p; const st = app.chalFilter ||= { cat: 'Alle', q: '', page: 0, hide: false }; const per = 30;
  const cats = ['Alle', 'Allgemein', 'Sammlung', 'Brawler', 'Modus'];
  body.appendChild(div('filters', tabs(cats.map((c) => [c, c]), st.cat, (c) => { st.cat = c; st.page = 0; app.rerender(); }, 'scroll'), h('input', { class: 'inp', placeholder: 'Suchen …', value: st.q, oninput: debounce((e) => { st.q = e.target.value; st.page = 0; app.rerender(); setTimeout(() => document.querySelector('.path-body .inp')?.focus(), 20); }, 400) }), h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: st.hide, onchange: (e) => { st.hide = e.target.checked; st.page = 0; app.rerender(); } }), ' Eingelöste ausblenden')));
  let L = CHALLENGES.filter((c) => (st.cat === 'Alle' || c.cat === st.cat) && (!st.q || c.text.toLowerCase().includes(st.q.toLowerCase())));
  const ps = L.map((c) => [c, P.challengeProgress(p, c)]); let items = ps.filter(([, s]) => !(st.hide && s.claimed)); items.sort((a, b) => (b[1].done && !b[1].claimed) - (a[1].done && !a[1].claimed) || a[1].claimed - b[1].claimed);
  const pages = Math.max(1, Math.ceil(items.length / per)); st.page = Math.min(st.page, pages - 1);
  body.appendChild(h('small', { class: 'cnt' }, `${items.length} Herausforderungen · ${P.claimableCount(p)} bereit`));
  const list = div('c-list'); items.slice(st.page * per, st.page * per + per).forEach(([c, s]) => list.appendChild(div('qrow' + (s.claimed ? ' done' : s.done ? ' ready' : ''), h('span', { class: 'qt' }, c.text), bar(s.v, s.need, '', `${fmtN(s.v)}/${fmtN(s.need)}`), h('span', { class: 'qr' }, P.describeReward(c.reward)), rewardBtn(app, c.reward, s.done, s.claimed, () => P.claimChallenge(p, c.id)))));
  body.appendChild(list);
  body.appendChild(div('pager', btn('◀', () => { st.page = Math.max(0, st.page - 1); app.rerender(); }, 'ghost small'), h('span', null, `Seite ${st.page + 1}/${pages}`), btn('▶', () => { st.page = Math.min(pages - 1, st.page + 1); app.rerender(); }, 'ghost small'), btn('Alle abholen', () => { let n = 0; for (const [c] of items) if (P.claimChallenge(p, c.id)) n++; app.save(); toast(n ? `${n} Belohnungen abgeholt` : 'Nichts abzuholen', n ? 'good' : ''); app.rerender(); }, 'green small')));
}
function ach(app, body) {
  const p = app.p; const list = div('c-list'); const done = ACHIEVEMENTS.filter((a) => P.achievementProgress(p, a).claimed).length;
  body.appendChild(h('small', { class: 'cnt' }, `${done}/${ACHIEVEMENTS.length} Erfolge freigeschaltet`));
  [...ACHIEVEMENTS].sort((a, b) => { const sa = P.achievementProgress(p, a), sb = P.achievementProgress(p, b); return (sb.done && !sb.claimed) - (sa.done && !sa.claimed) || sa.claimed - sb.claimed || a.id.localeCompare(b.id); }).forEach((a) => { const s = P.achievementProgress(p, a);
    list.appendChild(div('qrow ach' + (s.claimed ? ' done' : s.done ? ' ready' : ''), h('span', { class: 'qt' }, a.icon + ' ' + a.name), bar(s.v, s.need, '', `${fmtN(s.v)}/${fmtN(s.need)}`), h('span', { class: 'qr' }, P.describeReward(a.reward) + (a.title ? ' · 🏷️ Titel' : '') + (a.badge ? ' · 🎖️' : '')), rewardBtn(app, a.reward, s.done, s.claimed, () => P.claimAchievement(p, a.id)))); });
  body.appendChild(list);
}
function league(app, body) {
  const p = app.p; const tr = P.totalTrophies(p); const lg = leagueOf(tr); const nxt = LEAGUES[lg.id + 1]; const ev = currentEvent(dayNum());
  body.appendChild(div('lg-head', h('div', { class: 'lg-ic', style: { color: lg.color } }, lg.icon), h('div', null, h('h2', { style: { color: lg.color } }, lg.name + '-Liga'), h('p', null, nxt ? `Noch ${fmtN(nxt.from - tr)} 🏆 bis ${nxt.name}` : 'Höchste Liga erreicht!')), div('sp'), h('div', { class: 'lg-s' }, h('b', null, `Saison ${p.season.n + 1}`), h('span', null, `Tag ${seasonDay() + 1}/${SEASON_DAYS}`), h('span', null, `Event: ${ev.name}`))));
  body.appendChild(div('lg-list', LEAGUES.map((l) => { const r = SEASON_REWARDS[l.id].reward; return div('lgr' + (l.id === lg.id ? ' now' : tr >= l.from ? ' past' : ''), h('i', { style: { color: l.color } }, l.icon), h('b', { style: { color: l.color } }, l.name), h('span', null, `ab ${fmtN(l.from)} 🏆`), h('small', null, 'Saisonbelohnung: ' + P.describeReward(r))); })));
  body.appendChild(div('note', h('p', null, 'Am Ende jeder 30-Tage-Saison erhältst du die Belohnung deiner Liga. Brawler über 500 Trophäen werden dann teilweise zurückgesetzt.')));
}
