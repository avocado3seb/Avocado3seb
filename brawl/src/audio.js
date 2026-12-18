// Prozedurale Audio-Engine (WebAudio): Effekte pro Angriffsart/Brawler-Stimme, Musik pro Welt mit dynamischer Intensität, Jingles
import { THEME } from './data/world.js';

const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], phryg: [0, 1, 3, 5, 7, 8, 10], pent: [0, 2, 4, 7, 9] };
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

class AudioEngine {
  constructor() {
    this.ctx = null; this.vol = { master: 0.8, music: 0.6, sfx: 0.9 }; this.muted = false; this.music = null; this.intensity = 0; this.lastSfx = {};
  }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.connect(this.ctx.destination);
    const comp = this.ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6; comp.connect(this.master); this.bus = comp;
    this.sfxG = this.ctx.createGain(); this.sfxG.connect(this.bus);
    this.musG = this.ctx.createGain(); this.musG.connect(this.bus);
    // Hall
    this.verb = this.ctx.createConvolver(); this.verb.buffer = this.impulse(1.4, 2.5); const vg = this.ctx.createGain(); vg.gain.value = 0.22; this.verb.connect(vg); vg.connect(this.bus);
    this.noiseBuf = this.makeNoise();
    this.apply();
  }
  impulse(sec, decay) { const n = this.ctx.sampleRate * sec, b = this.ctx.createBuffer(2, n, this.ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay); } return b; }
  makeNoise() { const n = this.ctx.sampleRate, b = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; return b; }
  setVolumes(v) { Object.assign(this.vol, v); this.apply(); }
  setMuted(m) { this.muted = m; this.apply(); }
  apply() { if (!this.ctx) return; this.master.gain.value = this.muted ? 0 : this.vol.master; this.sfxG.gain.value = this.vol.sfx; this.musG.gain.value = this.vol.music * 0.5; }

  // ---- Bausteine ----
  tone(f, dur, o = {}) {
    if (!this.ctx || this.muted) return; const c = this.ctx, t = c.currentTime + (o.delay || 0);
    const osc = c.createOscillator(), g = c.createGain(); osc.type = o.wave || 'sine'; osc.frequency.setValueAtTime(f, t);
    if (o.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f * o.slide), t + dur);
    const v = (o.vol ?? 0.3); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + (o.att ?? 0.005)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); let out = g;
    if (o.pan != null && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = o.pan; g.connect(p); out = p; }
    out.connect(o.dest || this.sfxG); if (o.verb) out.connect(this.verb);
    osc.start(t); osc.stop(t + dur + 0.05);
  }
  noise(dur, o = {}) {
    if (!this.ctx || this.muted) return; const c = this.ctx, t = c.currentTime + (o.delay || 0);
    const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; const f = c.createBiquadFilter(); f.type = o.type || 'lowpass'; f.frequency.setValueAtTime(o.f || 1200, t); if (o.slide) f.frequency.exponentialRampToValueAtTime(Math.max(40, o.f * o.slide), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(o.vol ?? 0.3, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(o.dest || this.sfxG); if (o.verb) g.connect(this.verb); s.start(t); s.stop(t + dur + 0.05);
  }
  // Lautstärke nach Entfernung zum Zuhörer
  gain(d) { return Math.max(0, 1 - d / 22); }
  throttle(k, ms) { const n = performance.now(); if (this.lastSfx[k] && n - this.lastSfx[k] < ms) return false; this.lastSfx[k] = n; return true; }

  // ---- Effekte ----
  sfx(name, o = {}) {
    if (!this.ctx || this.muted) return;
    const v = (o.vol ?? 1) * (o.dist != null ? this.gain(o.dist) : 1); if (v < 0.03) return;
    if (!this.throttle(name + (o.key || ''), o.thr ?? 30)) return;
    const p = o.pitch || 1, pan = o.pan;
    switch (name) {
      case 'shoot': { const k = o.kind || 'bullet';
        if (k === 'melee') { this.noise(0.18, { f: 2500, slide: 0.3, vol: 0.25 * v, type: 'bandpass' }); this.tone(220 * p, 0.12, { wave: 'sawtooth', slide: 0.5, vol: 0.12 * v, pan }); }
        else if (k === 'beam') { this.tone(900 * p, 0.25, { wave: 'sawtooth', slide: 0.4, vol: 0.14 * v, pan }); this.tone(1800 * p, 0.15, { wave: 'square', slide: 0.3, vol: 0.06 * v, pan }); }
        else if (k === 'lob') { this.tone(180 * p, 0.25, { wave: 'triangle', slide: 2.2, vol: 0.2 * v, pan }); this.noise(0.1, { f: 600, vol: 0.12 * v }); }
        else if (k === 'flame') { this.noise(0.2, { f: 1500, slide: 0.5, vol: 0.14 * v, type: 'bandpass' }); }
        else if (k === 'orb' || k === 'homing') { this.tone(500 * p, 0.25, { wave: 'sine', slide: 1.8, vol: 0.18 * v, pan, verb: 1 }); this.tone(750 * p, 0.2, { wave: 'triangle', slide: 1.4, vol: 0.1 * v, pan }); }
        else if (k === 'spread') { this.noise(0.14, { f: 1800, slide: 0.3, vol: 0.28 * v }); this.tone(140 * p, 0.12, { wave: 'square', slide: 0.5, vol: 0.14 * v, pan }); }
        else { this.tone(620 * p, 0.11, { wave: 'square', slide: 0.35, vol: 0.14 * v, pan }); this.noise(0.06, { f: 3000, vol: 0.1 * v }); }
        break; }
      case 'hit': this.tone(180 * p, 0.09, { wave: 'square', slide: 0.5, vol: 0.12 * v, pan }); this.noise(0.05, { f: 2200, vol: 0.12 * v }); break;
      case 'explode': this.noise(0.5, { f: 900, slide: 0.15, vol: 0.5 * v, verb: 1 }); this.tone(90 * p, 0.4, { wave: 'sine', slide: 0.4, vol: 0.4 * v }); break;
      case 'death': this.tone(300, 0.4, { wave: 'sawtooth', slide: 0.3, vol: 0.18 * v, pan }); this.noise(0.25, { f: 1000, slide: 0.3, vol: 0.2 * v }); break;
      case 'super': this.tone(220 * p, 0.5, { wave: 'sawtooth', slide: 3, vol: 0.2 * v, verb: 1 }); this.tone(440 * p, 0.5, { wave: 'square', slide: 2.5, vol: 0.1 * v, delay: 0.05 }); break;
      case 'hyper': [0, 4, 7, 12, 16].forEach((s, i) => this.tone(mtof(60 + s), 0.5, { wave: 'sawtooth', vol: 0.12 * v, delay: i * 0.06, verb: 1 })); break;
      case 'gadget': this.tone(660, 0.1, { wave: 'triangle', vol: 0.2 * v }); this.tone(990, 0.16, { wave: 'triangle', vol: 0.18 * v, delay: 0.07 }); break;
      case 'pickup': this.tone(900, 0.08, { wave: 'triangle', vol: 0.18 * v }); this.tone(1350, 0.12, { wave: 'triangle', vol: 0.16 * v, delay: 0.06 }); break;
      case 'heal': this.tone(700, 0.2, { wave: 'sine', slide: 1.5, vol: 0.1 * v }); break;
      case 'jump': this.tone(200, 0.3, { wave: 'sine', slide: 3, vol: 0.2 * v }); break;
      case 'land': this.noise(0.25, { f: 500, slide: 0.3, vol: 0.4 * v }); this.tone(70, 0.25, { vol: 0.35 * v }); break;
      case 'pad': this.tone(300, 0.25, { wave: 'square', slide: 3, vol: 0.14 * v }); break;
      case 'tile': this.noise(0.25, { f: 700, slide: 0.4, vol: 0.3 * v }); break;
      case 'goal': [0, 4, 7, 12].forEach((s, i) => this.tone(mtof(64 + s), 0.5, { wave: 'triangle', vol: 0.22, delay: i * 0.1, verb: 1 })); this.noise(1.2, { f: 2500, vol: 0.12, type: 'bandpass' }); break;
      case 'ballhit': this.tone(160, 0.12, { wave: 'sine', slide: 0.5, vol: 0.3 * v }); this.noise(0.05, { f: 800, vol: 0.2 * v }); break;
      case 'beep': this.tone(880, 0.1, { wave: 'square', vol: 0.12 }); break;
      case 'go': this.tone(1320, 0.4, { wave: 'square', vol: 0.18 }); break;
      case 'ui': this.tone(640, 0.05, { wave: 'triangle', vol: 0.12 }); break;
      case 'ui2': this.tone(520, 0.06, { wave: 'triangle', vol: 0.14 }); this.tone(780, 0.08, { wave: 'triangle', vol: 0.14, delay: 0.05 }); break;
      case 'back': this.tone(420, 0.07, { wave: 'triangle', vol: 0.12 }); break;
      case 'coin': this.tone(1200, 0.06, { wave: 'square', vol: 0.1 }); this.tone(1600, 0.14, { wave: 'square', vol: 0.1, delay: 0.05 }); break;
      case 'reward': [0, 4, 7, 11, 14].forEach((s, i) => this.tone(mtof(69 + s), 0.35, { wave: 'triangle', vol: 0.18, delay: i * 0.08, verb: 1 })); break;
      case 'open': this.noise(0.4, { f: 400, slide: 6, vol: 0.2 }); this.tone(200, 0.4, { slide: 3, vol: 0.2 }); break;
      case 'error': this.tone(200, 0.15, { wave: 'sawtooth', vol: 0.15 }); this.tone(150, 0.2, { wave: 'sawtooth', vol: 0.15, delay: 0.1 }); break;
      case 'emote': this.tone(700 * p, 0.12, { wave: 'sine', slide: 1.3, vol: 0.15 * v }); break;
      case 'warn': this.tone(520, 0.12, { wave: 'square', vol: 0.12 }); this.tone(420, 0.12, { wave: 'square', vol: 0.12, delay: 0.14 }); break;
      default: break;
    }
  }
  // Stimme: kurzes „Ruf“-Geräusch je Brawler (Pitch/Welle aus den Daten)
  voice(voice, kind = 'cry') {
    if (!this.ctx || this.muted || !this.throttle('voice', 250)) return; const p = voice?.pitch || 1, w = voice?.wave || 'sine'; const f = 260 * p;
    if (kind === 'win') [0, 4, 7].forEach((s, i) => this.tone(f * Math.pow(2, s / 12), 0.18, { wave: w, vol: 0.2, delay: i * 0.1, verb: 1 }));
    else if (kind === 'lose') [0, -3, -7].forEach((s, i) => this.tone(f * Math.pow(2, s / 12), 0.22, { wave: w, vol: 0.18, delay: i * 0.12 }));
    else { this.tone(f, 0.12, { wave: w, vol: 0.22, slide: 1.4 }); this.tone(f * 1.5, 0.16, { wave: w, vol: 0.18, slide: 0.9, delay: 0.1 }); }
  }
  jingle(kind) {
    if (!this.ctx) return;
    const seq = kind === 'win' ? [0, 4, 7, 12, 7, 12, 16] : kind === 'draw' ? [0, 5, 0] : [7, 5, 3, 0];
    seq.forEach((s, i) => this.tone(mtof(60 + s), kind === 'win' ? 0.28 : 0.35, { wave: 'triangle', vol: 0.22, delay: i * 0.14, verb: 1 }));
    if (kind === 'win') seq.forEach((s, i) => this.tone(mtof(48 + s), 0.28, { wave: 'sine', vol: 0.18, delay: i * 0.14 }));
  }

  // ---- Musik ----
  playMusic(themeId, mood) {
    if (!this.ctx) return; this.stopMusic();
    const th = THEME[themeId]?.music || { root: 50, scale: 'minor', bpm: 110, wave: 'sawtooth' };
    this.music = { th, step: 0, next: this.ctx.currentTime + 0.1, timer: null, mood: mood || 'battle' };
    const tick = () => { if (!this.music) return; const m = this.music; while (m.next < this.ctx.currentTime + 0.25) { this.musicStep(m); m.step++; m.next += 60 / m.th.bpm / 4; } m.timer = setTimeout(tick, 80); };
    tick();
  }
  stopMusic() { if (this.music) { clearTimeout(this.music.timer); this.music = null; } }
  setIntensity(v) { this.intensity = v; }
  musicStep(m) {
    if (this.muted) return;
    const th = m.th, sc = SCALES[th.scale] || SCALES.minor, root = th.root, s = m.step, t = m.next, c = this.ctx;
    const bar = Math.floor(s / 16), pos = s % 16;
    const prog = [0, 0, 3, 4, 0, 5, 3, 4]; const deg = prog[bar % prog.length]; const chordRoot = root + sc[deg % sc.length] - 12;
    const dur = 60 / th.bpm / 4; const I = this.intensity; const menu = m.mood === 'menu';
    const note = (f, d, w, vol, dest = this.musG, a = 0.01) => { const o = c.createOscillator(), g = c.createGain(); o.type = w; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(dest); o.start(t); o.stop(t + d + 0.05); };
    // Bass
    if (pos % 4 === 0 || (pos % 8 === 6 && !menu)) note(mtof(chordRoot), dur * 3, 'triangle', 0.5);
    // Schlagzeug
    if (!menu || I > 0) {
      if (pos % 8 === 0) { const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15); g.gain.setValueAtTime(0.7, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2); o.connect(g); g.connect(this.musG); o.start(t); o.stop(t + 0.25); }
      if (pos % 8 === 4) { const n = c.createBufferSource(); n.buffer = this.noiseBuf; const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1800; const g = c.createGain(); g.gain.setValueAtTime(0.28, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12); n.connect(f); f.connect(g); g.connect(this.musG); n.start(t); n.stop(t + 0.15); }
      if (pos % 2 === 0) { const n = c.createBufferSource(); n.buffer = this.noiseBuf; const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000; const g = c.createGain(); g.gain.setValueAtTime(0.06 + (pos % 4 === 2 ? 0.05 : 0), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.04); n.connect(f); f.connect(g); g.connect(this.musG); n.start(t); n.stop(t + 0.06); }
    }
    // Akkordflächen
    if (pos === 0) { for (const d of [0, 2, 4]) note(mtof(root + sc[(deg + d) % sc.length]), dur * 15, th.wave === 'sawtooth' ? 'triangle' : 'sine', 0.12, this.musG, 0.4); }
    // Melodie (Motiv wiederholt, wird bei hoher Intensität dichter)
    const motif = [0, 2, 4, 2, 5, 4, 2, 1];
    const dens = menu ? 8 : I > 0.5 ? 2 : 4;
    if (pos % dens === 0) { const idx = (motif[(s / dens) % motif.length | 0] + deg) % sc.length; const oct = (Math.floor((s / dens) / motif.length) % 2) * 0; note(mtof(root + 12 + sc[idx] + oct), dur * dens * 0.9, th.wave, menu ? 0.09 : 0.14, this.musG); if (!menu) this.verb && 0; }
    if (I > 0.7 && pos % 2 === 1) note(mtof(root + 24 + sc[(deg + pos) % sc.length]), dur * 0.8, 'square', 0.045);
  }
}
export const Audio_ = new AudioEngine();
