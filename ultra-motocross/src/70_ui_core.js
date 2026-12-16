// ===================== 70_ui_core.js — UI-Gerüst, Hauptmenü, Einstellungen, Pause, Ergebnisse =====================
const UI = (() => {
  const A = {}, IN = {}, screens = {}; let root, cur = null, par = null, hist = [];
  const S = { // Zustand der Einrichtungs-Bildschirme (bleibt erhalten)
    mode: 'race', track: 't0', tf: 'all', wx: null, tod: null, laps: 3, ai: 11, diff: null, aiLvl: 1, search: '', garTab: 'bike', shopBrand: 'all', shopCls: 'all', shopSort: 'lvl', lobby: null, cls: 'rookie', careerTab: 'cal', slot: -1
  };
  function render() {
    if (!cur || !screens[cur]) return; const sc = Array.from(root.querySelectorAll('.scroll')).map(e => e.scrollTop); const ae = document.activeElement, fid = ae && ae.dataset ? ae.dataset.in : null, selS = ae && ae.selectionStart;
    root.innerHTML = screens[cur](par || {}); root.querySelectorAll('.scroll').forEach((e, i) => { if (sc[i] != null) e.scrollTop = sc[i]; });
    if (fid) { const n = root.querySelector('[data-in="' + fid + '"]'); if (n && n.focus) { n.focus(); try { n.setSelectionRange(selS, selS); } catch (e) { } } }
    if (screens[cur].after) screens[cur].after(root);
  }
  const api = {
    S, A, IN, screens,
    init() {
      root = $('#ui');
      root.addEventListener('click', e => { const t = e.target.closest('[data-act]'); if (!t || t.disabled || t.classList.contains('dis')) return; AU.init(); const a = t.dataset.act; if (A[a]) { if (!t.dataset.quiet) AU.sfx('click', 0.7); A[a](t.dataset, t, e); } });
      root.addEventListener('input', e => { const t = e.target.closest('[data-in]'); if (t && IN[t.dataset.in]) IN[t.dataset.in](t.type === 'checkbox' ? t.checked : t.value, t, e); });
      root.addEventListener('change', e => { const t = e.target.closest('[data-chg]'); if (t && IN[t.dataset.chg]) IN[t.dataset.chg](t.type === 'checkbox' ? t.checked : t.value, t, e); });
      document.addEventListener('pointerdown', () => AU.init(), { once: true });
    },
    go(name, p, noHist) { if (cur && !noHist && cur !== name) hist.push([cur, par]); cur = name; par = p; render(); root.style.display = 'block'; root.classList.toggle('transparent', !!(screens[name] && screens[name].clear)); if (Game.menuS) Game.menuCam(name); },
    back() { const h = hist.pop(); if (h) { cur = h[0]; par = h[1]; render(); if (Game.menuS) Game.menuCam(cur); } else api.go('title', null, true); },
    root() { return root; }, hide() { root.style.display = 'none'; root.innerHTML = ''; cur = null; }, render, get cur() { return cur; }, get par() { return par; },
    toast(t, kind) { const el = $('#toast'); const d = document.createElement('div'); d.className = 't ' + (kind || ''); d.textContent = t; el.appendChild(d); setTimeout(() => d.classList.add('out'), 2600); setTimeout(() => d.remove(), 3200); },
    modal(html, id) { const m = $('#modal'); m.innerHTML = `<div class="mback" data-act="mclose"></div><div class="mbox ${id || ''}">${html}</div>`; m.style.display = 'flex'; },
    closeModal() { const m = $('#modal'); m.style.display = 'none'; m.innerHTML = ''; },
    resetHist() { hist = []; }
  };
  A.mclose = () => api.closeModal(); A.back = () => api.back(); A.go = d => api.go(d.to);
  return api;
})();

// ---------- kleine HTML-Bausteine ----------
const H = {
  btn: (t, act, o) => `<button class="btn ${o && o.cls || ''}" data-act="${act}" ${o && o.data ? Object.entries(o.data).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ') : ''} ${o && o.dis ? 'disabled' : ''}>${t}</button>`,
  bar: (l, f, txt, col) => `<div class="stat"><span>${l}</span><div class="bar"><i style="width:${Math.round(clamp(f, 0, 1) * 100)}%;${col ? 'background:' + col : ''}"></i></div><em>${txt != null ? txt : ''}</em></div>`,
  top(title, back) { const P = Profile.d, lp = Profile.levelProgress(); return `<div class="topbar">${back === false ? '' : '<button class="btn ghost" data-act="back">◀ Zurück</button>'}<h1>${title}</h1><div class="sp"></div><div class="chip lvl" title="Level"><b>LV ${lp.l}</b><div class="mini"><i style="width:${Math.round(lp.f * 100)}%"></i></div></div><div class="chip money">${fmtMoney(P.money)}</div></div>`; },
  stars: n => '★'.repeat(n) + '☆'.repeat(5 - n),
  swatches: (arr, cur, act, key) => arr.map(c => `<i class="sw ${c.toLowerCase() === String(cur).toLowerCase() ? 'sel' : ''}" style="background:${c}" data-act="${act}" data-key="${key}" data-val="${c}"></i>`).join(''),
  bikeBars(sp, cfg) {
    const t = (cfg && cfg.tune) || { p: 0, h: 0, s: 0, g: 0 }; const pw = sp.kw * Math.pow(1.03, t.p || 0), hd = sp.handling * (1 + 0.03 * (t.h || 0)), su = sp.susp * (1 + 0.05 * (t.s || 0)), gp = sp.grip * (1 + 0.02 * (t.g || 0));
    return H.bar('Leistung', pw / 48, Math.round(pw * 1.36) + ' PS') + H.bar('Spitze', (sp.top - 70) / 80, sp.top + ' km/h') + H.bar('Gewicht', 1 - (sp.mass - 60) / 90, sp.mass + ' kg') + H.bar('Handling', (hd - 0.75) / 0.6, hd.toFixed(2)) + H.bar('Fahrwerk', (su - 0.75) / 0.6, su.toFixed(2)) + H.bar('Grip', (gp - 0.85) / 0.4, gp.toFixed(2));
  },
  trackName: id => { const t = TRACK_BY_ID[id] || (Profile.d.customTracks.find(x => x.id === id)); return t ? t.name : id; },
  wxOpts(sel) { return Object.entries(WEATHER).map(([k, w]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${w.icon} ${w.n}</option>`).join(''); }
};

// ---------- Hauptmenü ----------
UI.screens.title = () => {
  const P = Profile.d, cur = Profile.cur(); const items = [['career', '🏆', 'Karriere', 'Klassen, Meisterschaften, Sponsoren'], ['quick', '🏁', 'Schnelles Rennen', 'Strecke wählen, sofort fahren'], ['free', '🏍️', 'Freies Fahren', 'Ohne Druck – Wetter & Tageszeit'], ['time', '⏱️', 'Zeitfahren', 'Bestzeiten & Geisterfahrer'], ['stunt', '🤸', 'Stunt-Modus', 'Flips, Whips, Combos'], ['training', '🎯', 'Training', 'Fahrschule Schritt für Schritt'], ['multi', '🌐', 'Mehrspieler', 'Lobbys, Freunde, Zuschauer'], ['tourney', '🥇', 'Turniere', 'K.-o.-Runden gegen 8 Fahrer'], ['challenges', '📅', 'Herausforderungen', 'Wochenaufgaben & Saison'], ['garage', '🔧', 'Garage', 'Tuning, Lackierung, Fahrer'], ['shop', '🛒', 'Händler', '100 Motorräder'], ['editor', '🗺️', 'Streckeneditor', 'Eigene Strecken bauen'], ['bikeeditor', '⚙️', 'Bike-Editor', 'Eigenes Motorrad bauen'], ['profile', '📊', 'Profil & Erfolge', 'Statistik, Pokale, Ranglisten'], ['settings', '⚙', 'Einstellungen', 'Grafik, Ton, Steuerung']];
  return `<div class="screen title"><div class="brand"><div class="logo">ULTRA</div><div class="sub">MOTOCROSS SIMULATOR</div><div class="who"><b>${esc(P.name)}</b> · ${esc(cur.spec.name)} · ${fmtMoney(P.money)}</div></div>
  <div class="menugrid scroll">${items.map(([k, i, n, d]) => `<button class="mcard" data-act="go" data-to="${k}"><span class="mi">${i}</span><b>${n}</b><small>${d}</small></button>`).join('')}</div>
  <div class="foot">Saison ${seasonNumber()} · Woche ${weekNumber().w} · v1.0</div></div>`;
};
UI.screens.title.clear = true;

// ---------- Einstellungen ----------
const QUALITY = { low: { resScale: 0.6, drawDist: 220, particles: 0.5, shadows: false, detail: false, aa: false }, medium: { resScale: 0.8, drawDist: 320, particles: 0.8, shadows: true, detail: true, aa: false }, high: { resScale: 1, drawDist: 450, particles: 1, shadows: true, detail: true, aa: true }, ultra: { resScale: 1.25, drawDist: 650, particles: 1.4, shadows: true, detail: true, aa: true } };
UI.screens.settings = () => {
  const s = Settings, sel = (k, opts) => `<select data-chg="set" data-k="${k}">${opts.map(([v, l]) => `<option value="${v}" ${String(s[k]) === String(v) ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const rng = (k, mn, mx, st) => `<input type="range" min="${mn}" max="${mx}" step="${st}" value="${s[k]}" data-in="setn" data-k="${k}"><em>${(+s[k]).toFixed(st < 0.1 ? 2 : 1)}</em>`; const chk = k => `<label class="tg"><input type="checkbox" data-chg="setb" data-k="${k}" ${s[k] ? 'checked' : ''}><span></span></label>`;
  return `<div class="screen">${H.top('Einstellungen')}<div class="body cols scroll"><div class="panel"><h3>Grafik</h3>
  <div class="frow"><label>Qualität</label>${sel('quality', [['low', 'Niedrig (Handy)'], ['medium', 'Mittel'], ['high', 'Hoch'], ['ultra', 'Ultra']])}</div>
  <div class="frow"><label>Auflösung</label>${rng('resScale', 0.4, 1.5, 0.05)}</div><div class="frow"><label>Sichtweite</label>${rng('drawDist', 150, 800, 10)}</div><div class="frow"><label>Partikel</label>${rng('particles', 0, 1.5, 0.1)}</div>
  <div class="frow"><label>Schatten</label>${chk('shadows')}</div><div class="frow"><label>Bodendetails</label>${chk('detail')}</div><div class="frow"><label>Kantenglättung</label>${chk('aa')}</div><div class="frow"><label>Sichtfeld (FOV)</label>${rng('fov', 55, 100, 1)}</div><div class="frow"><label>Auto-Auflösung</label>${chk('autoRes')}</div><div class="frow"><label>FPS anzeigen</label>${chk('showFps')}</div></div>
  <div class="panel"><h3>Ton</h3><div class="frow"><label>Gesamt</label>${rng('master', 0, 1, 0.05)}</div><div class="frow"><label>Effekte</label>${rng('sfx', 0, 1, 0.05)}</div><div class="frow"><label>Motor</label>${rng('engine', 0, 1, 0.05)}</div><div class="frow"><label>Musik</label>${rng('music', 0, 1, 0.05)}</div><div class="frow"><label>Ansagen (Sprache)</label>${chk('voice')}</div><div class="frow"><label>Vibration</label>${chk('vibration')}</div>
  <h3>Spiel</h3><div class="frow"><label>Schwierigkeit</label>${sel('difficulty', [['arcade', 'Arcade (verzeihend)'], ['normal', 'Normal'], ['sim', 'Simulation (hart)']])}</div><div class="frow"><label>Flug-Hilfe</label>${chk('assistAir')}</div><div class="frow"><label>Traktions-Hilfe</label>${chk('assistTraction')}</div><div class="frow"><label>Standard-Kamera</label>${sel('camera', [[0, 'Verfolger nah'], [1, 'Verfolger fern'], [2, 'Helmkamera'], [3, 'TV'], [4, 'Drohne'], [6, 'Seite']])}</div><div class="frow"><label>Einheiten</label>${sel('units', [['kmh', 'km/h'], ['mph', 'mph']])}</div><div class="frow"><label>Lenk-Empfindlichkeit</label>${rng('sens', 0.5, 1.5, 0.05)}</div><div class="frow"><label>Touch-Steuerung</label>${sel('touch', [['auto', 'Automatisch'], ['on', 'Immer an'], ['off', 'Aus']])}</div><div class="frow"><label>HUD anzeigen</label>${chk('hud')}</div></div>
  <div class="panel"><h3>Steuerung</h3><div class="keys"><div><kbd>W</kbd>/<kbd>↑</kbd> Gas</div><div><kbd>S</kbd>/<kbd>↓</kbd> Bremse</div><div><kbd>A</kbd><kbd>D</kbd>/<kbd>←</kbd><kbd>→</kbd> Lenken</div><div><kbd>E</kbd>/<kbd>Shift</kbd> Gewicht nach hinten (Wheelie)</div><div><kbd>Q</kbd>/<kbd>Strg</kbd> Gewicht nach vorn</div><div><kbd>Leertaste</kbd> Hop / Absprung</div><div><kbd>R</kbd> Zurück auf die Strecke</div><div><kbd>C</kbd> Kamera wechseln</div><div><kbd>T</kbd> Zeitlupe</div><div><kbd>F</kbd> Fotomodus</div><div><kbd>X</kbd> Wiederholung (nach dem Rennen)</div><div><kbd>H</kbd> HUD an/aus</div><div><kbd>Esc</kbd>/<kbd>P</kbd> Pause</div><div>Gamepad: Stick lenken · RT Gas · LT Bremse · Y Respawn · RB Kamera</div></div>
  <h3>Spielstand</h3><div class="row">${H.btn('Spielstand zurücksetzen', 'resetsave', { cls: 'danger' })}</div></div></div></div>`;
};
UI.IN.set = (v, el) => { const k = el.dataset.k; Settings[k] = isNaN(+v) || v === '' ? v : (typeof DEFAULT_SETTINGS[k] === 'number' ? +v : v); if (k === 'quality') { Object.assign(Settings, QUALITY[v]); saveSettings(); UI.render(); } saveSettings(); Game.applySettings(); };
UI.IN.setn = (v, el) => { const k = el.dataset.k; Settings[k] = +v; el.nextElementSibling.textContent = (+v).toFixed(+el.step < 0.1 ? 2 : 1); saveSettings(); Game.applySettings(); };
UI.IN.setb = (v, el) => { Settings[el.dataset.k] = !!v; saveSettings(); Game.applySettings(); };
UI.A.resetsave = () => UI.modal(`<h2>Spielstand zurücksetzen?</h2><p>Alle Fortschritte, Motorräder, Strecken und Bestzeiten gehen verloren.</p><div class="row">${H.btn('Abbrechen', 'mclose')}${H.btn('Ja, alles löschen', 'resetsave2', { cls: 'danger' })}</div>`);
UI.A.resetsave2 = () => { Profile.reset(); for (let i = 0; i < 100; i++) Store.set('ghost_t' + i, null); UI.closeModal(); Game.menuBike(); UI.go('title', null, true); UI.toast('Spielstand gelöscht'); };

// ---------- Profil, Erfolge, Ranglisten ----------
UI.screens.profile = () => {
  const P = Profile.d, st = P.stats, lp = Profile.levelProgress(), tab = UI.S.profTab || 'stats';
  const tabs = [['stats', 'Statistik'], ['ach', 'Erfolge'], ['lb', 'Ranglisten'], ['troph', 'Pokale'], ['hist', 'Verlauf']].map(([k, n]) => `<button class="tab ${tab === k ? 'on' : ''}" data-act="proftab" data-k="${k}">${n}</button>`).join('');
  let body = '';
  if (tab === 'stats') body = `<div class="panel"><h3>${esc(P.name)} · Startnummer ${esc(P.num)}</h3>${H.bar('Level ' + lp.l, lp.f, lp.cur + ' / ' + lp.need + ' XP')}<div class="kv"><div><span>Rennen</span><b>${st.races}</b></div><div><span>Siege</span><b>${st.wins}</b></div><div><span>Podien</span><b>${st.podiums}</b></div><div><span>Stürze</span><b>${st.crashes}</b></div><div><span>Flugzeit</span><b>${st.airTime.toFixed(0)} s</b></div><div><span>Strecke</span><b>${(st.distance / 1000).toFixed(1)} km</b></div><div><span>Saltos</span><b>${st.flips}</b></div><div><span>Wheelie-Zeit</span><b>${st.wheelie.toFixed(0)} s</b></div><div><span>Weitester Sprung</span><b>${st.longJump.toFixed(0)} m</b></div><div><span>Topspeed</span><b>${Math.round(st.topSpeed * 3.6)} km/h</b></div><div><span>Verdient</span><b>${fmtMoney(st.earned)}</b></div><div><span>Bestes Stunt-Ergebnis</span><b>${Math.round(st.stuntBest)}</b></div><div><span>Spielzeit</span><b>${Math.round(P.played / 60)} min</b></div></div></div><div class="panel"><h3>Fahrername</h3><div class="frow"><input class="txt" data-in="pname" value="${esc(P.name)}" maxlength="16"><label>Startnr.</label><input class="txt sm" data-in="pnum" value="${esc(P.num)}" maxlength="3"></div></div>`;
  else if (tab === 'ach') body = `<div class="panel scroll"><h3>Erfolge ${Object.keys(P.achievements).length}/${ACHIEVEMENTS.length}</h3><div class="achg">${ACHIEVEMENTS.map(a => `<div class="ach ${P.achievements[a.id] ? 'on' : ''}"><b>${P.achievements[a.id] ? '🏅' : '🔒'} ${a.n}</b><small>${a.d}</small></div>`).join('')}</div></div>`;
  else if (tab === 'lb') { const tid = UI.S.lbTrack || UI.S.track, wk = UI.S.lbWeek; const list = Profile.leaderboard(tid, wk); body = `<div class="panel scroll"><h3>Rangliste ${wk ? '(diese Woche)' : '(Allzeit)'}</h3><div class="row"><select data-chg="lbtrack">${TRACKS.concat(P.customTracks).map(t => `<option value="${t.id}" ${t.id === tid ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>${H.btn(wk ? 'Allzeit' : 'Woche', 'lbweek')}</div><table class="tbl"><tr><th>#</th><th>Fahrer</th><th>Zeit</th></tr>${list.map((r, i) => `<tr class="${r.me ? 'me' : ''}"><td>${i + 1}</td><td>${esc(r.name)}</td><td>${fmtTime(r.t)}</td></tr>`).join('')}</table><small class="muted">Lokale Rangliste: Gegnerzeiten sind simuliert, deine Zeiten werden gespeichert.</small></div>`; }
  else if (tab === 'troph') body = `<div class="panel"><h3>Pokale</h3>${P.trophies.length ? P.trophies.map(t => `<div class="troph">${['🥇', '🥈', '🥉'][t.rank - 1]} <b>${esc(t.n)}</b> · Platz ${t.rank}</div>`).join('') : '<p class="muted">Noch keine Pokale – gewinne eine Meisterschaft in der Karriere.</p>'}</div>`;
  else body = `<div class="panel scroll"><h3>Letzte Rennen</h3>${P.hist.length ? `<table class="tbl"><tr><th>Strecke</th><th>Modus</th><th>Platz</th><th>Zeit</th></tr>${P.hist.slice(0, 20).map(h => `<tr><td>${esc(H.trackName(h.track))}</td><td>${h.kind}</td><td>${h.place || '-'}</td><td>${h.time ? fmtTime(h.time) : '-'}</td></tr>`).join('')}</table>` : '<p class="muted">Noch keine Rennen.</p>'}</div>`;
  return `<div class="screen">${H.top('Profil & Erfolge')}<div class="tabs">${tabs}</div><div class="body cols scroll">${body}</div></div>`;
};
UI.A.proftab = d => { UI.S.profTab = d.k; UI.render(); }; UI.A.lbweek = () => { UI.S.lbWeek = !UI.S.lbWeek; UI.render(); };
UI.IN.lbtrack = v => { UI.S.lbTrack = v; UI.render(); }; UI.IN.pname = v => { Profile.d.name = v.slice(0, 16) || 'Fahrer'; Profile.save(); }; UI.IN.pnum = v => { Profile.d.num = String(v).replace(/[^0-9A-Za-z]/g, '').slice(0, 3) || '7'; for (const id in Profile.d.bikes) Profile.d.bikes[id].num = Profile.d.num; Profile.save(); };

// ---------- Ladebildschirm ----------
const TIPS = ['Vor dem Sprung: Gas halten und das Gewicht nach hinten lehnen – so landest du flach.', 'In Kurven früh bremsen, spät beschleunigen – Schlamm verzeiht keine Fehler.', 'Auf Whoops hilft ein hoher Gang und leichtes Gewicht nach hinten.', 'Nach einem Sturz Gas tippen, um das Motorrad aufzurichten.', 'Regen macht den Boden rutschig – Schlamm-Reifen geben mehr Halt.', 'Im Fotomodus (F) kannst du die Kamera frei bewegen.', 'Sponsoren zahlen extra, wenn du ihre Ziele im Rennen erfüllst.', 'Tuning-Stufen kosten immer mehr – verteile sie klug.', 'Im Zeitfahren fährt dein bester Lauf als Geist mit.', 'Mit R kommst du zurück auf die Strecke (im Rennen +3 s).'];
function showLoading(on, text, f) { const L = $('#loading'); if (!L) return; if (on) { if (L.style.display !== 'flex') { L.style.display = 'flex'; L.querySelector('.tip').textContent = TIPS[Math.floor(Math.random() * TIPS.length)]; } L.querySelector('.msg').textContent = text || 'Lade…'; L.querySelector('.fill').style.width = Math.round((f || 0) * 100) + '%'; } else L.style.display = 'none'; }

// ---------- Pause ----------
UI.screens.pause = () => { const S = Game.S; return `<div class="screen pause"><div class="panel narrow"><h2>PAUSE</h2><div class="stack">${H.btn('▶ Weiterfahren', 'resume', { cls: 'primary' })}${H.btn('↺ Neustart', 'restart')}${S && S.mode !== 'race' && S.mode !== 'showroom' ? H.btn('📷 Fotomodus', 'photo') : ''}${H.btn('🎥 Kamera: ' + ['Nah', 'Fern', 'Helm', 'TV', 'Drohne', 'Orbit', 'Seite'][S ? S.camMode : 0], 'pcam')}${H.btn('⚙ Einstellungen', 'psettings')}${H.btn('⏏ Hauptmenü', 'tomenu', { cls: 'danger' })}</div></div></div>`; };
UI.screens.pause.clear = true;

// ---------- Ergebnisse ----------
UI.screens.results = (p) => {
  const r = p.res, o = p.out, P = Profile.d; const me = r.finishers ? r.finishers.find(f => f.me) : null;
  const title = r.kind === 'race' ? (r.dnf ? 'Nicht gewertet' : ['🥇 SIEG!', '🥈 Platz 2', '🥉 Platz 3'][r.place - 1] || ('Platz ' + r.place)) : r.kind === 'time' ? 'Zeitfahren beendet' : r.kind === 'stunt' ? 'Stunt-Ergebnis' : r.kind === 'challenge' ? (r.reward ? 'Aufgabe geschafft!' : 'Aufgabe beendet') : 'Fahrt beendet';
  const rows = r.finishers && r.kind === 'race' ? `<table class="tbl"><tr><th>#</th><th>Fahrer</th><th>Zeit</th><th>Beste Rd.</th><th>Stürze</th>${p.career ? '<th>Pkt.</th>' : ''}</tr>${r.finishers.slice(0, 20).map((f, i) => `<tr class="${f.me ? 'me' : ''}"><td>${i + 1}</td><td>${esc(f.name)}</td><td>${f.time ? fmtTime(f.time) : 'Runde ' + (f.lapsDone + 1)}</td><td>${f.best ? fmtTime(f.best) : '-'}</td><td>${f.crashes}</td>${p.career ? `<td>${POINTS[i] || 0}</td>` : ''}</tr>`).join('')}</table>` : '';
  const stats = `<div class="kv"><div><span>Zeit</span><b>${r.time ? fmtTime(r.time) : '-'}</b></div><div><span>Beste Runde</span><b>${r.bestLap ? fmtTime(r.bestLap) : '-'}</b></div><div><span>Flugzeit</span><b>${r.airTime.toFixed(1)} s</b></div><div><span>Weitester Sprung</span><b>${r.longJump.toFixed(0)} m</b></div><div><span>Topspeed</span><b>${Math.round(r.topSpeed * 3.6)} km/h</b></div><div><span>Stürze</span><b>${r.crashes}</b></div><div><span>Saltos</span><b>${r.flips}</b></div>${r.kind === 'stunt' ? `<div><span>Punkte</span><b>${r.score}</b></div>` : ''}</div>`;
  return `<div class="screen"><div class="topbar"><h1>${title}</h1><div class="sp"></div>${r.newBest ? '<div class="chip good">★ Neue Bestzeit</div>' : ''}</div><div class="body cols scroll"><div class="panel">${rows}${stats}</div><div class="panel"><h3>Belohnung</h3><div class="reward"><div class="big">+${fmtMoney(o.money)}</div><div>+${o.xp} XP</div></div>${(o.sponsor || []).map(s => `<div class="chip good">Sponsor ${esc(s.n)}: +${fmtMoney(s.pay)}</div>`).join('')}${(o.notes || []).map(n => `<div class="note">${esc(n)}</div>`).join('')}${(o.ach || []).map(a => `<div class="chip good">🏅 Erfolg: ${esc(a)}</div>`).join('')}
  ${p.career ? (() => { const cs = Profile.careerState(p.career); const tab = Object.entries(cs.table).sort((a, b) => b[1] - a[1]).slice(0, 8); return `<h3>Meisterschaft</h3><table class="tbl">${tab.map(([n, pt], i) => `<tr class="${n === P.name ? 'me' : ''}"><td>${i + 1}</td><td>${esc(n)}</td><td>${pt} P</td></tr>`).join('')}</table>`; })() : ''}
  <div class="stack">${H.btn('Weiter', 'resdone', { cls: 'primary' })}${Game.S && Game.S.rec && Game.S.rec.snaps.length > 20 ? H.btn('🎥 Wiederholung', 'replay') : ''}${H.btn('↺ Nochmal', 'again')}${H.btn('🔧 Garage', 'resgarage')}</div></div></div></div>`;
};
UI.A.resdone = () => Game.afterResult(); UI.A.again = () => Game.restart(); UI.A.resgarage = () => { Game.toMenu(); UI.go('garage'); };
