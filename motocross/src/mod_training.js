// Rennakademie: Lektionen (Sprung, Whoops, Slalom, Wheelie, Stoppie, Bremsen, Landung, Kurvenschule, Start …)
import * as THREE from 'three';
import { G } from './state.js';
import { h } from './ui.js';
import { W } from './world.js';
import { TRAIN } from './worldgen.js';
import { clamp, fmtMoney, fmtTime } from './util.js';
import { writeSave } from './save.js';

const ICON = { jump: '🛫', whoops: '〰️', obstacle: '🪵', slalom: '🚧', wheelie: '🏍', stoppie: '🛑', brake: '⛔', landing: '🎯', lap: '🔁', area: '🏜', start: '🏁' };
export function install() {
  G.modules.training = {
    open() { openMenu(); },
    startLesson(id) { startLesson(id); },
  };
  function openMenu() {
    G.hideMenu?.(); const s = G.save; const done = (id) => s.lessons[id]?.done;
    const grid = h('div', { class: 'grid gauto' }); for (const l of TRAIN.lessons) grid.append(h('div', { class: 'card' + (done(l.id) ? ' sel' : '') }, h('div', { class: 'row' }, h('span', { style: { fontSize: '22px' } }, ICON[l.type] || '🎓'), h('b', null, l.name), h('div', { class: 'sp' }), done(l.id) ? h('span', { class: 'pill g' }, '✔') : null), h('div', { class: 'd' }, `Belohnung: ${fmtMoney(150)} + 90 XP${s.lessons[l.id]?.best != null ? ' · Bestwert ' + s.lessons[l.id].best : ''}`), h('button', { class: 'btn small', style: { marginTop: '6px' }, onclick: () => { G.audio.ui('click'); startLesson(l.id); } }, 'Starten')));
    const nDone = TRAIN.lessons.filter((l) => done(l.id)).length;
    const el = G.ui.panel(`Rennakademie – ${nDone}/${TRAIN.lessons.length} Lektionen`, h('div', null, h('div', { class: 'dim', style: { marginBottom: '10px' } }, 'Riesige Trainingsanlage mit Sprungpark (Kicker, Tables, Doubles, Triples), Whoops-Allee, Hindernispark, Kurvenschule, Technikplatz, Sandgrube und Matschbecken. Absolvierte Lektionen schalten höhere Lizenzen frei.'), h('div', { class: 'row', style: { marginBottom: '10px' } }, h('button', { class: 'btn', onclick: () => { G.ui.close(); startFree(); } }, '🏍 Freies Training auf dem Gelände'), h('button', { class: 'btn ghost', onclick: () => { G.ui.close(); G.showMainMenu(); } }, '← Hauptmenü')), grid), { cls: 'wide', onBack: () => { G.ui.close(); G.showMainMenu(); }, backLabel: '← Hauptmenü' });
    G.ui.open(el); G.ui.layer.classList.add('on'); G.ui.layer.style.pointerEvents = 'auto'; G.input.enabled = false;
  }
  function startFree() { G.input.enabled = true; G.startRide({ x: TRAIN.x - 150, z: TRAIN.z - 290, yaw: 0, keepObj: true }); }
  function startLesson(id) {
    const l = TRAIN.lessons.find((x) => x.id === id); if (!l) return; G.ui.close(); G.input.enabled = true;
    if (l.type === 'lap') { const P = W.trails.find((t) => t.id === l.path); if (P) { G.modules.race.start({ circuit: P, laps: 2, cls: 0, field: 1, time: 11, weather: 'clear', prizeMul: 0, onFinish: ({ session }) => { const best = session.player.best; if (best != null) { const rec = G.save.lessons[l.id] || (G.save.lessons[l.id] = {}); rec.best = Math.min(rec.best ?? 1e9, +best.toFixed(2)); if (best <= l.goal) complete(l); else G.toast(`Zielzeit ${l.goal} s verfehlt (${best.toFixed(1)} s)`, 'bad'); } }, onExit: () => openMenu() }); return; } }
    const sess = new LessonSession(l); G.startSession(sess);
  }
  function complete(l) { const s = G.save; const rec = s.lessons[l.id] || (s.lessons[l.id] = {}); if (!rec.done) { rec.done = true; s.money += 150; s.xp += 90; G.ui.big('LEKTION BESTANDEN', `${l.name} · +${fmtMoney(150)} · +90 XP`, 3200); G.audio.ui('ok'); G.audio.cheer(0.5); } else G.ui.toast('Lektion wiederholt: ' + l.name, 'good'); writeSave(); }
  class LessonSession extends G.RideSession {
    constructor(l) { super({ x: l.x, z: l.z - (l.type === 'slalom' ? 18 : l.type === 'brake' || l.type === 'start' ? 0 : 30), yaw: l.type === 'slalom' || l.type === 'brake' ? Math.PI / 2 : 0, keepObj: true }); this.l = l; this.name = 'ride'; this.st = { phase: 0, t: 0, n: 0, bestDist: 0, inside: 0, brakeStart: null, v0: 0, ok: false }; this.cones = []; }
    start() { super.start(); const l = this.l; G.ui.E.obj.style.display = ''; G.ui.E.obj.textContent = '🎓 ' + l.name; if (l.type === 'slalom') { for (const o of W.objects) if (o.t === 'cone') this.cones.push(o); this.cones.sort((a, b) => a.x - b.x); this.st.n = 0; } if (l.type === 'start') { G.ui.setHint('Starte aus dem Stand: Vollgas! Ziel: 40 m in unter ' + l.goal + ' s'); G.player.bike.c.thr = 0; } this.beacon(); G.ui.toast(this.goalText(), '', 5000); }
    beacon() { const l = this.l; const m = new THREE.Mesh(new THREE.CylinderGeometry(l.r * 0.5, l.r * 0.5, 0.2, 40), new THREE.MeshBasicMaterial({ color: 0x3ddc84, transparent: true, opacity: 0.25, depthWrite: false })); m.position.set(l.x, W && 0, l.z); import('./world.js').then(({ sampleHeight }) => { m.position.y = sampleHeight(l.x, l.z) + 0.15; }); G.scene.add(m); this.ring = m; }
    goalText() { const l = this.l; return { jump: `Springe weiter als ${l.goal} m!`, whoops: 'Fahre ohne Sturz durch die Whoops-Allee.', obstacle: 'Durchquere den Hindernispark ohne Sturz (12 s Fahrzeit).', slalom: `Slalom durch alle Pylonen in unter ${l.goal} s.`, wheelie: `Halte einen Wheelie für ${l.goal} s (Kupplung + Gas, Fahrer zurück).`, stoppie: `Halte einen Stoppie für ${l.goal} s (stark vorne bremsen).`, brake: `Bremse aus mindestens 80 km/h innerhalb ${l.goal} m zum Stillstand.`, landing: 'Lande einen Sprung ≥ 12 m sauber (Hinterrad zuerst).', area: 'Fahre 6 s durch den markierten Bereich.', start: 'Hole den Holeshot.' }[l.type] || l.name; }
    stop() { super.stop(); if (this.ring) G.scene.remove(this.ring); G.ui.E.obj.style.display = 'none'; }
    update(dt) {
      super.update(dt); const p = G.player; if (!p) return; const b = p.bike; const l = this.l; const st = st_(this); const d = Math.hypot(b.p.x - l.x, b.p.z - l.z); G.ui.E.obj.style.display = '';
      const win = () => { if (!st.ok) { st.ok = true; complete(l); setTimeout(() => { G.stopSession(); openMenu(); }, 3500); } };
      if (st.ok) return; if (b.crashed) { st.inside = 0; st.n = 0; }
      switch (l.type) {
        case 'jump': case 'landing': for (const e of this._ev || []) { if (e.t === 'land' && e.dist > st.bestDist) st.bestDist = e.dist; } G.ui.E.obj.textContent = `🎓 Weitester Sprung: ${st.bestDist.toFixed(1)} m / ${l.type === 'jump' ? l.goal : 12} m`; if (l.type === 'jump' && st.bestDist >= l.goal) win(); if (l.type === 'landing' && st.bestDist >= 12) win(); break;
        case 'whoops': case 'obstacle': case 'area': if (d < l.r && b.speed > 4 && !b.crashed) st.inside += dt; else if (d > l.r + 20) st.inside = 0; { const need = l.type === 'area' ? 6 : l.type === 'obstacle' ? 12 : 4; G.ui.E.obj.textContent = `🎓 Fortschritt ${Math.min(need, st.inside).toFixed(1)} / ${need} s`; if (st.inside >= need) win(); } break;
        case 'slalom': { const c = this.cones[st.n]; if (c) { if (st.n === 0 && d < 40 && b.speed > 3) st.t0 ??= performance.now(); if (Math.hypot(c.x - b.p.x, c.z - b.p.z) < 2.6) { st.n++; G.audio.tone(700 + st.n * 40, 0.1, 0.1, 'triangle'); } } const t = st.t0 ? (performance.now() - st.t0) / 1000 : 0; G.ui.E.obj.textContent = `🎓 Pylonen ${st.n}/${this.cones.length} · ${t.toFixed(1)} s (Ziel ${l.goal} s)`; if (st.n >= this.cones.length) { if (t <= l.goal) { const rec = G.save.lessons[l.id] || (G.save.lessons[l.id] = {}); rec.best = Math.min(rec.best ?? 1e9, +t.toFixed(1)); win(); } else { G.ui.toast(`Zu langsam (${t.toFixed(1)} s)`, 'bad'); st.n = 0; st.t0 = null; } } break; }
        case 'wheelie': G.ui.E.obj.textContent = `🎓 Wheelie ${b.wheelieT.toFixed(1)} / ${l.goal} s`; if (b.wheelieT >= l.goal) win(); break;
        case 'stoppie': G.ui.E.obj.textContent = `🎓 Stoppie ${b.stoppieT.toFixed(1)} / ${l.goal} s`; if (b.stoppieT >= l.goal) win(); break;
        case 'brake': if (b.speed > 22 && st.brakeStart == null && !b.crashed) { st.brakeStart = null; } if (st.v0 < 22 && b.speed >= 22) st.v0 = b.speed; if (st.v0 >= 22 && (b.c.brake > 0.3 || b.c.rbrake) && st.brakeStart == null) st.brakeStart = b.p.clone(); if (st.brakeStart && b.speed < 0.6) { const dist = st.brakeStart.distanceTo(b.p); if (dist <= l.goal) { const rec = G.save.lessons[l.id] || (G.save.lessons[l.id] = {}); rec.best = Math.min(rec.best ?? 1e9, +dist.toFixed(1)); win(); } else { G.ui.toast(`Bremsweg ${dist.toFixed(0)} m – zu lang`, 'bad'); st.brakeStart = null; st.v0 = 0; } } G.ui.E.obj.textContent = `🎓 Geschwindigkeit ${b.kmh.toFixed(0)} km/h – ${st.v0 >= 22 ? 'jetzt bremsen!' : 'beschleunige auf 80+'}`; break;
        case 'start': if (b.speed > 0.5 && !st.t0) st.t0 = performance.now(); if (!st.s0) st.s0 = b.p.clone(); if (st.t0 && b.p.distanceTo(st.s0) >= 40) { const t = (performance.now() - st.t0) / 1000; if (t <= l.goal) win(); else { G.ui.toast(`Holeshot-Zeit ${t.toFixed(2)} s – nochmal!`, 'bad'); G.resetPlayer(); st.t0 = null; st.s0 = null; } } G.ui.E.obj.textContent = '🎓 Start: Gas + Kupplung loslassen'; break;
      }
    }
    onEvents(ev, p) { super.onEvents(ev, p); this._ev = ev.slice(); }
    onCrash() { }
  }
  const st_ = (s) => s.st;
}
