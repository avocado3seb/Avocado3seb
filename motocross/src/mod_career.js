// Karriere: Klassen, Meisterschaften, Rennkalender, Teams, Sponsoren, Lizenzen, Ranglisten, Schnelles Rennen
import { G } from './state.js';
import { h } from './ui.js';
import { W, REGIONS } from './world.js';
import { CAREER_CLASSES, POINTS, championships, champById, roster, TEAMS, SPONSORS, sponsorOffers, sponsorById, teamById, levelFor, xpForLevel, prizeFor, kitFor } from './careerdata.js';
import { BIKES } from './bikeData.js';
import { RNG, clamp, fmtMoney, fmtTime, lerp } from './util.js';
import { writeSave, activeBike } from './save.js';
import { STYLES } from './ai.js';

const S = () => G.save;
export function install() {
  const C = G.modules.career = {
    open(tab = 'home') { G.hideMenu?.(); G.ui.root.classList.remove('menuMode'); G.input.enabled = false; ensure(); openHub(tab); },
    onRaceEnd(info) { return raceEnd(info); },
    teamDiscount() { const t = S().career.team ? teamById(S().career.team) : null; return t ? t.disc : 0; },
    activeSponsors() { return S().career.sponsors.map((c) => sponsorById(c.sponsor)).filter(Boolean); },
    quickRace(o) { startQuick(o); },
    startChamp,
  };
  C.ensure = ensure;
}
function ensure() {
  const s = S(); const c = s.career; c.champs ||= {}; c.sponsors ||= []; c.offers ||= []; c.titles ||= [0, 0, 0, 0]; c.sOffers ||= null; c.week ||= 1; c.history ||= [];
  if (!c.sOffers || c.sOffers.stamp !== c.history.length) c.sOffers = { stamp: c.history.length, list: sponsorOffers(s.fans, s.cls, c.seed + c.history.length * 13, c.sponsors.map((x) => x.sponsor)) };
}
const btn = (l, fn, cls = '', dis) => h('button', { class: 'btn ' + cls, disabled: dis || null, onclick: () => { G.audio.ui('click'); fn(); } }, l);
const pill = (t, c = '') => h('span', { class: 'pill ' + c }, t);
const clsName = (i) => CAREER_CLASSES[i].name;

function openHub(tab) {
  const s = S(); const tabs = [['home', '🏠 Übersicht'], ['cal', '📅 Kalender'], ['champ', '🏆 Meisterschaften'], ['rank', '📊 Ranglisten'], ['team', '🏁 Teams'], ['spons', '💼 Sponsoren'], ['lic', '🎓 Lizenzen'], ['quick', '⚡ Schnelles Rennen'], ['stats', '📈 Statistik']];
  const content = h('div'); const tabbar = h('div', { class: 'tabs' }, ...tabs.map(([k, l]) => h('div', { class: 'tab' + (k === tab ? ' on' : ''), onclick: () => { G.audio.ui('click'); openHub(k); } }, l)));
  const views = { home, cal, champ, rank, team, spons, lic, quick, stats };
  content.append(views[tab]());
  const head = h('div', { class: 'row', style: { marginBottom: '10px' } }, h('div', null, h('b', null, s.name), h('span', { class: 'dim' }, ` · Level ${s.level} · ${clsName(s.cls)}-Lizenz`)), h('div', { class: 'sp' }), h('div', { class: 'gold' }, fmtMoney(s.money)), h('div', { class: 'dim' }, `❤ ${s.fans} Fans`), btn('🏭 Garage', () => { G.modules.garage?.open(); }, 'small ghost'), btn('🏍 Open World', () => { G.ui.close(); G.input.enabled = true; G.startRide(); }, 'small ghost'));
  const el = G.ui.panel('Karriere', h('div', null, head, tabbar, content), { cls: 'wide', onBack: () => { G.ui.close(); G.showMainMenu(); }, backLabel: '← Hauptmenü' });
  G.ui.open(el); G.ui.layer.classList.add('on'); G.ui.layer.style.pointerEvents = 'auto';
}
const refresh = (tab) => openHub(tab);

// ------------------------------------------------------------------ Übersicht
function nextRound() {
  const c = S().career; const list = Object.values(c.champs).filter((x) => x.entered && !x.done); list.sort((a, b) => a.nextWeek - b.nextWeek); return list[0] || null;
}
function home() {
  const s = S(), c = s.career; const nr = nextRound(); const cur = nr ? champById(nr.id) : null; const lv = s.level; const xp0 = xpForLevel(lv), xp1 = xpForLevel(lv + 1);
  const next = nr ? h('div', { class: 'card sel' }, h('h4', null, `Nächstes Rennen · ${cur.name}`), h('div', { class: 'dim' }, `Lauf ${nr.round + 1}/${cur.rounds.length} – ${W.circuits[cur.rounds[nr.round]]?.name} (${REGIONS[W.circuits[cur.rounds[nr.round]]?.reg]?.name}) · ${cur.laps} Runden · Woche ${nr.nextWeek}`), h('div', { class: 'row', style: { marginTop: '10px' } }, btn('▶ Rennen starten', () => startChamp(nr.id), 'big'), btn('⏭ Lauf überspringen', () => skipRound(nr.id), 'ghost small')))
    : h('div', { class: 'card sel' }, h('h4', null, 'Keine aktive Meisterschaft'), h('div', { class: 'dim' }, 'Melde dich für eine Meisterschaft an, um Punkte, Preisgelder und Titel zu sammeln.'), h('div', { class: 'row', style: { marginTop: '10px' } }, btn('🏆 Meisterschaften ansehen', () => refresh('champ'), 'big'), btn('⚡ Schnelles Rennen', () => refresh('quick'), 'ghost')));
  const standings = nr ? standingsTable(nr, 6) : h('div', { class: 'dim' }, 'Noch keine Wertung.');
  const ab = activeBike(s);
  return h('div', { class: 'grid g2' },
    h('div', null, next,
      h('div', { class: 'card', style: { marginTop: '12px' } }, h('h4', null, 'Fortschritt'), h('div', { class: 'kv' }, h('span', null, 'Level ' + lv), h('span', null, `${s.xp - xp0} / ${xp1 - xp0} XP`)), h('div', { class: 'bar' }, h('i', { style: { width: clamp(((s.xp - xp0) / (xp1 - xp0)) * 100, 0, 100) + '%' } })),
        h('div', { class: 'kv', style: { marginTop: '8px' } }, h('span', null, 'Lizenz'), h('span', null, clsName(s.cls))), h('div', { class: 'kv' }, h('span', null, 'Team'), h('span', null, c.team ? teamById(c.team).name : 'Privatfahrer')), h('div', { class: 'kv' }, h('span', null, 'Sponsoren'), h('span', null, c.sponsors.length ? c.sponsors.map((x) => sponsorById(x.sponsor).name).join(', ') : 'keine')),
        h('div', { class: 'kv' }, h('span', null, 'Titel'), h('span', null, c.titles.map((n, i) => (n ? `${clsName(i)} ×${n}` : '')).filter(Boolean).join(', ') || '–')))),
    h('div', null, h('div', { class: 'card' }, h('h4', null, 'Wertung'), standings), h('div', { class: 'card', style: { marginTop: '12px' } }, h('h4', null, 'Dein Motorrad'), h('div', null, ab.name), h('div', { class: 'dim' }, BIKES[ab.model].desc), h('div', { class: 'row', style: { marginTop: '8px' } }, btn('Wechseln / Tunen', () => G.modules.garage?.open(), 'small ghost')))));
}
function standingsTable(st, limit = 20) {
  const R = roster(); const rows = Object.entries(st.standings).map(([id, pts]) => ({ id, pts, name: id === 'P' ? S().name : R.find((r) => r.id === id)?.name || id, nat: id === 'P' ? '🏁' : R.find((r) => r.id === id)?.nat || '' })).sort((a, b) => b.pts - a.pts);
  const t = h('table', null, h('tr', null, h('th', null, '#'), h('th', null, 'Fahrer'), h('th', null, 'Punkte')));
  rows.slice(0, limit).forEach((r, i) => t.append(h('tr', { class: r.id === 'P' ? 'me' : '' }, h('td', null, i + 1), h('td', null, r.nat + ' ' + r.name), h('td', null, r.pts))));
  const me = rows.findIndex((r) => r.id === 'P'); if (me >= limit) t.append(h('tr', { class: 'me' }, h('td', null, me + 1), h('td', null, S().name), h('td', null, rows[me].pts)));
  return t;
}
// ------------------------------------------------------------------ Kalender
function cal() {
  const c = S().career; const items = [];
  for (const st of Object.values(c.champs)) { if (!st.entered) continue; const ch = champById(st.id); ch.rounds.forEach((ci, i) => { const circ = W.circuits[ci]; items.push({ week: st.startWeek + i * 2, st, ch, i, circ, state: i < st.round ? 'done' : i === st.round && !st.done ? 'next' : 'future' }); }); }
  items.sort((a, b) => a.week - b.week);
  if (!items.length) return h('div', { class: 'card' }, 'Du bist für keine Meisterschaft gemeldet. Wähle eine unter „Meisterschaften“.');
  const t = h('table', null, h('tr', null, h('th', null, 'Woche'), h('th', null, 'Meisterschaft'), h('th', null, 'Strecke'), h('th', null, 'Region'), h('th', null, 'Länge'), h('th', null, 'Status'), h('th')));
  for (const it of items) { const done = it.state === 'done'; const res = done ? it.st.results[it.i] : null; t.append(h('tr', null, h('td', null, it.week), h('td', null, it.ch.name), h('td', null, it.circ?.name + (it.circ?.night ? ' 🌙' : '')), h('td', null, REGIONS[it.circ?.reg]?.name), h('td', null, ((it.circ?.len || 0) / 1000).toFixed(2) + ' km'), h('td', null, done ? (res ? `Platz ${res.pos ?? '–'}` : 'ausgelassen') : it.state === 'next' ? pill('Nächster Lauf', 'o') : '–'), h('td', null, it.state === 'next' ? btn('Start', () => startChamp(it.st.id), 'small') : null))); }
  return h('div', null, t);
}
// ------------------------------------------------------------------ Meisterschaften
function champ() {
  const s = S(), c = s.career; const out = h('div', { class: 'grid gauto' });
  for (const ch of championships()) {
    const st = c.champs[ch.id]; const cl = CAREER_CLASSES[ch.cls]; const locked = ch.cls > s.cls;
    const standing = st ? Object.entries(st.standings).sort((a, b) => b[1] - a[1]).findIndex(([id]) => id === 'P') + 1 : null;
    out.append(h('div', { class: 'card' + (locked ? ' locked' : '') + (st?.entered && !st.done ? ' sel' : '') }, h('div', { class: 'row' }, pill(cl.name, 'o'), h('div', { class: 'sp' }), pill(ch.rounds.length + ' Läufe')), h('h4', { style: { marginTop: '6px' } }, ch.name), h('div', { class: 'd' }, ch.desc), h('div', { class: 'd' }, `${ch.laps} Runden/Lauf · Preisgeld ab ${fmtMoney(prizeFor(ch.cls, 1))}`),
      st ? h('div', { class: 'dim', style: { margin: '6px 0' } }, st.done ? `Abgeschlossen – Platz ${standing}` : `Lauf ${st.round + 1}/${ch.rounds.length} · Platz ${standing || '–'}`) : null,
      h('div', { class: 'row', style: { marginTop: '8px' } }, locked ? pill(`Lizenz ${cl.name} nötig`, '') : st && st.entered && !st.done ? [btn('Fortsetzen', () => startChamp(ch.id), 'small'), btn('Wertung', () => showStandings(ch.id), 'small ghost')] : st?.done ? [btn('Wertung', () => showStandings(ch.id), 'small ghost'), btn('Neu starten', () => enter(ch.id), 'small ghost')] : btn('Anmelden', () => enter(ch.id), 'small'))));
  }
  return out;
}
function enter(id) {
  const ch = champById(id); const s = S(), c = s.career; const R = roster(); const seed = c.seed + id.charCodeAt(1) * 7 + (c.titles[ch.cls] || 0);
  const field = pickFieldIds(ch.cls, 19, seed); const standings = { P: 0 }; for (const r of field) standings[r] = 0;
  c.champs[id] = { id, cls: ch.cls, entered: true, done: false, round: 0, startWeek: c.week, nextWeek: c.week, standings, results: [], field }; writeSave(); G.audio.ui('ok'); G.toast(`Angemeldet: ${ch.name}`, 'good'); refresh('home');
}
function pickFieldIds(cls, n, seed) { return G.modules.race.pickField(cls, n, seed).map((r) => r.id); }
function showStandings(id) {
  const st = S().career.champs[id]; const ch = champById(id); const el = G.ui.panel(ch.name + ' – Wertung', h('div', null, standingsTable(st, 30), h('div', { class: 'row', style: { marginTop: '10px' } }, btn('Zurück', () => refresh('champ')))), { cls: 'narrow', onBack: () => refresh('champ'), backLabel: '← Zurück' }); G.ui.open(el); G.ui.layer.style.pointerEvents = 'auto';
}
// ------------------------------------------------------------------ Rennen starten / auswerten
function startChamp(id) {
  const s = S(), c = s.career; const st = c.champs[id]; const ch = champById(id); const circ = W.circuits[ch.rounds[st.round]]; if (!circ) return;
  const bike = activeBike(s); const tier = BIKES[bike.model].tier; if (tier > ch.cls + 1) { G.toast(`Dein Motorrad (Klasse ${tier}) ist in der ${clsName(ch.cls)}-Klasse nicht zugelassen.`, 'bad', 4500); return; }
  const R = roster(); const riders = st.field.map((rid) => R.find((r) => r.id === rid)).filter(Boolean);
  const nextW = st.nextWeek; const spons = c.sponsors.map((x) => sponsorById(x.sponsor));
  G.ui.close(); G.modules.race.start({
    circuit: circ, laps: ch.laps, cls: ch.cls, field: 20, riders, seed: c.seed + st.round * 31 + 5, champ: id, sponsors: spons, time: circ.night ? 22.4 : 10 + ((st.round * 3.7) % 7), weather: ['clear', 'clear', 'cloudy', 'rain'][(st.round + ch.cls) % 4] === 'rain' && !circ.night ? 'rain' : 'clear',
    onFinish: ({ results, pos, reward }) => processResult(id, results, pos), onExit: () => { C().open('home'); },
  });
}
const C = () => G.modules.career;
function processResult(id, results, pos) {
  const c = S().career; const st = c.champs[id]; const ch = champById(id);
  const order = []; results.forEach((e, i) => { const rid = e.isPlayer ? 'P' : e.riderInfo?.id; if (!rid) return; order.push(rid); st.standings[rid] = (st.standings[rid] || 0) + (POINTS[i] || 0); });
  st.results[st.round] = { pos, circuit: ch.rounds[st.round], order }; st.round++; st.nextWeek += 2; c.week = Math.max(c.week, st.nextWeek - 1); c.history.push({ champ: id, pos, week: c.week });
  if (st.round >= ch.rounds.length) finishChamp(st);
  c.sOffers = null; writeSave();
}
function finishChamp(st) {
  const ch = champById(st.id); const s = S(); st.done = true; const rank = Object.entries(st.standings).sort((a, b) => b[1] - a[1]).findIndex(([id]) => id === 'P') + 1; const base = CAREER_CLASSES[ch.cls].base;
  const bonus = rank === 1 ? base * 8 : rank === 2 ? base * 5 : rank === 3 ? base * 3 : rank <= 5 ? base : 0; s.money += bonus; s.xp += rank === 1 ? 600 : rank <= 3 ? 300 : 120; if (rank === 1) { s.career.titles[ch.cls] = (s.career.titles[ch.cls] || 0) + 1; s.fans += 100 + ch.cls * 120; }
  G.toast(`Meisterschaft beendet: Platz ${rank}${bonus ? ' · Bonus ' + fmtMoney(bonus) : ''}`, rank <= 3 ? 'gold' : '', 6000); st.finalRank = rank;
}
function skipRound(id) {
  const c = S().career; const st = c.champs[id]; const ch = champById(id); const R = roster(); const rng = new RNG(c.seed + st.round * 17 + 3);
  const arr = st.field.map((rid) => { const r = R.find((x) => x.id === rid); return [rid, r.prof.skill * 100 + rng.gauss() * 12]; }).sort((a, b) => b[1] - a[1]);
  arr.forEach(([rid], i) => { st.standings[rid] = (st.standings[rid] || 0) + (POINTS[i] || 0); }); st.results[st.round] = { pos: null, circuit: ch.rounds[st.round], order: arr.map((x) => x[0]) }; st.round++; st.nextWeek += 2; c.week = Math.max(c.week, st.nextWeek - 1);
  if (st.round >= ch.rounds.length) finishChamp(st); writeSave(); G.toast('Lauf ausgelassen (0 Punkte)'); refresh('home');
}
// Sponsoren-Auswertung nach dem Rennen; liefert Textzeilen
function raceEnd(info) {
  const s = S(), c = s.career; const lines = [];
  for (const ct of [...c.sponsors]) {
    const sp = sponsorById(ct.sponsor); ct.raced = (ct.raced || 0) + 1; ct.progress = ct.progress || 0; const o = ct.obj; let hit = false;
    switch (o.type) { case 'finish_top': hit = info.pos <= o.n; break; case 'win': hit = info.pos === 1; break; case 'clean': hit = info.clean; break; case 'jump': hit = info.maxJump >= o.d; break; case 'speed': hit = info.maxSpeed >= o.k; break; case 'wheelie': hit = info.wheelie >= o.t; break; case 'podium': hit = info.pos <= 3; break; case 'fastlap': hit = info.fastest; break; case 'hidden': break; }
    if (hit) ct.progress++; const target = o.m || o.n && o.type === 'hidden' ? o.n : (o.m || 1); const need = o.type === 'finish_top' || o.type === 'clean' || o.type === 'podium' || o.type === 'win' || o.type === 'fastlap' ? o.m : 1;
    s.money += ct.perRace; lines.push(`${sp.name}: +${fmtMoney(ct.perRace)} Grundgehalt${hit ? ' · Zielfortschritt ' + ct.progress + '/' + need : ''}`);
    if (ct.progress >= need && !ct.paid) { ct.paid = true; s.money += ct.bonus; s.fans += ct.fans; lines.push(`✅ ${sp.name}: Ziel erreicht – Bonus ${fmtMoney(ct.bonus)}`); }
    if (ct.raced >= ct.races) { c.sponsors = c.sponsors.filter((x) => x !== ct); lines.push(`${sp.name}: Vertrag beendet${ct.paid ? '' : ' (Ziel verfehlt)'}`); }
  }
  c.sOffers = null; writeSave(); return lines;
}
// ------------------------------------------------------------------ Ranglisten
function rank() {
  const R = roster(); const c = S().career; const tot = {}; for (const st of Object.values(c.champs)) for (const [id, p] of Object.entries(st.standings)) tot[id] = (tot[id] || 0) + p;
  const rows = R.map((r) => ({ id: r.id, name: r.name, nat: r.nat, cls: r.cls, pts: (tot[r.id] || 0) + r.prof.rating * 0.4, style: STYLES[r.prof.style].name, skill: r.prof.rating })); rows.push({ id: 'P', name: S().name, nat: '🏁', cls: S().cls, pts: (tot.P || 0) + S().level * 3 + S().fans * 0.02, style: 'Du', skill: '–' }); rows.sort((a, b) => b.pts - a.pts);
  const t = h('table', null, h('tr', null, h('th', null, '#'), h('th', null, 'Fahrer'), h('th', null, 'Klasse'), h('th', null, 'Stil'), h('th', null, 'Wertung')));
  rows.slice(0, 40).forEach((r, i) => t.append(h('tr', { class: r.id === 'P' ? 'me' : '' }, h('td', null, i + 1), h('td', null, r.nat + ' ' + r.name), h('td', null, clsName(r.cls)), h('td', null, r.style), h('td', null, Math.round(r.pts)))));
  const lbs = Object.entries(S().records).filter(([k, v]) => v.best).slice(0, 12).map(([k, v]) => { const [cid, cl] = k.split('_'); const ci = W.circuits.find((x) => x.id === cid); return h('tr', null, h('td', null, ci?.name || cid), h('td', null, clsName(+cl)), h('td', null, fmtTime(v.best))); });
  return h('div', { class: 'grid g2' }, h('div', null, h('h4', null, 'Weltrangliste'), t), h('div', null, h('h4', null, 'Deine Streckenrekorde'), lbs.length ? h('table', null, h('tr', null, h('th', null, 'Strecke'), h('th', null, 'Klasse'), h('th', null, 'Bestzeit')), ...lbs) : h('div', { class: 'dim' }, 'Noch keine Rekorde – fahre Rennen!'), h('h4', { style: { marginTop: '14px' } }, 'KI-Fahrstile'), h('div', { class: 'dim', style: { fontSize: '12px' } }, Object.values(STYLES).map((x) => `${x.name}: ${x.desc}`).join(' · '))));
}
// ------------------------------------------------------------------ Teams
function team() {
  const s = S(), c = s.career; const out = h('div'); const cur = c.team ? teamById(c.team) : null;
  out.append(h('div', { class: 'card' }, h('h4', null, cur ? 'Dein Team: ' + cur.name : 'Privatfahrer'), cur ? h('div', { class: 'dim' }, `${cur.perk} · Grundgehalt ${fmtMoney(cur.base)}/Rennen · Siegprämie ${fmtMoney(cur.win)} · Podium ${fmtMoney(cur.pod)} · Teilekosten −${Math.round(cur.disc * 100)} %`) : h('div', { class: 'dim' }, 'Mit wachsender Fan-Zahl melden sich Teams. Ein Team zahlt Gehalt, spendiert Rabatte und stellt Werksmotorräder.'), cur ? btn('Vertrag kündigen', () => { c.team = null; writeSave(); refresh('team'); }, 'small red') : null));
  const grid = h('div', { class: 'grid gauto', style: { marginTop: '12px' } });
  for (const t of TEAMS) { const ok = s.fans >= t.need.fans && t.tier <= s.cls + 1 + (t.tier > 1 ? 0 : 1); grid.append(h('div', { class: 'card' + (ok ? '' : ' locked') + (cur?.id === t.id ? ' sel' : '') }, h('div', { class: 'row' }, h('div', { style: { width: '14px', height: '14px', borderRadius: '3px', background: `linear-gradient(90deg,${t.c[0]} 40%,${t.c[1]} 40% 70%,${t.c[2]} 70%)` } }), h('b', null, t.name), h('div', { class: 'sp' }), pill('Klasse ' + t.tier)), h('div', { class: 'd' }, `${t.perk}`), h('div', { class: 'd' }, `Gehalt ${fmtMoney(t.base)} · Sieg ${fmtMoney(t.win)} · Podium ${fmtMoney(t.pod)}`), h('div', { class: 'd' }, ok ? `Hersteller: ${t.brand}` : `Benötigt ${t.need.fans} Fans (du: ${s.fans}) · Lizenzstufe ≥ ${t.tier - 1}`), cur?.id === t.id ? null : btn('Vertrag unterschreiben', () => signTeam(t), 'small', !ok))); }
  out.append(grid); return out;
}
function signTeam(t) {
  const s = S(); s.career.team = t.id; s.kit = { ...s.kit, jersey: t.c[0], pants: t.c[1] === '#ecf0f1' ? '#222' : t.c[1], accent: t.c[2], helmet: t.c[2] === '#111' ? '#f2f2f2' : t.c[2] };
  const ab = activeBike(s); ab.look.c1 = t.c[0]; ab.look.c2 = t.c[1]; ab.look.c3 = t.c[2]; if (t.tier >= 3) { const bk = BIKES.find((b) => b.brand === t.brand && b.tier >= 3); if (bk && !s.garage.some((g) => g.model === bk.id)) { const { newOwned } = window.__bd || {}; } }
  s.money += t.base; writeSave(); G.audio.ui('buy'); G.toast(`Willkommen bei ${t.name}! Unterschriftsbonus ${fmtMoney(t.base)}`, 'gold'); refresh('team');
}
// ------------------------------------------------------------------ Sponsoren
function spons() {
  const s = S(), c = s.career; ensure(); const slots = Math.min(4, 1 + Math.floor(s.fans / 400)); const act = h('div', { class: 'grid gauto' });
  for (const ct of c.sponsors) { const sp = sponsorById(ct.sponsor); const need = ct.obj.m || 1; act.append(h('div', { class: 'card sel' }, h('div', { class: 'row' }, h('div', { style: { background: sp.bg, color: sp.fg, padding: '2px 8px', borderRadius: '4px', fontWeight: 900 } }, sp.short), h('b', null, sp.name)), h('div', { class: 'd' }, sp.cat), h('div', { style: { margin: '6px 0' } }, ct.obj.text), h('div', { class: 'bar' }, h('i', { style: { width: clamp(((ct.progress || 0) / need) * 100, 0, 100) + '%' } })), h('div', { class: 'd' }, `Läufe ${ct.raced || 0}/${ct.races} · ${fmtMoney(ct.perRace)}/Rennen · Bonus ${fmtMoney(ct.bonus)}${ct.paid ? ' ✅' : ''}`), btn('Kündigen', () => { c.sponsors = c.sponsors.filter((x) => x !== ct); writeSave(); refresh('spons'); }, 'small red'))); }
  const off = h('div', { class: 'grid gauto' });
  for (const o of c.sOffers.list) { const sp = sponsorById(o.sponsor); const full = c.sponsors.length >= slots; off.append(h('div', { class: 'card' }, h('div', { class: 'row' }, h('div', { style: { background: sp.bg, color: sp.fg, padding: '2px 8px', borderRadius: '4px', fontWeight: 900 } }, sp.short), h('b', null, sp.name)), h('div', { class: 'd' }, sp.cat), h('div', { style: { margin: '6px 0' } }, o.obj.text), h('div', { class: 'd' }, `Laufzeit ${o.races} Rennen · Unterschrift ${fmtMoney(o.signing)} · ${fmtMoney(o.perRace)}/Rennen · Zielbonus ${fmtMoney(o.bonus)} · +${o.fans} Fans`), btn('Vertrag annehmen', () => { c.sponsors.push({ ...o, raced: 0, progress: 0 }); s.money += o.signing; c.sOffers.list = c.sOffers.list.filter((x) => x !== o); writeSave(); G.audio.ui('buy'); G.toast(`Sponsor ${sp.name} unterschrieben (+${fmtMoney(o.signing)})`, 'gold'); refresh('spons'); }, 'small', full))); }
  return h('div', null, h('div', { class: 'dim' }, `Aktive Verträge ${c.sponsors.length}/${slots} (mehr Fans = mehr Plätze). Sponsoren-Aufkleber erscheinen auf Bike und Banden.`), h('h4', null, 'Aktive Verträge'), c.sponsors.length ? act : h('div', { class: 'dim' }, 'Keine aktiven Verträge.'), h('h4', { style: { marginTop: '14px' } }, 'Angebote'), off);
}
// ------------------------------------------------------------------ Lizenzen
function lic() {
  const s = S(), c = s.career; const out = h('div', { class: 'grid g2' });
  for (const cl of CAREER_CLASSES) {
    const has = s.cls >= cl.id; const req = cl.lic; const lessons = Object.keys(s.lessons).filter((k) => s.lessons[k]?.done).length; const okLevel = s.level >= req.level; const okLessons = !req.lessons || lessons >= req.lessons; const okTitle = !req.title || (c.titles[req.title - 1] || 0) >= 1 || (c.titles[req.title - 1] || 0) > 0; const can = !has && cl.id === s.cls + 1 && okLevel && okLessons && okTitle;
    out.append(h('div', { class: 'card' + (has ? ' sel' : '') }, h('div', { class: 'row' }, h('b', { style: { color: cl.color } }, cl.name), h('div', { class: 'sp' }), has ? pill('freigeschaltet', 'g') : null), h('div', { class: 'd' }, cl.desc), h('div', { class: 'd' }, `Bikes bis Klasse ${cl.tier} · Preisgeld Sieg ${fmtMoney(prizeFor(cl.id, 1))}`),
      !has ? h('div', { style: { margin: '8px 0', fontSize: '13px' } }, h('div', { class: okLevel ? 'good' : 'bad' }, `${okLevel ? '✔' : '✖'} Level ${req.level} (du: ${s.level})`), req.lessons ? h('div', { class: okLessons ? 'good' : 'bad' }, `${okLessons ? '✔' : '✖'} ${req.lessons} Akademie-Lektionen (du: ${lessons})`) : null, req.title ? h('div', { class: okTitle ? 'good' : 'bad' }, `${okTitle ? '✔' : '✖'} Meistertitel in der ${clsName(req.title - 1)}-Klasse`) : null) : null,
      !has ? btn(can ? 'Lizenzprüfung ablegen' : 'Gesperrt', () => { s.cls = cl.id; s.xp += 200; writeSave(); G.audio.ui('ok'); G.toast(`${cl.name}-Lizenz erhalten!`, 'gold', 5000); refresh('lic'); }, 'small', !can) : null));
  }
  out.append(h('div', { class: 'card', style: { gridColumn: '1/-1' } }, h('h4', null, '🎓 Rennakademie'), h('div', { class: 'dim' }, 'Lektionen (Sprünge, Whoops, Kurven, Start …) bringen XP und sind Voraussetzung für höhere Lizenzen.'), btn('Zur Rennakademie', () => { G.modules.training?.open(); }, 'small')));
  return out;
}
// ------------------------------------------------------------------ Schnelles Rennen / Zeitfahren
function quick() {
  const st = { circ: 0, cls: Math.min(S().cls, 3), laps: 3, field: 12, weather: 'clear', time: 12, diff: 1 };
  const sel = (arr, cur, cb) => { const e = h('select', { onchange: () => cb(e.value) }, ...arr.map(([v, l]) => h('option', { value: v, selected: String(v) === String(cur) }, l))); return e; };
  const row = (l, el) => h('div', { class: 'row', style: { margin: '6px 0' } }, h('div', { style: { width: '160px' } }, l), el);
  const info = h('div', { class: 'dim' }); const upd = () => { const p = W.circuits[st.circ]; info.textContent = `${REGIONS[p.reg]?.name} · ${(p.len / 1000).toFixed(2)} km · ${p.meta.style} · ${p.meta.jumps.length} Hindernisse${p.night ? ' · Nachtrennen' : ''}`; }; upd();
  return h('div', { class: 'grid g2' }, h('div', { class: 'card' }, h('h4', null, 'Schnelles Rennen'),
    row('Strecke', sel(W.circuits.map((c, i) => [i, `${c.name} (${REGIONS[c.reg]?.name})`]), st.circ, (v) => { st.circ = +v; upd(); })), info,
    row('Klasse (Gegner)', sel(CAREER_CLASSES.map((c) => [c.id, c.name]), st.cls, (v) => (st.cls = +v))), row('Runden', sel([1, 2, 3, 4, 5, 8].map((n) => [n, n]), st.laps, (v) => (st.laps = +v))), row('Fahrerfeld', sel([[1, 'Zeitfahren (allein)'], [6, '6 Fahrer'], [12, '12 Fahrer'], [20, '20 Fahrer']], st.field, (v) => (st.field = +v))),
    row('Wetter', sel([['clear', 'Klar'], ['cloudy', 'Bewölkt'], ['rain', 'Regen']], st.weather, (v) => (st.weather = v))), row('Tageszeit', sel([[7, 'Morgen'], [12, 'Mittag'], [17.5, 'Abend'], [22.4, 'Nacht']], st.time, (v) => (st.time = +v))), row('Schwierigkeit', sel([[0.9, 'Leicht'], [1, 'Normal'], [1.06, 'Schwer']], st.diff, (v) => (st.diff = +v))),
    h('div', { style: { marginTop: '12px' } }, btn('▶ Rennen starten', () => startQuick(st), 'big'))), h('div', { class: 'card' }, h('h4', null, 'Strecken'), h('div', { style: { maxHeight: '420px', overflow: 'auto' } }, h('table', null, h('tr', null, h('th', null, 'Strecke'), h('th', null, 'Region'), h('th', null, 'km'), h('th', null, 'Bestzeit')), ...W.circuits.map((c) => { const r = S().records[c.id + '_' + st.cls]; return h('tr', null, h('td', null, c.name + (c.night ? ' 🌙' : '')), h('td', null, REGIONS[c.reg]?.name), h('td', null, (c.len / 1000).toFixed(2)), h('td', null, r?.best ? fmtTime(r.best) : '–')); })))));
}
function startQuick(st) {
  const circ = W.circuits[st.circ]; const bike = activeBike(S()); G.ui.close(); G.modules.race.start({ circuit: circ, laps: st.laps, cls: st.cls, field: st.field, time: st.time, weather: st.weather, difficulty: st.diff, seed: Date.now() % 100000, prizeMul: 0.4, sponsors: C().activeSponsors(), onExit: () => C().open('quick') });
}
function stats() {
  const s = S(); const st = s.stats; const rows = [['Gefahrene Strecke', (st.km || 0).toFixed(1) + ' km'], ['Rennen', st.races], ['Siege', st.wins], ['Podien', st.podiums], ['Stürze', st.crashes], ['Sprünge', st.jumps], ['Weitester Sprung', (st.bestJump || 0).toFixed(0) + ' m'], ['Luftzeit gesamt', (st.airTime || 0).toFixed(0) + ' s'], ['Versteckte Sprünge', s.found.hidden.length + '/' + W.hidden.length], ['Regionen entdeckt', s.found.regions.length + '/10'], ['Verdient', fmtMoney(st.earned || 0)], ['Spielzeit', Math.round((s.playSeconds || 0) / 60) + ' min']];
  return h('div', { class: 'card' }, ...rows.map(([a, b]) => h('div', { class: 'kv' }, h('span', null, a), h('span', null, b))));
}
