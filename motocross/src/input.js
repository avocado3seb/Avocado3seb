// Eingabe: Tastatur (mit Glättung), Gamepad, Touch → Fahrer-Steuerung
import { clamp, damp } from './util.js';

export class Input {
  constructor() {
    this.keys = new Set(); this.pressed = new Set(); this.pad = null; this.touch = { on: false, left: 0, right: 0, gas: 0, brake: 0, clutch: 0, crouch: 0, rbrake: 0, up: 0, down: 0 };
    this.steerS = 0; this.thrS = 0; this.brkS = 0; this.zS = 0; this.xS = 0; this.handlers = new Map(); this.enabled = true; this.sens = 1; this.mouseSteer = 0;
    addEventListener('keydown', (e) => { if (this.typing()) return; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault(); if (!this.keys.has(e.code)) { this.pressed.add(e.code); this.emit(e.code, e); } this.keys.add(e.code); });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); });
    addEventListener('blur', () => this.keys.clear());
  }
  typing() { const a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable); }
  on(code, fn) { this.handlers.set(code, fn); }
  emit(code, e) { const h = this.handlers.get(code); if (h && this.enabled) h(e); }
  down(c) { return this.keys.has(c); }
  endFrame() { this.pressed.clear(); }
  pollPad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : []; let p = null; for (const g of pads) if (g && g.connected) { p = g; break; } this.pad = p; if (!p) return null;
    const ax = (i) => { const v = p.axes[i] || 0; return Math.abs(v) < 0.12 ? 0 : v; }; const b = (i) => (p.buttons[i] ? p.buttons[i].value : 0);
    const prev = this.padPrev || []; const edge = (i) => p.buttons[i] && p.buttons[i].pressed && !prev[i]; const st = { steer: -ax(0), gas: b(7), brake: b(6), rz: -ax(3), rx: -ax(2), clutch: b(0), rbrake: b(1), crouch: b(2), up: edge(5), down: edge(4), cam: edge(3), pause: edge(9), map: edge(8), reset: edge(12), photo: edge(13) };
    this.padPrev = p.buttons.map((x) => x.pressed); return st;
  }
  // Steuerung in das Bike-Control-Objekt schreiben
  apply(c, dt, ctx = {}) {
    if (!this.enabled) { c.thr = 0; c.brake = 0.4; c.steer = 0; return; }
    const K = (a) => this.keys.has(a); const pad = this.pollPad(); const T = this.touch;
    const left = (K('KeyA') || K('ArrowLeft') ? 1 : 0) + (T.left ? T.left : 0), right = (K('KeyD') || K('ArrowRight') ? 1 : 0) + (T.right ? T.right : 0);
    let steerT = clamp(left - right, -1, 1) + (pad ? pad.steer : 0); steerT = clamp(steerT, -1, 1);
    const rate = (steerT === 0 ? 9 : Math.sign(steerT) !== Math.sign(this.steerS) && this.steerS !== 0 ? 12 : 4.2 + (1 - clamp(ctx.speed / 25, 0, 1)) * 2) * this.sens;
    this.steerS += clamp(steerT - this.steerS, -rate * dt, rate * dt); c.steer = this.steerS;
    const gasT = (K('KeyW') ? 1 : 0) + (T.gas ? 1 : 0) + (pad ? pad.gas : 0); this.thrS += clamp(clamp(gasT, 0, 1) - this.thrS, -9 * dt, 6.5 * dt); c.thr = this.thrS;
    const brkT = (K('KeyS') ? 1 : 0) + (T.brake ? 1 : 0) + (pad ? pad.brake : 0); this.brkS += clamp(clamp(brkT, 0, 1) - this.brkS, -12 * dt, 7 * dt); c.brake = this.brkS;
    c.rbrake = (K('ShiftLeft') || K('ShiftRight') || T.rbrake || (pad && pad.rbrake > 0.3)) ? 1 : 0;
    c.clutch = (K('Space') || T.clutch || (pad && pad.clutch > 0.3)) ? 1 : 0;
    const zT = (K('ArrowUp') ? 1 : 0) - (K('ArrowDown') ? 1 : 0) + (T.up ? 1 : 0) - (T.down ? 1 : 0) + (pad ? pad.rz : 0) + (K('KeyI') ? 1 : 0) - (K('KeyK') ? 1 : 0); this.zS += clamp(clamp(zT, -1, 1) - this.zS, -7 * dt, 7 * dt); c.riderZ = this.zS;
    const xT = (K('KeyQ') ? 1 : 0) - (K('KeyE') ? 1 : 0) + (pad ? pad.rx : 0); this.xS += clamp(clamp(xT, -1, 1) - this.xS, -7 * dt, 7 * dt); c.riderX = this.xS;
    c.crouch = (K('ControlLeft') || K('KeyZ') || T.crouch || (pad && pad.crouch > 0.3)) ? 1 : 0;
    c.trick = K('KeyF') ? (K('KeyA') || K('ArrowLeft') ? -1 : 1) : 0;
    // Gangwahl manuell
    if (this.pressed.has('KeyX') || (pad && pad.up)) c.gearUp = true; if (this.pressed.has('KeyY') || this.pressed.has('KeyC') && false || (pad && pad.down)) c.gearDown = true;
    return pad;
  }
}
// Touch-Oberfläche
export function buildTouch(input, root, h) {
  const T = input.touch; const wrap = h('div', { class: 'touch', style: { display: 'none' } });
  const mk = (cls, label, key, extra = {}) => { const b = h('div', { class: 'tbtn ' + cls }, label); const on = (e) => { e.preventDefault(); T[key] = 1; b.classList.add('on'); }; const off = (e) => { e.preventDefault(); T[key] = 0; b.classList.remove('on'); }; b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('pointerleave', off); wrap.append(b); return b; };
  mk('tl', '◀', 'left'); mk('tr', '▶', 'right'); mk('tg', 'GAS', 'gas'); mk('tb', 'BREMSE', 'brake'); mk('tc', 'KUPPL.', 'clutch'); mk('tu', '▲', 'up'); mk('td', '▼', 'down'); mk('tp', 'PRELOAD', 'crouch');
  root.append(wrap); input.touchEl = wrap;
  const show = (v) => { T.on = v; wrap.style.display = v ? 'block' : 'none'; };
  addEventListener('touchstart', () => { if (!T.on) show(true); }, { once: true, passive: true }); input.showTouch = show;
}
