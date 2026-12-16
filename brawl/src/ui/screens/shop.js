// Shop: tägliche Angebote, Brawler, Skins, Emotes/Pins, Pakete
import { h, div, btn, tabs, toast, fmtN, css, countdown, msToMidnightUTC, debounce, rewardPopup } from '../dom.js';
import { BRAWLERS, RARITY } from '../../data/brawlers.js';
import { SKINS, SKIN_RARITY, SKIN_BY_ID, EMOTES, PINS, EMOTE_BY_ID, PIN_BY_ID, PASS_PRICE } from '../../data/meta.js';
import { portrait } from '../menu3d.js';
import { Audio_ } from '../../audio.js';
import * as P from '../../meta/progress.js';

const cost = (c) => [c.coins ? `🪙 ${fmtN(c.coins)}` : null, c.gems ? `💎 ${c.gems}` : null].filter(Boolean).join(' ');
export const shop = {
  nav: 'shop',
  render(app, params = {}) {
    const p = app.p; const tab = params.tab || 'offers'; const root = div('screen-pane shop');
    root.append(div('pane-head', h('h2', null, 'Shop'), div('sp'), h('span', { class: 'timer' }, '⏱ Neue Angebote in ' + countdown(msToMidnightUTC()))));
    root.append(tabs([['offers', '🎁 Angebote'], ['brawlers', '🦸 Brawler'], ['skins', '🎨 Skins'], ['emotes', '😀 Emotes'], ['pins', '📌 Pins'], ['packs', '💰 Pakete']], tab, (t) => app.go('shop', { tab: t }), 'scroll'));
    const body = div('shop-body'); root.appendChild(body);
    ({ offers, brawlers: sBrawlers, skins: sSkins, emotes: sEmotes, pins: sPins, packs }[tab])(app, body, params);
    return root;
  },
};
function buy(app, fn, msg = 'Gekauft!') { const r = fn(); if (r === true) { Audio_.sfx('pickup'); app.save(); toast(msg, 'good'); app.rerender(); } else toast(r, 'warn'); }
function offers(app, body) {
  const p = app.p; const grid = div('offer-grid');
  P.shopOffers(p).forEach((o) => {
    const done = !!p.shop.bought[o.id]; const img = div('of-img');
    if (o.kind === 'brawler') portrait(BRAWLERS[o.ref], null, (u) => { if (u) img.style.backgroundImage = `url(${u})`; });
    if (o.kind === 'skin') { const s = SKIN_BY_ID[o.ref]; img.style.background = `linear-gradient(135deg,${css(s.c1)},${css(s.c2)})`; portrait(BRAWLERS[s.b], s, (u) => { if (u) img.style.backgroundImage = `url(${u})`; }); }
    if (o.icon) img.textContent = o.icon; if (o.kind === 'emote') img.textContent = EMOTE_BY_ID[o.ref].glyph; if (o.kind === 'pin') img.textContent = PIN_BY_ID[o.ref].glyph;
    grid.appendChild(div('offer' + (done ? ' done' : '') + (o.free ? ' free' : ''), o.tag ? h('em', { class: 'tag' }, o.tag) : null, img, h('b', null, o.label), o.reward ? h('small', null, P.describeReward(o.reward)) : null,
      done ? h('span', { class: 'sold' }, '✓ Heute erledigt') : btn(o.free ? 'Gratis abholen' : cost(o.cost), () => buy(app, () => (o.kind === 'pp' || o.kind === 'coins' ? P.buyPack(p, o) : P.buyOffer(p, o)), 'Gekauft!'), o.free ? 'green' : 'gold')));
  });
  body.appendChild(grid);
}
function sBrawlers(app, body) {
  const p = app.p; const grid = div('offer-grid');
  BRAWLERS.filter((b) => !p.brawlers[b.id].owned).forEach((b) => { const pr = P.brawlerPrice(b.id); const img = div('of-img'); portrait(b, null, (u) => { if (u) img.style.backgroundImage = `url(${u})`; });
    grid.appendChild(div('offer', img, h('b', null, b.name), h('small', { style: { color: RARITY[b.rarity].color } }, RARITY[b.rarity].name), div('row', btn(`🪙 ${fmtN(pr.coins)}`, () => buy(app, () => P.buyBrawler(p, b.id, 'coins'), b.name + ' freigeschaltet!'), 'gold small'), btn(`💎 ${pr.gems}`, () => buy(app, () => P.buyBrawler(p, b.id, 'gems'), b.name + ' freigeschaltet!'), 'blue small')))); });
  if (!grid.children.length) grid.appendChild(div('empty', '🎉 Du besitzt alle Brawler!')); body.appendChild(grid);
}
function sSkins(app, body, params) {
  const p = app.p; const st = app.skinFilter ||= { b: 'all', r: 'all', owned: false, page: 0 }; const per = 24;
  const sel = h('select', { class: 'sel', onchange: (e) => { st.b = e.target.value; st.page = 0; app.rerender(); } }, h('option', { value: 'all' }, 'Alle Brawler'), BRAWLERS.map((b) => h('option', { value: b.id, selected: String(b.id) === String(st.b) }, b.name)));
  const rs = h('select', { class: 'sel', onchange: (e) => { st.r = e.target.value; st.page = 0; app.rerender(); } }, h('option', { value: 'all' }, 'Alle Seltenheiten'), Object.values(SKIN_RARITY).map((r) => h('option', { value: r.id, selected: r.id === st.r }, r.name)));
  body.appendChild(div('filters', sel, rs, h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: st.owned, onchange: (e) => { st.owned = e.target.checked; st.page = 0; app.rerender(); } }), ' Nur besessene')));
  const L = SKINS.filter((s) => (st.b === 'all' || s.b === +st.b) && (st.r === 'all' || s.rarity === st.r) && (!st.owned || p.skins[s.id])); const pages = Math.ceil(L.length / per);
  st.page = Math.min(st.page, Math.max(0, pages - 1)); const grid = div('offer-grid');
  L.slice(st.page * per, st.page * per + per).forEach((s) => {
    const own = !!p.skins[s.id]; const img = div('of-img'); img.style.background = `linear-gradient(135deg,${css(s.c1)},${css(s.c2)})`; portrait(BRAWLERS[s.b], s, (u) => { if (u) img.style.backgroundImage = `url(${u})`; });
    grid.appendChild(div('offer skin-' + s.rarity + (own ? ' done' : ''), h('em', { class: 'tag', style: { background: SKIN_RARITY[s.rarity].color } }, SKIN_RARITY[s.rarity].name), img, h('b', null, s.name), own ? h('span', { class: 'sold' }, '✓ Im Besitz') : div('row', btn(`💎 ${s.gems}`, () => buy(app, () => P.buySkin(p, s.id), 'Skin gekauft!'), 'blue small'), s.coins ? btn(`🪙 ${fmtN(s.coins)}`, () => buy(app, () => P.buySkinCoins(p, s.id), 'Skin gekauft!'), 'gold small') : null)));
  });
  body.appendChild(grid);
  if (pages > 1) body.appendChild(div('pager', btn('◀', () => { st.page = Math.max(0, st.page - 1); app.rerender(); }, 'ghost small'), h('span', null, `Seite ${st.page + 1}/${pages} · ${L.length} Skins`), btn('▶', () => { st.page = Math.min(pages - 1, st.page + 1); app.rerender(); }, 'ghost small')));
}
function sEmotes(app, body) {
  const p = app.p; const grid = div('emo-grid'); const slots = p.loadout.emotes;
  body.appendChild(div('loadout', h('b', null, 'Auswahl (Emote-Rad):'), slots.map((id, i) => h('button', { class: 'slot', onclick: () => pickSlot(app, 'emotes', i) }, EMOTE_BY_ID[id]?.glyph || '＋'))));
  EMOTES.forEach((e) => { const own = !!p.emotes[e.id]; grid.appendChild(h('button', { class: 'emo' + (own ? ' own' : ''), onclick: () => { if (own) { Audio_.sfx('emote'); toast(`${e.glyph}`); } else buy(app, () => P.buyEmote(p, e.id), 'Emote gekauft!'); } }, h('i', null, e.glyph), own ? h('small', null, '✓') : h('small', null, e.gems ? `💎${e.gems}` : `🪙${e.coins}`))); });
  body.appendChild(grid);
}
function sPins(app, body) {
  const p = app.p; const grid = div('emo-grid');
  PINS.forEach((e) => { const own = !!p.pins[e.id]; grid.appendChild(h('button', { class: 'emo pin' + (own ? ' own' : ''), style: { '--pc': e.bg }, onclick: () => { if (!own) buy(app, () => P.buyPin(p, e.id), 'Pin gekauft!'); } }, h('i', null, e.glyph), own ? h('small', null, '✓') : h('small', null, `🪙${e.coins}`))); });
  body.appendChild(grid);
}
export function pickSlot(app, kind, i) {
  const p = app.p; const src = kind === 'emotes' ? p.emotes : p.pins; const map = kind === 'emotes' ? EMOTE_BY_ID : PIN_BY_ID;
  import('../dom.js').then(({ modal }) => { const g = div('emo-grid'); const m = modal(g, { title: 'Auswählen' }); Object.keys(src).forEach((id) => g.appendChild(h('button', { class: 'emo own', onclick: () => { P.setLoadout(p, kind, i, id); app.save(); m.close(); app.rerender(); } }, h('i', null, map[id].glyph)))); });
}
function packs(app, body) {
  const p = app.p; const grid = div('offer-grid');
  [{ id: 'co0', label: '500 Münzen', icon: '🪙', reward: { coins: 500 }, cost: { gems: 15 } }, { id: 'co1', label: '2.000 Münzen', icon: '💰', reward: { coins: 2000 }, cost: { gems: 50 } }, { id: 'co2', label: '6.000 Münzen', icon: '💰', reward: { coins: 6000 }, cost: { gems: 140 } }, { id: 'co3', label: '20.000 Münzen', icon: '🏦', reward: { coins: 20000 }, cost: { gems: 420 } },
    { id: 'pp0', label: '100 Kraftpunkte', icon: '⚡', reward: { pp: 100 }, cost: { coins: 400 } }, { id: 'pp1', label: '350 Kraftpunkte', icon: '⚡', reward: { pp: 350 }, cost: { coins: 1300 } }, { id: 'pp2', label: '1.000 Kraftpunkte', icon: '⚡', reward: { pp: 1000 }, cost: { coins: 3400 } }, { id: 'pp3', label: '3.000 Kraftpunkte', icon: '🔋', reward: { pp: 3000 }, cost: { coins: 9500 } }].forEach((o) => {
    grid.appendChild(div('offer', div('of-img', o.icon), h('b', null, o.label), btn(cost(o.cost), () => buy(app, () => P.buyPack(p, o)), 'gold')));
  });
  body.appendChild(grid);
  body.appendChild(div('note', h('p', null, '💎 Edelsteine gibt es gratis durch Aufgaben, Pfad, Pass, Erfolge und Ligen. Es gibt keine Echtgeld-Käufe in diesem Spiel.')));
}
