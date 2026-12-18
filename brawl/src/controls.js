// Eingabe: Tastatur + Maus, Touch (Doppelstick mit Zieltasten), Gamepad. Liefert pro Bild ein Eingabeobjekt für die Simulation.
import { clamp } from './util.js';

export const DEFAULT_KEYS = { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', sup: 'Space', gad: 'KeyQ', hyp: 'KeyE', emote: 'KeyT', pause: 'Escape', zoom: 'KeyZ' };
export const KEY_LABELS = { up: 'Hoch', down: 'Runter', left: 'Links', right: 'Rechts', sup: 'Super', gad: 'Gadget', hyp: 'Hypercharge', emote: 'Emote-Rad', pause: 'Pause', zoom: 'Zoom' };
export const isTouchDevice = () => (typeof window !== 'undefined') && (('ontouchstart' in window) || navigator.maxTouchPoints > 0) && matchMedia('(pointer:coarse)').matches;

export class Controls {
  constructor(root, view, settings, hooks = {}) {
    this.root = root; this.view = view; this.s = settings; this.hooks = hooks;
    this.keys = new Set(); this.mouse = { x: 0, y: 0, down: false, inside: false, moved: false };
    this.touch = { move: null, aim: null }; // aktive Zeiger
    this.pulse = { sup: 0, gad: 0, hyp: 0, atk: 0, emote: null };
    this.pad = { atkPrev: false, aimPrev: false };
    this.mv = { x: 0, y: 0 }; this.ts = { x: 0, y: 0, active: false, kind: null, dx: 0, dy: 0 };
    this.useTouch = settings.controls === 'touch' || (settings.controls !== 'keyboard' && isTouchDevice());
    this.lastDevice = this.useTouch ? 'touch' : 'keyboard';
    this.bind();
    if (this.useTouch) this.buildTouchUI();
  }
  bind() {
    this._kd = (e) => {
      if (e.repeat) return; const K = this.s.keys || DEFAULT_KEYS; this.keys.add(e.code); this.lastDevice = 'keyboard';
      if (e.code === K.sup) this.pulse.sup = 1; else if (e.code === K.gad) this.pulse.gad = 1; else if (e.code === K.hyp) this.pulse.hyp = 1;
      else if (e.code === K.pause) this.hooks.onPause?.(); else if (e.code === K.emote) this.hooks.onEmoteWheel?.();
      else if (e.code === K.zoom) this.hooks.onZoom?.();
      else if (/^Digit[1-6]$/.test(e.code)) this.pulse.emote = +e.code.slice(5) - 1;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    };
    this._ku = (e) => this.keys.delete(e.code);
    this._blur = () => { this.keys.clear(); this.mouse.down = false; };
    this._mm = (e) => { const r = this.view.canvas.getBoundingClientRect(); this.mouse.x = e.clientX - r.left; this.mouse.y = e.clientY - r.top; this.mouse.moved = true; if (e.pointerType === 'mouse') this.lastDevice = 'keyboard'; };
    this._md = (e) => { if (e.pointerType !== 'mouse' || this.useTouch && e.target.closest?.('.tc')) return; this._mm(e); if (e.button === 0) this.mouse.down = true; else if (e.button === 2) this.pulse.sup = 1; this.lastDevice = 'keyboard'; };
    this._mu = (e) => { if (e.button === 0) this.mouse.down = false; };
    this._cm = (e) => { e.preventDefault(); };
    addEventListener('keydown', this._kd); addEventListener('keyup', this._ku); addEventListener('blur', this._blur);
    this.view.canvas.addEventListener('pointermove', this._mm); this.view.canvas.addEventListener('pointerdown', this._md); addEventListener('pointerup', this._mu); this.view.canvas.addEventListener('contextmenu', this._cm);
    this.root.addEventListener('contextmenu', this._cm);
  }
  destroy() {
    removeEventListener('keydown', this._kd); removeEventListener('keyup', this._ku); removeEventListener('blur', this._blur); removeEventListener('pointerup', this._mu);
    this.view.canvas.removeEventListener('pointermove', this._mm); this.view.canvas.removeEventListener('pointerdown', this._md); this.view.canvas.removeEventListener('contextmenu', this._cm);
    this.ui?.remove();
  }

  // ---------- Touch-Oberfläche ----------
  buildTouchUI() {
    const ui = document.createElement('div'); ui.className = 'tc touch-ui'; this.ui = ui;
    ui.innerHTML = `
      <div class="tc tz-move"></div>
      <div class="tc stick" id="stick-move"><div class="knob"></div></div>
      <div class="tc abtn sup" data-k="sup"><span>SUPER</span><i class="ring"></i></div>
      <div class="tc abtn atk" data-k="atk"><span>⚔</span></div>
      <div class="tc abtn gad" data-k="gad"><span>GADGET</span></div>
      <div class="tc abtn hyp" data-k="hyp"><span>HYPER</span></div>
      <div class="tc abtn emo" data-k="emote"><span>😀</span></div>`;
    this.root.appendChild(ui);
    this.el = { zone: ui.querySelector('.tz-move'), stick: ui.querySelector('#stick-move'), knob: ui.querySelector('.knob'), atk: ui.querySelector('.atk'), sup: ui.querySelector('.sup'), gad: ui.querySelector('.gad'), hyp: ui.querySelector('.hyp'), emo: ui.querySelector('.emo') };
    const R = 56;
    // Bewegungs-Stick (frei beweglich)
    const z = this.el.zone;
    z.addEventListener('pointerdown', (e) => { if (this.touch.move != null) return; z.setPointerCapture(e.pointerId); this.touch.move = { id: e.pointerId, ox: e.clientX, oy: e.clientY }; this.mv.x = this.mv.y = 0; const st = this.el.stick, r = this.root.getBoundingClientRect(); st.style.left = e.clientX - r.left + 'px'; st.style.top = e.clientY - r.top + 'px'; st.classList.add('on'); this.lastDevice = 'touch'; });
    z.addEventListener('pointermove', (e) => { const t = this.touch.move; if (!t || t.id !== e.pointerId) return; let dx = e.clientX - t.ox, dy = e.clientY - t.oy; const l = Math.hypot(dx, dy); if (l > R) { dx = dx / l * R; dy = dy / l * R; t.ox = e.clientX - dx; t.oy = e.clientY - dy; const st = this.el.stick, r = this.root.getBoundingClientRect(); st.style.left = t.ox - r.left + 'px'; st.style.top = t.oy - r.top + 'px'; } this.mv.x = dx / R; this.mv.y = dy / R; this.el.knob.style.transform = `translate(${dx}px,${dy}px)`; });
    const endMove = (e) => { const t = this.touch.move; if (!t || t.id !== e.pointerId) return; this.touch.move = null; this.mv.x = this.mv.y = 0; this.el.stick.classList.remove('on'); this.el.knob.style.transform = ''; };
    z.addEventListener('pointerup', endMove); z.addEventListener('pointercancel', endMove);
    // Zieltasten
    for (const k of ['atk', 'sup']) {
      const b = this.el[k];
      b.addEventListener('pointerdown', (e) => { if (this.touch.aim) return; b.setPointerCapture(e.pointerId); const r = b.getBoundingClientRect(); this.touch.aim = { id: e.pointerId, k, cx: r.left + r.width / 2, cy: r.top + r.height / 2, dx: 0, dy: 0, moved: false }; b.classList.add('held'); this.lastDevice = 'touch'; e.preventDefault(); });
      b.addEventListener('pointermove', (e) => { const t = this.touch.aim; if (!t || t.id !== e.pointerId) return; let dx = e.clientX - t.cx, dy = e.clientY - t.cy; const l = Math.hypot(dx, dy); if (l > 90) { dx = dx / l * 90; dy = dy / l * 90; } t.dx = dx; t.dy = dy; if (l > 16) t.moved = true; });
      const end = (e) => { const t = this.touch.aim; if (!t || t.id !== e.pointerId) return; this.touch.aim = null; b.classList.remove('held'); this.pulse[k] = { moved: t.moved, dx: t.dx, dy: t.dy }; };
      b.addEventListener('pointerup', end); b.addEventListener('pointercancel', (e) => { const t = this.touch.aim; if (t && t.id === e.pointerId) { this.touch.aim = null; b.classList.remove('held'); } });
    }
    for (const k of ['gad', 'hyp']) this.el[k].addEventListener('pointerdown', (e) => { this.pulse[k] = 1; e.preventDefault(); this.lastDevice = 'touch'; });
    this.el.emo.addEventListener('pointerdown', (e) => { this.hooks.onEmoteWheel?.(); e.preventDefault(); });
  }
  // HUD-Updates der Tasten (Aufladung usw.)
  updateButtons(e) {
    if (!this.ui || !e) return;
    const sup = this.el.sup, gad = this.el.gad, hyp = this.el.hyp;
    sup.classList.toggle('ready', e.superCh >= 1); sup.style.setProperty('--p', Math.min(1, e.superCh)); sup.querySelector('.ring').style.background = `conic-gradient(#ffd23c ${Math.min(1, e.superCh) * 360}deg, rgba(0,0,0,.35) 0)`;
    gad.style.display = e.gadget ? '' : 'none'; gad.classList.toggle('ready', !!e.gadget && e.gadgetUses > 0 && e.gadgetCd <= 0); gad.querySelector('span').textContent = e.gadget ? `GADGET ${e.gadgetUses}` : '';
    hyp.style.display = e.hyperOK ? '' : 'none'; hyp.classList.toggle('ready', e.hyperCh >= 1 && e.hyperT <= 0); hyp.style.setProperty('--p', Math.min(1, e.hyperCh));
    if (e.hyperOK) hyp.style.background = e.hyperCh >= 1 ? '' : `linear-gradient(to top, rgba(255,61,242,.55) ${Math.min(1, e.hyperCh) * 100}%, rgba(20,10,40,.7) 0)`;
  }

  vibrate(ms) { if (this.s.vibration && navigator.vibrate) { try { navigator.vibrate(ms); } catch {} } this.padRumble(ms); }
  padRumble(ms) { const g = this.gp; if (this.s.vibration && g?.vibrationActuator?.playEffect) { try { g.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: 0.6, weakMagnitude: 0.4 }); } catch {} } }

  // ---------- Auswerten ----------
  nearestTarget(sim, e, range) {
    let best = null, bd = (range + 1.5) ** 2;
    for (const o of sim.ents) {
      if (!o.alive || o.team === e.team || o.noTarget || o.kind === 'pickup' || o.air) continue;
      if (!sim.visibleFor(e.team, o)) continue;
      const d = (o.x - e.x) ** 2 + (o.y - e.y) ** 2; if (d < bd) { bd = d; best = o; }
    }
    return best;
  }
  // Liefert { inp, aim } – inp geht an sim.setInput, aim an view.setAim
  poll(sim, e) {
    const inp = { mx: 0, my: 0 }; let aim = null;
    if (!e || !e.alive) { this.pulse.sup = this.pulse.gad = this.pulse.hyp = this.pulse.atk = 0; return { inp, aim, emote: this.takeEmote() }; }
    const K = this.s.keys || DEFAULT_KEYS; const atkR = e.atk.range, sup = e.sup;
    // Gamepad
    const gp = (navigator.getGamepads?.() || []).find((g) => g && g.connected); this.gp = gp;
    let padMove = null, padAim = null, padAtk = false;
    if (gp) {
      const dz = (v) => (Math.abs(v) < 0.18 ? 0 : v);
      const lx = dz(gp.axes[0] || 0), ly = dz(gp.axes[1] || 0), rx = dz(gp.axes[2] || 0), ry = dz(gp.axes[3] || 0);
      if (lx || ly) { padMove = { x: lx, y: ly }; this.lastDevice = 'pad'; }
      if (Math.hypot(rx, ry) > 0.35) padAim = { x: rx, y: ry };
      padAtk = !!(gp.buttons[7]?.pressed || gp.buttons[0]?.pressed || gp.buttons[5]?.pressed);
      const b = (i) => !!gp.buttons[i]?.pressed;
      if (b(1) && !this.pad.b1) this.pulse.sup = 1; if (b(2) && !this.pad.b2) this.pulse.gad = 1; if (b(3) && !this.pad.b3) this.pulse.hyp = 1; if (b(9) && !this.pad.b9) this.hooks.onPause?.(); if (b(6) && !this.pad.b6) this.pulse.sup = 1;
      this.pad.b1 = b(1); this.pad.b2 = b(2); this.pad.b3 = b(3); this.pad.b9 = b(9); this.pad.b6 = b(6);
      if (padAim || padAtk) this.lastDevice = 'pad';
    }
    // Bewegung
    let mx = 0, my = 0;
    if (this.keys.has(K.left) || this.keys.has('ArrowLeft')) mx -= 1; if (this.keys.has(K.right) || this.keys.has('ArrowRight')) mx += 1;
    if (this.keys.has(K.up) || this.keys.has('ArrowUp')) my -= 1; if (this.keys.has(K.down) || this.keys.has('ArrowDown')) my += 1;
    if (mx || my) { const l = Math.hypot(mx, my); mx /= l; my /= l; }
    if (this.mv.x || this.mv.y) { mx = this.mv.x; my = this.mv.y; const l = Math.hypot(mx, my); if (l < 0.12) { mx = my = 0; } }
    if (padMove) { mx = padMove.x; my = padMove.y; }
    // Kamera-Ausrichtung: Bildschirm-„oben“ = Welt −y (Kamera schaut nach Norden) → direkte Zuordnung
    inp.mx = mx; inp.my = my;
    // Zielen
    const sens = 1;
    let ang = e.face, dist = atkR, aiming = null, fireAtk = false, fireSup = false;
    const px = e.x, py = e.y;
    if (this.lastDevice === 'keyboard' && !this.useTouch || this.lastDevice === 'keyboard') {
      if (this.mouse.moved || this.mouse.inside) { const w = this.view.screenToWorld(this.mouse.x, this.mouse.y); ang = Math.atan2(w.y - py, w.x - px); dist = Math.hypot(w.x - px, w.y - py); this.lastAim = { ang, dist }; }
      else if (this.lastAim) ({ ang, dist } = this.lastAim);
      aiming = 'atk';
      if (this.mouse.down) fireAtk = true;
      if (this.pulse.sup) { fireSup = true; }
    }
    if (this.lastDevice === 'pad' && padAim) { ang = Math.atan2(padAim.y, padAim.x); dist = atkR; this.lastAim = { ang, dist }; aiming = 'atk'; }
    else if (this.lastDevice === 'pad' && this.lastAim) ({ ang, dist } = this.lastAim);
    if (padAtk || (padAim && Math.hypot(padAim.x, padAim.y) > 0.9)) fireAtk = true;
    if (this.pulse.sup && this.lastDevice === 'pad') fireSup = true;
    // Touch-Zieltasten
    const t = this.touch.aim;
    if (t) { const l = Math.hypot(t.dx, t.dy); if (l > 16) { ang = Math.atan2(t.dy, t.dx); dist = (l / 90) * (t.k === 'sup' ? (sup.range || atkR) : atkR) * 1.0; aiming = t.k; } else { aiming = t.k; dist = t.k === 'sup' ? (sup.range || atkR) * 0.6 : atkR; const tg = this.nearestTarget(sim, e, atkR); if (tg && t.k === 'atk') { ang = Math.atan2(tg.y - py, tg.x - px); dist = Math.hypot(tg.x - px, tg.y - py); } } }
    for (const k of ['atk', 'sup']) {
      const p = this.pulse[k];
      if (p && typeof p === 'object') {
        let a2 = ang, d2 = dist;
        if (p.moved) { a2 = Math.atan2(p.dy, p.dx); d2 = (Math.hypot(p.dx, p.dy) / 90) * (k === 'sup' ? (sup.range || atkR) : atkR); }
        else { const tg = this.nearestTarget(sim, e, k === 'sup' ? (sup.range || atkR) : atkR); if (tg) { a2 = Math.atan2(tg.y - py, tg.x - px); d2 = Math.hypot(tg.x - px, tg.y - py); } else { a2 = e.face; d2 = k === 'sup' ? (sup.range || atkR) * 0.6 : atkR; } }
        ang = a2; dist = d2; if (k === 'atk') fireAtk = true; else fireSup = true;
      }
    }
    // Automatisches Zielen am Rechner (optional)
    if (this.s.autoAim && !t && this.lastDevice !== 'touch' && fireAtk) { const tg = this.nearestTarget(sim, e, atkR); if (tg) { const ta = Math.atan2(tg.y - py, tg.x - px); let d = ta - ang; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) < 0.35) { ang = ta; dist = Math.hypot(tg.x - px, tg.y - py); } } }
    inp.aimAng = ang; inp.aimDist = dist;
    if (fireAtk) inp.atk = 1; if (fireSup || (this.pulse.sup && this.lastDevice === 'touch')) inp.sup = 1;
    // Super mit Tastatur: Zielrichtung = Maus
    if (this.pulse.gad) inp.gad = 1; if (this.pulse.hyp) inp.hyp = 1;
    // Anzeige
    if (aiming && this.s.aimLine !== false) {
      const isSup = aiming === 'sup';
      const A = e.atk, S = e.sup;
      const col = isSup ? 0xffd23c : 0xffffff;
      const kindA = isSup ? S.aim : (A.kind === 'lob' ? 'pos' : A.kind === 'melee' ? 'arc' : 'dir');
      const range = isSup ? (S.range || A.range) : A.range;
      if (kindA === 'pos') { const d = clamp(dist, isSup ? 1 : (A.minRange || 1.5), range); aim = { kind: 'circle', x: px, y: py, ang, tx: px + Math.cos(ang) * d, ty: py + Math.sin(ang) * d, radius: isSup ? (S.radius || 1.5) : (A.splash || 1.2), color: col }; }
      else if (kindA === 'arc') aim = { kind: 'arc', x: px, y: py, ang, len: range, color: col };
      else if (kindA === 'dir') aim = { kind: 'line', x: px, y: py, ang, len: range, width: isSup ? (S.width || 0.7) : Math.max(0.3, (A.r || 0.3) * 2, A.width || 0), color: col };
      else aim = null;
      if (!isSup && !t && this.lastDevice !== 'touch' && !this.mouse.down && this.s.aimLine === 'hold') aim = null;
    }
    this.pulse.sup = this.pulse.gad = this.pulse.hyp = this.pulse.atk = 0;
    return { inp, aim, emote: this.takeEmote() };
  }
  takeEmote() { const e = this.pulse.emote; this.pulse.emote = null; return e; }
}
