// Bildschirme: Ausrüstung, Shop, Battle Pass, Missionen/Erfolge, Ränge, Profil
import { store } from '../client/store.js';
import { audio } from '../client/audio.js';
import { WEAPON_LIST, WEAPONS, PRIMARIES, SECONDARIES, MELEES, CLASS_NAMES } from '../shared/weapons.js';
import { CATALOG, RARITY, SKIN_BY_ID, SKIN_STYLES, PLAYABLE_CHARS, CHAR_BY_ID, EMOTES, KILL_FX, TITLES, TITLE_BY_ID, FRAMES, FRAME_BY_ID, RANKS } from '../data/cosmetics.js';
import { weaponState, buyWeapon, xpNeed, MAX_LEVEL } from '../meta/progress.js';
import { dailyOffers, weeklyOffers, buyItem, buyWithTokens, equip } from '../meta/shop.js';
import { addPassXp, passPlan, passTier, PASS_TIERS, PASS_XP, PREMIUM_PRICE, claim, claimAll, buyPremium, describeReward, rarityColor, ensureSeason } from '../meta/pass.js';
import { TEMPLATES, SCOPE_INFO, textOf, claimable, rewardOf, ensureMissions } from '../meta/missions.js';
import { ACHIEVEMENTS } from '../meta/achievements.js';
import { rankOf, TIER_LIST, PLACEMENT_MATCHES, RP_PER_TIER } from '../meta/ranks.js';
import { activeEvent, eventShop, multiplierLabel } from '../meta/events.js';
import { addXp } from '../meta/progress.js';
import { seasonName, daysLeftInMonth, hoursToNextDay } from '../meta/dates.js';
import { MODES } from '../shared/modes.js';
import { MAP_DEFS } from '../shared/maps.js';
import { ui, esc, fmt, $, $$, tabs, bar, rc, frameStyle, fmtDur } from './core.js';
import { app } from './app.js';

const S = { locker: { tab: 'weapons', slot: 'primary' }, shop: { tab: 'daily', filter: 'all' }, mis: { tab: 'daily' }, prof: { tab: 'stats' }, rank: {}, pass: {} };
const P = () => store.profile;
const typeName = { wskin: 'Waffen-Skin', char: 'Charakter', emote: 'Emote', fx: 'Abschlusseffekt', frame: 'Rahmen', title: 'Titel' };
const typeIcon = { wskin: '🔫', char: '🧑', emote: '💃', fx: '✨', frame: '🖼', title: '🏷' };

/** Gegenstands-Kachel */
function itemCard(id, o = {}) {
  const it = CATALOG[id]; if (!it) return ''; const owned = P().owned.includes(id); const col = RARITY[it.rarity].color; const eq = isEquipped(it);
  let icon = typeIcon[it.type]; if (it.type === 'frame') icon = `<span class="avatar" style="--frame:${FRAME_BY_ID[it.ref].c};width:54px;height:54px">${esc(P().name[0] || '?')}</span>`;
  if (it.type === 'wskin') { const st = SKIN_BY_ID[it.style]; icon = `<span style="font-size:13px;font-weight:900;letter-spacing:.06em;color:#${st.c1.toString(16).padStart(6, '0')};text-shadow:0 0 12px #${st.c2.toString(16).padStart(6, '0')}">${esc(WEAPONS[it.w].name.split(' ')[0].toUpperCase())}</span>`; }
  return `<div class="item rar ${owned ? 'own' : ''} ${o.sel ? 'sel' : ''}" style="--rc:${col}" data-act="${o.act || 'preview'}" data-id="${esc(id)}" ${o.extra || ''}>
<div class="ic" style="background:linear-gradient(135deg,color-mix(in srgb,${col} 30%,#1b1713),#1b1713)">${icon}</div><div class="nm">${esc(o.name || it.name)}</div>
<div class="meta"><span style="color:${col}">${RARITY[it.rarity].name}</span>${o.price !== undefined ? `<span class="price">${owned ? '✔' : o.tokens ? `<span class="tk">◈ ${o.price}</span>` : fmt(o.price) + ' ◎'}</span>` : owned ? `<span>${eq ? '<b style="color:var(--avo2)">Aktiv</b>' : 'Besitz'}</span>` : '<span class="dim">gesperrt</span>'}</div>${o.badge ? `<span class="tag pill t">${o.badge}</span>` : ''}</div>`;
}
function isEquipped(it) { const e = P().eq; switch (it.type) { case 'wskin': return (e.skins[it.w] || 'standard') === it.style; case 'char': return e.char === it.ref; case 'emote': return e.emotes.includes(it.ref); case 'fx': return e.fx === it.ref; case 'frame': return e.frame === it.ref; case 'title': return e.title === it.ref; default: return false; } }

// ---------------------------------------------------------------- Ausrüstung
const slotWeapons = { primary: PRIMARIES, secondary: SECONDARIES, melee: MELEES };
ui.register('locker', {
  render(_, p) {
    const L = S.locker; const tab = L.tab; const lo = p.loadouts[p.loadoutIdx];
    const head = `<h2>Ausrüstung</h2><div class="sub">Drei Loadouts speichern. Skins, Charaktere, Emotes und Effekte ausrüsten.</div>
<div class="row wrap" style="margin-bottom:12px">${p.loadouts.map((l, i) => `<button class="btn ${i === p.loadoutIdx ? 'p' : ''}" data-act="loadout" data-i="${i}">${esc(l.name)}</button>`).join('')}<button class="btn s" data-act="renameLoadout">✎ Umbenennen</button></div>
${tabs([['weapons', 'Waffen'], ['skins', 'Waffen-Skins'], ['chars', 'Charaktere'], ['emotes', 'Emotes'], ['fx', 'Effekte'], ['profile', 'Rahmen & Titel']], tab, 'lockerTab')}`;
    let body = '';
    if (tab === 'weapons') {
      body = ['primary', 'secondary', 'melee'].map((slot) => `<h3 style="margin:10px 0 8px">${{ primary: 'Primärwaffe', secondary: 'Sekundärwaffe', melee: 'Nahkampf' }[slot]}</h3><div class="grid ga">${slotWeapons[slot].map((w) => { const st = weaponState(p, w.id); const on = lo[slot] === w.id; return `<div class="item rar ${on ? 'sel' : ''}" style="--rc:${st === 'owned' ? 'var(--avo)' : '#4b4035'}" data-act="pickWeapon" data-slot="${slot}" data-id="${w.id}"><div class="nm">${esc(w.name)}</div><div class="muted sm">${esc(CLASS_NAMES[w.cls] || w.cls)} · ${w.dmg} Schaden · ${Math.round(w.rpm)} U/min</div><div class="muted sm" style="min-height:32px">${esc(w.desc || '')}</div><div class="meta">${st === 'owned' ? (on ? '<b style="color:var(--avo2)">Ausgewählt</b>' : '<span>Besitz</span>') : st === 'locked' ? `<span class="dim">🔒 Level ${w.unlock}</span>` : `<span class="price">${fmt(w.price)} ◎ kaufen</span>`}</div></div>`; }).join('')}</div>`).join('');
    } else if (tab === 'skins') {
      const wid = L.slot === 'primary' ? lo.primary : L.slot === 'secondary' ? lo.secondary : lo.melee; const w = WEAPONS[wid];
      body = `<div class="row wrap" style="margin-bottom:12px">${['primary', 'secondary', 'melee'].map((s) => `<button class="btn s ${L.slot === s ? 'p' : ''}" data-act="skinSlot" data-slot="${s}">${esc(WEAPONS[lo[s]].name)}</button>`).join('')}</div>
<div class="grid ga">${SKIN_STYLES.map((st) => { const id = st.id === 'standard' ? `${wid}:standard` : `${wid}:${st.id}`; return itemCard(id, { act: 'skinPick' }); }).join('')}</div><div class="muted sm" style="margin-top:8px">Waffe: <b>${esc(w.name)}</b>. Nicht besessene Skins gibt es im Shop.</div>`;
    } else if (tab === 'chars') body = `<div class="grid ga">${PLAYABLE_CHARS.map((c) => itemCard('char:' + c.id, { act: 'itemPick' })).join('')}</div>`;
    else if (tab === 'emotes') body = `<div class="card" style="margin-bottom:12px"><h3>Emote-Rad (4 Plätze)</h3><div class="row wrap" style="margin-top:8px">${p.eq.emotes.map((e, i) => `<div class="sel-card ${L.emoteSlot === i ? 'on' : ''}" data-act="emoteSlot" data-i="${i}" style="min-width:130px"><span class="dim sm">Platz ${i + 1}</span><br><b>${e ? esc(EMOTES.find((x) => x.id === e).name) : '— leer —'}</b></div>`).join('')}</div><div class="muted sm" style="margin-top:6px">Wähle einen Platz und klicke ein Emote. Im Spiel: ${esc(String(store.settings.keys.emote).replace('Key', ''))} halten, mit der Maus wählen, loslassen.</div></div><div class="grid ga">${EMOTES.map((e) => itemCard('emote:' + e.id, { act: 'emotePick' })).join('')}</div>`;
    else if (tab === 'fx') body = `<div class="grid ga">${KILL_FX.map((f) => itemCard('fx:' + f.id, { act: 'itemPick' })).join('')}</div>`;
    else body = `<h3 style="margin-bottom:8px">Profilrahmen</h3><div class="grid ga">${FRAMES.map((f) => itemCard('frame:' + f.id, { act: 'itemPick' })).join('')}</div><h3 style="margin:16px 0 8px">Titel</h3><div class="grid ga">${TITLES.map((t) => itemCard('title:' + t.id, { act: 'itemPick' })).join('')}<div class="item" data-act="titleNone"><div class="nm">Kein Titel</div></div></div>`;
    return head + body;
  },
  after(_, root) { app.stage.fromProfile(P()); },
});
ui.act('lockerTab', (el) => { S.locker.tab = el.dataset.id; ui.render(); });
ui.act('loadout', (el) => { P().loadoutIdx = +el.dataset.i; store.touch(); app.stage.fromProfile(P()); ui.render(); });
ui.act('renameLoadout', async () => { const p = P(); const n = await ui.prompt('Loadout umbenennen', p.loadouts[p.loadoutIdx].name); if (n) { p.loadouts[p.loadoutIdx].name = n.slice(0, 16) || 'Set'; store.touch(); ui.render(); } });
ui.act('pickWeapon', (el) => {
  const p = P(), id = el.dataset.id, slot = el.dataset.slot; const st = weaponState(p, id);
  if (st === 'locked') return ui.toast(`Freigeschaltet ab Level ${WEAPONS[id].unlock}`, 'bad');
  if (st === 'buyable') { const w = WEAPONS[id]; ui.confirm('Waffe kaufen', `<b>${esc(w.name)}</b> für <span class="price">${fmt(w.price)} ◎</span> freischalten?`, 'Kaufen').then((ok) => { if (!ok) return; const r = buyWeapon(p, id); if (r.ok) { audio.buy(); ui.toast(`${w.name} freigeschaltet`, 'ok'); p.loadouts[p.loadoutIdx][slot] = id; store.save(); store.touch(); app.stage.fromProfile(p); ui.render(); } else ui.toast(r.err, 'bad'); }); return;
  }
  p.loadouts[p.loadoutIdx][slot] = id; store.touch(); app.stage.fromProfile(p); audio.ok_(); ui.render();
});
ui.act('skinSlot', (el) => { S.locker.slot = el.dataset.slot; ui.render(); });
ui.act('skinPick', (el) => { const id = el.dataset.id; const it = CATALOG[id]; if (P().owned.includes(id)) { equip(P(), id); store.touch(); app.stage.fromProfile(P()); app.stage.showItem(it); audio.ok_(); ui.render(); } else { app.stage.showItem(it); ui.toast('Diesen Skin gibt es im Shop', ''); } });
ui.act('itemPick', (el) => { const id = el.dataset.id; const it = CATALOG[id]; if (P().owned.includes(id)) { const r = equip(P(), id); if (r.ok) { store.touch(); if (it.type === 'char') app.stage.set({ char: it.ref }); else app.stage.showItem(it); audio.ok_(); ui.render(); } } else { app.stage.showItem(it); ui.toast(it.src === 'level' ? 'Wird durch Level-Aufstieg freigeschaltet' : it.src === 'achievement' ? 'Wird über Erfolge freigeschaltet' : 'Gibt es im Shop', ''); } });
ui.act('emoteSlot', (el) => { S.locker.emoteSlot = +el.dataset.i; ui.render(); });
ui.act('emotePick', (el) => { const id = el.dataset.id; const it = CATALOG[id]; if (!P().owned.includes(id)) { app.stage.showItem(it); return ui.toast('Gibt es im Shop', ''); } equip(P(), id, S.locker.emoteSlot ?? 0); app.stage.showItem(it); store.touch(); ui.render(); });
ui.act('titleNone', () => { P().eq.title = null; store.touch(); ui.render(); });
ui.act('preview', (el) => { app.stage.showItem(CATALOG[el.dataset.id]); });

// ---------------------------------------------------------------- Shop
ui.register('shop', {
  render(_, p) {
    const t = S.shop.tab; const ev = activeEvent(); const tabsL = [['daily', 'Täglich'], ['weekly', 'Wöchentlich'], ['all', 'Alle Gegenstände'], ['weapons', 'Waffen']]; if (ev) tabsL.push(['event', `${ev.icon} ${ev.name}`]);
    let body = '';
    if (t === 'daily') body = `<div class="muted sm" style="margin-bottom:10px">Neues Angebot in ${hoursToNextDay()} Std.</div><div class="grid ga">${dailyOffers().map((o) => itemCard(o.id, { act: 'buyItem', price: o.price, extra: `data-price="${o.price}"`, badge: o.off ? `−${o.off}%` : '' })).join('')}</div>`;
    else if (t === 'weekly') body = `<div class="muted sm" style="margin-bottom:10px">Wöchentliche Highlights mit 20 % Rabatt.</div><div class="grid ga">${weeklyOffers().map((o) => itemCard(o.id, { act: 'buyItem', price: o.price, extra: `data-price="${o.price}"`, badge: `−${o.off}%` })).join('')}</div>`;
    else if (t === 'all') {
      const f = S.shop.filter; const list = Object.values(CATALOG).filter((i) => i.src === 'shop' && (f === 'all' || i.type === f) && (!S.shop.rar || i.rarity === S.shop.rar)).sort((a, b) => RARITY[a.rarity].order - RARITY[b.rarity].order || a.price - b.price).slice(0, S.shop.limit || 60);
      const total = Object.values(CATALOG).filter((i) => i.src === 'shop' && (f === 'all' || i.type === f) && (!S.shop.rar || i.rarity === S.shop.rar)).length;
      body = `<div class="row wrap" style="margin-bottom:12px"><select data-chg="shopFilter" style="width:200px">${[['all', 'Alle Typen'], ['wskin', 'Waffen-Skins'], ['char', 'Charaktere'], ['emote', 'Emotes'], ['fx', 'Effekte']].map(([v, l]) => `<option value="${v}" ${v === f ? 'selected' : ''}>${l}</option>`).join('')}</select><select data-chg="shopRar" style="width:200px"><option value="">Alle Seltenheiten</option>${Object.values(RARITY).map((r) => `<option value="${r.id}" ${S.shop.rar === r.id ? 'selected' : ''}>${r.name}</option>`).join('')}</select><span class="muted sm">${total} Gegenstände</span></div><div class="grid ga">${list.map((i) => itemCard(i.id, { act: 'buyItem', price: i.price, extra: `data-price="${i.price}"` })).join('')}</div>${total > list.length ? '<div class="c" style="margin-top:14px"><button class="btn" data-act="shopMore">Mehr anzeigen</button></div>' : ''}`;
    } else if (t === 'weapons') body = `<div class="muted sm" style="margin-bottom:10px">Waffen werden mit Level freigeschaltet und für Credits gekauft.</div><div class="grid ga">${WEAPON_LIST.map((w) => { const st = weaponState(p, w.id); return `<div class="item rar" style="--rc:${st === 'owned' ? 'var(--avo)' : '#4b4035'}" data-act="buyWeapon" data-id="${w.id}"><div class="nm">${esc(w.name)}</div><div class="muted sm">${esc(CLASS_NAMES[w.cls] || w.cls)}</div><div class="muted sm" style="min-height:32px">${esc(w.desc || '')}</div><div class="meta">${st === 'owned' ? '<span>✔ Besitz</span>' : st === 'locked' ? `<span class="dim">🔒 Level ${w.unlock}</span>` : `<span class="price">${fmt(w.price)} ◎</span>`}</div></div>`; }).join('')}</div>`;
    else if (t === 'event' && ev) body = `<div class="card" style="margin-bottom:12px"><b>${ev.icon} ${esc(ev.name)}</b> – ${esc(ev.desc)}<br><span class="tk">◈ ${p.tokens || 0} Marken</span> – Marken gibt es für jedes Match und Ereignis-Missionen.</div><div class="grid ga">${eventShop(ev).map((o) => itemCard(o.id, { act: 'buyEvent', price: o.tokens, tokens: true, extra: `data-tokens="${o.tokens}"` })).join('')}</div>`;
    return `<div class="row"><h2 style="margin:0">Shop</h2><div class="grow"></div><div class="chip cr">◎ ${fmt(p.credits)}</div></div><div class="sub">Credits verdienst du durch Spielen – echtes Geld wird nicht verwendet.</div>${tabs(tabsL, t, 'shopTab')}${body}`;
  },
});
ui.act('shopTab', (el) => { S.shop.tab = el.dataset.id; S.shop.limit = 60; ui.render(); });
ui.act('shopFilter', (el) => { S.shop.filter = el.value; S.shop.limit = 60; ui.render(); });
ui.act('shopRar', (el) => { S.shop.rar = el.value; S.shop.limit = 60; ui.render(); });
ui.act('shopMore', () => { S.shop.limit = (S.shop.limit || 60) + 60; ui.render(); });
ui.act('buyItem', async (el) => {
  const id = el.dataset.id, it = CATALOG[id], price = +el.dataset.price; app.stage.showItem(it); const p = P(); if (p.owned.includes(id)) return ui.toast('Bereits im Besitz');
  const ok = await ui.confirm('Kaufen', `<b>${esc(it.name)}</b> (${RARITY[it.rarity].name}) für <span class="price">${fmt(price)} ◎</span>?<br><span class="muted sm">Guthaben: ${fmt(p.credits)} ◎</span>`, 'Kaufen'); if (!ok) return;
  const r = buyItem(p, id, price); if (r.ok) { audio.buy(); ui.toast(`${it.name} gekauft`, 'ok'); store.save(); store.touch(); ui.render(); } else ui.toast(r.err, 'bad');
});
ui.act('buyEvent', async (el) => { const id = el.dataset.id, it = CATALOG[id], tk = +el.dataset.tokens; app.stage.showItem(it); const p = P(); if (p.owned.includes(id)) return; if (!(await ui.confirm('Mit Marken kaufen', `<b>${esc(it.name)}</b> für <span class="tk">◈ ${tk}</span>?`, 'Kaufen'))) return; const r = buyWithTokens(p, id, tk); if (r.ok) { audio.buy(); ui.toast('Gekauft', 'ok'); store.save(); ui.render(); } else ui.toast(r.err, 'bad'); });
ui.act('buyWeapon', async (el) => { const p = P(), id = el.dataset.id, w = WEAPONS[id], st = weaponState(p, id); if (st === 'owned') return ui.toast('Bereits freigeschaltet'); if (st === 'locked') return ui.toast(`Ab Level ${w.unlock}`, 'bad'); if (!(await ui.confirm('Waffe kaufen', `<b>${esc(w.name)}</b> für <span class="price">${fmt(w.price)} ◎</span>?`, 'Kaufen'))) return; const r = buyWeapon(p, id); if (r.ok) { audio.buy(); ui.toast('Freigeschaltet', 'ok'); store.save(); store.touch(); ui.render(); } else ui.toast(r.err, 'bad'); });

// ---------------------------------------------------------------- Battle Pass
ui.register('pass', {
  render(_, p) {
    ensureSeason(p); const plan = passPlan(p.pass.season); const tier = passTier(p); const into = p.pass.xp - tier * PASS_XP; const left = tier >= PASS_TIERS;
    const cell = (t, track) => { const r = plan[t - 1][track]; const got = (track === 'free' ? p.pass.claimed : p.pass.claimedP).includes(t); const can = t <= tier && !got && (track === 'free' || p.bpOwned); const locked = track === 'prem' && !p.bpOwned; return `<div class="rw" style="color:${r.item ? rarityColor(r) : 'var(--cream)'}">${esc(describeReward(r)).replace(' + ', '<br>')}</div>${got ? '<span class="pill g">✔ abgeholt</span>' : can ? `<button class="btn s g" data-act="claimPass" data-t="${t}" data-tr="${track}">Abholen</button>` : `<span class="pill">${locked ? '🔒 Premium' : 'Stufe ' + t}</span>`}`; };
    return `<div class="row"><h2 style="margin:0">Battle Pass · Saison „${seasonName()}“</h2><div class="grow"></div><span class="pill t">Noch ${daysLeftInMonth()} Tage</span></div><div class="sub">100 Stufen. Jedes Match gibt Pass-XP (so viele wie XP). Der Premium-Pass wird mit Credits freigeschaltet.</div>
<div class="card row wrap"><div class="lvl" style="min-width:300px;flex:1"><b>Stufe ${tier}${left ? ' (max)' : ''}</b>${bar(left ? 1 : into, left ? 1 : PASS_XP, 't')}<small>${left ? 'Alle Stufen erreicht' : `${into} / ${PASS_XP} XP bis Stufe ${tier + 1}`}</small></div>
${p.bpOwned ? '<span class="pill g">★ Premium aktiv</span>' : `<button class="btn p" data-act="buyPremium">★ Premium für ${fmt(PREMIUM_PRICE)} ◎</button>`}<button class="btn" data-act="claimAllPass">Alle abholen</button></div>
<h3 style="margin:16px 0 6px">Kostenlose Spur</h3><div class="passrow" id="prow1">${plan.map((x, i) => `<div class="tier ${x.tier <= tier ? 'reach' : ''} ${x.tier === Math.max(1, tier) ? 'cur' : ''}"><div class="tn">${x.tier}</div>${cell(x.tier, 'free')}</div>`).join('')}</div>
<h3 style="margin:10px 0 6px">★ Premium-Spur</h3><div class="passrow" id="prow2">${plan.map((x) => `<div class="tier ${x.tier <= tier ? 'reach' : ''} ${x.tier === Math.max(1, tier) ? 'cur' : ''}"><div class="tn">${x.tier}</div>${cell(x.tier, 'prem')}</div>`).join('')}</div>`;
  },
  after(_, root) { const a = $('#prow1', root), b = $('#prow2', root); const t = Math.max(0, passTier(P()) - 2); const x = t * 126; if (a) a.scrollLeft = x; if (b) b.scrollLeft = x; if (a && b) { a.onscroll = () => { b.scrollLeft = a.scrollLeft; }; b.onscroll = () => { a.scrollLeft = b.scrollLeft; }; } },
});
ui.act('claimPass', (el) => { const r = claim(P(), +el.dataset.t, el.dataset.tr); if (r.ok) { audio.ok_(); ui.toast(`Erhalten: ${describeReward(r.reward)}`, 'ok'); store.save(); store.touch(); ui.render(); } else ui.toast(r.err, 'bad'); });
ui.act('claimAllPass', () => { const r = claimAll(P()); if (r.n) { audio.buy(); ui.toast(`${r.n} Belohnungen abgeholt`, 'ok'); store.save(); store.touch(); ui.render(); } else ui.toast('Nichts zum Abholen'); });
ui.act('buyPremium', async () => { if (!(await ui.confirm('Premium-Pass', `Premium für <span class="price">${fmt(PREMIUM_PRICE)} ◎</span> freischalten? Gilt für diese Saison, bereits erreichte Stufen sind rückwirkend abholbar.`, 'Freischalten'))) return; const r = buyPremium(P()); if (r.ok) { audio.buy(); ui.toast('Premium freigeschaltet', 'ok'); store.save(); store.touch(); ui.render(); } else ui.toast(r.err, 'bad'); });

// ---------------------------------------------------------------- Missionen & Erfolge
ui.register('missions', {
  render(_, p) {
    ensureMissions(p); const t = S.mis.tab; const ev = activeEvent(); const tl = [['daily', 'Täglich'], ['weekly', 'Wöchentlich'], ['monthly', 'Monatlich']]; if (ev) tl.push(['event', ev.name]); tl.push(['ach', `Erfolge (${Object.keys(p.ach).length}/${ACHIEVEMENTS.length})`]);
    let body = '';
    if (t === 'ach') body = `<div class="grid ga" style="grid-template-columns:repeat(auto-fill,minmax(300px,1fr))">${ACHIEVEMENTS.map((a) => { const v = Math.min(a.goal, a.get(p)); const done = !!p.ach[a.id]; return `<div class="mission ${done ? 'done' : ''}"><div class="txt"><b>${done ? '🏆 ' : ''}${esc(a.name)}</b><div class="muted sm">${esc(a.desc)}</div>${bar(v, a.goal)}<div class="dim sm">${fmt(v)} / ${fmt(a.goal)}${a.title ? ' · Titel' : ''}</div></div><div class="price">+${fmt(a.credits)} ◎</div></div>`; }).join('')}</div>`;
    else { const g = p.missions[t]; const info = SCOPE_INFO[t]; const rw = rewardOf(t); body = g ? `<div class="muted sm" style="margin-bottom:10px">Belohnung je Mission: ${rw.xp} XP, ${rw.credits} ◎, ${rw.pass} Pass-XP${rw.tokens ? `, ${rw.tokens} Marken` : ''}</div><div class="col">${g.list.map((m, i) => { const done = m.prog >= m.goal; return `<div class="mission ${done ? 'done' : ''}"><div class="txt"><b>${esc(textOf(m))}</b>${bar(m.prog, m.goal)}<div class="dim sm">${fmt(m.prog)} / ${fmt(m.goal)}</div></div>${m.claimed ? '<span class="pill g">✔ erhalten</span>' : done ? `<button class="btn g" data-act="claimMission" data-s="${t}" data-i="${i}">Abholen</button>` : '<span class="pill">läuft</span>'}</div>`; }).join('')}</div>` : '<div class="empty">Keine Missionen aktiv.</div>'; void info; }
    return `<h2>Missionen & Erfolge</h2><div class="sub">Missionen wechseln automatisch nach Datum. Fortschritt zählt aus normalen Matches.</div>${tabs(tl, t, 'misTab')}${body}`;
  },
});
ui.act('misTab', (el) => { S.mis.tab = el.dataset.id; ui.render(); });
ui.act('claimMission', (el) => {
  const p = P(); const g = p.missions[el.dataset.s]; const m = g.list[+el.dataset.i]; if (!m || m.claimed || m.prog < m.goal) return; m.claimed = true; const rw = rewardOf(el.dataset.s);
  const a = addXp(p, rw.xp); p.credits += rw.credits; addPassXp(p, rw.pass); if (rw.tokens) p.tokens = (p.tokens || 0) + rw.tokens;
  audio.ok_(); ui.toast(`+${rw.xp} XP, +${rw.credits} ◎${a.ups.length ? ` · Level ${p.level}!` : ''}`, 'ok'); store.save(); store.touch(); ui.render();
});

// ---------------------------------------------------------------- Ränge
ui.register('ranks', {
  render(_, p) {
    const r = rankOf(p.rank.rp); const pk = rankOf(p.rank.peak);
    const list = Object.values(store.data.profiles).map((q) => ({ name: q.name, rp: q.rank.rp, lvl: q.level, w: q.stats.wins, me: q.id === p.id })).sort((a, b) => b.rp - a.rp);
    return `<h2>Ränge</h2><div class="sub">Ranglisten-Spiele gibt es im Modus „Ranked“ (1v1, 2v2). Gegner passen sich deinem Rang an.</div>
<div class="grid g2"><div class="card"><div class="row"><div class="rank-badge" style="--rc:${r.color};width:84px;height:84px;font-size:30px">${r.elite ? '★' : r.name.split(' ')[1]}</div><div><h3 style="font-size:24px;color:${r.color}">${esc(r.name)}</h3><div class="muted">${r.into}${r.elite ? '' : ' / ' + RP_PER_TIER} RP · Rekord: ${esc(pk.name)}</div>${bar(r.elite ? 1 : r.into, r.elite ? 1 : RP_PER_TIER, 't')}<div class="sm muted" style="margin-top:4px">${p.rank.placed < PLACEMENT_MATCHES ? `Platzierungsspiele: ${p.rank.placed}/${PLACEMENT_MATCHES} (doppelte Punkte)` : p.rank.shield ? '🛡 Abstiegsschutz aktiv' : ''}</div></div></div><button class="btn p" style="margin-top:12px" data-act="playRanked">🏆 Ranglistenspiel</button></div>
<div class="card"><h3>Letzte Ranglistenspiele</h3>${p.rank.history.length ? `<table class="t">${p.rank.history.slice(-8).reverse().map((h) => `<tr><td>${new Date(h.t).toLocaleDateString('de-DE')}</td><td style="color:${h.d >= 0 ? 'var(--avo2)' : 'var(--bad)'}">${h.d >= 0 ? '+' : ''}${h.d} RP${h.quit ? ' (Abbruch)' : ''}</td><td class="r">${h.rp} RP</td></tr>`).join('')}</table>` : '<div class="empty">Noch keine Ranglistenspiele.</div>'}</div></div>
<div class="card" style="margin-top:12px"><h3>Rangleiter</h3><div class="row wrap" style="margin-top:8px">${TIER_LIST.map((t, i) => `<div class="sel-card ${i === r.idx ? 'on' : ''}" style="min-width:104px;text-align:center;border-color:${t.color}55"><b style="color:${t.color}">${esc(t.name)}</b><div class="dim sm">${i * RP_PER_TIER}+ RP</div></div>`).join('')}</div></div>
<div class="card" style="margin-top:12px"><h3>Rangliste (dieses Gerät)</h3><table class="t"><tr><th>#</th><th>Spieler</th><th>Rang</th><th>Level</th><th>Siege</th></tr>${list.map((q, i) => `<tr class="${q.me ? 'me' : ''}"><td>${i + 1}</td><td>${esc(q.name)}</td><td>${esc(rankOf(q.rp).name)} (${q.rp})</td><td>${q.lvl}</td><td>${q.w}</td></tr>`).join('')}</table><div class="muted sm" style="margin-top:6px">Die Rangliste vergleicht die Profile auf diesem Gerät. Ein globales Leaderboard würde einen zentralen Server voraussetzen.</div></div>`;
  },
});
ui.act('playRanked', () => app.startSolo({ modeId: 'ranked', size: 1 }));

// ---------------------------------------------------------------- Profil
const FRIEND_KEY = 'friends';
ui.register('profile', {
  render(_, p) {
    const t = S.prof.tab; const s = p.stats; const kd = s.deaths ? (s.kills / s.deaths).toFixed(2) : s.kills; const acc = s.shots ? Math.round((s.hits / s.shots) * 100) : 0; const title = p.eq.title ? (TITLE_BY_ID[p.eq.title] || {}).name : '';
    const tl = [['stats', 'Statistik'], ['history', 'Verlauf'], ['friends', 'Freunde'], ['data', 'Konto & Daten']]; let body = '';
    if (t === 'stats') body = `<div class="grid g4" style="margin-bottom:12px">${[['Spiele', s.matches], ['Siege', s.wins], ['Niederlagen', s.losses], ['Eliminierungen', fmt(s.kills)], ['Tode', fmt(s.deaths)], ['K/T', kd], ['Kopftreffer', fmt(s.headshots)], ['Trefferquote', acc + '%'], ['Schaden', fmt(s.damage)], ['Beste Serie', s.bestStreak], ['Flaggen', s.flags], ['Spielzeit', fmtDur(s.playtime)]].map(([l, v]) => `<div class="stat"><b>${v}</b><small>${l}</small></div>`).join('')}</div>
<div class="grid g2"><div class="card"><h3>Beste Waffen (Kills)</h3><table class="t">${Object.entries(s.perWeapon).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([w, n]) => `<tr><td>${esc((WEAPONS[w] || {}).name || w)}</td><td class="r">${n}</td></tr>`).join('') || '<tr><td class="dim">Noch keine Daten</td></tr>'}</table></div>
<div class="card"><h3>Modi</h3><table class="t">${Object.entries(s.perMode).sort((a, b) => b[1].m - a[1].m).map(([m, v]) => `<tr><td>${esc((MODES[m] || {}).name || m)}</td><td>${v.m} Spiele</td><td class="r">${v.m ? Math.round((v.w / v.m) * 100) : 0}% Siege</td></tr>`).join('') || '<tr><td class="dim">Noch keine Daten</td></tr>'}</table></div></div>
<div class="card" style="margin-top:12px"><h3>Bestwerte</h3><div class="row wrap"><div class="stat"><b>${p.bests.parkour ? p.bests.parkour.toFixed(2) + ' s' : '–'}</b><small>Parcours</small></div>${['flick', 'track', 'react'].map((v) => `<div class="stat"><b>${(p.bests.aim && p.bests.aim[v]) || 0}</b><small>Aim ${{ flick: 'Flick', track: 'Tracking', react: 'Reaktion' }[v]}</small></div>`).join('')}</div></div>`;
    else if (t === 'history') body = p.history.length ? `<div class="card"><table class="t"><tr><th>Datum</th><th>Modus</th><th>Karte</th><th>Ergebnis</th><th>K/T/A</th><th>XP</th><th></th></tr>${p.history.map((h) => `<tr><td>${new Date(h.t).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}</td><td>${esc((MODES[h.mode] || {}).name || h.mode)}</td><td>${esc((MAP_DEFS.find((m) => m.id === h.map) || {}).name || h.map)}</td><td style="color:${h.win ? 'var(--avo2)' : h.draw ? 'var(--mut)' : 'var(--bad)'}">${h.win ? 'Sieg' : h.draw ? 'Remis' : 'Niederlage'}</td><td>${h.k}/${h.d}/${h.a}</td><td>+${h.xp}</td><td>${h.rank !== null && h.rank !== undefined ? `${h.rank >= 0 ? '+' : ''}${h.rank} RP` : ''}</td></tr>`).join('')}</table></div>${app.game.lastRec ? '<div style="margin-top:12px"><button class="btn p" data-act="replay">▶ Letzte Wiederholung ansehen</button> <span class="muted sm">(nur bis zum Schließen der Seite verfügbar)</span></div>' : ''}` : '<div class="empty">Noch keine Spiele.</div>';
    else if (t === 'friends') { const fr = p.friends || []; body = `<div class="grid g2"><div class="card col"><h3>Dein Freundescode</h3><div class="code" style="font-size:24px">${esc(p.uid.slice(-8).toUpperCase())}</div><div class="muted sm">Teile den Code. Freunde fügen dich lokal mit Name und Code hinzu. Einladungen verschickst du als Link aus der Lobby (Raumcode im Link).</div><button class="btn" data-act="copyText" data-v="${esc(p.uid.slice(-8).toUpperCase())}">Code kopieren</button></div>
<div class="card col"><h3>Freund hinzufügen</h3><label class="f">Name<input type="text" id="frname" maxlength="16"></label><label class="f">Code<input type="text" id="frcode" maxlength="12" style="text-transform:uppercase"></label><button class="btn p" data-act="addFriend">Hinzufügen</button></div></div>
<div class="card" style="margin-top:12px"><h3>Freunde (${fr.length})</h3>${fr.length ? fr.map((f, i) => `<div class="lobbyp" style="margin-top:6px"><b>${esc(f.name)}</b><span class="dim sm">${esc(f.code)}</span><span class="grow"></span><button class="btn s" data-act="joinFriend" data-i="${i}">Spielt gerade? Raum beitreten …</button><button class="btn s d" data-act="delFriend" data-i="${i}">✕</button></div>`).join('') : '<div class="empty">Noch keine Freunde. Hinweis: Eine Online-Präsenzanzeige ist ohne zentralen Server nicht möglich.</div>'}</div>`; }
    else body = `<div class="grid g2"><div class="card col"><h3>Profile auf diesem Gerät</h3>${store.profiles().map((q) => `<div class="lobbyp"><span class="avatar" style="${frameStyle(q.eq.frame)}">${esc(q.name[0])}</span><b>${esc(q.name)}</b>${q.guest ? '<span class="pill">Gast</span>' : ''}<span class="dim sm">Lv ${q.level}</span><span class="grow"></span>${q.id === p.id ? '<span class="pill g">aktiv</span>' : `<button class="btn s" data-act="switchProfile" data-id="${q.id}">Wechseln</button>`}${store.profiles().length > 1 ? `<button class="btn s d" data-act="delProfile" data-id="${q.id}">✕</button>` : ''}</div>`).join('')}<div class="row"><button class="btn" data-act="newProfile">+ Neues Profil</button><button class="btn" data-act="renameProfile">Umbenennen</button>${p.guest ? '<button class="btn p" data-act="upgradeGuest">Gast → Konto</button>' : ''}</div></div>
<div class="card col"><h3>Sicherung</h3><div class="muted sm">Alle Profile, Einstellungen und Fortschritt liegen im Browser (localStorage) mit automatischen Sicherungskopien. Exportiere eine Datei, um auf ein anderes Gerät zu wechseln.</div><div class="row wrap"><button class="btn p" data-act="exportData">⬇ Exportieren</button><button class="btn" data-act="importData">⬆ Importieren</button><input type="file" id="impfile" accept="application/json" style="display:none"></div><div class="alert">${store.recovered ? 'Beim letzten Start wurde automatisch eine Sicherung wiederhergestellt.' : 'Letzte Sicherung wird automatisch alle 2 Minuten rotiert (3 Kopien).'}</div><button class="btn d" data-act="resetAll">Alle Daten löschen</button></div></div>`;
    return `<div class="row"><span class="avatar" style="width:64px;height:64px;font-size:26px;${frameStyle(p.eq.frame)}">${esc(p.name[0])}</span><div><h2 style="margin:0">${esc(p.name)}${p.guest ? ' <span class="pill">Gast</span>' : ''}</h2><div class="muted">Level ${p.level}${title ? ' · ' + esc(title) : ''} · ${esc(rankOf(p.rank.rp).name)}</div></div></div><div style="margin-top:14px">${tabs(tl, t, 'profTab')}</div>${body}`;
  },
  after(_, root) { const f = $('#impfile', root); if (f) f.onchange = async () => { const file = f.files[0]; if (!file) return; try { store.importJSON(await file.text()); ui.toast('Daten importiert', 'ok'); app.boot(); ui.go('home'); } catch (e) { ui.toast(e.message, 'bad'); } }; },
});
ui.act('profTab', (el) => { S.prof.tab = el.dataset.id; ui.render(); });
ui.act('copyText', async (el) => { try { await navigator.clipboard.writeText(el.dataset.v); ui.toast('Kopiert', 'ok'); } catch { ui.alert('Kopieren', `<input type="text" value="${esc(el.dataset.v)}" onfocus="this.select()">`); } });
ui.act('addFriend', () => { const n = ($('#frname').value || '').trim(), c = ($('#frcode').value || '').trim().toUpperCase(); if (!n || c.length < 4) return ui.toast('Name und Code angeben', 'bad'); const p = P(); if (p.friends.some((f) => f.code === c)) return ui.toast('Schon in der Liste', 'bad'); p.friends.push({ name: n.slice(0, 16), code: c }); store.save(); ui.toast('Freund hinzugefügt', 'ok'); ui.render(); });
ui.act('delFriend', (el) => { P().friends.splice(+el.dataset.i, 1); store.save(); ui.render(); });
ui.act('joinFriend', async () => { const c = await ui.prompt('Raumcode des Freundes', '', 'Raumcode'); if (c) app.joinP2P(c); });
ui.act('switchProfile', (el) => { store.select(el.dataset.id); app.boot(); app.stage.fromProfile(P()); ui.go('profile'); });
ui.act('delProfile', async (el) => { if (await ui.confirm('Profil löschen', 'Dieses Profil und sein gesamter Fortschritt werden unwiderruflich gelöscht.', 'Löschen')) { store.remove(el.dataset.id); app.boot(); ui.go('profile'); } });
ui.act('newProfile', async () => { const n = await ui.prompt('Neues Profil', '', 'Spielername'); if (n) { store.createProfile(n); app.boot(); app.stage.fromProfile(P()); ui.go('profile'); } });
ui.act('renameProfile', async () => { const n = await ui.prompt('Neuer Name', P().name); if (n) { P().name = n.replace(/[^\p{L}\p{N} _\-.]/gu, '').trim().slice(0, 16) || P().name; store.save(); store.touch(); ui.render(); } });
ui.act('upgradeGuest', async () => { const n = await ui.prompt('Konto anlegen', P().name, 'Name'); if (n) { P().guest = false; P().name = n.slice(0, 16); store.save(); store.touch(); ui.toast('Gastprofil ist jetzt ein Konto (lokal gespeichert)', 'ok'); ui.render(); } });
ui.act('exportData', () => { const blob = new Blob([store.exportJSON()], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `avocado-arena-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); ui.toast('Sicherung heruntergeladen', 'ok'); });
ui.act('importData', () => { const f = $('#impfile'); if (f) f.click(); });
ui.act('resetAll', async () => { if (await ui.confirm('Alles löschen?', 'Alle Profile und Einstellungen auf diesem Gerät werden gelöscht. Exportiere vorher eine Sicherung!', 'Alles löschen')) { store.reset(); location.reload(); } });
void FRIEND_KEY; void multiplierLabel; void MAX_LEVEL; void xpNeed; void ui;
