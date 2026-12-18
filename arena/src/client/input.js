// Eingabe: Tastatur/Maus (Pointer Lock), Gamepad, Touch. Liefert pro Frame einen Eingabezustand.
import { store } from './store.js';

export const isTouchDevice = () => matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;

export class Input {
  constructor(canvas) {
    this.canvas = canvas; this.held = new Set(); this.pressed = new Set(); this.dx = 0; this.dy = 0; this.mouse = [false, false, false]; this.locked = false; this.enabled = false; this.wheel = 0; this.rev = {}; this.refresh();
    this.pad = null; this.padPrev = {}; this.touch = { on: false, mx: 0, mz: 0, lx: 0, ly: 0, fire: false, ads: false, jump: false, sprint: false, crouch: false }; this.touchIds = {}; this.toggles = { crouch: false, ads: false, sprint: false }; this.captureKey = null; this.onLockChange = null; this.chatOpen = false;
    addEventListener('keydown', (e) => this.key(e, true), true); addEventListener('keyup', (e) => this.key(e, false), true);
    addEventListener('mousemove', (e) => { if (this.locked) { this.dx += e.movementX || 0; this.dy += e.movementY || 0; } });
    addEventListener('mousedown', (e) => { if (!this.enabled) return; if (this.locked) { this.mouse[e.button] = true; if (e.button === 2 || e.button === 0) e.preventDefault(); } });
    addEventListener('mouseup', (e) => { this.mouse[e.button] = false; });
    addEventListener('contextmenu', (e) => { if (this.enabled) e.preventDefault(); });
    addEventListener('wheel', (e) => { if (this.locked) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === this.canvas; if (!this.locked) { this.mouse = [false, false, false]; this.held.clear(); } this.onLockChange && this.onLockChange(this.locked); });
    addEventListener('blur', () => { this.held.clear(); this.mouse = [false, false, false]; });
    this.bindTouch();
  }
  refresh() { this.rev = {}; const k = store.settings.keys; for (const [a, c] of Object.entries(k)) (this.rev[c] ||= []).push(a); }
  key(e, down) {
    if (this.captureKey) { if (down) { e.preventDefault(); e.stopPropagation(); const cb = this.captureKey; this.captureKey = null; cb(e.code); } return; }
    if (!this.enabled) return; if (this.chatOpen) return;
    const acts = this.rev[e.code]; if (!acts) return;
    if (e.code === 'Tab' || e.code === 'Space' || e.code === 'Enter') e.preventDefault();
    for (const a of acts) { if (down) { if (!this.held.has(a)) this.pressed.add(a); this.held.add(a); } else this.held.delete(a); }
  }
  lock() { if (this.touch.on) { this.locked = true; this.onLockChange && this.onLockChange(true); return; } const quiet = (p) => { if (p && p.catch) p.catch(() => { }); }; try { const p = this.canvas.requestPointerLock({ unadjustedMovement: true }); if (p && p.catch) p.catch(() => { try { quiet(this.canvas.requestPointerLock()); } catch { /* */ } }); } catch { try { quiet(this.canvas.requestPointerLock()); } catch { /* */ } } }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); if (this.touch.on) { this.locked = false; this.onLockChange && this.onLockChange(false); } }
  enable(on) { this.enabled = on; if (!on) { this.held.clear(); this.pressed.clear(); this.mouse = [false, false, false]; this.dx = this.dy = 0; } }
  take(name) { const r = this.pressed.has(name); this.pressed.delete(name); return r; }
  down(name) { return this.held.has(name); }

  // ---------------------------------------------------------------- Touch
  setTouch(on) {
    this.touch.on = on; const ui = document.getElementById('touchui'); if (ui) ui.classList.toggle('on', on && this.enabled);
  }
  showTouch(show) { const ui = document.getElementById('touchui'); if (ui) ui.classList.toggle('on', this.touch.on && show); }
  bindTouch() {
    const ui = document.getElementById('touchui'); if (!ui) return; const T = this.touch;
    const stick = ui.querySelector('.stick'), knob = ui.querySelector('.knob'), look = ui.querySelector('.lookzone');
    let sid = null, sx = 0, sy = 0;
    stick.addEventListener('pointerdown', (e) => { sid = e.pointerId; stick.setPointerCapture(sid); const r = stick.getBoundingClientRect(); sx = r.left + r.width / 2; sy = r.top + r.height / 2; mv(e); e.preventDefault(); });
    const mv = (e) => { if (e.pointerId !== sid) return; let x = (e.clientX - sx) / 55, y = (e.clientY - sy) / 55; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } T.mx = x; T.mz = -y; knob.style.transform = `translate(${x * 40}px,${y * 40}px)`; if (l > 1.25) T.sprint = true; else if (l < 1.05) T.sprint = false; };
    stick.addEventListener('pointermove', mv); const end = (e) => { if (e.pointerId !== sid) return; sid = null; T.mx = T.mz = 0; T.sprint = false; knob.style.transform = ''; }; stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
    let lid = null, lx = 0, ly = 0;
    look.addEventListener('pointerdown', (e) => { lid = e.pointerId; look.setPointerCapture(lid); lx = e.clientX; ly = e.clientY; e.preventDefault(); });
    look.addEventListener('pointermove', (e) => { if (e.pointerId !== lid) return; this.dx += (e.clientX - lx) * 1.3; this.dy += (e.clientY - ly) * 1.3; lx = e.clientX; ly = e.clientY; });
    const lend = (e) => { if (e.pointerId === lid) lid = null; }; look.addEventListener('pointerup', lend); look.addEventListener('pointercancel', lend);
    for (const b of ui.querySelectorAll('[data-a]')) {
      const a = b.dataset.a; const set = (v) => { if (a === 'fire') T.fire = v; else if (a === 'ads') T.ads = v; else if (a === 'jump') T.jump = v; else if (a === 'crouch') T.crouch = v; else if (v) this.pressed.add(a); b.classList.toggle('act', v); };
      b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); set(true); e.preventDefault(); }); b.addEventListener('pointerup', () => set(false)); b.addEventListener('pointercancel', () => set(false));
    }
  }

  // ---------------------------------------------------------------- Gamepad
  padState() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : []; const p = [...pads].find((x) => x && x.connected); if (!p) { this.pad = null; return null; }
    const s = store.settings.pad, dz = s.dead; const ax = (i) => { const v = p.axes[i] || 0; return Math.abs(v) < dz ? 0 : (v - Math.sign(v) * dz) / (1 - dz); };
    const b = (i) => !!(p.buttons[i] && p.buttons[i].pressed); const tr = (i) => (p.buttons[i] ? p.buttons[i].value : 0);
    const st = { mx: ax(0), mz: -ax(1), lx: ax(2), ly: ax(3), fire: tr(7) > 0.35, ads: tr(6) > 0.35, jump: b(0), crouch: b(1), reload: b(2), sprint: b(10), swap: b(3), next: b(5), prev: b(4), sb: b(8), melee: b(11), emote: b(13), ping: b(12) };
    const edge = (k, name) => { if (st[k] && !this.padPrev[k]) this.pressed.add(name); };
    edge('reload', 'reload'); edge('swap', 'last'); edge('next', 'slotNext'); edge('prev', 'slotPrev'); edge('melee', 'melee'); edge('ping', 'ping'); edge('emote', 'emote');
    this.padPrev = st; this.pad = st; return st;
  }

  /** Einmal pro Frame aufrufen; gibt Bewegung und Blickänderung (Rad) zurück */
  poll(dt, ctx = {}) {
    const s = store.settings, K = this.held; const pad = this.padState(); const T = this.touch;
    let mx = (K.has('right') ? 1 : 0) - (K.has('left') ? 1 : 0), mz = (K.has('forward') ? 1 : 0) - (K.has('back') ? 1 : 0);
    if (pad) { mx += pad.mx; mz += pad.mz; } if (T.on) { mx += T.mx; mz += T.mz; }
    const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
    const zoom = ctx.zoom || 1; const sens = 0.0022 * s.sens * (ctx.ads ? s.adsSens / Math.max(1, zoom * 0.75) : 1);
    let lookX = this.dx * sens, lookY = this.dy * sens * (s.invertY ? -1 : 1); this.dx = this.dy = 0;
    if (pad) { const ps = s.pad.sens * 2.6 * dt * (ctx.ads ? 0.6 : 1); lookX += pad.lx * Math.abs(pad.lx) * ps; lookY += pad.ly * Math.abs(pad.ly) * ps * (s.pad.invertY ? -1 : 1); }
    const sprintKey = K.has('sprint') || (pad && pad.sprint) || T.sprint; const fire = this.mouse[0] || (pad && pad.fire) || T.fire; const adsHeld = this.mouse[2] || (pad && pad.ads) || T.ads;
    // Toggle-Optionen
    let crouch = K.has('crouch') || (pad && pad.crouch) || T.crouch; let ads = adsHeld;
    if (s.toggleCrouch) { if (this.take('crouchEdge')) { /* unused */ } const e = crouch && !this._crouchPrev; this._crouchPrev = crouch; if (e) this.toggles.crouch = !this.toggles.crouch; crouch = this.toggles.crouch; }
    if (s.toggleAds) { const e = adsHeld && !this._adsPrev; this._adsPrev = adsHeld; if (e) this.toggles.ads = !this.toggles.ads; ads = this.toggles.ads; }
    let sprint = sprintKey; if (s.autoSprint && mz > 0.5 && !fire) sprint = true;
    const w = this.wheel; this.wheel = 0;
    return { mx, mz, lookX, lookY, jump: K.has('jump') || (pad && pad.jump) || T.jump, crouch, sprint, fire, ads, wheel: w, sb: K.has('scoreboard') || (pad && pad.sb), emoteHeld: K.has('emote') };
  }
}
