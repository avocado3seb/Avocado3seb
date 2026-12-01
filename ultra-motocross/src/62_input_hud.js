// ===================== 62_input_hud.js — Eingabe (Tastatur/Touch/Gamepad) und HUD =====================
const Input = (() => {
  const K = {}; let steer = 0, enabled = false, tapPrev = false, touchOn = false, root = null; const T = { l: 0, r: 0, gas: 0, brk: 0, up: 0, dn: 0, hop: 0 }; const E = {}; const ptr = {};
  const MAP = { KeyW: 'gas', ArrowUp: 'gas', KeyS: 'brk', ArrowDown: 'brk', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', KeyQ: 'fwd', KeyE: 'back', ShiftLeft: 'back', ShiftRight: 'back', ControlLeft: 'fwd', Space: 'hop' };
  const EDGE = { KeyC: 'cam', KeyR: 'respawn', Escape: 'pause', KeyP: 'pause', KeyF: 'photo', KeyT: 'slow', KeyX: 'replay', KeyH: 'hud', Enter: 'skip', KeyV: 'cam', KeyN: 'next', KeyB: 'prev' };
  function kd(e) { if (!enabled && !E.always) return; const m = MAP[e.code], ed = EDGE[e.code]; if (m) { K[m] = 1; if (enabled) e.preventDefault(); if (m === 'gas') E.tapRaw = 1; } if (ed && !e.repeat) { E[ed] = 1; if (enabled && ed !== 'pause') e.preventDefault(); } if (e.code === 'Space' && !e.repeat) E.skip = 1; }
  function ku(e) { const m = MAP[e.code]; if (m) K[m] = 0; }
  function tbtn(id, cls, txt, key) { const b = document.createElement('div'); b.className = 'tb ' + cls; b.id = id; b.innerHTML = txt; root.appendChild(b); const down = e => { e.preventDefault(); ptr[e.pointerId] = key; T[key] = 1; b.classList.add('on'); if (key === 'gas') E.tapRaw = 1; try { b.setPointerCapture(e.pointerId); } catch (x) { } }; const up = e => { if (ptr[e.pointerId] === key) { delete ptr[e.pointerId]; T[key] = 0; b.classList.remove('on'); } }; b.addEventListener('pointerdown', down); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up); return b; }
  const api = {
    init() {
      addEventListener('keydown', kd); addEventListener('keyup', ku); addEventListener('blur', () => { for (const k in K) K[k] = 0; for (const k in T) T[k] = 0; });
      root = document.createElement('div'); root.id = 'touch'; document.body.appendChild(root);
      tbtn('t-l', 'steer', '◀', 'l'); tbtn('t-r', 'steer', '▶', 'r'); tbtn('t-gas', 'gas', 'GAS', 'gas'); tbtn('t-brk', 'brk', 'BREMSE', 'brk'); tbtn('t-up', 'lean', '⤒', 'back'); tbtn('t-dn', 'lean', '⤓', 'fwd'); tbtn('t-hop', 'hop', 'HOP', 'hop');
      const mk = (id, cls, txt, ev) => { const b = document.createElement('div'); b.className = 'tb ' + cls; b.id = id; b.textContent = txt; root.appendChild(b); b.addEventListener('pointerdown', e => { e.preventDefault(); E[ev] = 1; }); };
      mk('t-pause', 'small', '❚❚', 'pause'); mk('t-cam', 'small', '📷', 'cam'); mk('t-resp', 'small', '↺', 'respawn');
      const isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0; touchOn = Settings.touch === 'on' || (Settings.touch === 'auto' && isTouch); api.refreshTouch();
    },
    refreshTouch() { const isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0; touchOn = Settings.touch === 'on' || (Settings.touch === 'auto' && isTouch); root.style.display = touchOn && enabled ? 'block' : 'none'; },
    enable(v) { enabled = v; api.refreshTouch(); if (!v) { for (const k in K) K[k] = 0; for (const k in T) T[k] = 0; } },
    get touch() { return touchOn; },
    take(k) { const v = E[k]; E[k] = 0; return !!v; },
    clear() { for (const k in E) E[k] = 0; },
    pad() { const gp = navigator.getGamepads ? Array.from(navigator.getGamepads()).find(g => g && g.connected) : null; return gp; },
    read(dt) {
      let g = 0, thr = K.gas || T.gas ? 1 : 0, brk = K.brk || T.brk ? 1 : 0, lean = (K.back || T.back ? 1 : 0) - (K.fwd || T.fwd ? 1 : 0), hop = K.hop || T.hop ? 1 : 0, tg = (K.l || T.l ? 1 : 0) - (K.r || T.r ? 1 : 0), analog = null;
      const gp = api.pad(); if (gp) {
        const dz = v => Math.abs(v) < 0.14 ? 0 : v; analog = -dz(gp.axes[0] || 0); const rt = gp.buttons[7] ? gp.buttons[7].value : 0, lt = gp.buttons[6] ? gp.buttons[6].value : 0;
        thr = Math.max(thr, rt, gp.buttons[0] && gp.buttons[0].pressed ? 1 : 0); brk = Math.max(brk, lt, gp.buttons[1] && gp.buttons[1].pressed ? 1 : 0); lean += -dz(gp.axes[3] || 0) * -1; if (gp.buttons[2] && gp.buttons[2].pressed) hop = 1;
        const bt = (i, ev) => { const p = gp.buttons[i] && gp.buttons[i].pressed; if (p && !api['_p' + i]) E[ev] = 1; api['_p' + i] = p; }; bt(3, 'respawn'); bt(5, 'cam'); bt(4, 'cam'); bt(9, 'pause'); bt(8, 'skip');
      }
      const target = analog != null && Math.abs(analog) > 0.01 ? analog : tg; const rate = Math.abs(target) > Math.abs(steer) ? 9 : 16; steer += (target - steer) * (1 - Math.exp(-dt * rate)); if (Math.abs(target) < 0.01 && Math.abs(steer) < 0.02) steer = 0;
      const tap = (thr > 0.5 && !tapPrev) || !!E.tapRaw; tapPrev = thr > 0.5; E.tapRaw = 0; const respawn = api.take('respawn'); const skip = api.take('skip');
      return { thr, brk, steer: clamp(steer, -1, 1), lean: clamp(lean, -1, 1), hop, tap, respawn, skip };
    }
  };
  return api;
})();

const HUD = (() => {
  let el = null, mm = null, mctx = null, mmBg = null, trk = null, cache = {}, lastOrder = 0;
  const set = (k, v) => { if (cache[k] !== v) { cache[k] = v; const n = el.querySelector('[data-h="' + k + '"]'); if (n) n.innerHTML = v; } };
  const show = (k, on) => { const n = el.querySelector('[data-s="' + k + '"]'); if (n) n.style.display = on ? '' : 'none'; };
  const api = {
    mount(parent) {
      el = document.createElement('div'); el.id = 'hud'; el.innerHTML = `
      <div class="hud-tl"><div class="pos" data-s="pos"><b data-h="pos">1</b><span>/<i data-h="tot">1</i></span></div><div class="lapb" data-s="lap">RUNDE <b data-h="lap">1/3</b></div><div class="tmb" data-h="time">0:00.00</div><div class="tmb2" data-s="best">BEST <b data-h="best">-</b></div><div class="tmb2" data-s="ghost" data-h="delta"></div></div>
      <div class="hud-tower" data-s="tower" data-h="tower"></div>
      <div class="hud-tr"><canvas id="mm" width="150" height="150"></canvas></div>
      <div class="hud-br"><div class="spd"><b data-h="spd">0</b><span data-h="unit">km/h</span></div><div class="gear" data-h="gear">1</div><div class="rpm"><i data-h="rpm"></i></div></div>
      <div class="hud-msgs" data-h="msgs"></div>
      <div class="hud-lights" data-s="lights"><i></i><i></i><i></i></div>
      <div class="hud-warn" data-s="warn" data-h="warn"></div>
      <div class="hud-right" data-s="stunt"><div class="sc"><b data-h="score">0</b> Punkte</div><div class="cb" data-h="combo"></div><div class="tr" data-h="trick"></div><div class="tm" data-h="stime"></div></div>
      <div class="hud-train" data-s="train" data-h="train"></div>
      <div class="hud-right2" data-s="right" data-h="right"></div>
      <div class="hud-flag" data-s="flag">⚑ GELBE FLAGGE</div>
      <div class="hud-right3" data-s="debug" data-h="fps"></div>`;
      parent.appendChild(el); mm = el.querySelector('#mm'); mctx = mm.getContext('2d'); api.hide();
    },
    show() { el.style.display = 'block'; }, hide() { if (el) el.style.display = 'none'; },
    setTrack(t) {
      trk = t; cache = {}; mmBg = document.createElement('canvas'); mmBg.width = mmBg.height = 150; const c = mmBg.getContext('2d'), b = t.bounds, sc = 136 / Math.max(b.maxX - b.minX, b.maxZ - b.minZ), ox = 75 - (b.minX + b.maxX) / 2 * sc, oz = 75 + (b.minZ + b.maxZ) / 2 * sc; api.mm = { sc, ox, oz };
      c.clearRect(0, 0, 150, 150); c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); for (let i = 0; i <= t.N; i++) { const k = i % t.N, x = t.X[k] * sc + ox, y = oz - t.Z[k] * sc; i ? c.lineTo(x, y) : c.moveTo(x, y); } c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = 7; c.stroke(); c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 3.4; c.stroke();
      const sx = t.X[0] * sc + ox, sy = oz - t.Z[0] * sc; c.fillStyle = '#ffd400'; c.fillRect(sx - 4, sy - 1.5, 8, 3);
    },
    update(S, dt) {
      if (!el || !S || !S.player) return; const P = S.player, mode = S.mode, race = mode === 'race', un = Settings.units === 'mph'; const spd = P.speed * (un ? 2.23694 : 3.6);
      set('spd', Math.round(spd)); set('unit', un ? 'mph' : 'km/h'); set('gear', P.spec.eng === 'EV' ? 'E' : (P.gear + 1)); const rp = Math.round(clamp(P.rpm, 0, 1.05) * 100); if (cache.rpm !== rp) { cache.rpm = rp; const n = el.querySelector('[data-h="rpm"]'); n.style.width = rp + '%'; n.style.background = rp > 92 ? '#ff3b30' : rp > 78 ? '#ffb400' : '#4fe3a0'; }
      show('pos', race); show('lap', race || mode === 'time' || mode === 'free'); show('tower', race && Settings.hud !== false); show('best', mode === 'time' || race); show('lights', S.state === 'countdown' || (S.state === 'racing' && S.t < 1.2)); show('stunt', mode === 'stunt'); show('train', mode === 'training'); show('flag', S.flagT > 0 && race); show('debug', Settings.showFps);
      const t = S.state === 'racing' || S.state === 'finishing' ? S.t : 0; set('time', race ? fmtTime(Math.max(0, S.state === 'finishing' && P.finished ? P.finishT : t + P.penalty)) : fmtTime(Math.max(0, t - (mode === 'time' || mode === 'free' ? P.lapStart || 0 : 0))));
      if (race) { set('pos', P.place_ || 1); set('tot', S.bikes.length); set('lap', Math.min(S.laps, P.lapsDone + 1) + '/' + S.laps); } else { set('lap', (P.lapsDone + 1)); }
      const bl = Profile.bestLap(S.def.id); set('best', bl ? fmtTime(bl) : '-');
      if (S.ghost && !S.ghost.b.hidden) { const lt = S.t - (P.lapStart || 0), gi = Math.floor(lt * 10), G = S.ghost.d; if (G.length / 12 > gi) { const gx = G[gi * 12], gz = G[gi * 12 + 2]; const dx = P.p[0] - gx, dz = P.p[2] - gz; const dd = dx * Math.sin(P.yaw) + dz * Math.cos(P.yaw); set('delta', (dd >= 0 ? '<span class=g>+' : '<span class=r>−') + Math.abs(dd / Math.max(8, P.speed)).toFixed(2) + ' s</span> Geist'); } } else set('delta', '');
      // Startampel
      const L = el.querySelector('[data-s="lights"]'); if (L.style.display !== 'none') { const n = S.light; L.querySelectorAll('i').forEach((i, k) => { i.className = n >= 4 ? 'go' : (k < n ? 'red' : ''); }); }
      // Nachrichten
      let m = ''; for (const x of S.msgs) m += `<div class="m ${x.kind}">${esc(x.text)}</div>`; set('msgs', m);
      // Warnungen
      let w = ''; if (S.wrongT > 1.2) w = '<b>FALSCHE RICHTUNG</b>'; else if (P.crashed && P.crashT > 0.9) w = `<b>${Input.touch ? 'GAS tippen' : 'GAS (W) hämmern'}</b> zum Aufrichten<div class="bar"><i style="width:${Math.round(clamp(P.rightP || 0, 0, 1) * 100)}%"></i></div><small>R / ↺: zurück auf die Strecke${race ? ' (+3 s)' : ''}</small>`; else if (S.offT > 0.6) w = '<b>ZURÜCK AUF DIE STRECKE</b>'; else if (S.state === 'racing' && S.t < 3 && race && !P.crashed) w = ''; set('warn', w); show('warn', !!w);
      // Tower
      if (race) { const o = S.order || []; if (o.length) { const lead = o[0]; let h = ''; const nshow = Math.min(o.length, 8); const pi = o.indexOf(P); for (let i = 0; i < o.length; i++) { if (i >= nshow - 1 && i !== pi && i < o.length - 1 && !(pi >= nshow - 1 && i === nshow - 1)) { if (i >= nshow) continue; } if (i >= nshow && i !== pi) continue; const b = o[i], gap = i === 0 ? '' : (b.finished && lead.finished ? '+' + (b.finishT - lead.finishT).toFixed(1) : '+' + (Math.max(0, lead.prog - b.prog) / Math.max(10, lead.speed)).toFixed(1)); h += `<div class="r${b === P ? ' me' : ''}"><u>${i + 1}</u><s style="background:${b.cfg.c1}"></s><em>${esc(b.name)}</em><small>${gap}</small></div>`; } set('tower', h); } }
      if (mode === 'stunt') { const T = S.stunt; set('score', Math.round(T.score)); set('combo', T.combo > 1 ? 'Combo ×' + T.combo.toFixed(1) : ''); set('trick', esc(T.trick || '')); set('stime', fmtTime(Math.max(0, T.time)).replace(/\.\d+$/, '')); }
      if (mode === 'training') { const T = S.train; let h = '<b>Training</b>'; T.tasks.forEach((k, i) => { h += `<div class="${i < T.step ? 'ok' : i === T.step ? 'cur' : ''}">${i < T.step ? '✔' : i === T.step ? '▶' : '○'} ${esc(k.t)}</div>`; }); set('train', h); }
      if (Settings.showFps) set('fps', api.fps ? Math.round(api.fps) + ' fps' : '');
      api.map(S);
    },
    map(S) {
      if (!mmBg || !S.trk) return; mctx.clearRect(0, 0, 150, 150); mctx.drawImage(mmBg, 0, 0); const m = api.mm; const dot = (b, r, col) => { const x = b.p[0] * m.sc + m.ox, y = m.oz - b.p[2] * m.sc; mctx.fillStyle = col; mctx.beginPath(); mctx.arc(x, y, r, 0, TAU); mctx.fill(); };
      for (const b of S.bikes) if (b !== S.player) dot(b, 3, b.crashed ? '#ff5050' : (b.rival ? '#ff9a3c' : '#9fb0c8')); if (S.player) { dot(S.player, 4.6, '#ffe14d'); mctx.strokeStyle = '#000'; mctx.lineWidth = 1; mctx.stroke(); }
    }
  };
  return api;
})();
