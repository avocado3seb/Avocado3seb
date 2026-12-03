// Spielmodi: Zeitfahren (mit Geisterfahrer), Turniere (K.-o.), Saison (Wochen-Events), Herausforderungen, Stunt-Modus, Profil & Trophäen
import * as THREE from 'three';
import { G } from './state.js';
import { h } from './ui.js';
import { W } from './world.js';
import { TRAIN } from './worldgen.js';
import { Entity } from './entity.js';
import { RNG, clamp, fmtMoney, fmtTime, hashStr } from './util.js';
import { writeSave, activeBike } from './save.js';
import { roster, CAREER_CLASSES, levelFor } from './careerdata.js';
import { BIKES, newOwned } from './bikeData.js';
import { trackPicker, trackUnlocked, TIME_OPTIONS, WEATHER_OPTIONS, resolveWeather, climateWeather, TIER_LABEL, weatherLabel } from './tracks.js';
import { garageLevel, garageSlots } from './garagedata.js';
import { logout } from './account.js';

const S = () => G.save;
const btn = (l, fn, cls = '', dis) => h('button', { class: 'btn ' + cls, disabled: dis || null, onclick: () => { G.audio.ui('click'); fn(); } }, l);
const pill = (t, c = '') => h('span', { class: 'pill ' + c }, t);
const sel = (arr, cur, cb) => { const e = h('select', { onchange: () => cb(e.value) }, ...arr.map(([v, l]) => h('option', { value: v, selected: String(v) === String(cur) }, l))); return e; };
const row = (l, el) => h('div', { class: 'row', style: { margin: '5px 0' } }, h('div', { style: { width: '140px' } }, l), el);
function show(title, body, onBack, wide = true) { G.hideMenu?.(); G.input.enabled = false; const el = G.ui.panel(title, body, { cls: wide ? 'wide' : 'narrow', onBack: onBack || (() => { G.ui.close(); G.showMainMenu(); }), backLabel: onBack ? '← Zurück' : '← Hauptmenü' }); G.ui.open(el); G.ui.layer.classList.add('on'); G.ui.layer.style.pointerEvents = 'auto'; return el; }
const reward = (money, xp, fans = 0) => { const s = S(); s.money += money; s.xp += xp; s.fans += fans; const lv = levelFor(s.xp); if (lv > s.level) { s.level = lv; G.toast(`⬆ Level ${lv} erreicht!`, 'gold', 4000); } writeSave(); };
const b64 = (f32) => { const u8 = new Uint8Array(f32.buffer, f32.byteOffset, f32.byteLength); let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (str) => { const s = atob(str); const u8 = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i); return new Float32Array(u8.buffer); };

// ------------------------------------------------------------------ Trophäen
export const TROPHIES = [
  ['first_race', '🏁 Erstes Rennen', 'Beende dein erstes Rennen', (s) => s.stats.races >= 1], ['first_win', '🥇 Erster Sieg', 'Gewinne ein Rennen', (s) => s.stats.wins >= 1], ['wins10', '🏆 Seriensieger', '10 Siege', (s) => s.stats.wins >= 10], ['wins50', '👑 Dominator', '50 Siege', (s) => s.stats.wins >= 50],
  ['podium10', '🥉 Stammgast auf dem Podium', '10 Podien', (s) => s.stats.podiums >= 10], ['races50', '🔁 Vielfahrer', '50 Rennen', (s) => s.stats.races >= 50], ['lv10', '⭐ Level 10', 'Erreiche Level 10', (s) => s.level >= 10], ['lv25', '🌟 Level 25', 'Erreiche Level 25', (s) => s.level >= 25],
  ['cls1', '🎓 Amateur-Lizenz', 'Amateurlizenz erworben', (s) => s.cls >= 1], ['cls2', '🎓 Profi-Lizenz', 'Profilizenz erworben', (s) => s.cls >= 2], ['cls3', '🎓 Elite-Lizenz', 'Elitelizenz erworben', (s) => s.cls >= 3],
  ['title', '🏆 Meister', 'Gewinne eine Meisterschaft', (s) => (s.career.titles || []).some((n) => n > 0)], ['garage5', '🏭 Garagen-Imperium', 'Garage auf Stufe 5 ausbauen', (s) => garageLevel(s) >= 5], ['garage3', '🔧 Werksgarage', 'Garage auf Stufe 3', (s) => garageLevel(s) >= 3],
  ['bikes5', '🏍 Sammler', '5 Motorräder besitzen', (s) => s.garage.length >= 5], ['bikes15', '🏍 Großsammler', '15 Motorräder besitzen', (s) => s.garage.length >= 15], ['jump30', '🚀 Weitspringer', 'Sprung über 30 m', (s) => s.stats.bestJump >= 30], ['jump60', '🚀 Raketenmann', 'Sprung über 60 m', (s) => s.stats.bestJump >= 60],
  ['km100', '🛣 100 km', '100 km gefahren', (s) => s.stats.km >= 100], ['km500', '🛣 500 km', '500 km gefahren', (s) => s.stats.km >= 500], ['regions', '🗺 Entdecker', 'Alle 10 Regionen entdeckt', (s) => s.found.regions.length >= 10], ['hidden20', '🔍 Spürnase', '20 versteckte Sprünge', (s) => s.found.hidden.length >= 20],
  ['ultra', '⭐ ULTRA', 'ULTRA SPEEDWAY freischalten', (s) => garageLevel(s) >= 5], ['stunt5k', '🤸 Stuntman', '5.000 Stunt-Punkte', (s) => (s.stunt?.best || 0) >= 5000], ['stunt20k', '🤸 Stunt-Legende', '20.000 Stunt-Punkte', (s) => (s.stunt?.best || 0) >= 20000],
  ['tour1', '🥇 Turniersieger', 'Gewinne ein Turnier', (s) => Object.values(s.tourWins || {}).some((n) => n > 0)], ['chal10', '🎯 Herausforderer', '10 Herausforderungen', (s) => Object.keys(s.chal?.done || {}).length >= 10], ['online1', '🌐 Online-Debüt', 'Ein Online-Rennen beenden', (s) => (s.online?.races || 0) >= 1], ['online5', '🌐 Online-Sieger', '5 Online-Siege', (s) => (s.online?.wins || 0) >= 5],
  ['money1m', '💰 Millionär', '1.000.000 € besitzen', (s) => s.money >= 1e6], ['fans1k', '❤ Fanliebling', '1.000 Fans', (s) => s.fans >= 1000],
];
function checkTrophies(quiet) {
  const s = S(); if (!s) return []; s.trophies ||= {}; const fresh = [];
  for (const [id, n, d, test] of TROPHIES) { if (!s.trophies[id] && test(s)) { s.trophies[id] = Date.now(); fresh.push(n); s.xp += 60; } }
  if (fresh.length) { s.level = Math.max(s.level, levelFor(s.xp)); writeSave(); if (!quiet) fresh.forEach((n, i) => setTimeout(() => G.toast(`🏅 Trophäe: ${n}`, 'gold', 4500), i * 600)); } return fresh;
}

export function install() {
  const M = G.modules.modes = {
    openTimeTrial, openTournaments, openSeason, openChallenges, openStunt, openProfile, checkTrophies,
    ghostBegin, ghostUpdate, ghostLap, ghostEnd,
  };
  G.modules.awards = { grant(id, name) { const s = S(); s.trophies ||= {}; if (!s.trophies[id]) { s.trophies[id] = Date.now(); s.xp += 100; G.toast(`🏅 Trophäe: ${name}`, 'gold', 5000); writeSave(); } } };

  // ================================================================== Geisterfahrer (Zeitfahren)
  const gh = { ent: null, data: null, rec: [], recT: 0, lapT0: 0, best: Infinity, key: null };
  function ghostBegin(sess) {
    ghostEnd(); if (!sess.o.ghost) return; const s = S(); s.ghosts ||= {}; gh.key = sess.P.id || 'x'; const st = s.ghosts[gh.key]; gh.data = st ? unb64(st.d) : null; gh.best = st ? st.t : Infinity; gh.rec = []; gh.recT = 0; gh.lapT0 = 0;
    if (gh.data && gh.data.length > 16) {
      const pl = sess.player; const own = pl.own; const e = new Entity(G, own, { kind: 'remote', name: 'Geist', kit: { ...s.kit, jersey: '#4aa8ff', helmet: '#4aa8ff' }, x: gh.data[0], z: gh.data[2], yaw: 0, low: true, id: 9000 }); e.noAudio = true; e.isGhost = true; e.net = { first: true };
      e.model.root.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.38; o.material.depthWrite = false; o.castShadow = false; } }); e.rider.root.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.38; o.material.depthWrite = false; o.castShadow = false; } });
      G.ents.push(e); gh.ent = e; G.ui.toast(`👻 Geist: ${fmtTime(gh.best)}`, '', 3500);
    }
  }
  function ghostUpdate(sess, dt) {
    if (!sess.o.ghost || sess.state !== 'race') return; const b = sess.player.bike; const t = sess.raceT - gh.lapT0; gh.recT += dt; while (gh.recT >= 1 / 15) { gh.recT -= 1 / 15; gh.rec.push(b.p.x, b.p.y, b.p.z, b.q.x, b.q.y, b.q.z, b.q.w, b.delta); }
    const e = gh.ent; if (!e || !gh.data) return; const n = gh.data.length / 8, idx = t * 15, i0 = Math.floor(idx); if (i0 + 1 >= n) { e.model.root.visible = false; e.rider.root.visible = false; return; } e.visible = true; const f = idx - i0, D = gh.data, a = i0 * 8, c = (i0 + 1) * 8; const eb = e.bike;
    eb.p.set(D[a] + (D[c] - D[a]) * f, D[a + 1] + (D[c + 1] - D[a + 1]) * f, D[a + 2] + (D[c + 2] - D[a + 2]) * f); eb.q.set(D[a + 3], D[a + 4], D[a + 5], D[a + 6]).slerp(new THREE.Quaternion(D[c + 3], D[c + 4], D[c + 5], D[c + 6]), f); eb.updateAxes(); eb.delta = D[a + 7]; eb.alive = true; eb.crashed = false; eb.grounded = 2;
    const sp = Math.hypot(D[c] - D[a], D[c + 2] - D[a + 2]) * 15; eb.speed = sp; eb.v.set(0, 0, 0); eb.front.omega = eb.rear.omega = sp / 0.33; eb.rpm = 4000 + sp * 160; eb.c.steer = eb.delta * 10; eb.lean = 0; eb.pitch = Math.atan2(eb.bz.y, Math.hypot(eb.bz.x, eb.bz.z));
  }
  function ghostLap(sess, e) {
    if (!sess.o.ghost || e !== sess.player) return; const lt = sess.raceT - gh.lapT0;
    if (e.lap >= 1 && gh.rec.length > 40 && lt < gh.best) { const s = S(); s.ghosts ||= {}; s.ghosts[gh.key] = { t: +lt.toFixed(3), d: b64(Float32Array.from(gh.rec)), at: Date.now() }; const keys = Object.keys(s.ghosts); if (keys.length > 5) { keys.sort((a, b) => s.ghosts[a].at - s.ghosts[b].at); delete s.ghosts[keys[0]]; } gh.best = lt; gh.data = Float32Array.from(gh.rec); writeSave(); G.toast('👻 Neue Geisterfahrt gespeichert!', 'gold', 3500); }
    gh.rec = []; gh.recT = 0; gh.lapT0 = sess.raceT;
  }
  function ghostEnd() { if (gh.ent) { G.ents = G.ents.filter((x) => x !== gh.ent); try { G.scene.remove(gh.ent.model.root); gh.ent.model.dispose?.(); } catch { } gh.ent = null; } gh.data = null; }

  // ================================================================== Zeitfahren
  function openTimeTrial() {
    const st = { circ: G.lastTrack ?? 0, laps: 3, weather: 'clear', time: 13, cls: Math.min(S().cls, 3) };
    const picker = trackPicker({ selected: st.circ, cls: st.cls, onSelect: (i) => { st.circ = i; G.lastTrack = i; } });
    const gInfo = h('div', { class: 'dim', style: { fontSize: '12px' } }, 'Du fährst allein. Deine schnellste Runde wird als blauer Geisterfahrer gespeichert und bei jedem Versuch gezeigt.');
    show('⏱ Zeitfahren', h('div', null, picker, h('div', { class: 'card', style: { marginTop: '10px' } }, h('div', { class: 'grid g3' }, h('div', null, row('Runden', sel([1, 2, 3, 5, 8].map((n) => [n, n]), st.laps, (v) => (st.laps = +v))), row('Klasse (Bike-Grip)', sel(CAREER_CLASSES.map((c) => [c.id, c.name]), st.cls, (v) => (st.cls = +v)))), h('div', null, row('Wetter', sel(WEATHER_OPTIONS.filter((w) => w[0] !== 'dynamic'), st.weather, (v) => (st.weather = v))), row('Tageszeit', sel(TIME_OPTIONS, st.time, (v) => (st.time = +v)))), h('div', null, gInfo)),
      h('div', { style: { marginTop: '10px' } }, btn('▶ Zeitfahren starten', () => { const P = W.circuits[st.circ]; if (!trackUnlocked(P, S())) { G.toast('🔒 Strecke gesperrt', 'bad'); return; } const seed = Date.now() % 100000; const rw = resolveWeather(st.weather, P, seed); G.ui.close(); G.modules.race.start({ circuit: P, laps: st.laps, cls: st.cls, field: 1, ghost: true, time: P.night ? 22.4 : st.time, weather: rw.weather, seed, prizeMul: 0.1, onExit: () => openTimeTrial() }); }, 'big')))));
  }

  // ================================================================== Turniere
  const CUPS = [
    { id: 'k0', name: 'Rookie Open Cup', cls: 0, fee: 0, size: 16, stages: [[2, 12], [2, 8], [3, 1]], prize: 5000, desc: '16 Fahrer, 3 Ausscheidungsrunden – die Top 12, Top 8, dann das Finale.' },
    { id: 'k1', name: 'Amateur Masters', cls: 1, fee: 1500, size: 16, stages: [[3, 12], [3, 8], [3, 1]], prize: 22000, desc: 'Härtere Gegner, größere Preise.' },
    { id: 'k2', name: 'Pro Invitational', cls: 2, fee: 6000, size: 20, stages: [[3, 14], [4, 8], [4, 1]], prize: 70000, desc: '20 Profis, drei Runden auf anspruchsvollen Strecken.' },
    { id: 'k3', name: 'Elite World Cup', cls: 3, fee: 18000, size: 20, stages: [[4, 14], [4, 8], [5, 1]], prize: 240000, desc: 'Die Weltelite. Das Finale läuft auf der ULTRA SPEEDWAY (sobald freigeschaltet).' },
  ];
  function openTournaments() {
    const s = S(); s.tour ||= null; s.tourWins ||= {}; const cur = s.tour && !s.tour.over ? CUPS.find((c) => c.id === s.tour.id) : null; const grid = h('div', { class: 'grid gauto' });
    if (cur) { const t = s.tour; grid.append(h('div', { class: 'card sel' }, h('div', { class: 'row' }, pill('Läuft', 'o'), h('div', { class: 'sp' }), pill(`Runde ${t.stage + 1}/${cur.stages.length}`)), h('h4', null, cur.name), h('div', { class: 'dim' }, `Noch ${t.field.length + 1} Fahrer im Turnier · nächste Strecke: ${W.circuits[t.tracks[t.stage]]?.name} (${cur.stages[t.stage][0]} Runden) · ziehe unter die Top ${cur.stages[t.stage][1]} ein`), h('div', { class: 'row', style: { marginTop: '8px' } }, btn('▶ Runde starten', () => startStage(cur), 'big'), btn('Aufgeben', () => { s.tour = null; writeSave(); openTournaments(); }, 'ghost small')))); }
    for (const c of CUPS) { const locked = c.cls > s.cls; grid.append(h('div', { class: 'card' + (locked ? ' locked' : '') }, h('div', { class: 'row' }, pill(CAREER_CLASSES[c.cls].name, 'o'), h('div', { class: 'sp' }), s.tourWins[c.id] ? pill('🏆 ×' + s.tourWins[c.id], 'g') : null), h('h4', { style: { marginTop: '6px' } }, c.name), h('div', { class: 'd' }, c.desc), h('div', { class: 'd' }, `Startgeld ${c.fee ? fmtMoney(c.fee) : 'frei'} · Siegprämie ${fmtMoney(c.prize)} · ${c.stages.length} Runden`), btn(locked ? `Lizenz ${CAREER_CLASSES[c.cls].name} nötig` : cur ? 'Turnier läuft' : 'Anmelden', () => enterCup(c), 'small', locked || !!cur || s.money < c.fee))); }
    show('🥇 Turniere', h('div', null, h('div', { class: 'dim', style: { marginBottom: '10px' } }, 'K.-o.-Turniere: In jeder Runde scheiden die Letzten aus. Wer das Finale gewinnt, kassiert die Siegprämie und einen Pokal.'), grid));
  }
  function enterCup(c) {
    const s = S(); s.money -= c.fee; const seed = hashStr(c.id + (s.career.seed || 1) + (s.tourWins[c.id] || 0)); const rng = new RNG(seed); const R = roster().filter((r) => Math.abs(r.cls - c.cls) <= 1); rng.shuffle(R); const field = R.slice(0, c.size - 1).map((r) => r.id);
    const pool = W.circuits.filter((P) => !P.ultra && P.tier <= c.cls && !P.indoor); rng.shuffle(pool); const tracks = c.stages.map((_, i) => pool[i].circuitId);
    if (c.cls === 3 && garageLevel(s) >= 5) tracks[tracks.length - 1] = 100; // Finale auf der ULTRA SPEEDWAY
    s.tour = { id: c.id, stage: 0, field, tracks, over: false, seed }; writeSave(); G.toast(`Angemeldet: ${c.name}`, 'good'); openTournaments();
  }
  function startStage(c) {
    const s = S(), t = s.tour; const st = c.stages[t.stage]; const P = W.circuits[t.tracks[t.stage]]; const R = roster(); const riders = t.field.map((id) => R.find((r) => r.id === id)).filter(Boolean); const seed = t.seed + t.stage * 31; const rw = resolveWeather('auto', P, seed); G.ui.close();
    G.modules.race.start({ circuit: P, laps: P.ultra ? 1 : st[0], cls: c.cls, field: riders.length + 1, riders, seed, weather: rw.weather, time: P.night ? 22.4 : 12 + t.stage * 2, prizeMul: 0.2, sponsors: G.modules.career?.activeSponsors?.(), onFinish: ({ results, pos }) => stageDone(c, results, pos), onExit: () => openTournaments() });
  }
  function stageDone(c, results, pos) {
    const s = S(), t = s.tour; if (!t) return; const keep = c.stages[t.stage][1]; const last = t.stage >= c.stages.length - 1;
    if (pos <= keep) { if (last) { t.over = true; s.tourWins[c.id] = (s.tourWins[c.id] || 0) + 1; reward(c.prize, 500 + c.cls * 200, 40 + c.cls * 40); G.modules.awards.grant('cup_' + c.id, c.name); G.toast(`🏆 ${c.name} gewonnen! +${fmtMoney(c.prize)}`, 'gold', 8000); s.tour = null; } else { t.field = results.filter((e) => !e.isPlayer && e.riderInfo).slice(0, keep - 1).map((e) => e.riderInfo.id); t.stage++; G.toast(`✅ Weiter! Noch ${t.field.length + 1} Fahrer im Turnier.`, 'good', 5000); } }
    else { const cons = Math.round(c.prize * 0.02 * (c.stages.length - t.stage)); reward(cons, 80); G.toast(`❌ Ausgeschieden (Platz ${pos}, nur Top ${keep} kommen weiter). Trostpreis ${fmtMoney(cons)}`, 'bad', 7000); s.tour = null; }
    writeSave(); checkTrophies();
  }

  // ================================================================== Saison (wöchentliche Events nach Datum)
  function seasonInfo(date = new Date()) { const y = date.getFullYear(), q = Math.floor(date.getMonth() / 3); const start = new Date(y, q * 3, 1); const week = clamp(Math.floor((date - start) / (7 * 864e5)) + 1, 1, 13); const end = new Date(y, q * 3 + 3, 1); return { id: `${y}Q${q + 1}`, name: `Saison ${q + 1}/${y}`, week, start, end }; }
  const WNAMES = ['Dust Bowl', 'Mud Madness', 'Thunder Run', 'Fog Rally', 'Sunset Classic', 'Night Fever', 'Frost Cup', 'Sand Storm', 'Iron Trail', 'Speed Week', 'Grand Finale', 'Roost Fest', 'Champions Night'];
  function seasonEvents(si, cls) {
    const rng = new RNG(hashStr(si.id) + cls * 77); const pool = W.circuits.filter((P) => !P.ultra && P.tier <= cls); const out = [];
    for (let wk = 1; wk <= 13; wk++) for (let k = 0; k < 2; k++) { const P = pool[rng.int(pool.length)]; const wthr = rng.pick(['clear', 'cloudy', 'rain', 'heavy', 'storm', 'fog', 'snow', 'dust', 'clear', 'rain']); const goal = k === 0 ? 'podium' : 'win'; out.push({ id: `${si.id}w${wk}e${k}`, week: wk, name: `${WNAMES[(wk - 1) % 13]}${k ? ' – Hauptrennen' : ''}`, track: P.circuitId, weather: P.indoor ? 'clear' : wthr, time: P.night ? 22.4 : rng.pick([8, 11, 14, 17, 19]), laps: 2 + (k ? 1 : 0), goal, pts: k ? 100 : 60, money: (k ? 1.6 : 1) * (3000 + cls * 4500) }); }
    return out;
  }
  const MILES = [[100, '€5.000', (s) => reward(5000, 100)], [250, '€15.000 + Trophäe', (s) => { reward(15000, 200); G.modules.awards.grant('season250', 'Saison: Aufsteiger'); }], [500, 'Gratis-Motorrad', (s) => giveBike(s)], [800, '€60.000', (s) => reward(60000, 500)], [1200, 'Saison-Meister Pokal + €150.000', (s) => { reward(150000, 1000, 200); G.modules.awards.grant('season1200_' + seasonInfo().id, 'Saison-Meister ' + seasonInfo().name); }]];
  function giveBike(s) { const rng = new RNG(hashStr(seasonInfo().id)); const pool = BIKES.filter((b) => b.tier >= 2 && !s.garage.some((g) => g.model === b.id)); const b = pool[rng.int(pool.length)]; if (!b) { reward(20000, 200); return; } if (s.garage.length >= garageSlots(s)) { reward(Math.round(b.price * 0.6), 200); G.toast('Garage voll – Gegenwert als Geld gutgeschrieben', 'good', 5000); return; } s.garage.push(newOwned(b.id)); writeSave(); G.toast(`🏍 Saison-Belohnung: ${b.model}!`, 'gold', 6000); }
  function openSeason() {
    const s = S(); const si = seasonInfo(); s.season = s.season && s.season.id === si.id ? s.season : { id: si.id, pts: 0, done: {}, claimed: {}, cls: Math.max(0, Math.min(s.cls, 3)) }; const se = s.season; const evs = seasonEvents(si, se.cls); const daysLeft = Math.max(0, Math.ceil((si.end - Date.now()) / 864e5));
    const grid = h('div', { class: 'grid gauto' });
    for (const ev of evs.filter((e) => e.week <= si.week + 1).sort((a, b) => b.week - a.week || a.id.localeCompare(b.id))) { const P = W.circuits[ev.track]; const done = se.done[ev.id]; const locked = ev.week > si.week; grid.append(h('div', { class: 'card' + (done ? ' sel' : '') + (locked ? ' locked' : '') }, h('div', { class: 'row' }, pill('Woche ' + ev.week, 'o'), h('div', { class: 'sp' }), done ? pill('✔ ' + done, 'g') : null), h('h4', { style: { marginTop: '6px' } }, ev.name), h('div', { class: 'd' }, `${P.name} · ${P.len < 1000 ? P.len.toFixed(0) + ' m' : (P.len / 1000).toFixed(2) + ' km'} · ${ev.laps} Runden · ${weatherLabel(ev.weather)}`), h('div', { class: 'd' }, `Ziel: ${ev.goal === 'win' ? 'Sieg' : 'Podium'} · ${ev.pts} Punkte · ${fmtMoney(ev.money)}`), locked ? h('div', { class: 'dim', style: { fontSize: '12px' } }, 'Startet nächste Woche') : btn(done ? 'Nochmal (ohne Punkte)' : '▶ Starten', () => startSeasonEvent(ev), 'small'))); }
    const next = MILES.find((m) => !se.claimed[m[0]]) || null; const bar = h('div', { class: 'bar' }, h('i', { style: { width: clamp((se.pts / 1200) * 100, 0, 100) + '%' } }));
    const miles = h('div', { class: 'row', style: { gap: '8px', margin: '8px 0' } }, ...MILES.map(([p, label]) => { const ok = se.pts >= p; return h('div', { class: 'card' + (se.claimed[p] ? ' sel' : ''), style: { padding: '8px', minWidth: '130px', flex: 1 } }, h('b', null, p + ' Pkt'), h('div', { class: 'd' }, label), ok && !se.claimed[p] ? btn('Abholen', () => { se.claimed[p] = true; MILES.find((m) => m[0] === p)[2](s); writeSave(); openSeason(); }, 'small') : se.claimed[p] ? pill('✔', 'g') : h('span', { class: 'dim', style: { fontSize: '12px' } }, 'gesperrt')); }));
    show('📅 ' + si.name, h('div', null, h('div', { class: 'row' }, h('div', null, h('b', null, `Woche ${si.week}/13`), h('span', { class: 'dim' }, ` · noch ${daysLeft} Tage · neue Events jeden Montag`)), h('div', { class: 'sp' }), h('div', { class: 'big-num acc' }, se.pts + ' Pkt')), bar, miles, h('h4', null, 'Events'), grid));
  }
  function startSeasonEvent(ev) {
    const s = S(); const P = W.circuits[ev.track]; G.ui.close(); G.modules.race.start({ circuit: P, laps: ev.laps, cls: s.season.cls, field: 14, seed: hashStr(ev.id), weather: ev.weather, time: ev.time, prizeMul: 0.3, sponsors: G.modules.career?.activeSponsors?.(), onFinish: ({ pos }) => {
      const se = s.season; const ok = ev.goal === 'win' ? pos === 1 : pos <= 3; if (ok && !se.done[ev.id]) { se.done[ev.id] = pos === 1 ? 'Sieg' : 'Podium'; se.pts += ev.pts; reward(ev.money, 150, 20); G.toast(`📅 Saison-Event geschafft! +${ev.pts} Punkte`, 'gold', 5000); } else if (!ok) G.toast(`Ziel verfehlt (${ev.goal === 'win' ? 'Sieg' : 'Podium'} nötig)`, 'bad', 4000); writeSave(); checkTrophies();
    }, onExit: () => openSeason() });
  }

  // ================================================================== Ride-Missionen (Herausforderungen + Stunt-Modus): Tracker im Open-World-Ride
  const park = () => ({ x: TRAIN.x - 238, z: TRAIN.z - 290, yaw: 0 });
  let act = null; // aktive Mission
  function startRideMission(m) {
    act = { ...m, t: 0, score: 0, combo: 0, comboT: 0, best: 0, done: false, wheelie: 0, maxSpeed: 0, air: 0 }; G.ui.close(); const p = m.pos || park(); G.startRide({ x: p.x, z: p.z, yaw: p.yaw });
    const wait = () => { if (!G.session || G.session.name !== 'ride' || !G.player) { setTimeout(wait, 120); return; } const sess = G.session; const orig = sess.onEvents?.bind(sess); sess.onEvents = (ev, pl) => { if (act) trackEvents(ev); orig && orig(ev, pl); }; G.env.setTime(m.tod ?? 15.5); G.modules.weather?.change?.(m.weather || 'clear', true); G.ui.E.obj.style.display = ''; G.ui.toast(m.title + ' – los!', 'gold', 3000); };
    setTimeout(wait, 400);
  }
  function trackEvents(ev) {
    const a = act; if (!a || a.done) return;
    for (const e of ev) {
      if (e.t === 'land' && e.time > 0.5) { const flip = Math.abs(e.spin.x) > 5.5 ? 1 : 0; a.air = Math.max(a.air, e.time); a.bestJump = Math.max(a.bestJump || 0, e.dist); if (a.type === 'stunt') { const pts = Math.round((e.time * 120 + e.dist * 14 + flip * 400 + Math.abs(e.spin.z) * 50) * (1 + a.combo * 0.25)); a.score += pts; a.combo = Math.min(8, a.combo + 1); a.comboT = 5; G.ui.E.trick.textContent = `${flip ? 'FLIP! ' : ''}${e.dist.toFixed(0)} m · +${pts} (×${(1 + (a.combo - 1) * 0.25).toFixed(2)})`; G.save.stats.jumps++; } }
      if (e.t === 'crash' && a.type === 'stunt') { a.combo = 0; a.comboT = 0; a.score = Math.round(a.score * 0.9); }
    }
  }
  function missionTick(dt) {
    const a = act; if (!a || a.done) return; if (!G.player || G.session?.name !== 'ride') { if (G.session && G.session.name !== 'ride') endMission(false, true); return; } const b = G.player.bike; a.t += dt; a.maxSpeed = Math.max(a.maxSpeed, b.kmh); a.wheelie = Math.max(a.wheelie, b.wheelieT);
    if (a.type === 'stunt') { if (a.comboT > 0) { a.comboT -= dt; if (a.comboT <= 0) a.combo = 0; } if (b.wheelieT > 1.2) { a.score += Math.round(dt * 60 * (1 + a.combo * 0.25)); } if (b.stoppieT > 0.8) a.score += Math.round(dt * 70); }
    const left = Math.max(0, a.time - a.t); let txt, ok = false;
    switch (a.type) { case 'speed': txt = `${Math.round(a.maxSpeed)} / ${a.goal} km/h`; ok = a.maxSpeed >= a.goal; break; case 'jump': txt = `Weitester Sprung ${(a.bestJump || 0).toFixed(0)} / ${a.goal} m`; ok = (a.bestJump || 0) >= a.goal; break; case 'air': txt = `Luftzeit ${a.air.toFixed(1)} / ${a.goal} s`; ok = a.air >= a.goal; break; case 'wheelie': txt = `Wheelie ${a.wheelie.toFixed(1)} / ${a.goal} s`; ok = a.wheelie >= a.goal; break; case 'stunt': txt = `⭐ ${a.score} Pkt · Combo ×${(1 + Math.max(0, a.combo - 1) * 0.25).toFixed(2)}`; break; }
    G.ui.E.obj.textContent = `${a.title} · ${txt} · ${Math.ceil(left)} s`; if (ok) endMission(true); else if (left <= 0) endMission(a.type === 'stunt');
  }
  G.hooks.frame.push((dt) => missionTick(dt));
  function endMission(success, abort) {
    const a = act; if (!a || a.done) return; a.done = true; G.ui.E.obj.style.display = 'none'; act = null; if (abort) return; const s = S();
    if (a.type === 'stunt') { s.stunt ||= { best: 0, runs: 0 }; s.stunt.runs++; const sc = a.score; const rank = sc >= 20000 ? 'LEGENDE' : sc >= 10000 ? 'Profi' : sc >= 5000 ? 'Könner' : sc >= 2000 ? 'Talent' : 'Anfänger'; const prize = Math.round(sc * 0.4); const nb = sc > s.stunt.best; if (nb) s.stunt.best = sc; reward(prize, Math.round(sc / 20)); G.ui.big(`${sc} Punkte`, `${rank}${nb ? ' · NEUER REKORD' : ''} · +${fmtMoney(prize)}`, 5000); }
    else if (success) { s.chal ||= { done: {} }; const first = !s.chal.done[a.id]; s.chal.done[a.id] = Math.min(s.chal.done[a.id] || 1e9, +a.t.toFixed(1)); reward(first ? a.reward : Math.round(a.reward * 0.1), first ? a.xp : 10); G.ui.big('GESCHAFFT!', first ? `+${fmtMoney(a.reward)}` : 'Wiederholung', 4000); }
    else G.ui.big('Zeit abgelaufen', a.title, 3500); writeSave(); checkTrophies();
  }

  // ================================================================== Herausforderungen
  function challengeList() {
    const L = [];
    [[100, 0], [130, 1], [150, 2], [175, 3]].forEach(([k, c], i) => L.push({ id: 'sp' + k, type: 'speed', title: `Tempo ${k}`, d: `Erreiche ${k} km/h innerhalb von 2 Minuten (Bike-Leistung zählt).`, goal: k, time: 120, reward: 600 + i * 900, xp: 80 + i * 40, cls: c }));
    [[15, 0], [25, 0], [35, 1], [50, 2]].forEach(([k, c], i) => L.push({ id: 'ju' + k, type: 'jump', title: `Weitsprung ${k} m`, d: `Lande einen Sprung von mindestens ${k} m im Sprungpark.`, goal: k, time: 150, reward: 700 + i * 800, xp: 90 + i * 40, cls: c }));
    [[1.2, 0], [1.8, 1], [2.4, 2], [3.0, 3]].forEach(([k, c], i) => L.push({ id: 'ai' + k, type: 'air', title: `Luftzeit ${k} s`, d: `Bleibe einmal ${k} Sekunden in der Luft.`, goal: k, time: 150, reward: 700 + i * 900, xp: 90 + i * 40, cls: c }));
    [[4, 0], [8, 1], [14, 2], [25, 3]].forEach(([k, c], i) => L.push({ id: 'wh' + k, type: 'wheelie', title: `Wheelie ${k} s`, d: `Halte einen Wheelie ${k} Sekunden lang – auf freier Fläche.`, goal: k, time: 120, reward: 600 + i * 900, xp: 80 + i * 40, cls: c, pos: { x: W.hq.x + 10, z: W.hq.z + 70, yaw: 0 } }));
    const tas = [W.circuits[0], W.circuits[21], W.circuits[32], W.circuits[44], W.circuits[53], W.circuits[96]].filter(Boolean); tas.forEach((P, i) => L.push({ id: 'ta' + P.circuitId, type: 'ta', title: `Rundenzeit: ${P.name}`, d: `Fahre eine Runde unter ${fmtTime(Math.round(P.len / (14 + i * 1.4)))} (alleine auf der Strecke).`, goal: Math.round(P.len / (14 + i * 1.4)), reward: 1200 + i * 1100, xp: 120 + i * 40, cls: Math.min(3, Math.floor(i / 2)), circ: P.circuitId }));
    [['storm', 'Gewitter-Sieger', 1], ['snow', 'Schnee-Sieger', 1], ['dust', 'Sandsturm-Sieger', 2], ['heavy', 'Starkregen-Sieger', 2]].forEach(([w, t, c], i) => L.push({ id: 'wx' + w, type: 'wx', title: t, d: `Gewinne ein 2-Runden-Rennen bei ${weatherLabel(w)} (8 Fahrer).`, weather: w, reward: 2500 + i * 1500, xp: 200, cls: c, circ: [0, 12, 21, 41][i] }));
    return L;
  }
  function openChallenges() {
    const s = S(); s.chal ||= { done: {} }; const L = challengeList(); const grid = h('div', { class: 'grid gauto' });
    for (const c of L) { const done = s.chal.done[c.id]; const locked = c.cls > s.cls; grid.append(h('div', { class: 'card' + (done ? ' sel' : '') + (locked ? ' locked' : '') }, h('div', { class: 'row' }, pill(CAREER_CLASSES[c.cls].name, 'o'), h('div', { class: 'sp' }), done ? pill('✔', 'g') : null), h('h4', { style: { marginTop: '6px' } }, c.title), h('div', { class: 'd' }, c.d), h('div', { class: 'd' }, `Belohnung ${fmtMoney(c.reward)} · +${c.xp} XP`), btn(locked ? `Lizenz ${CAREER_CLASSES[c.cls].name} nötig` : done ? 'Nochmal' : '▶ Starten', () => startChallenge(c), 'small', locked))); }
    show('🎯 Herausforderungen', h('div', null, h('div', { class: 'dim', style: { marginBottom: '8px' } }, `${Object.keys(s.chal.done).length}/${L.length} geschafft`), grid));
  }
  function startChallenge(c) {
    if (c.type === 'ta' || c.type === 'wx') { const P = W.circuits[c.circ]; const s = S(); G.ui.close(); const wx = c.type === 'wx' ? c.weather : 'clear'; G.modules.race.start({ circuit: P, laps: c.type === 'ta' ? 1 : 2, cls: c.type === 'ta' ? s.cls : Math.min(2, s.cls + 1), field: c.type === 'ta' ? 1 : 8, seed: hashStr(c.id), weather: wx, time: 14, prizeMul: 0, onFinish: ({ pos, session }) => { const ok = c.type === 'ta' ? (session.player.best != null && session.player.best <= c.goal) : pos === 1; s.chal ||= { done: {} }; if (ok) { const first = !s.chal.done[c.id]; s.chal.done[c.id] = c.type === 'ta' ? +session.player.best.toFixed(1) : 1; reward(first ? c.reward : Math.round(c.reward * 0.1), first ? c.xp : 10); G.toast(`🎯 ${c.title} geschafft! ${first ? '+' + fmtMoney(c.reward) : ''}`, 'gold', 5000); } else G.toast('Ziel nicht erreicht – versuch es nochmal!', 'bad', 4000); writeSave(); checkTrophies(); }, onExit: () => openChallenges() }); return; }
    startRideMission({ ...c });
  }
  function openStunt() {
    const s = S(); s.stunt ||= { best: 0, runs: 0 };
    show('🤸 Stunt-Modus', h('div', null, h('div', { class: 'card' }, h('h4', null, 'Stunt-Arena (Sprungpark der Rennakademie)'), h('div', { class: 'dim' }, 'Du hast 2 Minuten. Springe weit, lange und mit Flips; Wheelies & Stoppies geben Dauerpunkte. Jede Landung erhöht den Combo-Multiplikator (bis ×2,75) – Stürze setzen ihn zurück und kosten 10 % der Punkte.'), h('div', { class: 'row', style: { margin: '10px 0' } }, h('div', { class: 'big-num acc' }, s.stunt.best + ' Pkt'), h('span', { class: 'dim' }, `Rekord · ${s.stunt.runs} Läufe`)), btn('▶ Stunt-Lauf starten', () => startRideMission({ type: 'stunt', id: 'stunt', title: 'Stunt-Lauf', time: 120 }), 'big'), h('div', { class: 'dim', style: { marginTop: '10px', fontSize: '12px' } }, 'Rang-Stufen: Talent 2.000 · Könner 5.000 · Profi 10.000 · Legende 20.000 Punkte. Preisgeld = 40 % der Punkte.'))));
  }

  // ================================================================== Profil & Trophäen
  function openProfile() {
    const s = S(); checkTrophies(true); const st = s.stats; const got = Object.keys(s.trophies || {}).length; const rows = [['Fahrer', G.user], ['Level', `${s.level} (${s.xp} XP)`], ['Lizenz', CAREER_CLASSES[s.cls].name], ['Garage', `Stufe ${garageLevel(s)} · ${s.garage.length}/${garageSlots(s)} Bikes`], ['Geld', fmtMoney(s.money)], ['Fans', s.fans], ['Rennen / Siege / Podien', `${st.races} / ${st.wins} / ${st.podiums}`], ['Gefahren', (st.km || 0).toFixed(1) + ' km'], ['Weitester Sprung', (st.bestJump || 0).toFixed(0) + ' m'], ['Stunt-Rekord', (s.stunt?.best || 0) + ' Pkt'], ['Online-Siege', s.online?.wins || 0], ['Spielzeit', Math.round((s.playSeconds || 0) / 60) + ' min']];
    const grid = h('div', { class: 'grid gauto' }, ...TROPHIES.map(([id, n, d]) => { const ok = s.trophies?.[id]; return h('div', { class: 'card' + (ok ? ' sel' : ' locked'), style: { padding: '8px' } }, h('b', null, n), h('div', { class: 'd' }, d), ok ? h('div', { class: 'dim', style: { fontSize: '11px' } }, new Date(ok).toLocaleDateString('de-DE')) : null); }));
    const extra = Object.keys(s.trophies || {}).filter((k) => !TROPHIES.some((t) => t[0] === k)).map((k) => h('span', { class: 'pill o' }, '🏆 ' + k.replace(/^cup_|^title_|^season/, '')));
    show('🏅 Profil & Trophäen', h('div', { class: 'grid g2' }, h('div', null, h('div', { class: 'card' }, h('h4', null, '👤 ' + G.user), ...rows.map(([a, b]) => h('div', { class: 'kv' }, h('span', null, a), h('span', null, b))), h('div', { class: 'row', style: { marginTop: '10px' } }, btn('Abmelden', () => { writeSave(); logout(); location.reload(); }, 'small red'), btn('🌐 Online-Profil', () => G.modules.net?.open?.(), 'small ghost'))), extra.length ? h('div', { class: 'card', style: { marginTop: '8px' } }, h('h4', null, 'Pokale & Titel'), h('div', null, ...extra)) : null), h('div', null, h('h4', null, `Trophäen ${got}/${TROPHIES.length}`), grid)));
  }
  // Trophäen nach Rennen/Spielstart prüfen
  setInterval(() => { if (G.save && G.mode !== 'boot') checkTrophies(); }, 20000);
}
