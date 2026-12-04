// Procedural, state-driven soundtrack. A single 16th-note sequencer drives drums, distorted
// guitars, bass, choir, lead and industrial hits; per-state layer gains crossfade dynamically.
import { rand } from '../core/util.js';

const D2 = 73.416;
const semis = (n) => Math.pow(2, n / 12);

// Riffs: per step [semitone, muted?] or null. 16 steps/bar.
const R = (str) => str.trim().split(/\s+/).map((tok) => {
  if (tok === '.') return null;
  const muted = tok.startsWith('m');
  return [parseInt(muted ? tok.slice(1) : tok, 10), muted];
});
const RIFFS = {
  combat: [
    R('0 . m0 m0 . m0 m0 . m0 . m0 m0 m0 . m0 m0'),
    R('0 . m0 m0 . 1 . . m0 . m0 m0 3 . 1 .'),
    R('0 . m0 m0 . m0 m0 . m0 . m0 m0 m0 . m0 m0'),
    R('0 . m0 m0 6 . . 5 . . 3 . 1 . m0 m0'),
  ],
  boss1: [
    R('0 . . . . . m0 m0 0 . . . 1 . . .'),
    R('0 . . . . . m0 m0 6 . . . 5 . . .'),
    R('0 . . . . . m0 m0 0 . . . 3 . . .'),
    R('1 . . . . . m1 m1 6 . . . 5 . 3 .'),
  ],
  boss2: [
    R('0 m0 m0 0 m0 m0 0 m0 m0 0 m0 m0 3 . 1 .'),
    R('0 m0 m0 0 m0 m0 6 . 5 . m0 m0 3 . 1 .'),
    R('0 m0 m0 0 m0 m0 0 m0 m0 0 m0 m0 8 . 7 .'),
    R('6 . 6 . 5 . 5 . 3 . 3 . 1 . 1 .'),
  ],
  boss3: [
    R('m0 m0 m0 m0 m1 m1 m1 m1 m3 m3 m3 m3 m1 m1 m1 m1'),
    R('m0 m0 m0 m0 m1 m1 m1 m1 m6 m6 m6 m6 m5 m5 m5 m5'),
    R('m0 m0 m0 m0 m1 m1 m1 m1 m3 m3 m3 m3 m1 m1 m1 m1'),
    R('6 . . . 5 . . . 3 . . . 1 . 0 .'),
  ],
};
const DRUMS = {
  combat: { k: [0, 3, 6, 8, 10, 11, 14], s: [4, 12], h: 2, crash: true },
  boss1: { k: [0, 6, 7], s: [8], h: 4, tom: [12, 14], crash: true },
  boss2: { k: [0, 2, 3, 6, 8, 10, 11, 14], s: [4, 12], h: 2, crash: true, clang: [7, 15] },
  boss3: { blast: true, crash: true, clang: [15] },
};
// choir chords (semitones from D3)
const CHORDS = [[0, 3, 7], [-4, 0, 3], [-7, -4, 0], [-5, -1, 2]]; // Dm, Bb, Gm, A
const LEAD = [12, 13, 15, 13, 12, 10, 8, 7, 8, 10, 12, 13, 17, 15, 13, 12];

const STATES = {
  silence: { bpm: 120, g: {} },
  menu: { bpm: 70, g: { drone: 0.45, choir: 0.32, bells: 0.4 } },
  explore: { bpm: 70, g: { drone: 0.5, bells: 0.32, pad: 0.15 } },
  tension: { bpm: 70, g: { drone: 0.7, heart: 0.8, pad: 0.25 } },
  combat: { bpm: 142, g: { drone: 0.12, drums: 0.95, bass: 0.75, gtr: 0.8, clang: 0.4 } },
  boss1: { bpm: 132, g: { drone: 0.25, drums: 1, bass: 0.85, gtr: 0.85, choir: 0.4, clang: 0.3 } },
  boss2: { bpm: 150, g: { drone: 0.2, drums: 1, bass: 0.9, gtr: 0.9, choir: 0.45, clang: 0.5 } },
  boss3: { bpm: 168, g: { drone: 0.25, drums: 1, bass: 0.9, gtr: 0.95, choir: 0.55, lead: 0.5, clang: 0.5 } },
  victory: { bpm: 60, g: { choir: 0.6, bells: 0.5, drone: 0.15 } },
  dead: { bpm: 60, g: { drone: 0.35, pad: 0.3 } },
};
const LAYERS = ['drone', 'pad', 'bells', 'heart', 'drums', 'bass', 'gtr', 'clang', 'choir', 'lead'];

export class Music {
  constructor(engine) {
    this.a = engine; this.state = 'silence'; this.started = false;
    this.bpm = 70; this.step = 0; this.nextTime = 0; this.bar = 0;
    this.layer = {}; this.target = {};
    this.chordIdx = 0;
    this.victoryMode = false;
  }
  start() {
    const a = this.a; if (!a.ready || this.started) return;
    this.started = true;
    const ctx = a.ctx;
    for (const L of LAYERS) {
      const g = ctx.createGain(); g.gain.value = 0;
      g.connect(a.musicBus);
      const send = ctx.createGain(); send.gain.value = L === 'drums' || L === 'gtr' || L === 'bass' ? 0.08 : 0.5;
      g.connect(send); send.connect(a.musicReverbIn);
      this.layer[L] = g; this.target[L] = 0;
    }
    // guitar chains (muted/open, L/R)
    this.gtrChains = {};
    for (const side of [-1, 1]) for (const kind of ['m', 'o']) {
      const input = ctx.createGain(); input.gain.value = 1;
      const pre = ctx.createBiquadFilter(); pre.type = 'highpass'; pre.frequency.value = 90;
      const ws = ctx.createWaveShaper(); ws.curve = a.curve(kind === 'm' ? 60 : 90); ws.oversample = '2x';
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = kind === 'm' ? 1100 : 3600; lp.Q.value = 0.6;
      const pk = ctx.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 700; pk.gain.value = -5; pk.Q.value = 1;
      const out = ctx.createGain(); out.gain.value = kind === 'm' ? 0.22 : 0.17;
      const pan = ctx.createStereoPanner(); pan.pan.value = side * 0.7;
      input.connect(pre).connect(ws).connect(lp).connect(pk).connect(out).connect(pan).connect(this.layer.gtr);
      this.gtrChains[kind + side] = input;
    }
    // drone: continuous detuned oscillators
    const dlp = ctx.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 260; dlp.Q.value = 3;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.06; const lg = ctx.createGain(); lg.gain.value = 140;
    lfo.connect(lg).connect(dlp.frequency); lfo.start();
    for (const [f, type, gain] of [[36.71, 'sawtooth', 0.22], [36.9, 'sawtooth', 0.22], [55.0, 'sawtooth', 0.12], [73.0, 'triangle', 0.1], [77.8, 'sine', 0.04]]) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = f;
      const g = ctx.createGain(); g.gain.value = gain; o.connect(g).connect(dlp); o.start();
    }
    const sub = ctx.createOscillator(); sub.frequency.value = 36.71; const sg = ctx.createGain(); sg.gain.value = 0.25;
    sub.connect(sg).connect(this.layer.drone); sub.start();
    dlp.connect(this.layer.drone);
    // pad: airy filtered noise + fifth
    const pn = ctx.createBufferSource(); pn.buffer = a.brown; pn.loop = true;
    const pf = ctx.createBiquadFilter(); pf.type = 'bandpass'; pf.frequency.value = 420; pf.Q.value = 6;
    const plfo = ctx.createOscillator(); plfo.frequency.value = 0.09; const plg = ctx.createGain(); plg.gain.value = 180;
    plfo.connect(plg).connect(pf.frequency); plfo.start();
    const pg = ctx.createGain(); pg.gain.value = 0.6; pn.connect(pf).connect(pg).connect(this.layer.pad); pn.start();
    this.nextTime = ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.schedule(), 25);
    this.setState(this.state, true);
  }
  setState(s, force = false) {
    if (!STATES[s]) return;
    if (s === this.state && !force) return;
    this.state = s;
    if (!this.started) return;
    const st = STATES[s], t = this.a.ctx.currentTime;
    for (const L of LAYERS) {
      const v = st.g[L] || 0;
      this.target[L] = v;
      const tc = (s === 'combat' || s.startsWith('boss')) && v > 0 ? 0.35 : 1.4;
      this.layer[L].gain.setTargetAtTime(v, t, tc);
    }
    this.pendingBpm = st.bpm;
    if (s.startsWith('boss') || s === 'combat') { this.step = 0; this.bar = 0; }
  }
  stinger(kind) {
    if (!this.started) return;
    const a = this.a, t = a.ctx.currentTime + 0.02, out = a.musicBus;
    if (kind === 'phase') {
      this.kick(t, 1.6); this.crash(t, 1.2);
      [0, 7, 12].forEach((s) => this.gtr(t, s - 12, false, 1.5, 0, true));
    } else if (kind === 'victory') {
      a.tone(out, t, { f0: 60, f1: 30, dur: 2, gain: 0.6 });
    }
  }
  schedule() {
    const a = this.a; if (!a.ready) return;
    const ctx = a.ctx;
    if (this.nextTime < ctx.currentTime - 0.5) this.nextTime = ctx.currentTime + 0.05;
    while (this.nextTime < ctx.currentTime + 0.15) {
      this.playStep(this.step, this.nextTime);
      const spb = 60 / this.bpm / 4;
      this.nextTime += spb;
      this.step++;
      if (this.step % 16 === 0) {
        this.bar++;
        if (this.pendingBpm) { this.bpm = this.pendingBpm; this.pendingBpm = null; }
      }
    }
  }
  on(L) { return this.target[L] > 0.01; }
  playStep(step, t) {
    const s = step % 16, bar = Math.floor(step / 16), st = this.state;
    const spb = 60 / this.bpm / 4;
    const kit = DRUMS[st];
    if (this.on('drums') && kit) {
      if (kit.blast) {
        const blastBar = bar % 4 < 2;
        if (blastBar) { if (s % 2 === 0) this.kick(t, 0.8); else this.snare(t, 0.6); if (s % 4 === 0) this.ride(t); }
        else { this.kick(t, s % 4 === 0 ? 1 : 0.65); if (s === 4 || s === 12) this.snare(t, 1); if (s % 2 === 0) this.hat(t); }
      } else {
        if (kit.k.includes(s)) this.kick(t, s === 0 ? 1 : 0.85);
        if (kit.s.includes(s)) this.snare(t, 1);
        if (kit.h && s % kit.h === 0) this.hat(t, s % 4 === 0 ? 0.5 : 0.3);
        if (kit.tom && kit.tom.includes(s)) this.tom(t);
        if (st === 'combat' && bar % 4 === 3 && s >= 12) this.kick(t, 0.7);
      }
      if (kit.crash && s === 0 && bar % 4 === 0) this.crash(t, 0.8);
      if (kit.clang && this.on('clang') && kit.clang.includes(s) && bar % 2 === 1) this.clang(t);
    }
    const riff = RIFFS[st];
    if (riff && (this.on('gtr') || this.on('bass'))) {
      const note = riff[bar % riff.length][s];
      if (note) {
        let len = 1; const row = riff[bar % riff.length];
        while (s + len < 16 && row[s + len] === null && len < 8) len++;
        const dur = note[1] ? spb * 0.85 : spb * len * 0.95;
        if (this.on('gtr')) { this.gtr(t, note[0], note[1], dur, -1); this.gtr(t + 0.006, note[0], note[1], dur, 1); }
        if (this.on('bass')) this.bass(t, note[0], dur);
      }
    }
    if (this.on('lead') && st === 'boss3' && bar % 4 !== 3) {
      const n = LEAD[(bar % 2) * 8 + Math.floor(s / 2)];
      this.lead(t, n, spb * 0.9);
    }
    if (this.on('choir') && s === 0 && bar % 2 === 0) {
      const chord = this.victoryMode ? [0, 4, 7] : CHORDS[(bar / 2) % CHORDS.length];
      const len = spb * 32 * 0.98;
      for (const n of chord) this.choir(t, n, len);
    }
    if (this.on('bells') && s === 0 && Math.random() < (st === 'menu' ? 0.5 : 0.35)) {
      const scale = [0, 3, 5, 7, 10, 12, 15];
      this.bell(t + rand(0, spb * 8), 146.8 * semis(scale[Math.floor(Math.random() * scale.length)]) * (Math.random() < 0.5 ? 1 : 0.5));
    }
    if (this.on('heart') && s % 16 === 0) { this.heartbeat(t); this.heartbeat(t + spb * 8); }
  }
  // --- instruments ---
  kick(t, v = 1) {
    const a = this.a, out = this.layer.drums;
    a.tone(out, t, { f0: 160, f1: 42, dur: 0.28, gain: 0.95 * v, glide: 0.09 });
    a.noise(out, t, { filter: 'highpass', f0: 3500, dur: 0.012, gain: 0.25 * v });
  }
  snare(t, v = 1) {
    const a = this.a, out = this.layer.drums;
    a.noise(out, t, { filter: 'bandpass', f0: 2000, q: 0.6, dur: 0.2, gain: 0.55 * v });
    a.tone(out, t, { type: 'triangle', f0: 210, f1: 160, dur: 0.09, gain: 0.4 * v });
  }
  hat(t, v = 0.35) { this.a.noise(this.layer.drums, t, { filter: 'highpass', f0: 8000, dur: 0.045, gain: 0.22 * v }); }
  ride(t) { this.a.noise(this.layer.drums, t, { filter: 'bandpass', f0: 6000, q: 2, dur: 0.25, gain: 0.08 }); }
  crash(t, v = 1) { this.a.noise(this.layer.drums, t, { filter: 'highpass', f0: 4500, dur: 1.6, gain: 0.22 * v }); }
  tom(t) { const a = this.a, out = this.layer.drums; a.tone(out, t, { f0: 110, f1: 62, dur: 0.5, gain: 0.8 }); a.noise(out, t, { filter: 'lowpass', f0: 600, dur: 0.2, gain: 0.3 }); }
  clang(t) { this.a.fm(this.layer.clang, t, { f: 180 + rand(-20, 20), ratio: 1.414, index: 8, dur: 0.6, gain: 0.25 }); }
  gtr(t, semi, muted, dur, side, big = false) {
    const a = this.a, ctx = a.ctx;
    const input = this.gtrChains[(muted ? 'm' : 'o') + (side >= 0 ? 1 : -1)];
    if (!input) return;
    const f = D2 * semis(semi);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(big ? 1.2 : 0.9, t + 0.004);
    g.gain.setValueAtTime(big ? 1.2 : 0.9, t + Math.max(0.01, dur - 0.04)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(input);
    const det = side * 6;
    for (const [mult, type, gg] of [[1, 'sawtooth', 0.5], [1.4983, 'sawtooth', 0.38], [2, 'square', 0.18]]) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = f * mult; o.detune.value = det + rand(-3, 3);
      const og = ctx.createGain(); og.gain.value = gg; o.connect(og).connect(g);
      o.start(t); o.stop(t + dur + 0.02);
    }
  }
  bass(t, semi, dur) {
    const a = this.a, ctx = a.ctx, out = this.layer.bass;
    const f = D2 * semis(semi) / 2;
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(900, t); lp.frequency.exponentialRampToValueAtTime(220, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.4, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(lp).connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
    a.tone(out, t, { f0: f, dur, gain: 0.3 });
  }
  lead(t, semi, dur) {
    const a = this.a, ctx = a.ctx, out = this.layer.lead;
    const f = D2 * 2 * semis(semi);
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const ws = ctx.createWaveShaper(); ws.curve = a.curve(30);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3000;
    o.connect(g).connect(ws).connect(lp).connect(out); o.start(t); o.stop(t + dur + 0.02);
  }
  choir(t, semi, dur) {
    const a = this.a, ctx = a.ctx, out = this.layer.choir;
    const f = 146.83 * semis(semi);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + Math.min(1.2, dur * 0.3));
    g.gain.setValueAtTime(0.12, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const formants = [[650, 8, 1], [1080, 10, 0.5], [2650, 12, 0.25]];
    const mix = ctx.createGain(); mix.gain.value = 1;
    for (const [ff, q, fg] of formants) {
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = ff; bp.Q.value = q;
      const bg = ctx.createGain(); bg.gain.value = fg * 3; mix.connect(bp).connect(bg).connect(g);
    }
    g.connect(out);
    for (const det of [-9, 0, 8]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
      const v = ctx.createOscillator(); v.frequency.value = 5 + Math.random(); const vg = ctx.createGain(); vg.gain.value = f * 0.006;
      v.connect(vg).connect(o.frequency);
      o.connect(mix); o.start(t); v.start(t); o.stop(t + dur + 0.05); v.stop(t + dur + 0.05);
    }
  }
  bell(t, f) {
    const a = this.a, out = this.layer.bells;
    [[1, 1], [2.0, 0.45], [2.76, 0.35], [5.4, 0.15], [8.93, 0.08]].forEach(([p, g]) => a.tone(out, t, { f0: f * p, dur: 4.5 / Math.sqrt(p), gain: 0.09 * g }));
  }
  heartbeat(t) {
    const a = this.a, out = this.layer.heart;
    a.tone(out, t, { f0: 65, f1: 36, dur: 0.18, gain: 0.8 });
    a.tone(out, t + 0.24, { f0: 55, f1: 32, dur: 0.2, gain: 0.6 });
  }
}
