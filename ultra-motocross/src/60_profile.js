// ===================== 60_profile.js — Spielstand, Wirtschaft, Karriere, Ranglisten =====================
const Profile = (() => {
  let d = null;
  const DEFAULT_GEAR = { jersey: '#ff6a00', jersey2: '#111111', pants: '#202228', boots: '#e8e8e8', gloves: '#202228', helm: '#ff6a00', helm2: '#111111', pat: 1, hp: 1 };
  const defCfg = (spec) => ({ c1: spec.cols[0], c2: spec.cols[1] || '#111111', c3: '#ffd000', pat: 1, stk: 1, seat: 0, num: '7', plate: 0, rim: 0, rimCol: 0, tire: 'std', tune: { p: 0, h: 0, s: 0, g: 0 } });
  function fresh() {
    return {
      v: 2, name: 'Fahrer', num: '7', money: 6000, xp: 0, bikes: { b0: defCfg(BIKE_BY_ID.b0), b11: defCfg(BIKE_BY_ID.b11) }, cur: 'b0', gear: Object.assign({}, DEFAULT_GEAR),
      career: {}, team: 'priv', sponsors: [], stats: { races: 0, wins: 0, podiums: 0, crashes: 0, airTime: 0, distance: 0, flips: 0, wheelie: 0, longJump: 0, earned: 0, photos: 0, classesDone: 0, customTracks: 0, rainRaces: 0, nightRaces: 0, bestTimes: 0, stuntBest: 0, topSpeed: 0 },
      best: {}, ghosts: {}, achievements: {}, friends: [{ name: 'Lena_MX', on: 1 }, { name: 'DuneRacer', on: 1 }, { name: 'Matschkönig', on: 0 }], weekly: {}, tourney: null, customTracks: [], customBikes: [], designs: [], trophies: [], hist: [], tutorial: 0, played: 0, created: Date.now(), bikeSeq: 1, trackSeq: 1, wash: {}, dirt: {}
    };
  }
  const api = {
    get d() { return d; },
    load() {
      d = Store.get('profile') || fresh(); const f = fresh();
      for (const k in f) if (d[k] === undefined) d[k] = f[k]; for (const k in f.stats) if (d.stats[k] === undefined) d.stats[k] = f.stats[k];
      for (const id in d.bikes) { const c = d.bikes[id], s = api.spec(id); if (!s) { delete d.bikes[id]; continue; } for (const k in defCfg(s)) if (c[k] === undefined) c[k] = defCfg(s)[k]; if (!c.tune) c.tune = { p: 0, h: 0, s: 0, g: 0 }; }
      if (!d.bikes[d.cur]) d.cur = Object.keys(d.bikes)[0] || 'b0'; if (!d.bikes[d.cur]) d.bikes.b0 = defCfg(BIKE_BY_ID.b0);
      for (const cb of d.customBikes) { BIKE_BY_ID[cb.id] = cb; }
      return d;
    },
    save() { Store.set('profile', d); },
    reset() { Store.set('profile', null); d = fresh(); api.save(); },
    spec(id) { return BIKE_BY_ID[id] || (d && d.customBikes.find(b => b.id === id)); },
    level() { return 1 + Math.floor(Math.sqrt(d.xp / 90)); },
    xpFor(l) { return Math.round(90 * (l - 1) * (l - 1)); },
    levelProgress() { const l = api.level(), a = api.xpFor(l), b = api.xpFor(l + 1); return { l, cur: d.xp - a, need: b - a, f: (d.xp - a) / (b - a) }; },
    addMoney(n) { d.money = Math.max(0, Math.round(d.money + n)); if (n > 0) d.stats.earned += n; },
    addXp(n) { const l0 = api.level(); d.xp += Math.round(n); return api.level() > l0 ? api.level() : 0; },
    team() { return TEAMS.find(t => t.id === d.team) || TEAMS[0]; },
    cur() { return { id: d.cur, spec: api.spec(d.cur), cfg: d.bikes[d.cur] }; },
    owns(id) { return !!d.bikes[id]; },
    buyBike(id) { const s = api.spec(id); if (!s || d.bikes[id]) return 'owned'; if (api.level() < s.lvl) return 'level'; if (d.money < s.price) return 'money'; api.addMoney(-s.price); d.bikes[id] = defCfg(s); d.bikes[id].num = d.num; api.save(); return 'ok'; },
    sellBike(id) { if (Object.keys(d.bikes).length <= 1) return 'last'; const s = api.spec(id), v = Math.round(s.price * 0.5); delete d.bikes[id]; api.addMoney(v); if (d.cur === id) d.cur = Object.keys(d.bikes)[0]; api.save(); return v; },
    tuneCost(n) { return Math.round(450 * Math.pow(n + 1, 1.45)); },
    buyTune(id, k) { const c = d.bikes[id], n = c.tune[k] || 0; if (n >= 5) return 'max'; const p = api.tuneCost(n); if (d.money < p) return 'money'; api.addMoney(-p); c.tune[k] = n + 1; api.save(); return 'ok'; },
    buyOpt(id, kind, val, price) { const c = d.bikes[id]; const key = 'own_' + kind + '_' + val; if (price > 0 && !d.wash[key]) { if (d.money < price) return 'money'; api.addMoney(-price); d.wash[key] = 1; } c[kind] = val; api.save(); return 'ok'; },
    owned(kind, val) { return !!d.wash['own_' + kind + '_' + val]; },
    // ---- Karriere ----
    cls(id) { return CLASSES.find(c => c.id === id); },
    classUnlocked(id) { const c = api.cls(id); return !c.unlock || (d.career[c.unlock] && d.career[c.unlock].done); },
    careerState(id) { if (!d.career[id]) d.career[id] = { ev: 0, table: {}, done: false, wins: 0, results: [] }; return d.career[id]; },
    eligible(spec, clsId) { const c = api.cls(clsId); return spec.slot <= c.maxSlot || spec.slot === undefined; },
    careerEvents(clsId) {
      const c = api.cls(clsId), r = rng(hashStr('car' + clsId)), out = []; const ci = CLASSES.indexOf(c);
      const pool = TRACKS.filter(t => t.type !== 'indoor' ? t.diff <= 2 + ci * 1.5 + 0.5 : ci > 0).filter(t => ci === 0 ? t.type !== 'snow' && t.type !== 'mountain' : true);
      const used = {};
      for (let i = 0; i < c.events; i++) { let t, k = 0; do { t = pool[Math.floor(r() * pool.length)]; k++; } while (used[t.id] && k < 40); used[t.id] = 1; const wxs = ['sun', 'cloud', 'sun', 'rain', 'overcast', 'fog']; const wx = t.type === 'indoor' ? 'sun' : (r() < 0.55 ? t.wx : wxs[Math.floor(r() * wxs.length)]); out.push({ track: t.id, wx: (ci > 0 && r() < 0.18 && t.type !== 'indoor') ? 'dynamic' : wx, laps: t.type === 'indoor' ? (t.laps || 5) : c.laps + (r() < 0.3 ? 1 : 0), tod: t.tod }); }
      return out;
    },
    field(clsId, evIdx, nFill) {
      const c = api.cls(clsId), ci = CLASSES.indexOf(c), r = rng(hashStr('fld' + clsId)), riders = [], names = {};
      const specs = BIKES.filter(b => b.slot <= c.maxSlot && b.slot >= Math.max(0, c.maxSlot - 3));
      const total = nFill != null ? nFill : c.fill - 1;
      for (let i = 0; i < total; i++) {
        let nm; do { nm = riderName(r); } while (names[nm]); names[nm] = 1;
        const rival = i < c.rivals, sk = rival ? c.skill + 0.05 + 0.02 * r() : c.skill - 0.2 * r() * (i / total) - 0.01;
        const spec = specs[Math.floor(r() * specs.length)]; const col = PAINTS[Math.floor(r() * PAINTS.length)], col2 = PAINTS[Math.floor(r() * PAINTS.length)];
        riders.push({ name: nm, skill: clamp(sk, 0.62, 1.04), rival, spec, cfg: { c1: col, c2: col2, c3: '#ffd000', pat: Math.floor(r() * 6), stk: Math.floor(r() * 6), seat: 0, num: String(2 + Math.floor(r() * 98)), plate: Math.floor(r() * PLATE_COLS.length), rim: 0, rimCol: Math.floor(r() * RIM_COLS.length), tire: 'std', tune: { p: 0, h: 0, s: 0, g: 0 } }, gear: { jersey: col, jersey2: col2, pants: '#202228', boots: '#e8e8e8', gloves: '#202228', helm: col2, helm2: col, pat: Math.floor(r() * 3), hp: Math.floor(r() * 5) } });
      }
      return riders;
    },
    // ---- Ergebnisverarbeitung ----
    applyResult(res) {
      const st = d.stats, out = { money: 0, xp: 0, sponsor: [], lvlUp: 0, ach: [], notes: [] }; if (!res) return out;
      const tr = TRACK_BY_ID[res.track] || res.trackDef, team = api.team();
      st.crashes += res.crashes || 0; st.airTime += res.airTime || 0; st.distance += res.dist || 0; st.flips += res.flips || 0; st.wheelie += res.wheelie || 0; st.longJump = Math.max(st.longJump, res.longJump || 0); st.topSpeed = Math.max(st.topSpeed, res.topSpeed || 0);
      d.played += res.duration || 0;
      if (res.kind === 'race') {
        st.races++; if (res.place === 1) st.wins++; if (res.place <= 3) st.podiums++; if (res.wx && /rain|heavy|storm/.test(res.wx)) st.rainRaces++; if (tr && tr.type === 'night') st.nightRaces++;
        const n = res.total, pf = [1, 0.6, 0.42, 0.3, 0.22, 0.17, 0.13, 0.1, 0.08, 0.06][Math.min(9, res.place - 1)] || 0.04;
        let base = 700 + (res.cls ? api.cls(res.cls).prize * (res.evMul || 1) * 0.5 : 500 * (res.field || 1)); if (res.career) base = api.cls(res.cls).prize * 0.4 * pf + 220; else base = 260 * (res.field || 1) * pf * (1 + (res.laps || 2) * 0.15) + 120;
        let money = base * team.bonus.money * (res.dnf ? 0.2 : 1); if (res.prize) money = res.prize * pf;
        let xp = (40 + (n - res.place) * 14 + (res.place === 1 ? 80 : 0) + (res.career ? 40 : 0)) * team.bonus.xp * (res.dnf ? 0.3 : 1);
        out.money = Math.round(money); out.xp = Math.round(xp);
        for (const sid of d.sponsors) { const sp = SPONSORS.find(s => s.id === sid); if (!sp) continue; let ok = false;
          switch (sp.obj) { case 'top5': ok = res.place <= 5; break; case 'podium': ok = res.place <= 3; break; case 'nocrash': ok = (res.crashes || 0) === 0 && !res.dnf; break; case 'fastlap': ok = !!res.fastest; break; case 'air': ok = (res.airTime || 0) >= 12; break; case 'win': ok = res.place === 1; break; case 'speed': ok = (res.topSpeed || 0) * 3.6 >= 110; break; case 'jump': ok = (res.longJump || 0) >= 25; break; }
          if (ok) { out.sponsor.push({ n: sp.n, pay: sp.pay }); out.money += sp.pay; } }
        if (res.career) {
          const cs = api.careerState(res.cls); const pts = POINTS[res.place - 1] || 0; res.finishers.forEach((f, i) => { cs.table[f.name] = (cs.table[f.name] || 0) + (POINTS[i] || 0); });
          cs.results.push({ ev: cs.ev, place: res.place, pts }); cs.ev++; if (res.place === 1) cs.wins++;
          const evs = api.careerEvents(res.cls); if (cs.ev >= evs.length) { cs.done = true; const rank = Object.entries(cs.table).sort((a, b) => b[1] - a[1]).findIndex(e => e[0] === d.name) + 1; out.notes.push('Saison beendet: Gesamtplatz ' + rank); const c = api.cls(res.cls); if (rank <= 3) { d.trophies.push({ id: res.cls + '_' + rank, n: c.trophy, rank, t: Date.now() }); out.money += Math.round(c.prize * [2, 1.2, 0.7][rank - 1]); st.classesDone++; out.notes.push('Pokal gewonnen: ' + c.trophy); } else { out.notes.push('Kein Podium – Saison wiederholbar.'); cs.ev = 0; cs.table = {}; cs.done = false; cs.results = []; } }
        }
      } else if (res.kind === 'time') { out.money = Math.round(80 + (res.newBest ? 120 : 0)); out.xp = res.newBest ? 40 : 15; }
      else if (res.kind === 'stunt') { out.money = Math.round((res.score || 0) * 0.06); out.xp = Math.round((res.score || 0) * 0.02); st.stuntBest = Math.max(st.stuntBest, res.score || 0); }
      else if (res.kind === 'free') { out.money = Math.round((res.airTime || 0) * 6 + (res.dist || 0) * 0.02); out.xp = Math.round(10 + (res.airTime || 0)); }
      else if (res.kind === 'challenge') { out.money = res.reward || 0; out.xp = 60; }
      d.xp += out.xp; out.lvlUp = 0; api.addMoney(out.money);
      const lv = api.level(); const l0 = 1 + Math.floor(Math.sqrt((d.xp - out.xp) / 90)); if (lv > l0) { out.lvlUp = lv; const bonus = lv * 400; api.addMoney(bonus); out.notes.push('Level ' + lv + ' erreicht! Bonus ' + fmtMoney(bonus)); }
      if (res.newBest) st.bestTimes++;
      d.hist.unshift({ t: Date.now(), track: res.track, kind: res.kind, place: res.place, time: res.time }); d.hist.length = Math.min(d.hist.length, 30);
      for (const a of ACHIEVEMENTS) if (!d.achievements[a.id] && a.f(st)) { d.achievements[a.id] = Date.now(); out.ach.push(a.n); api.addMoney(500); }
      api.save(); return out;
    },
    // ---- Bestzeiten & Ranglisten ----
    bestLap(tid) { return d.best[tid] || null; },
    recordLap(tid, t) { if (!d.best[tid] || t < d.best[tid]) { d.best[tid] = t; return true; } return false; },
    refLap(def) {
      if (def._ref) return def._ref; try { const trk = buildTrack(def, makeBaseH(def, TTYPES[def.type], def.seed)); let t = 0; for (let i = 0; i < trk.N; i++) t += trk.ds / (Math.max(6, trk.vmax[i]) * 0.9); def._ref = t * 1.04; def._L = trk.L; } catch (e) { def._ref = 60; } return def._ref;
    },
    leaderboard(tid, weekly) {
      const def = TRACK_BY_ID[tid] || d.customTracks.find(t => t.id === tid); if (!def) return []; const ref = api.refLap(def), wk = weekNumber(), r = rng(hashStr(tid + (weekly ? 'w' + wk.w : 'a'))), list = [];
      for (let i = 0; i < 12; i++) list.push({ name: riderName(r), t: ref * (0.98 + i * 0.011 + r() * 0.01) * (weekly ? 1.03 : 1), ai: true });
      const mine = d.best[tid]; if (mine) list.push({ name: d.name + ' (du)', t: mine, me: true });
      list.sort((a, b) => a.t - b.t); return list.slice(0, 15);
    },
    // ---- Eigene Strecken / Bikes ----
    saveTrack(def) { const i = d.customTracks.findIndex(t => t.id === def.id); if (i >= 0) d.customTracks[i] = def; else d.customTracks.push(def); d.stats.customTracks = d.customTracks.length; api.save(); },
    newId(kind) { return kind + (d.kind_seq = (d.kind_seq || 0) + 1) + '_' + Math.floor(Math.random() * 1e4); },
    designCode(cfg, gear) { try { return 'MX1:' + btoa(unescape(encodeURIComponent(JSON.stringify({ c: cfg, g: gear })))); } catch (e) { return ''; } },
    parseDesign(code) { try { if (!/^MX1:/.test(code)) return null; const o = JSON.parse(decodeURIComponent(escape(atob(code.slice(4))))); if (!o.c || !o.g) return null; return o; } catch (e) { return null; } },
    friendAdd(name) { name = String(name).trim().slice(0, 18); if (!name || d.friends.find(f => f.name === name)) return false; d.friends.push({ name, on: Math.random() < 0.5 ? 1 : 0 }); api.save(); return true; }
  };
  return api;
})();
