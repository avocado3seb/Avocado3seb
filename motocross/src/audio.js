// Prozedurales Audio: Motor (AudioWorklet, Ein-Zylinder 4T/2T/Elektro), Wind, Reifen/Boden, Aufprall, Publikum, UI, Musik
import { clamp, lerp } from './util.js';

const WORKLET = `
class Engine extends AudioWorkletProcessor {
  constructor(){ super(); this.ph=0; this.ph2=0; this.p={rpm:2000,load:0,kind:0,gain:0,lim:0}; this.t={rpm:2000,load:0,kind:0,gain:0,lim:0}; this.e=0; this.lo=[0,0,0]; this.bd=[0,0,0]; this.lp=0;
    this.port.onmessage=(e)=>{ Object.assign(this.t,e.data); }; }
  process(inp,out){ const o=out[0]; const L=o[0]; const sr=sampleRate; const n=L.length; const p=this.p, t=this.t;
    for(let i=0;i<n;i++){
      p.rpm += (t.rpm-p.rpm)*0.004; p.load += (t.load-p.load)*0.005; p.gain += (t.gain-p.gain)*0.002; p.lim = t.lim; p.kind=t.kind;
      let s=0; const rpm=Math.max(p.rpm,500); const kind=p.kind;
      if(kind>1.5){
        const f=rpm/60*2.4; this.ph+=f/sr; this.ph2+=f*2.02/sr; if(this.ph>1)this.ph-=1; if(this.ph2>1)this.ph2-=1;
        s=(Math.sin(this.ph*6.2832)*0.25+Math.sin(this.ph2*6.2832)*0.12+Math.sin(this.ph*18.85)*0.06)*(0.3+p.load*0.7)+(Math.random()*2-1)*0.02*(0.3+p.load);
      } else {
        const fire = kind>0.5 ? rpm/60 : rpm/120; this.ph+=fire/sr;
        if(this.ph>=1){ this.ph-=1; this.e=(0.6+0.4*p.load)*(0.75+0.25*Math.random()); if(p.lim>0.5 && Math.random()<0.5) this.e*=0.1; }
        this.e*= kind>0.5 ? 0.9965 : 0.9975;
        const x=(Math.random()*2-1)*this.e*0.5 + this.e*(this.ph<0.03?1:0)*0.9;
        const fc=[(kind>0.5?260:170)+rpm*0.012, (kind>0.5?820:560)+rpm*0.05, 1700+rpm*0.12]; const qq=[0.05,0.1,0.22]; const gk=[1.0,0.7,0.35]; let s2=0;
        for(let k=0;k<3;k++){ const f=2*Math.sin(Math.PI*Math.min(fc[k],sr*0.2)/sr); this.lo[k]+=f*this.bd[k]; const hi=x-this.lo[k]-qq[k]*this.bd[k]; this.bd[k]+=f*hi; s2+=this.bd[k]*gk[k]; }
        s=Math.tanh((s2*0.9+x*0.2)*(1.0+p.load*1.4))*0.8;
        this.lp+=(s-this.lp)*(0.3+p.load*0.4+Math.min(0.25,rpm/48000)); s=this.lp;
      }
      L[i]=s*p.gain;
    }
    return true; }
}
registerProcessor('engine', Engine);
`;

export class Audio {
  constructor() { this.ctx = null; this.ok = false; this.vol = { master: 0.8, engine: 1, sfx: 1, music: 0.4 }; this.engines = []; this.musicOn = false; this.excite = 0; this.lastLand = 0; }
  async init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const C = window.AudioContext || window.webkitAudioContext; const ctx = this.ctx = new C({ latencyHint: 'interactive' });
      this.master = ctx.createGain(); this.master.gain.value = this.vol.master; const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; this.master.connect(comp); comp.connect(ctx.destination);
      this.sfxBus = ctx.createGain(); this.sfxBus.connect(this.master); this.engBus = ctx.createGain(); this.engBus.connect(this.master); this.musBus = ctx.createGain(); this.musBus.gain.value = this.vol.music; this.musBus.connect(this.master);
      try { const blob = new Blob([WORKLET], { type: 'application/javascript' }); await ctx.audioWorklet.addModule(URL.createObjectURL(blob)); this.worklet = true; } catch (e) { this.worklet = false; console.warn('Worklet fehlt', e); }
      // Rauschquelle
      const len = ctx.sampleRate * 2; const buf = ctx.createBuffer(1, len, ctx.sampleRate); const d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; this.noiseBuf = buf;
      const mkNoise = (type, f, q) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = ctx.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); s.start(); return { s, fl, g }; };
      this.wind = mkNoise('bandpass', 600, 0.5); this.wind.g.connect(this.sfxBus); this.tire = mkNoise('lowpass', 900, 0.7); this.tire.g.connect(this.sfxBus); this.crowd = mkNoise('bandpass', 700, 0.4); this.crowd.g.connect(this.sfxBus); this.rain = mkNoise('highpass', 2500, 0.3); this.rain.g.connect(this.sfxBus);
      this.crowdLfo = ctx.createOscillator(); const lg = ctx.createGain(); lg.gain.value = 250; this.crowdLfo.frequency.value = 0.35; this.crowdLfo.connect(lg); lg.connect(this.crowd.fl.frequency); this.crowdLfo.start();
      this.ok = true; this.makeEngine('player');
    } catch (e) { console.warn('Audio nicht verfügbar', e); }
  }
  setVolumes(v) { Object.assign(this.vol, v); if (!this.ok) return; this.master.gain.value = this.vol.master; this.engBus.gain.value = this.vol.engine; this.sfxBus.gain.value = this.vol.sfx; this.musBus.gain.value = this.vol.music; }
  makeEngine(id, spatial = false) {
    if (!this.ok || !this.worklet) return null; const ctx = this.ctx; const node = new AudioWorkletNode(ctx, 'engine', { numberOfInputs: 0, outputChannelCount: [1] }); let out = node;
    let pan = null; if (spatial) { pan = ctx.createPanner(); pan.panningModel = 'equalpower'; pan.distanceModel = 'inverse'; pan.refDistance = 6; pan.rolloffFactor = 1.4; pan.maxDistance = 400; node.connect(pan); pan.connect(this.engBus); } else node.connect(this.engBus);
    const e = { id, node, pan, kind: 0 }; this.engines.push(e); return e;
  }
  removeEngine(e) { try { e.node.disconnect(); e.pan?.disconnect(); } catch { } this.engines = this.engines.filter((x) => x !== e); }
  engine(e, bike, dist = 0, gain = 1) { if (!e) return; const kind = bike.spec.kind === 'ev' ? 2 : bike.spec.kind === '2t' ? 1 : 0; const lim = bike.rpm > bike.spec.redline * 0.985 ? 1 : 0; const load = clamp(bike.thrS, 0, 1); const g = bike.alive ? (bike.crashed ? 0.25 : 0.55) * gain : 0; e.node.port.postMessage({ rpm: bike.rpm, load, kind, gain: g, lim }); }
  setListener(pos, fwd) { if (!this.ok) return; const l = this.ctx.listener; if (l.positionX) { l.positionX.value = pos.x; l.positionY.value = pos.y; l.positionZ.value = pos.z; l.forwardX.value = fwd.x; l.forwardY.value = 0; l.forwardZ.value = fwd.z; l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0; } else { l.setPosition(pos.x, pos.y, pos.z); l.setOrientation(fwd.x, 0, fwd.z, 0, 1, 0); } }
  setEnginePos(e, p) { if (e?.pan) { if (e.pan.positionX) { e.pan.positionX.value = p.x; e.pan.positionY.value = p.y; e.pan.positionZ.value = p.z; } else e.pan.setPosition(p.x, p.y, p.z); } }
  // Umgebung
  ambience(bike, dt, ctx = {}) {
    if (!this.ok) return; const t = this.ctx.currentTime; const sp = bike.speed;
    this.wind.g.gain.setTargetAtTime(clamp(sp / 40, 0, 1) ** 1.6 * 0.5 * (ctx.helmet ? 0.5 : 1), t, 0.1); this.wind.fl.frequency.setTargetAtTime(300 + sp * 40, t, 0.1);
    const slip = Math.max(Math.abs(bike.rear.slipK), Math.abs(bike.rear.slipA) * 1.3, Math.abs(bike.front.slipA)); const gr = bike.grounded > 0 ? 1 : 0;
    this.tire.g.gain.setTargetAtTime(clamp(sp / 25, 0, 1) * (0.06 + clamp(slip, 0, 1) * 0.35) * gr * (bike.rear.dust > 0.7 ? 1.2 : 1), t, 0.06); this.tire.fl.frequency.setTargetAtTime(300 + sp * 22 + slip * 500, t, 0.1);
    this.crowd.g.gain.setTargetAtTime(clamp(this.excite, 0, 1) * 0.28 * (ctx.crowd ?? 0), t, 0.25); this.excite = Math.max(0, this.excite - dt * 0.15);
    this.rain.g.gain.setTargetAtTime((ctx.rain || 0) * 0.12, t, 0.5);
  }
  burst(freq, dur, gain, type = 'lowpass', q = 1, sweep = 0.5) { if (!this.ok) return; const ctx = this.ctx; const s = ctx.createBufferSource(); s.buffer = this.noiseBuf; const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; f.frequency.exponentialRampToValueAtTime(Math.max(40, freq * sweep), ctx.currentTime + dur); const g = ctx.createGain(); g.gain.setValueAtTime(gain, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur); s.connect(f); f.connect(g); g.connect(this.sfxBus); s.start(0, Math.random()); s.stop(ctx.currentTime + dur + 0.05); }
  tone(f, dur, gain = 0.2, type = 'sine', f2) { if (!this.ok) return; const ctx = this.ctx; const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; if (f2) o.frequency.exponentialRampToValueAtTime(f2, ctx.currentTime + dur); const g = ctx.createGain(); g.gain.value = gain; g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur); o.connect(g); g.connect(this.sfxBus); o.start(); o.stop(ctx.currentTime + dur + 0.02); }
  land(v) { if (!this.ok) return; const k = clamp(v / 12, 0.1, 1.2); this.burst(180 + 100 * k, 0.28, 0.9 * k, 'lowpass', 0.7, 0.3); this.tone(70, 0.22, 0.5 * k, 'sine', 40); }
  crash(v = 1) { this.burst(1200, 0.5, 0.9, 'bandpass', 0.8, 0.2); this.burst(240, 0.7, 1, 'lowpass', 0.8, 0.3); this.tone(60, 0.5, 0.6, 'sawtooth', 30); this.excite = Math.min(1, this.excite + 0.6); }
  bottom() { this.burst(400, 0.12, 0.5, 'lowpass'); }
  beep(high = false) { this.tone(high ? 1320 : 660, high ? 0.5 : 0.18, 0.25, 'square'); }
  ui(kind = 'click') { if (kind === 'click') this.tone(880, 0.06, 0.08, 'triangle'); else if (kind === 'ok') { this.tone(660, 0.08, 0.1, 'triangle'); setTimeout(() => this.tone(990, 0.12, 0.1, 'triangle'), 70); } else if (kind === 'buy') { this.tone(520, 0.08, 0.1, 'square'); setTimeout(() => this.tone(780, 0.14, 0.1, 'square'), 80); } else if (kind === 'err') this.tone(180, 0.2, 0.15, 'sawtooth'); }
  cheer(a = 0.4) { this.excite = Math.min(1, this.excite + a); }
  thunder(k = 1) { this.burst(260, 2.4, 0.9 * k, 'lowpass', 0.6, 0.25); setTimeout(() => this.burst(120, 3.4, 0.9 * k, 'lowpass', 0.5, 0.3), 220); setTimeout(() => this.burst(70, 2.6, 0.7 * k, 'lowpass', 0.5, 0.4), 900); }
  splash() { this.burst(2400, 0.4, 0.5, 'highpass', 0.5, 0.4); }
  // sehr einfache Hintergrundmusik (Akkordfolge + Bass + Hi-Hat)
  music(on) {
    if (!this.ok) return; if (on === this.musicOn) return; this.musicOn = on; if (!on) { clearInterval(this.musT); return; }
    const ctx = this.ctx; const prog = [[55, 65.4, 82.4], [43.65, 55, 65.4], [49, 61.7, 73.4], [41.2, 49, 61.7]]; let step = 0;
    const note = (f, t, d, type, g) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; const gg = ctx.createGain(); gg.gain.setValueAtTime(g, t); gg.gain.exponentialRampToValueAtTime(0.0001, t + d); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400; o.connect(lp); lp.connect(gg); gg.connect(this.musBus); o.start(t); o.stop(t + d + 0.02); };
    const hat = (t, g) => { const s = ctx.createBufferSource(); s.buffer = this.noiseBuf; const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000; const gg = ctx.createGain(); gg.gain.setValueAtTime(g, t); gg.gain.exponentialRampToValueAtTime(0.0001, t + 0.05); s.connect(f); f.connect(gg); gg.connect(this.musBus); s.start(t, Math.random()); s.stop(t + 0.06); };
    this.musT = setInterval(() => { if (ctx.state !== 'running') return; const t = ctx.currentTime + 0.05; const bar = Math.floor(step / 8) % 4; const ch = prog[bar]; const s = step % 8; if (s % 2 === 0) note(ch[0] * 2, t, 0.25, 'sawtooth', 0.12); if (s === 0 || s === 5) { for (const f of ch) note(f * 4, t, 0.5, 'triangle', 0.05); } hat(t, s % 2 ? 0.05 : 0.025); if (s === 0 || s === 4) { const o = ctx.createOscillator(); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.12); const g = ctx.createGain(); g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.15); o.connect(g); g.connect(this.musBus); o.start(t); o.stop(t + 0.16); } step++; }, 235);
  }
}
