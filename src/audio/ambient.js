// Environmental ambience: wind beds, distant rumbles, tolling bells, far-off screams.
import { rand } from '../core/util.js';

export class Ambience {
  constructor(engine) { this.a = engine; this.started = false; this.timer = 0; this.profile = 'outdoor'; this.intensity = 1; }
  start() {
    const a = this.a; if (!a.ready || this.started) return;
    this.started = true;
    const ctx = a.ctx;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0; this.windGain.connect(a.ambBus);
    for (const side of [-1, 1]) {
      const src = ctx.createBufferSource(); src.buffer = a.brown; src.loop = true; src.playbackRate.value = side < 0 ? 1 : 0.93;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 380; bp.Q.value = 0.9;
      const lfo = ctx.createOscillator(); lfo.frequency.value = side < 0 ? 0.07 : 0.11;
      const lg = ctx.createGain(); lg.gain.value = 220; lfo.connect(lg).connect(bp.frequency); lfo.start();
      const pan = ctx.createStereoPanner(); pan.pan.value = side * 0.6;
      const g = ctx.createGain(); g.gain.value = 0.55;
      src.connect(bp).connect(g).connect(pan).connect(this.windGain); src.start();
    }
    // low infernal rumble bed
    this.bedGain = ctx.createGain(); this.bedGain.gain.value = 0; this.bedGain.connect(a.ambBus);
    const bsrc = ctx.createBufferSource(); bsrc.buffer = a.brown; bsrc.loop = true;
    const blp = ctx.createBiquadFilter(); blp.type = 'lowpass'; blp.frequency.value = 90;
    bsrc.connect(blp).connect(this.bedGain); bsrc.start();
    // fire crackle bed
    this.fireGain = ctx.createGain(); this.fireGain.gain.value = 0; this.fireGain.connect(a.ambBus);
    this.setProfile(this.profile);
  }
  setProfile(p) {
    this.profile = p;
    if (!this.started) return;
    const t = this.a.ctx.currentTime;
    const prof = { outdoor: [0.32, 0.5], interior: [0.08, 0.35], arena: [0.2, 0.6], abyss: [0.4, 0.7], menu: [0.18, 0.4], silent: [0, 0] }[p] || [0.3, 0.5];
    this.windGain.gain.setTargetAtTime(prof[0] * this.intensity, t, 1.5);
    this.bedGain.gain.setTargetAtTime(prof[1] * this.intensity, t, 1.5);
  }
  setIntensity(v) { this.intensity = v; this.setProfile(this.profile); }
  update(dt, camPos) {
    if (!this.started || this.profile === 'silent') return;
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = rand(5, 12);
      const r = Math.random();
      const far = (d) => ({ x: camPos.x + rand(-1, 1) * d, y: camPos.y + rand(5, 30), z: camPos.z + rand(-1, 1) * d });
      if (r < 0.35) this.a.play('rumble', { volume: 0.5, reverb: 0.2 });
      else if (r < 0.55) this.a.play('bell', { pos: far(150), ref: 40, volume: 0.8, f: rand(0, 1) < 0.5 ? 73.4 : 98, reverb: 0.8 });
      else if (r < 0.8) this.a.play('scream', { pos: far(90), ref: 30, volume: 0.6, reverb: 0.9 });
    }
  }
}
