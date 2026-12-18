// Brawler-Sammlung und Detailansicht
import { h, div, btn, tabs, modal, toast, bar, fmtN, debounce, css, confirmDlg } from '../dom.js';
import { BRAWLERS, RARITY, statsAt, masteryLevel, MASTERY_TITLES, dialogFor, bondDialog } from '../../data/brawlers.js';
import { ROLES } from '../../data/abilities.js';
import { SKINS, SKIN_RARITY, skinsOf, SKIN_BY_ID, UPGRADE, MAX_LEVEL } from '../../data/meta.js';
import { portrait } from '../menu3d.js';
import { Audio_ } from '../../audio.js';
import * as P from '../../meta/progress.js';

const SORTS = { trophies: 'Trophäen', level: 'Stufe', name: 'Name', rarity: 'Seltenheit', mastery: 'Mastery' };
export const brawlers = {
  nav: 'brawlers', stage: (pr) => (pr?.id != null ? 'right' : null), zoom: 1,
  render(app, params = {}) {
    if (params.id != null) return detail(app, params.id);
    const p = app.p; const st = Object.assign({ rar: 'all', q: '', sort: 'trophies', own: false }, app.brawlerFilter || {}); app.brawlerFilter = st;
    const root = div('screen-pane brawlers'); const grid = div('b-grid');
    const owned = BRAWLERS.filter((b) => p.brawlers[b.id].owned).length;
    root.append(div('pane-head', h('h2', null, `Brawler ${owned}/100`), h('input', { class: 'inp srch', placeholder: 'Suchen …', value: st.q, oninput: debounce((e) => { st.q = e.target.value; fill(); }, 200) }),
      h('select', { class: 'sel', onchange: (e) => { st.sort = e.target.value; fill(); } }, Object.entries(SORTS).map(([k, v]) => h('option', { value: k, selected: k === st.sort }, v))),
      h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: st.own, onchange: (e) => { st.own = e.target.checked; fill(); } }), ' Nur meine')));
    root.append(tabs([['all', 'Alle'], ...RARITY.map((r) => [String(r.id), r.name])], st.rar, (v) => { st.rar = v; app.rerender(); }, 'scroll'));
    const fill = () => {
      grid.replaceChildren(); let L = BRAWLERS.filter((b) => (st.rar === 'all' || b.rarity === +st.rar) && (!st.q || (b.name + b.title + b.role).toLowerCase().includes(st.q.toLowerCase())) && (!st.own || p.brawlers[b.id].owned));
      const S = p.brawlers; const cmp = { trophies: (a, b) => S[b.id].trophies - S[a.id].trophies, level: (a, b) => S[b.id].level - S[a.id].level, name: (a, b) => a.name.localeCompare(b.name), rarity: (a, b) => b.rarity - a.rarity, mastery: (a, b) => S[b.id].mastery - S[a.id].mastery }[st.sort];
      L = [...L].sort((a, b) => (S[b.id].owned - S[a.id].owned) || cmp(a, b) || a.id - b.id);
      L.forEach((b) => grid.appendChild(card(app, b)));
      if (!L.length) grid.appendChild(div('empty', 'Keine Brawler gefunden.'));
    }; fill(); root.appendChild(grid); return root;
  },
};
function card(app, b) {
  const q = app.p.brawlers[b.id]; const R = RARITY[b.rarity]; const skin = app.skinObj(b.id);
  const img = h('div', { class: 'bc-img', style: { background: `linear-gradient(135deg,${css(skin?.c1 ?? b.colors.c1)},${css(skin?.c2 ?? b.colors.c2)})` } });
  portrait(b, skin, (u) => { if (u) img.style.backgroundImage = `url(${u})`; });
  return h('button', { class: 'bcard' + (q.owned ? '' : ' unowned') + (app.p.selected === b.id ? ' sel' : ''), style: { '--rc': R.color }, onclick: () => app.go('brawlers', { id: b.id }) }, img,
    h('b', { class: 'bc-n' }, b.short), q.owned ? div('bc-i', h('span', { class: 'lv' }, 'Lv ' + q.level), h('span', null, '🏆 ' + q.trophies)) : div('bc-i', h('span', null, '🔒 ' + R.name)));
}

function detail(app, id) {
  const p = app.p; const b = BRAWLERS[id]; const q = p.brawlers[id]; const R = RARITY[b.rarity]; const role = ROLES[b.role];
  app.menu.show(b, app.skinObj(id));
  const root = div('screen-pane bdetail');
  const lv = Math.max(1, q.level); const s = statsAt(b, lv); const sNext = q.level && q.level < MAX_LEVEL ? statsAt(b, lv + 1) : null;
  const ml = masteryLevel(q.mastery);
  const stat = (name, v, max, nv, fmt = (x) => fmtN(x)) => div('stat', h('span', { class: 'sn' }, name), bar(v, max, 'sb'), h('b', null, Number.isFinite(v) ? fmt(v) : '—'), nv && Number.isFinite(nv) &&nv !== v ? h('em', null, '+' + fmt(nv - v)) : null);
  const info = div('bd-info',
    div('bd-head', btn('◀', () => app.go('brawlers'), 'ghost small'), div('bd-name', h('h2', null, b.name), h('div', { class: 'bd-title' }, `${b.title} · ${role.icon} ${role.label}`)), h('span', { class: 'rar', style: { background: R.color } }, R.name)),
    h('p', { class: 'bd-story' }, b.story), h('p', { class: 'bd-cry' }, '„' + b.cry + '“'),
    div('stats', stat('Leben', s.hp, 18000, sNext?.hp), stat('Schaden', s.dmg, 3500, sNext?.dmg), stat('Tempo', b.speed, 6, null, (x) => x.toFixed(1)), stat('Reichweite', s.range, 13, null, (x) => x.toFixed(1)), stat('Nachladen', 3 - s.reload, 2.5, null, () => s.reload.toFixed(2) + 's'), stat('Super-Schaden', s.superDmg || NaN, 6000, sNext?.superDmg)),
    div('bd-atk', h('b', null, 'Angriff: ' + b.atk.label), h('span', null, ' · ' + b.atk.desc), h('br'), h('b', null, 'Super: ' + b.sup.label), h('span', null, ' · ' + b.sup.desc), h('br'), h('b', null, 'Passiv: ' + b.passive.label), h('span', null, ' · ' + b.passive.desc), h('br'), h('b', null, 'Partner-Bonus: '), h('span', null, b.bond.kind.label)),
  );
  // Aufwertung
  const up = div('bd-up');
  if (!q.owned) { const pr = P.brawlerPrice(id); up.append(div('bd-buy', h('b', null, 'Freischalten'), btn(`🪙 ${fmtN(pr.coins)}`, () => buy(app, id, 'coins'), 'gold'), btn(`💎 ${pr.gems}`, () => buy(app, id, 'gems'), 'blue'))); }
  else {
    up.append(div('bd-lv', h('b', null, `Stufe ${q.level}`), bar(q.level, 11, 'lvbar', `${q.level}/11`), q.level < MAX_LEVEL ? (() => { const c = P.upgradeCost(q.level); return btn(`Verbessern  🪙 ${fmtN(c.coins)}  ⚡ ${c.pp}`, () => { if (P.upgrade(p, id)) { Audio_.sfx('pickup'); app.save(); toast(`${b.short} ist jetzt Stufe ${q.level}!`, 'good'); app.rerender(); } else toast('Zu wenig Münzen oder Kraftpunkte', 'warn'); }, P.canUpgrade(p, id) ? 'green' : 'dim'); })() : h('em', null, 'Max.')));
    up.append(btn(app.p.selected === id ? '✔ Ausgewählt' : 'Auswählen', () => { p.selected = id; p.look.icon = p.look.icon || id; app.save(); app.refreshBrawler(); toast(b.short + ' ausgewählt'); app.rerender(); }, app.p.selected === id ? 'dim' : 'green big'));
    up.append(btn('🔊 Stimme', () => { Audio_.init(); Audio_.voice(b.voice); toast('„' + dialogFor(b).attack + '“'); }, 'ghost small'));
  }
  // Gadgets / Star Powers
  const gear = div('bd-gear');
  const slot = (kind, list, cur, lvlReq, label) => div('gslot', h('b', null, label + (q.level < lvlReq ? ` (ab Stufe ${lvlReq})` : '')), div('gopts', list.map((g, i) => h('button', { class: 'gopt' + (cur === i ? ' on' : '') + (q.level < lvlReq || !q.owned ? ' off' : ''), onclick: () => { if (!q.owned || q.level < lvlReq) { toast(q.owned ? `Ab Stufe ${lvlReq}` : 'Zuerst freischalten', 'warn'); return; } q[kind] = i; app.save(); app.rerender(); } }, h('b', null, g.name), h('span', null, g.desc)))));
  gear.append(slot('gadget', b.gadgets, q.gadget, 4, 'Gadgets'), slot('star', b.stars, q.star, 7, 'Star Powers'),
    div('gslot', h('b', null, 'Hypercharge' + (q.level < 9 ? ' (ab Stufe 9)' : '')), div('gopts', h('div', { class: 'gopt on' + (q.level < 9 ? ' off' : ''), style: { borderColor: css(b.hyper.color) } }, h('b', null, b.hyper.name), h('span', null, `${b.hyper.symbol} Mehr Tempo und Schaden, weniger erlittener Schaden.`)))));
  // Skins
  const skins = div('bd-skins', h('b', null, 'Skins'), div('sk-row', [{ id: null, name: 'Standard', c1: b.colors.c1, c2: b.colors.c2 }, ...skinsOf(id), ...Object.values(p.customSkins).filter((s) => s.b === id)].map((sk) => {
    const own = !sk.id || p.skins[sk.id] || p.customSkins[sk.id]; const on = (q.skin || null) === sk.id; const rar = sk.rarity && SKIN_RARITY[sk.rarity];
    return h('button', { class: 'skin' + (on ? ' on' : '') + (own ? '' : ' locked'), style: { '--rc': rar?.color || '#fff' }, onclick: () => {
      if (own) { q.skin = sk.id; app.save(); app.refreshBrawler(); app.rerender(); }
      else previewSkin(app, id, sk);
    } }, h('i', { style: { background: `linear-gradient(135deg,${css(sk.c1)},${css(sk.c2)})` } }), h('span', null, sk.name.replace(b.short + ' · ', '')), own ? null : h('em', null, '💎 ' + sk.gems));
  })));
  // Mastery & Partner
  const part = BRAWLERS[b.bond.partner];
  const extra = div('bd-extra',
    div('mastery', h('b', null, `Mastery: ${MASTERY_TITLES[ml.level]}`), bar(ml.into, ml.need, 'mast', ml.level < 10 ? `${ml.into}/${ml.need}` : 'MAX'), h('small', null, `${q.wins} Siege · ${q.kills} Besiegte · ${fmtN(q.dmg)} Schaden · Rekord 🏆 ${q.highest}`)),
    h('button', { class: 'partner', onclick: () => partnerDlg(app, b, part) }, h('b', null, '🤝 Partner: ' + part.name), h('span', null, b.bond.text)));
  root.append(div('bd-grid', div('bd-spacer'), div('bd-col', info, up, gear, skins, extra)));
  return root;
}
function buy(app, id, cur) { const r = P.buyBrawler(app.p, id, cur); if (r === true) { Audio_.sfx('pickup'); app.save(); toast(BRAWLERS[id].name + ' freigeschaltet!', 'good'); app.rerender(); } else toast(r, 'warn'); }
function partnerDlg(app, a, b) {
  const lines = bondDialog(a, b); modal(div('partner-dlg', h('p', null, a.bond.text), lines.map(([n, t]) => div('pl', h('b', null, n + ': '), t)), h('p', { class: 'hint' }, 'Spielen beide im selben Team, erhalten sie einen kleinen Bonus.')), { title: `${a.short} & ${b.short}` });
}
function previewSkin(app, id, sk) {
  const p = app.p; const b = BRAWLERS[id]; app.menu.show(b, sk);
  const m = modal(div('skin-prev', h('b', null, sk.name), h('p', null, `${SKIN_RARITY[sk.rarity].name} · Projektil-Effekt: ${sk.fx?.proj || '—'} · Aura: ${sk.fx?.aura || '—'}`), div('row', btn(`💎 ${sk.gems} kaufen`, () => { const r = P.buySkin(p, sk.id); if (r === true) { app.save(); m.close(); toast('Skin gekauft!', 'good'); p.brawlers[id].skin = sk.id; app.save(); app.refreshBrawler(); app.rerender(); } else toast(r, 'warn'); }, 'blue'), sk.coins ? btn(`🪙 ${fmtN(sk.coins)}`, () => { const r = P.buySkinCoins(p, sk.id); if (r === true) { app.save(); m.close(); toast('Skin gekauft!', 'good'); app.rerender(); } else toast(r, 'warn'); }, 'gold') : null)), { title: 'Skin-Vorschau', onClose: () => app.refreshBrawler() });
}
