// Prozedurales Audio (WebAudio): Waffen, Treffer, Schritte, UI, Musik – ohne externe Dateien
const AC = typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : null;

export class Audio {
  constructor() { this.ctx = null; this.vol = { master: 0.8, sfx: 1, music: 0.5, ui: 0.8 }; this.musicOn = false; this.noiseBuf = null; this.lastStep = 0; this.mTimer = 0; this.mStep = 0; this.mood = 'menu'; }
  init() {
    if (this.ctx || !AC) return; try { this.ctx = new AC({ latencyHint: 'interactive' }); } catch { return; }
    const c = this.ctx; this.master = c.createGain(); this.master.connect(c.destination); this.sfx = c.createGain(); this.sfx.connect(this.master); this.musicG = c.createGain(); this.musicG.connect(this.master); this.uiG = c.createGain(); this.uiG.connect(this.master);
    this.comp = c.createDynamicsCompressor(); this.comp.connect(this.sfx);
    const n = c.sampleRate * 1.5, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; this.noiseBuf = b;
    this.apply();
  }
  resume() { this.init(); if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }
  setVolumes(v) { Object.assign(this.vol, v); this.apply(); }
  apply() { if (!this.ctx) return; const t = this.ctx.currentTime; this.master.gain.setTargetAtTime(this.vol.master, t, 0.05); this.sfx.gain.setTargetAtTime(this.vol.sfx, t, 0.05); this.musicG.gain.setTargetAtTime(this.vol.music * 0.35, t, 0.05); this.uiG.gain.setTargetAtTime(this.vol.ui, t, 0.05); }
  get ok() { return !!this.ctx && this.ctx.state === 'running'; }
  // Hilfen
  out(pan, dest) { // optional räumlich
    const c = this.ctx; if (!pan || !c.createStereoPanner) return dest || this.comp; const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan.p || 0)); const g = c.createGain(); g.gain.value = pan.g ?? 1; p.connect(g); g.connect(dest || this.comp); return p;
  }
  tone(freq, dur, type = 'sine', vol = 0.3, o = {}) {
    if (!this.ok) return; const c = this.ctx, t = c.currentTime + (o.delay || 0); const osc = c.createOscillator(), g = c.createGain(); osc.type = type; osc.frequency.setValueAtTime(freq, t); if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol), t + (o.att || 0.005)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); osc.connect(g); g.connect(o.dest || this.out(o.pan, o.ui ? this.uiG : null)); osc.start(t); osc.stop(t + dur + 0.05);
  }
  noise(dur, vol = 0.3, o = {}) {
    if (!this.ok) return; const c = this.ctx, t = c.currentTime + (o.delay || 0); const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; const f = c.createBiquadFilter(); f.type = o.type || 'lowpass'; f.frequency.setValueAtTime(o.f || 2000, t); if (o.fto) f.frequency.exponentialRampToValueAtTime(Math.max(40, o.fto), t + dur); f.Q.value = o.q || 0.7;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f); f.connect(g); g.connect(o.dest || this.out(o.pan)); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  /** Raumklang: Quelle relativ zum Hörer, rel = {dist, pan} */
  spat(dist, side) { const g = Math.max(0, 1 - dist / 70); return { p: side, g: g * g }; }
  // Waffen
  shot(w, sp, own) {
    if (!this.ok) return; const e = w.energy, cls = w.cls, v = (own ? 1 : 0.9) * (sp ? sp.g : 1); if (v < 0.02) return; const pan = sp || null;
    if (w.slot === 'melee') { this.noise(0.18, 0.25 * v, { type: 'bandpass', f: 1800, fto: 500, q: 1.2, pan }); return; }
    if (e) { this.tone(900 + (w.tracer % 300), 0.18, 'sawtooth', 0.14 * v, { to: 180, pan }); this.tone(220, 0.22, 'square', 0.1 * v, { to: 60, pan }); this.noise(0.08, 0.12 * v, { type: 'highpass', f: 3000, pan }); return; }
    const big = cls === 'sniper' ? 1.7 : cls === 'sg' ? 1.4 : cls === 'lmg' ? 1.2 : cls === 'pistol' ? 0.75 : 1;
    this.noise(0.12 * big + 0.05, 0.55 * v, { f: 5000 / big, fto: 300, pan }); this.tone(130 / big, 0.14 * big, 'triangle', 0.5 * v, { to: 40, pan });
    if (cls === 'sniper') this.noise(0.5, 0.3 * v, { f: 900, fto: 120, pan, delay: 0.03 }); if (cls === 'sg') this.noise(0.25, 0.4 * v, { f: 1500, fto: 200, pan });
  }
  reload(w, sp) { if (!this.ok) return; const g = sp ? sp.g : 1; this.tone(520, 0.05, 'square', 0.12 * g, { pan: sp }); this.noise(0.06, 0.2 * g, { type: 'bandpass', f: 2500, pan: sp, delay: w.reload * 0.45 }); this.tone(380, 0.06, 'square', 0.14 * g, { delay: w.reload * 0.85, pan: sp }); }
  empty() { this.tone(180, 0.05, 'square', 0.12); }
  hit(head) { if (!this.ok) return; if (head) { this.tone(1500, 0.12, 'triangle', 0.3, { ui: true }); this.tone(2200, 0.14, 'sine', 0.2, { ui: true, delay: 0.02 }); } else this.tone(1000, 0.07, 'triangle', 0.28, { ui: true }); }
  kill() { if (!this.ok) return; this.tone(660, 0.1, 'square', 0.18, { ui: true }); this.tone(990, 0.16, 'square', 0.18, { ui: true, delay: 0.08 }); }
  hurt(dmg) { if (!this.ok) return; this.noise(0.15, 0.35, { f: 600, fto: 150 }); this.tone(90, 0.2, 'sine', 0.35, { to: 50 }); void dmg; }
  death() { if (!this.ok) return; this.tone(300, 0.7, 'sawtooth', 0.2, { to: 40 }); this.noise(0.5, 0.2, { f: 800, fto: 80 }); }
  step(sp, surf = 'hard', vol = 0.12) { if (!this.ok) return; const now = this.ctx.currentTime; if (now - this.lastStep < 0.05) return; this.lastStep = now; const g = sp ? sp.g : 1; this.noise(0.07, vol * g, { f: surf === 'soft' ? 600 : 1400, fto: 200, pan: sp }); }
  jump() { this.noise(0.1, 0.1, { f: 900, fto: 300 }); }
  land(v) { this.noise(0.12, Math.min(0.3, 0.1 + v * 0.01), { f: 500, fto: 100 }); this.tone(70, 0.12, 'sine', 0.2, { to: 40 }); }
  slide() { this.noise(0.5, 0.14, { type: 'bandpass', f: 800, fto: 300, q: 0.8 }); }
  swap() { this.tone(300, 0.04, 'square', 0.1); this.noise(0.05, 0.1, { f: 3000 }); }
  pickup() { this.tone(700, 0.08, 'sine', 0.2, { ui: true }); this.tone(1050, 0.1, 'sine', 0.2, { ui: true, delay: 0.07 }); }
  explode(sp) { if (!this.ok) return; this.noise(0.8, 0.6 * (sp ? sp.g : 1), { f: 1200, fto: 80, pan: sp }); this.tone(70, 0.6, 'sine', 0.6, { to: 30 }); }
  // UI
  click() { this.tone(900, 0.04, 'triangle', 0.13, { ui: true }); }
  hover() { this.tone(1300, 0.02, 'sine', 0.04, { ui: true }); }
  ok_() { this.tone(660, 0.08, 'triangle', 0.15, { ui: true }); this.tone(880, 0.1, 'triangle', 0.15, { ui: true, delay: 0.07 }); }
  err() { this.tone(200, 0.15, 'square', 0.12, { ui: true, to: 140 }); }
  buy() { this.tone(880, 0.06, 'triangle', 0.18, { ui: true }); this.tone(1320, 0.06, 'triangle', 0.18, { ui: true, delay: 0.06 }); this.tone(1760, 0.12, 'triangle', 0.18, { ui: true, delay: 0.12 }); }
  levelUp() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.2, { ui: true, delay: i * 0.1 })); }
  count(final) { this.tone(final ? 880 : 520, final ? 0.3 : 0.1, 'sine', 0.25, { ui: true }); }
  win() { [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.25, 'triangle', 0.22, { ui: true, delay: i * 0.12 })); }
  lose() { [392, 330, 262].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.2, { ui: true, delay: i * 0.18 })); }
  ping() { this.tone(1200, 0.08, 'sine', 0.2, { ui: true }); this.tone(1600, 0.1, 'sine', 0.2, { ui: true, delay: 0.09 }); }
  chat() { this.tone(800, 0.05, 'sine', 0.1, { ui: true }); }
  warn() { this.tone(440, 0.12, 'square', 0.12, { ui: true }); }
  // Musik: kleine generative Schleife (Menü ruhig, Kampf treibend)
  music(on, mood = 'menu') { this.musicOn = on; this.mood = mood; if (!on) return; }
  tick(dt) {
    if (!this.ok || !this.musicOn || this.vol.music <= 0) return; this.mTimer -= dt; if (this.mTimer > 0) return;
    const m = this.mood, bpm = m === 'battle' ? 118 : m === 'tense' ? 132 : 84, beat = 60 / bpm; this.mTimer = beat / 2; const s = this.mStep++;
    const root = [55, 55, 65.4, 49][(s >> 4) & 3], scale = [1, 1.2, 1.5, 1.8, 2, 2.4];
    const dest = this.musicG;
    if (s % 8 === 0) this.tone(root, beat * 1.6, 'sine', 0.5, { dest, att: 0.02 });
    if (m !== 'menu' && s % 2 === 0) this.tone(root * 2, beat * 0.4, 'sawtooth', 0.12, { dest });
    if (m === 'menu') { if (s % 4 === 0) this.tone(root * 4 * scale[(s >> 2) % 6], beat * 1.4, 'triangle', 0.18, { dest, att: 0.05 }); }
    else if (s % 3 === 0) this.tone(root * 4 * scale[(s * 5 + (s >> 3)) % 6], beat * 0.45, 'square', 0.07, { dest });
    if (m !== 'menu' && s % 4 === 2) this.noise(0.05, 0.14, { type: 'highpass', f: 6000, dest });
    if (m !== 'menu' && s % 8 === 4) this.noise(0.12, 0.3, { f: 1200, fto: 200, dest });
  }
}
export const audio = new Audio();
