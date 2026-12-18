// ===================== 50_audio.js — Motorsound, Effekte, Musik (WebAudio, alles synthetisch) =====================
const AU = (() => {
  let ctx = null, master, sfxBus, musBus, engBus, noiseBuf, comp, ok = false, windG, windF, rainG, rainF, crowdG, crowdF, musicTimer = null, musicOn = null, nextT = 0, step = 0, musicSeed = 1;
  const voices = [];
  function mkNoise() { const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; l = l * 0.2 + w * 0.8; d[i] = l; } return b; }
  function loopNoise(freq, q, type) { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const f = ctx.createBiquadFilter(); f.type = type || 'bandpass'; f.frequency.value = freq; f.Q.value = q || 0.7; const g = ctx.createGain(); g.gain.value = 0; s.connect(f); f.connect(g); s.start(); return { s, f, g }; }
  class Voice {
    constructor() {
      this.o1 = ctx.createOscillator(); this.o2 = ctx.createOscillator(); this.o3 = ctx.createOscillator(); this.o1.type = 'sawtooth'; this.o2.type = 'square'; this.o3.type = 'triangle';
      this.f = ctx.createBiquadFilter(); this.f.type = 'lowpass'; this.f.Q.value = 2; this.g = ctx.createGain(); this.g.gain.value = 0; this.pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      const g1 = ctx.createGain(), g2 = ctx.createGain(), g3 = ctx.createGain(); g1.gain.value = 0.5; g2.gain.value = 0.28; g3.gain.value = 0.4;
      this.o1.connect(g1); this.o2.connect(g2); this.o3.connect(g3); g1.connect(this.f); g2.connect(this.f); g3.connect(this.f);
      this.f.connect(this.g); if (this.pan) { this.g.connect(this.pan); this.pan.connect(engBus); } else this.g.connect(engBus);
      this.o1.start(); this.o2.start(); this.o3.start(); this.eng = '4T';
    }
    set(rpm, thr, vol, pan, eng, load) {
      const t = ctx.currentTime, e2 = eng === '2T', ev = eng === 'EV';
      let f0; if (ev) f0 = 140 + rpm * 760; else if (e2) f0 = 52 + rpm * 118; else f0 = 36 + rpm * 96;
      this.o1.frequency.setTargetAtTime(f0, t, 0.03); this.o2.frequency.setTargetAtTime(ev ? f0 * 2.01 : f0 * (e2 ? 0.5 : 0.5), t, 0.03); this.o3.frequency.setTargetAtTime(ev ? f0 * 1.5 : f0 * 2, t, 0.03);
      this.f.frequency.setTargetAtTime(ev ? 2400 + rpm * 2200 : 300 + rpm * 900 + thr * 1500 * (e2 ? 1.3 : 1), t, 0.04);
      this.g.gain.setTargetAtTime(vol * (ev ? 0.1 + 0.25 * thr + 0.12 * rpm : 0.16 + 0.34 * thr + 0.1 * rpm) * (0.8 + 0.4 * (load || 0)), t, 0.05);
      if (this.pan) this.pan.pan.setTargetAtTime(clamp(pan, -1, 1), t, 0.05);
    }
    mute() { this.g.gain.setTargetAtTime(0, ctx.currentTime, 0.05); }
  }
  function env(g, a, d, peak) { const t = ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  function noiseShot(freq, q, type, a, d, vol, pan, sweepTo) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, ctx.currentTime + a + d);
    const g = ctx.createGain(); env(g, a, d, vol); s.connect(f); f.connect(g); route(g, pan); s.start(); s.stop(ctx.currentTime + a + d + 0.1);
  }
  function route(g, pan) { if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); g.connect(p); p.connect(sfxBus); } else g.connect(sfxBus); }
  function tone(freq, dur, type, vol, glide, pan) {
    const o = ctx.createOscillator(); o.type = type || 'sine'; o.frequency.value = freq; if (glide) o.frequency.exponentialRampToValueAtTime(Math.max(20, glide), ctx.currentTime + dur);
    const g = ctx.createGain(); env(g, 0.005, dur, vol); o.connect(g); route(g, pan); o.start(); o.stop(ctx.currentTime + dur + 0.05);
  }
  const api = {
    get ready() { return ok; },
    init() {
      if (ok) { if (ctx.state === 'suspended') ctx.resume(); return; }
      try {
        const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ctx = new C();
        master = ctx.createGain(); comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; master.connect(comp); comp.connect(ctx.destination);
        sfxBus = ctx.createGain(); musBus = ctx.createGain(); engBus = ctx.createGain(); sfxBus.connect(master); musBus.connect(master); engBus.connect(master);
        noiseBuf = mkNoise();
        windF = loopNoise(500, 0.5, 'bandpass'); windF.g.connect(sfxBus); rainF = loopNoise(3800, 0.3, 'highpass'); rainF.g.connect(sfxBus); crowdF = loopNoise(900, 0.4, 'bandpass'); crowdF.g.connect(sfxBus);
        for (let i = 0; i < 5; i++) voices.push(new Voice());
        ok = true; api.applySettings();
      } catch (e) { ok = false; }
    },
    applySettings() { if (!ok) return; master.gain.value = Settings.master; sfxBus.gain.value = Settings.sfx; musBus.gain.value = Settings.music * 0.55; engBus.gain.value = Settings.engine; },
    suspend() { if (ok && ctx.state === 'running') ctx.suspend(); }, resume() { if (ok && ctx.state === 'suspended') ctx.resume(); },
    // Motoren: Liste {rpm,thr,vol,pan,eng,load}
    engines(list) {
      if (!ok) return; for (let i = 0; i < voices.length; i++) { const e = list[i]; if (e) voices[i].set(e.rpm, e.thr, e.vol, e.pan, e.eng, e.load); else voices[i].mute(); }
    },
    ambient(speed, rain, crowd, wind) {
      if (!ok) return; const t = ctx.currentTime;
      windF.g.gain.setTargetAtTime(clamp(speed / 45, 0, 1) * 0.16 + wind * 0.1, t, 0.2); windF.f.frequency.setTargetAtTime(280 + speed * 14 + wind * 400, t, 0.2);
      rainF.g.gain.setTargetAtTime(rain * 0.1, t, 0.4); crowdF.g.gain.setTargetAtTime(crowd * 0.06, t, 0.5);
    },
    sfx(name, vol, pan) {
      if (!ok) return; vol = vol == null ? 1 : vol;
      switch (name) {
        case 'click': tone(880, 0.05, 'triangle', 0.12 * vol); break;
        case 'back': tone(520, 0.07, 'triangle', 0.12 * vol); break;
        case 'ok': tone(660, 0.07, 'triangle', 0.14 * vol); setTimeout(() => tone(990, 0.1, 'triangle', 0.14 * vol), 70); break;
        case 'buy': tone(1200, 0.06, 'square', 0.07 * vol); setTimeout(() => tone(1600, 0.12, 'square', 0.07 * vol), 70); break;
        case 'err': tone(180, 0.18, 'sawtooth', 0.12 * vol, 120); break;
        case 'beep': tone(620, 0.22, 'square', 0.14 * vol); break;
        case 'go': tone(1240, 0.5, 'square', 0.16 * vol); break;
        case 'shift': noiseShot(2200, 2, 'bandpass', 0.003, 0.05, 0.1 * vol, pan); break;
        case 'land': noiseShot(240, 0.7, 'lowpass', 0.005, 0.22, 0.5 * vol, pan); tone(80, 0.18, 'sine', 0.4 * vol, 40, pan); break;
        case 'hit': noiseShot(500, 0.6, 'bandpass', 0.003, 0.15, 0.45 * vol, pan); break;
        case 'crash': noiseShot(1400, 0.5, 'bandpass', 0.003, 0.5, 0.55 * vol, pan, 200); tone(70, 0.4, 'sine', 0.5 * vol, 30, pan); break;
        case 'thunder': noiseShot(220, 0.6, 'lowpass', 0.25, 2.8, 0.9 * vol, pan, 70); break;
        case 'cheer': noiseShot(1100, 0.8, 'bandpass', 0.4, 1.4, 0.18 * vol, pan); break;
        case 'lap': tone(880, 0.12, 'triangle', 0.14 * vol); setTimeout(() => tone(1175, 0.18, 'triangle', 0.14 * vol), 110); break;
        case 'fanfare': [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.28, 'triangle', 0.16 * vol), i * 130)); break;
        case 'wash': noiseShot(3000, 0.5, 'highpass', 0.05, 0.4, 0.2 * vol, pan); break;
        case 'photo': noiseShot(4200, 2, 'bandpass', 0.002, 0.06, 0.25 * vol); tone(1900, 0.04, 'square', 0.06); break;
      }
    },
    // ---- Musik: einfache generative Stücke ----
    music(kind) {
      if (!ok) return; if (musicOn === kind) return; musicOn = kind; clearInterval(musicTimer); musicTimer = null; if (!kind) return;
      nextT = ctx.currentTime + 0.1; step = 0; musicSeed = (kind === 'menu' ? 11 : kind === 'race' ? 23 : 37) + 0;
      musicTimer = setInterval(() => { if (!ok || ctx.state !== 'running') return; while (nextT < ctx.currentTime + 0.4) { api._step(kind, nextT); nextT += (kind === 'menu' ? 0.46 : kind === 'race' ? 0.2 : 0.36); step++; } }, 120);
    },
    _step(kind, t) {
      const root = [45, 43, 41, 43][Math.floor(step / 16) % 4], sc = [0, 3, 5, 7, 10], m2f = m => 440 * Math.pow(2, (m - 69) / 12);
      const note = (f, dur, type, vol, when) => { const o = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter(); o.type = type; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.value = type === 'sawtooth' ? 1400 : 5000; g.gain.setValueAtTime(0.0001, when); g.gain.exponentialRampToValueAtTime(vol, when + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, when + dur); o.connect(fl); fl.connect(g); g.connect(musBus); o.start(when); o.stop(when + dur + 0.05); };
      const drum = (when, f0, dur, vol) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(f0, when); o.frequency.exponentialRampToValueAtTime(40, when + dur); g.gain.setValueAtTime(vol, when); g.gain.exponentialRampToValueAtTime(0.0001, when + dur); o.connect(g); g.connect(musBus); o.start(when); o.stop(when + dur + 0.02); };
      const hat = (when, vol) => { const s = ctx.createBufferSource(); s.buffer = noiseBuf; const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000; const g = ctx.createGain(); g.gain.setValueAtTime(vol, when); g.gain.exponentialRampToValueAtTime(0.0001, when + 0.05); s.connect(f); f.connect(g); g.connect(musBus); s.start(when, Math.random()); s.stop(when + 0.06); };
      const h = (step * 2654435761 + musicSeed * 977) >>> 0;
      if (kind === 'menu') {
        if (step % 8 === 0) { [0, 7, 12].forEach(n => note(m2f(root + 12 + n), 3.4, 'triangle', 0.1, t)); }
        if (step % 2 === 0) note(m2f(root + 24 + sc[(h >>> 3) % 5]), 0.8, 'sine', 0.1, t);
        if (step % 4 === 0) drum(t, 90, 0.2, 0.18);
      } else if (kind === 'race') {
        const s16 = step % 16;
        if (s16 % 4 === 0) drum(t, 150, 0.16, 0.5); if (s16 % 2 === 1) hat(t, 0.1); if (s16 === 4 || s16 === 12) hat(t, 0.2);
        if (s16 % 2 === 0) note(m2f(root + (s16 % 8 === 6 ? 7 : 0)), 0.18, 'sawtooth', 0.12, t);
        if ((h >>> 5) % 5 === 0) note(m2f(root + 24 + sc[(h >>> 8) % 5]), 0.18, 'square', 0.05, t);
      } else { // Garage/Ruhe
        if (step % 6 === 0) { [0, 3, 7].forEach(n => note(m2f(root + 12 + n), 2.2, 'triangle', 0.08, t)); }
        if (step % 3 === 0) note(m2f(root + 24 + sc[(h >>> 4) % 5]), 0.5, 'sine', 0.08, t);
      }
    },
    say(txt) { if (!Settings.voice || !window.speechSynthesis) return; try { const u = new SpeechSynthesisUtterance(txt); u.lang = 'de-DE'; u.rate = 1.1; u.volume = Settings.master * Settings.sfx; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { } },
    vibrate(ms) { if (Settings.vibration && navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) { } } }
  };
  return api;
})();
