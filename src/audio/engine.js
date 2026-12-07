// WebAudio engine: buses, reverb, spatialisation, voice limiting and synthesis primitives.
import { SFX } from './sfx.js';

export class AudioEngine {
  constructor() {
    this.ctx = null; this.ready = false;
    this.lastPlayed = new Map();
    this.active = 0;
    this.vol = { master: 0.8, music: 0.65, sfx: 0.9 };
  }
  init() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain();
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -12; this.comp.knee.value = 8; this.comp.ratio.value = 5;
    this.comp.attack.value = 0.002; this.comp.release.value = 0.2;
    // remove inaudible sub-bass/DC before the compressor (fast kick tails were piling up below 30 Hz
    // and making the compressor squash the music in the boss fight)
    const hp1 = ctx.createBiquadFilter(); hp1.type = 'highpass'; hp1.frequency.value = 30; hp1.Q.value = 0.7;
    const hp2 = ctx.createBiquadFilter(); hp2.type = 'highpass'; hp2.frequency.value = 30; hp2.Q.value = 0.7;
    this.master.connect(hp1).connect(hp2).connect(this.comp).connect(ctx.destination);
    this.musicBus = ctx.createGain(); this.musicBus.connect(this.master);
    this.sfxBus = ctx.createGain(); this.sfxBus.connect(this.master);
    this.ambBus = ctx.createGain(); this.ambBus.connect(this.sfxBus);
    this.duck = ctx.createGain(); this.duck.connect(this.sfxBus); // world sounds that can be muffled
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this._impulse(this.lite ? 1.4 : 3.2, 2.6);
    this.reverbIn = ctx.createGain(); this.reverbIn.gain.value = 1;
    this.reverbIn.connect(this.reverb);
    this.reverbOut = ctx.createGain(); this.reverbOut.gain.value = 0.55;
    this.reverb.connect(this.reverbOut).connect(this.sfxBus);
    this.musicReverbIn = ctx.createGain();
    const mr = ctx.createConvolver(); mr.buffer = this._impulse(this.lite ? 1.1 : 2.4, 3);
    const mrOut = ctx.createGain(); mrOut.gain.value = 0.5;
    this.musicReverbIn.connect(mr).connect(mrOut).connect(this.musicBus);
    // noise buffers
    const len = ctx.sampleRate * 2;
    this.white = ctx.createBuffer(1, len, ctx.sampleRate);
    const w = this.white.getChannelData(0); for (let i = 0; i < len; i++) w[i] = Math.random() * 2 - 1;
    this.brown = ctx.createBuffer(1, len, ctx.sampleRate);
    const b = this.brown.getChannelData(0); let last = 0;
    for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; b[i] = last * 3.5; }
    this.curves = new Map();
    this.ready = true;
    this.applyVolumes();
  }
  _impulse(seconds, decay) {
    const ctx = this.ctx, rate = ctx.sampleRate, len = Math.floor(rate * seconds);
    const buf = ctx.createBuffer(2, len, rate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay) * (i < rate * 0.01 ? i / (rate * 0.01) : 1);
    }
    return buf;
  }
  setVolumes(master, music, sfx) { this.vol = { master, music, sfx }; this.applyVolumes(); }
  applyVolumes() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.vol.master, t, 0.05);
    this.musicBus.gain.setTargetAtTime(this.vol.music * 0.8, t, 0.05);
    this.sfxBus.gain.setTargetAtTime(this.vol.sfx, t, 0.05);
  }
  setMuffle(amount) { // used for pause / death
    if (!this.ready) return;
    this.duck.gain.setTargetAtTime(1 - amount * 0.85, this.ctx.currentTime, 0.1);
  }
  get now() { return this.ctx ? this.ctx.currentTime : 0; }
  curve(k) {
    if (this.curves.has(k)) return this.curves.get(k);
    const n = 2048, c = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = (i * 2) / n - 1; c[i] = ((1 + k) * x) / (1 + k * Math.abs(x)); }
    this.curves.set(k, c); return c;
  }
  updateListener(cam) {
    if (!this.ready) return;
    const L = this.ctx.listener, p = cam.position;
    const f = cam.getWorldDirection(this._fwd || (this._fwd = cam.position.clone()));
    const t = this.ctx.currentTime;
    if (L.positionX) {
      L.positionX.setValueAtTime(p.x, t); L.positionY.setValueAtTime(p.y, t); L.positionZ.setValueAtTime(p.z, t);
      L.forwardX.setValueAtTime(f.x, t); L.forwardY.setValueAtTime(f.y, t); L.forwardZ.setValueAtTime(f.z, t);
      L.upX.setValueAtTime(0, t); L.upY.setValueAtTime(1, t); L.upZ.setValueAtTime(0, t);
    } else { L.setPosition(p.x, p.y, p.z); L.setOrientation(f.x, f.y, f.z, 0, 1, 0); }
  }
  // Play a named sound. opts.pos => spatialised. opts.throttle => min seconds between same-name plays.
  play(name, opts = {}) {
    if (!this.ready || this.ctx.state !== 'running') return null;
    const fn = SFX[name]; if (!fn) return null;
    const t = this.ctx.currentTime;
    const th = opts.throttle ?? 0.025;
    const last = this.lastPlayed.get(name) || -1;
    if (t - last < th) return null;
    if (this.active > 48 && !opts.important) return null;
    this.lastPlayed.set(name, t);
    let out = opts.ui ? this.sfxBus : this.duck;
    let panner = null;
    if (opts.pos) {
      panner = this.ctx.createPanner();
      panner.panningModel = 'equalpower'; panner.distanceModel = 'inverse';
      panner.refDistance = opts.ref ?? 5; panner.rolloffFactor = opts.rolloff ?? 1.1; panner.maxDistance = 400;
      if (panner.positionX) { panner.positionX.value = opts.pos.x; panner.positionY.value = opts.pos.y; panner.positionZ.value = opts.pos.z; }
      else panner.setPosition(opts.pos.x, opts.pos.y, opts.pos.z);
      panner.connect(out); out = panner;
    }
    const g = this.ctx.createGain(); g.gain.value = opts.volume ?? 1; g.connect(out);
    if (opts.reverb !== 0) {
      const send = this.ctx.createGain(); send.gain.value = (opts.reverb ?? 0.25); g.connect(send); send.connect(this.reverbIn);
    }
    this.active++;
    const dur = fn(this, g, t + (opts.delay || 0), opts) || 1;
    setTimeout(() => { this.active--; try { g.disconnect(); if (panner) panner.disconnect(); } catch { /* ignore */ } }, (dur + 0.5 + (opts.delay || 0)) * 1000);
    return { gain: g, panner };
  }

  // ---- synthesis primitives (used by sfx + music) ----
  tone(out, t, o) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator(); osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f0, t);
    if (o.f1) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.f1), t + (o.glide ?? o.dur));
    if (o.detune) osc.detune.value = o.detune;
    const g = ctx.createGain();
    const a = o.attack ?? 0.004, peak = o.gain ?? 0.5;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    if (o.hold) g.gain.setValueAtTime(peak, t + a + o.hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    let node = osc;
    if (o.filter) { const f = ctx.createBiquadFilter(); f.type = o.filter; f.frequency.value = o.ff || 1000; f.Q.value = o.q || 1; node.connect(f); node = f; }
    node.connect(g); g.connect(out);
    osc.start(t); osc.stop(t + o.dur + 0.05);
    return osc;
  }
  noise(out, t, o) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource(); src.buffer = o.brown ? this.brown : this.white; src.loop = true;
    if (o.rate) src.playbackRate.value = o.rate;
    const f = ctx.createBiquadFilter(); f.type = o.filter || 'lowpass'; f.Q.value = o.q ?? 0.8;
    f.frequency.setValueAtTime(o.f0 || 2000, t);
    if (o.f1) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t + (o.glide ?? o.dur));
    const g = ctx.createGain();
    const a = o.attack ?? 0.002, peak = o.gain ?? 0.5;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    if (o.hold) g.gain.setValueAtTime(peak, t + a + o.hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    src.connect(f); f.connect(g);
    if (o.dist) { const ws = ctx.createWaveShaper(); ws.curve = this.curve(o.dist); g.connect(ws); ws.connect(out); } else g.connect(out);
    src.start(t, Math.random() * 1.5); src.stop(t + o.dur + 0.05);
    return src;
  }
  distort(out, k) { const ws = this.ctx.createWaveShaper(); ws.curve = this.curve(k); ws.oversample = '2x'; ws.connect(out); return ws; }
  // FM metallic hit
  fm(out, t, o) {
    const ctx = this.ctx;
    const car = ctx.createOscillator(), mod = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain();
    car.frequency.value = o.f; mod.frequency.value = o.f * (o.ratio || 1.41);
    mg.gain.setValueAtTime(o.index * o.f, t); mg.gain.exponentialRampToValueAtTime(Math.max(1, o.f * 0.1), t + o.dur);
    mod.connect(mg).connect(car.frequency);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.gain ?? 0.3, t + (o.attack ?? 0.002));
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    car.connect(g).connect(out);
    car.start(t); mod.start(t); car.stop(t + o.dur + 0.05); mod.stop(t + o.dur + 0.05);
  }
  // looping sound handle (for charge hums, burning etc.)
  loop(kind, opts = {}) {
    if (!this.ready) return { stop() {}, set() {} };
    const ctx = this.ctx, t = ctx.currentTime;
    const g = ctx.createGain(); g.gain.value = 0.0001; g.connect(opts.ui ? this.sfxBus : this.duck);
    g.gain.setTargetAtTime(opts.volume ?? 0.3, t, opts.fadeIn ?? 0.05);
    const nodes = [];
    let param = null;
    if (kind === 'charge') {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 80;
      const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = 80.7;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 600; f.Q.value = 3;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 14; const lg = ctx.createGain(); lg.gain.value = 300;
      lfo.connect(lg).connect(f.frequency);
      o.connect(f); o2.connect(f); f.connect(g);
      o.start(); o2.start(); lfo.start(); nodes.push(o, o2, lfo);
      param = (v) => { o.frequency.setTargetAtTime(80 + v * 420, ctx.currentTime, 0.05); o2.frequency.setTargetAtTime(80.7 + v * 425, ctx.currentTime, 0.05); f.frequency.setTargetAtTime(600 + v * 2400, ctx.currentTime, 0.05); lfo.frequency.setTargetAtTime(14 + v * 30, ctx.currentTime, 0.05); };
    } else if (kind === 'burn') {
      const src = ctx.createBufferSource(); src.buffer = this.white; src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1200; f.Q.value = 0.6;
      src.connect(f).connect(g); src.start(); nodes.push(src);
    } else if (kind === 'heartbeat') {
      // handled via scheduled pulses
      let alive = true; const pulse = () => {
        if (!alive) return; const tt = ctx.currentTime + 0.02;
        this.tone(g, tt, { f0: 70, f1: 38, dur: 0.16, gain: 0.9 });
        this.tone(g, tt + 0.22, { f0: 60, f1: 34, dur: 0.18, gain: 0.7 });
        setTimeout(pulse, (opts.interval || 0.85) * 1000);
      }; pulse(); nodes.push({ stop() { alive = false; } });
    } else if (kind === 'slide') {
      const src = ctx.createBufferSource(); src.buffer = this.white; src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 0.9;
      const lf = ctx.createBufferSource(); lf.buffer = this.brown; lf.loop = true;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220;
      const lg = ctx.createGain(); lg.gain.value = 1.4;
      src.connect(f).connect(g); lf.connect(lp).connect(lg).connect(g); src.start(); lf.start(); nodes.push(src, lf);
    } else if (kind === 'wind') {
      const src = ctx.createBufferSource(); src.buffer = this.brown; src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 500; f.Q.value = 0.7;
      const hs = ctx.createBufferSource(); hs.buffer = this.white; hs.loop = true;
      const hf = ctx.createBiquadFilter(); hf.type = 'highpass'; hf.frequency.value = 3000; const hg = ctx.createGain(); hg.gain.value = 0.12;
      src.connect(f).connect(g); hs.connect(hf).connect(hg).connect(g); src.start(); hs.start(); nodes.push(src, hs);
      param = (v) => { f.frequency.setTargetAtTime(400 + v * 1400, ctx.currentTime, 0.1); };
    } else if (kind === 'hum') {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = opts.freq || 55;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 300;
      o.connect(f).connect(g); o.start(); nodes.push(o);
    }
    return {
      set: (v) => { if (param) param(v); },
      volume: (v) => g.gain.setTargetAtTime(v, ctx.currentTime, 0.05),
      stop: (fade = 0.08) => {
        g.gain.setTargetAtTime(0.0001, ctx.currentTime, fade);
        setTimeout(() => { for (const n of nodes) { try { n.stop(); } catch { /* ignore */ } } try { g.disconnect(); } catch { /* ignore */ } }, fade * 6000 + 50);
      },
    };
  }
}
