// Sound recipes. Each takes (audioEngine, outputNode, startTime, opts) and returns its duration.
import { rand } from '../core/util.js';

function boom(a, out, t, size = 1) {
  a.noise(out, t, { filter: 'lowpass', f0: 2600 * size, f1: 120, dur: 0.9 * size, gain: 0.9, dist: 6 });
  a.tone(out, t, { f0: 120, f1: 28, dur: 0.7 * size, gain: 1.0 });
  a.noise(out, t, { filter: 'highpass', f0: 3000, dur: 0.05, gain: 0.5 });
}
function growl(a, out, t, o) {
  const ctx = a.ctx, dur = o.dur || 0.6;
  const osc = ctx.createOscillator(); osc.type = 'sawtooth';
  const f0 = o.f || 90;
  osc.frequency.setValueAtTime(f0 * (o.rise ? 0.8 : 1.1), t);
  osc.frequency.linearRampToValueAtTime(f0 * (o.rise ? 1.3 : 0.75), t + dur);
  const vib = ctx.createOscillator(); vib.frequency.value = o.vib || 22; const vg = ctx.createGain(); vg.gain.value = f0 * 0.12;
  vib.connect(vg).connect(osc.frequency);
  const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = o.formant || 550; f1.Q.value = 4;
  const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = (o.formant || 550) * 2.1; f2.Q.value = 5;
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.gain || 0.6, t + 0.05);
  g.gain.setValueAtTime(o.gain || 0.6, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  const ws = a.distort(g, o.dist || 12);
  osc.connect(f1); osc.connect(f2); f1.connect(ws); f2.connect(ws);
  g.connect(out);
  osc.start(t); vib.start(t); osc.stop(t + dur + 0.05); vib.stop(t + dur + 0.05);
  a.noise(out, t, { filter: 'bandpass', f0: (o.formant || 550) * 1.5, q: 2, dur, gain: 0.15, attack: 0.05 });
}
function screech(a, out, t, o = {}) {
  const ctx = a.ctx, dur = o.dur || 0.5;
  const car = ctx.createOscillator(), mod = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain();
  car.type = 'sawtooth';
  car.frequency.setValueAtTime(o.f || 1300, t); car.frequency.exponentialRampToValueAtTime((o.f || 1300) * 0.55, t + dur);
  mod.frequency.value = o.mod || 340; mg.gain.value = 900;
  mod.connect(mg).connect(car.frequency);
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2200; f.Q.value = 1.5;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.gain || 0.3, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  car.connect(f).connect(g).connect(out);
  car.start(t); mod.start(t); car.stop(t + dur + 0.05); mod.stop(t + dur + 0.05);
}
function clink(a, out, t, f = 2400, g = 0.12, dur = 0.25) {
  a.tone(out, t, { f0: f, dur, gain: g, type: 'sine' });
  a.tone(out, t, { f0: f * 2.71, dur: dur * 0.6, gain: g * 0.5, type: 'sine' });
}

export const SFX = {
  // ---------------- weapons ----------------
  shotgun(a, out, t) {
    a.noise(out, t, { filter: 'lowpass', f0: 5200, f1: 500, dur: 0.38, gain: 1.0, dist: 4 });
    a.tone(out, t, { f0: 140, f1: 38, dur: 0.22, gain: 1.0 });
    a.noise(out, t, { filter: 'highpass', f0: 2500, dur: 0.04, gain: 0.7 });
    // pump
    a.noise(out, t + 0.36, { filter: 'bandpass', f0: 1800, q: 3, dur: 0.06, gain: 0.35 });
    a.noise(out, t + 0.52, { filter: 'bandpass', f0: 1100, q: 3, dur: 0.07, gain: 0.4 });
    clink(a, out, t + 0.53, 1900, 0.05, 0.1);
    return 0.8;
  },
  shotgunDouble(a, out, t) {
    a.noise(out, t, { filter: 'lowpass', f0: 6000, f1: 300, dur: 0.6, gain: 1.0, dist: 8 });
    a.tone(out, t, { f0: 160, f1: 30, dur: 0.35, gain: 1.0 });
    a.noise(out, t + 0.012, { filter: 'lowpass', f0: 4000, f1: 400, dur: 0.4, gain: 0.8 });
    a.noise(out, t + 0.75, { filter: 'bandpass', f0: 1600, q: 3, dur: 0.06, gain: 0.35 });
    a.noise(out, t + 0.95, { filter: 'bandpass', f0: 1000, q: 3, dur: 0.07, gain: 0.4 });
    return 1.1;
  },
  shellInsert(a, out, t) {
    a.noise(out, t, { filter: 'bandpass', f0: 2600, q: 4, dur: 0.05, gain: 0.3 });
    clink(a, out, t + 0.02, 3100, 0.05, 0.08);
    return 0.2;
  },
  pump(a, out, t) {
    a.noise(out, t, { filter: 'bandpass', f0: 1800, q: 3, dur: 0.06, gain: 0.35 });
    a.noise(out, t + 0.14, { filter: 'bandpass', f0: 1100, q: 3, dur: 0.07, gain: 0.4 });
    return 0.3;
  },
  cannon(a, out, t) {
    a.noise(out, t, { filter: 'lowpass', f0: 7000, f1: 220, dur: 0.75, gain: 1.0, dist: 10 });
    a.tone(out, t, { f0: 110, f1: 26, dur: 0.55, gain: 1.0 });
    a.noise(out, t, { filter: 'highpass', f0: 4000, dur: 0.03, gain: 0.9 });
    a.tone(out, t, { f0: 1750, dur: 0.35, gain: 0.05 });
    a.tone(out, t + 0.002, { f0: 2630, dur: 0.25, gain: 0.03 });
    return 1.2;
  },
  revolverReload(a, out, t) {
    a.noise(out, t, { filter: 'bandpass', f0: 1500, q: 4, dur: 0.06, gain: 0.35 });
    for (let i = 0; i < 6; i++) clink(a, out, t + 0.25 + i * 0.07, 2600 + rand(-200, 200), 0.05, 0.08);
    a.noise(out, t + 0.9, { filter: 'bandpass', f0: 900, q: 3, dur: 0.08, gain: 0.45 });
    clink(a, out, t + 0.92, 1800, 0.07, 0.12);
    return 1.2;
  },
  abyssalShot(a, out, t) {
    a.tone(out, t, { type: 'sawtooth', f0: 1400, f1: 180, dur: 0.14, gain: 0.25, filter: 'bandpass', ff: 1500, q: 2 });
    a.tone(out, t, { type: 'square', f0: 700, f1: 90, dur: 0.1, gain: 0.12 });
    a.noise(out, t, { filter: 'highpass', f0: 3000, dur: 0.06, gain: 0.25 });
    a.tone(out, t, { f0: 90, f1: 50, dur: 0.08, gain: 0.5 });
    return 0.2;
  },
  abyssalBlast(a, out, t) {
    a.tone(out, t, { type: 'sawtooth', f0: 900, f1: 40, dur: 0.5, gain: 0.4, filter: 'lowpass', ff: 2000 });
    a.noise(out, t, { filter: 'lowpass', f0: 4000, f1: 200, dur: 0.5, gain: 0.7, dist: 5 });
    a.tone(out, t, { f0: 70, f1: 30, dur: 0.5, gain: 0.9 });
    return 0.7;
  },
  vent(a, out, t) {
    a.noise(out, t, { filter: 'highpass', f0: 2500, f1: 1200, dur: 0.9, gain: 0.35, attack: 0.02 });
    a.noise(out, t, { filter: 'bandpass', f0: 600, dur: 0.5, gain: 0.2 });
    clink(a, out, t + 0.75, 1500, 0.06, 0.12);
    return 1.0;
  },
  overheat(a, out, t) {
    a.tone(out, t, { type: 'square', f0: 880, dur: 0.12, gain: 0.12 });
    a.tone(out, t + 0.14, { type: 'square', f0: 660, dur: 0.12, gain: 0.12 });
    SFX.vent(a, out, t + 0.1);
    return 1.2;
  },
  swordSwing(a, out, t, o = {}) {
    const p = o.pitch || 1;
    a.noise(out, t, { filter: 'bandpass', f0: 500 * p, f1: 2800 * p, q: 2.2, dur: 0.22, gain: 0.55, attack: 0.03, glide: 0.18 });
    a.tone(out, t, { f0: 160 * p, f1: 70, dur: 0.18, gain: 0.15 });
    return 0.3;
  },
  swordHeavy(a, out, t) {
    a.noise(out, t, { filter: 'bandpass', f0: 250, f1: 1800, q: 1.5, dur: 0.4, gain: 0.7, attack: 0.08 });
    a.tone(out, t + 0.3, { f0: 110, f1: 30, dur: 0.5, gain: 0.9 });
    a.noise(out, t + 0.3, { filter: 'lowpass', f0: 2000, f1: 100, dur: 0.6, gain: 0.7, dist: 4 });
    return 0.9;
  },
  swordHit(a, out, t) {
    a.tone(out, t, { f0: 190, f1: 60, dur: 0.12, gain: 0.8 });
    a.noise(out, t, { filter: 'lowpass', f0: 1800, f1: 300, dur: 0.18, gain: 0.7 });
    a.tone(out, t, { f0: 1340, dur: 0.4, gain: 0.05 });
    a.tone(out, t, { f0: 2210, dur: 0.3, gain: 0.03 });
    return 0.5;
  },
  soulWave(a, out, t) {
    a.noise(out, t, { filter: 'bandpass', f0: 300, f1: 3000, q: 1.2, dur: 0.6, gain: 0.7, attack: 0.04 });
    a.tone(out, t, { type: 'sawtooth', f0: 220, f1: 880, dur: 0.5, gain: 0.15, filter: 'lowpass', ff: 2000 });
    a.tone(out, t, { f0: 60, f1: 30, dur: 0.6, gain: 0.8 });
    return 0.8;
  },
  empty(a, out, t) { clink(a, out, t, 1600, 0.12, 0.06); a.noise(out, t, { filter: 'bandpass', f0: 2000, q: 5, dur: 0.03, gain: 0.3 }); return 0.1; },
  switchWeapon(a, out, t) {
    a.noise(out, t, { filter: 'bandpass', f0: 800, f1: 1600, q: 1, dur: 0.15, gain: 0.2, attack: 0.03 });
    clink(a, out, t + 0.1, 1700, 0.06, 0.1);
    return 0.3;
  },
  reloadStart(a, out, t) { a.noise(out, t, { filter: 'bandpass', f0: 1200, q: 3, dur: 0.06, gain: 0.3 }); return 0.1; },
  // ---------------- player ----------------
  step(a, out, t, o = {}) {
    a.noise(out, t, { filter: 'lowpass', f0: 420 * (o.pitch || 1), dur: 0.09, gain: 0.25 * (o.volume || 1) });
    a.noise(out, t, { filter: 'bandpass', f0: 2500, q: 2, dur: 0.03, gain: 0.03 });
    return 0.15;
  },
  jump(a, out, t) { a.noise(out, t, { filter: 'bandpass', f0: 700, q: 1, dur: 0.12, gain: 0.15 }); return 0.2; },
  land(a, out, t, o = {}) {
    const v = Math.min(1, (o.intensity || 0.5));
    a.noise(out, t, { filter: 'lowpass', f0: 500, f1: 120, dur: 0.18, gain: 0.5 * v });
    a.tone(out, t, { f0: 90, f1: 40, dur: 0.15, gain: 0.5 * v });
    return 0.25;
  },
  dash(a, out, t) {
    a.noise(out, t, { filter: 'bandpass', f0: 3500, f1: 400, q: 1.4, dur: 0.28, gain: 0.5, attack: 0.01 });
    a.tone(out, t, { f0: 120, f1: 50, dur: 0.2, gain: 0.35 });
    return 0.35;
  },
  gore(a, out, t, o = {}) {
    // wet tearing, bone snapping, a heavy splatter
    a.noise(out, t, { filter: 'bandpass', f0: 900, f1: 300, q: 1.2, dur: 0.35, gain: 0.7, dist: 6 });
    a.noise(out, t + 0.02, { filter: 'lowpass', f0: 600, f1: 120, dur: 0.45, gain: 0.6, brown: true });
    for (let i = 0; i < (o.variant === 'crush' ? 3 : 5); i++) { const tt = t + 0.03 + i * rand(0.02, 0.05); a.noise(out, tt, { filter: 'highpass', f0: rand(1800, 3500), dur: 0.02, gain: 0.35 }); a.tone(out, tt, { f0: rand(300, 700), f1: 90, dur: 0.05, gain: 0.25 }); }
    a.noise(out, t + 0.08, { filter: 'bandpass', f0: 2200, f1: 700, q: 0.8, dur: 0.5, gain: 0.35, attack: 0.02 });
    return 0.9;
  },
  impact(a, out, t, o = {}) {
    const p = o.power ?? 0.6;
    a.noise(out, t, { filter: 'highpass', f0: 2500, dur: 0.035, gain: 0.5 + p * 0.4 });
    a.tone(out, t, { f0: 95 + p * 30, f1: 26, dur: 0.35 + p * 0.45, gain: 0.7 + p * 0.5 });
    a.noise(out, t, { filter: 'lowpass', f0: 1800, f1: 90, dur: 0.25 + p * 0.4, gain: 0.5 + p * 0.4, dist: 8 });
    if ((o.frames || 0) > 1) { a.tone(out, t + 0.01, { type: 'square', f0: 62, f1: 31, dur: 0.5, gain: 0.25, filter: 'lowpass', ff: 400 }); a.noise(out, t + 0.04, { filter: 'bandpass', f0: 5200, f1: 1500, q: 2, dur: 0.4, gain: 0.18 }); }
    return 1.0;
  },
  dashJump(a, out, t) {
    a.noise(out, t, { filter: 'bandpass', f0: 600, f1: 4200, q: 1.2, dur: 0.35, gain: 0.45, attack: 0.02 });
    a.tone(out, t, { type: 'triangle', f0: 180, f1: 420, dur: 0.22, gain: 0.25 });
    return 0.4;
  },
  wallJump(a, out, t, o = {}) {
    const p = o.pitch || 1;
    a.noise(out, t, { filter: 'lowpass', f0: 900 * p, f1: 200, dur: 0.12, gain: 0.45 });
    a.tone(out, t, { f0: 140 * p, f1: 70 * p, dur: 0.12, gain: 0.5 });
    a.noise(out, t + 0.02, { filter: 'bandpass', f0: 2600 * p, f1: 900, q: 1.5, dur: 0.18, gain: 0.25 });
    return 0.3;
  },
  slideStart(a, out, t) {
    a.noise(out, t, { filter: 'bandpass', f0: 2400, f1: 1200, q: 1, dur: 0.25, gain: 0.35, attack: 0.01 });
    a.noise(out, t, { filter: 'lowpass', f0: 400, dur: 0.18, gain: 0.3 });
    return 0.3;
  },
  slamDive(a, out, t) {
    a.noise(out, t, { filter: 'bandpass', f0: 500, f1: 3000, q: 1, dur: 0.4, gain: 0.5, attack: 0.03, glide: 0.35 });
    a.tone(out, t, { type: 'sawtooth', f0: 90, f1: 220, dur: 0.3, gain: 0.12, filter: 'lowpass', ff: 900 });
    return 0.45;
  },
  hurt(a, out, t, o = {}) {
    a.tone(out, t, { f0: 120, f1: 45, dur: 0.2, gain: 0.8 });
    a.noise(out, t, { filter: 'lowpass', f0: 900, f1: 200, dur: 0.2, gain: 0.5 });
    growl(a, out, t, { f: 140 + rand(-15, 15), formant: 700, dur: 0.22, gain: 0.25 * (o.volume || 1), dist: 4 });
    return 0.3;
  },
  playerDeath(a, out, t) {
    growl(a, out, t, { f: 110, formant: 600, dur: 1.0, gain: 0.4, dist: 5 });
    a.tone(out, t, { f0: 80, f1: 25, dur: 2.0, gain: 0.8 });
    a.noise(out, t, { filter: 'lowpass', f0: 600, f1: 60, dur: 2.5, gain: 0.5 });
    return 2.6;
  },
  pickupHealth(a, out, t) {
    [523, 659, 784].forEach((f, i) => a.tone(out, t + i * 0.05, { f0: f, dur: 0.3, gain: 0.12, type: 'triangle' }));
    a.noise(out, t, { filter: 'highpass', f0: 4000, dur: 0.2, gain: 0.08 });
    return 0.5;
  },
  pickupAmmo(a, out, t) {
    clink(a, out, t, 1500, 0.1, 0.12); clink(a, out, t + 0.06, 2100, 0.08, 0.12);
    a.noise(out, t, { filter: 'bandpass', f0: 900, q: 2, dur: 0.08, gain: 0.25 });
    return 0.3;
  },
  pickupWeapon(a, out, t) {
    a.tone(out, t, { type: 'sawtooth', f0: 73.4, dur: 1.4, gain: 0.25, filter: 'lowpass', ff: 900 });
    a.tone(out, t, { type: 'sawtooth', f0: 110, dur: 1.4, gain: 0.2, filter: 'lowpass', ff: 900 });
    a.tone(out, t, { f0: 50, f1: 30, dur: 0.8, gain: 0.9 });
    a.noise(out, t, { filter: 'lowpass', f0: 3000, f1: 200, dur: 0.8, gain: 0.4 });
    clink(a, out, t + 0.1, 1200, 0.1, 0.6);
    return 1.5;
  },
  relic(a, out, t) {
    [146.8, 174.6, 220, 293.7].forEach((f, i) => {
      a.tone(out, t + i * 0.12, { type: 'sawtooth', f0: f, dur: 2.4, attack: 0.4, gain: 0.08, filter: 'bandpass', ff: 900, q: 2 });
    });
    [1, 2.76, 5.4].forEach((p, i) => a.tone(out, t, { f0: 220 * p, dur: 3 / (i + 1), gain: 0.12 / (i + 1) }));
    return 3;
  },
  secret(a, out, t) {
    [587, 740, 880, 1175].forEach((f, i) => a.tone(out, t + i * 0.09, { f0: f, dur: 0.9, gain: 0.1, type: 'triangle' }));
    return 1.4;
  },
  lore(a, out, t) { [1, 2.76, 5.4, 8.9].forEach((p, i) => a.tone(out, t, { f0: 180 * p, dur: 2.5 / (i + 1), gain: 0.12 / (i + 1) })); return 2.5; },
  checkpoint(a, out, t) {
    a.tone(out, t, { type: 'sawtooth', f0: 146.8, dur: 1.6, attack: 0.2, gain: 0.12, filter: 'lowpass', ff: 1200 });
    a.tone(out, t, { type: 'sawtooth', f0: 220, dur: 1.6, attack: 0.2, gain: 0.1, filter: 'lowpass', ff: 1200 });
    [1, 2.76, 5.4].forEach((p, i) => a.tone(out, t, { f0: 293.7 * p, dur: 2 / (i + 1), gain: 0.1 / (i + 1) }));
    return 2;
  },
  // ---------------- impacts ----------------
  hitFlesh(a, out, t) {
    a.noise(out, t, { filter: 'lowpass', f0: 1400, f1: 250, dur: 0.12, gain: 0.55 });
    a.tone(out, t, { f0: 160 + rand(-20, 20), f1: 70, dur: 0.08, gain: 0.45 });
    return 0.2;
  },
  hitStone(a, out, t) {
    a.noise(out, t, { filter: 'bandpass', f0: 2500 + rand(-500, 500), q: 1.2, dur: 0.07, gain: 0.3 });
    a.noise(out, t + 0.01, { filter: 'lowpass', f0: 800, dur: 0.1, gain: 0.15 });
    return 0.15;
  },
  hitArmor(a, out, t) { clink(a, out, t, 1900 + rand(-200, 200), 0.15, 0.2); a.noise(out, t, { filter: 'highpass', f0: 2500, dur: 0.05, gain: 0.3 }); return 0.3; },
  crit(a, out, t) { a.tone(out, t, { f0: 2400, dur: 0.12, gain: 0.12, type: 'triangle' }); a.tone(out, t + 0.03, { f0: 3200, dur: 0.12, gain: 0.08, type: 'triangle' }); return 0.2; },
  killConfirm(a, out, t) { a.tone(out, t, { f0: 180, f1: 60, dur: 0.2, gain: 0.5 }); a.noise(out, t, { filter: 'lowpass', f0: 2500, f1: 300, dur: 0.2, gain: 0.3 }); return 0.25; },
  gib(a, out, t) {
    a.noise(out, t, { filter: 'lowpass', f0: 2600, f1: 200, dur: 0.45, gain: 0.85, dist: 3 });
    a.tone(out, t, { f0: 130, f1: 40, dur: 0.3, gain: 0.8 });
    for (let i = 0; i < 4; i++) a.noise(out, t + 0.1 + i * 0.07 + rand(0, 0.05), { filter: 'lowpass', f0: 900, dur: 0.06, gain: 0.25 });
    return 0.8;
  },
  explosion(a, out, t, o = {}) { boom(a, out, t, o.size || 1); return 1.2 * (o.size || 1); },
  stoneBreak(a, out, t) {
    boom(a, out, t, 0.8);
    for (let i = 0; i < 10; i++) a.noise(out, t + 0.1 + rand(0, 0.8), { filter: 'bandpass', f0: rand(400, 2400), q: 2, dur: 0.08, gain: 0.25 });
    return 1.5;
  },
  // ---------------- enemies ----------------
  thrallAlert(a, out, t) { growl(a, out, t, { f: 120 + rand(-20, 20), formant: 750, dur: 0.6, gain: 0.5, rise: true }); return 0.7; },
  thrallWindup(a, out, t) { screech(a, out, t, { f: 900, mod: 220, dur: 0.45, gain: 0.22 }); growl(a, out, t, { f: 150, formant: 900, dur: 0.45, gain: 0.35, rise: true }); return 0.5; },
  thrallLunge(a, out, t) { a.noise(out, t, { filter: 'bandpass', f0: 600, f1: 2000, q: 1.5, dur: 0.25, gain: 0.4 }); return 0.3; },
  thrallPain(a, out, t) { growl(a, out, t, { f: 170 + rand(-20, 20), formant: 850, dur: 0.25, gain: 0.35 }); return 0.3; },
  thrallDeath(a, out, t) { growl(a, out, t, { f: 140, formant: 700, dur: 0.7, gain: 0.45 }); return 0.8; },
  acolyteAlert(a, out, t) {
    [196, 207.6].forEach((f) => a.tone(out, t, { type: 'sawtooth', f0: f, dur: 1.0, attack: 0.2, gain: 0.08, filter: 'bandpass', ff: 800, q: 4 }));
    return 1.1;
  },
  acolyteCast(a, out, t) {
    a.noise(out, t, { filter: 'bandpass', f0: 300, f1: 2500, q: 2, dur: 0.7, gain: 0.35, attack: 0.3, glide: 0.65 });
    a.tone(out, t, { type: 'sawtooth', f0: 220, f1: 660, dur: 0.7, gain: 0.08, filter: 'bandpass', ff: 1000, q: 3, attack: 0.3 });
    return 0.8;
  },
  fireball(a, out, t) {
    a.noise(out, t, { filter: 'lowpass', f0: 2500, f1: 400, dur: 0.4, gain: 0.5 });
    a.tone(out, t, { f0: 200, f1: 60, dur: 0.25, gain: 0.3 });
    return 0.5;
  },
  fireImpact(a, out, t) { a.noise(out, t, { filter: 'lowpass', f0: 3000, f1: 200, dur: 0.5, gain: 0.6, dist: 3 }); a.tone(out, t, { f0: 100, f1: 35, dur: 0.3, gain: 0.5 }); return 0.6; },
  acolyteDeath(a, out, t) {
    a.tone(out, t, { type: 'sawtooth', f0: 330, f1: 80, dur: 0.9, gain: 0.12, filter: 'bandpass', ff: 900, q: 3 });
    a.noise(out, t, { filter: 'bandpass', f0: 1200, f1: 300, dur: 0.8, gain: 0.3 });
    return 1;
  },
  gargoyleScreech(a, out, t) { screech(a, out, t, { f: 1600, mod: 410, dur: 0.6, gain: 0.3 }); return 0.7; },
  gargoyleDive(a, out, t) { screech(a, out, t, { f: 2100, mod: 520, dur: 0.8, gain: 0.35 }); a.noise(out, t, { filter: 'bandpass', f0: 400, f1: 1800, dur: 0.8, gain: 0.3, attack: 0.2 }); return 0.9; },
  gargoyleSpit(a, out, t) { a.noise(out, t, { filter: 'bandpass', f0: 1800, f1: 600, q: 2, dur: 0.2, gain: 0.4 }); a.tone(out, t, { f0: 300, f1: 120, dur: 0.15, gain: 0.2 }); return 0.3; },
  wingFlap(a, out, t) { a.noise(out, t, { filter: 'lowpass', f0: 500, f1: 180, dur: 0.18, gain: 0.25, attack: 0.04 }); return 0.2; },
  bruteRoar(a, out, t) {
    growl(a, out, t, { f: 62, formant: 420, dur: 1.2, gain: 0.7, dist: 20 });
    growl(a, out, t + 0.02, { f: 93, formant: 520, dur: 1.1, gain: 0.4, dist: 20 });
    return 1.3;
  },
  bruteWindup(a, out, t) { growl(a, out, t, { f: 75, formant: 450, dur: 0.8, gain: 0.55, rise: true, dist: 18 }); return 0.9; },
  bruteSnort(a, out, t) {
    a.noise(out, t, { filter: 'bandpass', f0: 500, q: 1, dur: 0.25, gain: 0.5, attack: 0.03 });
    a.noise(out, t + 0.35, { filter: 'bandpass', f0: 450, q: 1, dur: 0.3, gain: 0.55, attack: 0.03 });
    growl(a, out, t + 0.5, { f: 70, formant: 400, dur: 0.6, gain: 0.5, rise: true });
    return 1.1;
  },
  slam(a, out, t, o = {}) {
    boom(a, out, t, o.size || 1.1);
    for (let i = 0; i < 6; i++) a.noise(out, t + 0.1 + rand(0, 0.5), { filter: 'bandpass', f0: rand(300, 1500), q: 2, dur: 0.07, gain: 0.2 });
    return 1.4;
  },
  heavyStep(a, out, t, o = {}) {
    const s = o.size || 1;
    a.tone(out, t, { f0: 70 / s, f1: 28, dur: 0.35 * s, gain: 0.9 });
    a.noise(out, t, { filter: 'lowpass', f0: 500, f1: 80, dur: 0.3 * s, gain: 0.5 });
    if (o.chain) for (let i = 0; i < 3; i++) clink(a, out, t + 0.05 + i * 0.06, rand(1800, 3000), 0.04, 0.15);
    return 0.5 * s;
  },
  bruteDeath(a, out, t) { growl(a, out, t, { f: 55, formant: 380, dur: 1.6, gain: 0.7, dist: 15 }); boom(a, out, t + 0.6, 0.8); return 2; },
  spawn(a, out, t) {
    a.noise(out, t, { filter: 'lowpass', f0: 300, f1: 2200, dur: 0.7, gain: 0.45, attack: 0.25, glide: 0.6 });
    a.tone(out, t + 0.6, { f0: 90, f1: 40, dur: 0.4, gain: 0.6 });
    a.noise(out, t + 0.6, { filter: 'lowpass', f0: 2500, f1: 300, dur: 0.4, gain: 0.4 });
    return 1.1;
  },
  staggered(a, out, t) { a.tone(out, t, { f0: 660, f1: 440, dur: 0.25, gain: 0.08, type: 'triangle' }); return 0.3; },
  gloryKill(a, out, t) {
    a.noise(out, t, { filter: 'lowpass', f0: 3000, f1: 300, dur: 0.35, gain: 0.9, dist: 6 });
    a.tone(out, t, { f0: 90, f1: 30, dur: 0.5, gain: 1.0 });
    a.noise(out, t + 0.05, { filter: 'bandpass', f0: 1500, q: 1, dur: 0.2, gain: 0.4 });
    for (let i = 0; i < 4; i++) a.noise(out, t + 0.08 + i * 0.05, { filter: 'bandpass', f0: rand(1500, 3500), q: 3, dur: 0.04, gain: 0.3 }); // bone crunch
    return 0.8;
  },
  wrathCharge(a, out, t) {
    a.noise(out, t, { filter: 'bandpass', f0: 100, f1: 3000, q: 2, dur: 0.4, gain: 0.6, attack: 0.35, glide: 0.4 });
    a.tone(out, t, { type: 'sawtooth', f0: 55, f1: 440, dur: 0.4, gain: 0.25, filter: 'lowpass', ff: 1500, attack: 0.3 });
    return 0.45;
  },
  wrath(a, out, t) {
    boom(a, out, t, 1.6);
    a.tone(out, t, { type: 'sawtooth', f0: 110, f1: 27.5, dur: 1.8, gain: 0.4, filter: 'lowpass', ff: 800 });
    [146.8, 220, 293.7].forEach((f) => a.tone(out, t, { type: 'sawtooth', f0: f, dur: 2.2, attack: 0.05, gain: 0.07, filter: 'bandpass', ff: 1000, q: 2 }));
    return 2.4;
  },
  meterFull(a, out, t) { [293.7, 440, 587].forEach((f, i) => a.tone(out, t + i * 0.06, { f0: f, dur: 0.6, gain: 0.1, type: 'sawtooth', filter: 'lowpass', ff: 1800 })); return 0.8; },
  sealClose(a, out, t) {
    boom(a, out, t, 1.0);
    a.tone(out, t, { type: 'sawtooth', f0: 55, dur: 1.4, gain: 0.25, filter: 'lowpass', ff: 400, attack: 0.05 });
    a.tone(out, t, { type: 'sawtooth', f0: 58.3, dur: 1.4, gain: 0.2, filter: 'lowpass', ff: 400, attack: 0.05 });
    return 1.5;
  },
  sealOpen(a, out, t) {
    a.tone(out, t, { type: 'sawtooth', f0: 110, f1: 440, dur: 1.0, gain: 0.15, filter: 'lowpass', ff: 1200 });
    a.noise(out, t, { filter: 'highpass', f0: 1000, f1: 6000, dur: 1.0, gain: 0.2 });
    [1, 2.76, 5.4].forEach((p, i) => a.tone(out, t + 0.4, { f0: 220 * p, dur: 2 / (i + 1), gain: 0.09 / (i + 1) }));
    return 2;
  },
  gateRumble(a, out, t) {
    a.noise(out, t, { filter: 'lowpass', f0: 160, dur: 4, gain: 0.8, attack: 0.5, brown: true });
    a.tone(out, t, { f0: 35, dur: 4, gain: 0.6, attack: 0.5 });
    for (let i = 0; i < 8; i++) clink(a, out, t + 0.5 + i * 0.4, rand(400, 900), 0.05, 0.5);
    return 4.2;
  },
  // ---------------- boss ----------------
  bossStep(a, out, t) { a.tone(out, t, { f0: 55, f1: 22, dur: 0.6, gain: 1.0 }); a.noise(out, t, { filter: 'lowpass', f0: 400, f1: 60, dur: 0.5, gain: 0.7 }); for (let i = 0; i < 3; i++) clink(a, out, t + 0.05 + i * 0.08, rand(900, 1600), 0.04, 0.3); return 0.7; },
  bossRoar(a, out, t, o = {}) {
    const d = o.dur || 2.4;
    growl(a, out, t, { f: 48, formant: 340, dur: d, gain: 0.8, dist: 25, vib: 18 });
    growl(a, out, t + 0.03, { f: 72, formant: 460, dur: d * 0.95, gain: 0.5, dist: 25, vib: 25 });
    growl(a, out, t + 0.05, { f: 97, formant: 700, dur: d * 0.9, gain: 0.3, dist: 20, vib: 31 });
    a.tone(out, t, { f0: 40, f1: 30, dur: d, gain: 0.7, attack: 0.2 });
    return d + 0.2;
  },
  axeScrape(a, out, t, o = {}) {
    const d = o.dur || 0.9;
    a.noise(out, t, { filter: 'bandpass', f0: 3200, q: 8, dur: d, gain: 0.3, attack: 0.1 });
    a.noise(out, t, { filter: 'bandpass', f0: 1400, q: 5, dur: d, gain: 0.25, attack: 0.1 });
    a.tone(out, t, { f0: 2650, dur: d, gain: 0.03, attack: 0.1 });
    return d + 0.1;
  },
  axeWhoosh(a, out, t) {
    a.noise(out, t, { filter: 'bandpass', f0: 160, f1: 900, q: 1.3, dur: 0.5, gain: 0.9, attack: 0.1, glide: 0.35 });
    a.tone(out, t, { f0: 70, f1: 40, dur: 0.5, gain: 0.5, attack: 0.1 });
    return 0.6;
  },
  axeRaise(a, out, t) {
    a.noise(out, t, { filter: 'bandpass', f0: 200, f1: 600, q: 1, dur: 0.9, gain: 0.4, attack: 0.3 });
    for (let i = 0; i < 4; i++) clink(a, out, t + i * 0.15, rand(700, 1200), 0.05, 0.3);
    return 1;
  },
  chainSpin(a, out, t, o = {}) {
    const d = o.dur || 0.8;
    for (let i = 0; i < d / 0.11; i++) { a.noise(out, t + i * 0.11, { filter: 'bandpass', f0: 500, f1: 1600, q: 1, dur: 0.1, gain: 0.25, attack: 0.03 }); clink(a, out, t + i * 0.11, rand(1500, 2800), 0.04, 0.1); }
    return d;
  },
  chainThrow(a, out, t) {
    a.noise(out, t, { filter: 'bandpass', f0: 2500, f1: 600, q: 1, dur: 0.4, gain: 0.5 });
    for (let i = 0; i < 8; i++) clink(a, out, t + i * 0.03, rand(1800, 3500), 0.06, 0.12);
    return 0.6;
  },
  leap(a, out, t) { a.noise(out, t, { filter: 'lowpass', f0: 300, f1: 1500, dur: 0.6, gain: 0.5, attack: 0.1 }); growl(a, out, t, { f: 55, formant: 380, dur: 0.7, gain: 0.5, dist: 20, rise: true }); return 0.8; },
  meteor(a, out, t) {
    a.tone(out, t, { type: 'sawtooth', f0: 1800, f1: 200, dur: 0.9, gain: 0.06, filter: 'bandpass', ff: 1200 });
    a.noise(out, t, { filter: 'bandpass', f0: 2000, f1: 400, q: 1, dur: 0.9, gain: 0.25, attack: 0.3 });
    return 1;
  },
  eruption(a, out, t) { a.noise(out, t, { filter: 'lowpass', f0: 1500, f1: 400, dur: 0.8, gain: 0.6, dist: 4, attack: 0.05 }); a.tone(out, t, { f0: 80, f1: 40, dur: 0.6, gain: 0.6 }); return 0.9; },
  ventRumble(a, out, t) { a.noise(out, t, { filter: 'lowpass', f0: 200, dur: 1.1, gain: 0.4, attack: 0.4, brown: true }); return 1.2; },
  pillarCollapse(a, out, t) { boom(a, out, t, 1.5); for (let i = 0; i < 14; i++) a.noise(out, t + rand(0, 1.6), { filter: 'bandpass', f0: rand(200, 1500), q: 2, dur: 0.12, gain: 0.3 }); return 2.2; },
  transform(a, out, t) {
    a.noise(out, t, { filter: 'lowpass', f0: 100, f1: 3000, dur: 3.5, gain: 0.7, attack: 2.5, glide: 3.4 });
    a.tone(out, t, { type: 'sawtooth', f0: 30, f1: 110, dur: 3.5, gain: 0.3, filter: 'lowpass', ff: 600, attack: 2 });
    return 3.6;
  },
  bossDeath(a, out, t) {
    SFX.bossRoar(a, out, t, { dur: 3.5 });
    boom(a, out, t + 2.8, 2.0);
    return 5;
  },
  finisher(a, out, t) {
    a.noise(out, t, { filter: 'bandpass', f0: 200, f1: 4000, q: 1, dur: 0.6, gain: 0.6, attack: 0.5 });
    boom(a, out, t + 0.6, 2.2);
    a.noise(out, t + 0.6, { filter: 'lowpass', f0: 3000, f1: 200, dur: 1.2, gain: 0.9, dist: 8 });
    return 2.5;
  },
  // ---------------- ambience ----------------
  rumble(a, out, t) { a.noise(out, t, { filter: 'lowpass', f0: 120, dur: 3.5, gain: 0.6, attack: 1.0, brown: true }); a.tone(out, t, { f0: 32, dur: 3, gain: 0.3, attack: 1 }); return 3.6; },
  bell(a, out, t, o = {}) {
    const f = o.f || 98;
    [[1, 1], [2.0, 0.5], [2.76, 0.4], [5.4, 0.2], [8.93, 0.1]].forEach(([p, g]) => a.tone(out, t, { f0: f * p, dur: 5 / Math.sqrt(p), gain: 0.12 * g }));
    return 5;
  },
  scream(a, out, t) {
    const ctx = a.ctx, osc = ctx.createOscillator(); osc.type = 'sawtooth';
    const f0 = rand(380, 520);
    osc.frequency.setValueAtTime(f0, t); osc.frequency.linearRampToValueAtTime(f0 * 1.4, t + 0.4); osc.frequency.linearRampToValueAtTime(f0 * 0.7, t + 1.6);
    const vib = ctx.createOscillator(); vib.frequency.value = 6; const vg = ctx.createGain(); vg.gain.value = 18; vib.connect(vg).connect(osc.frequency);
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1000; f.Q.value = 5;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.7);
    osc.connect(f).connect(g).connect(out); osc.start(t); vib.start(t); osc.stop(t + 1.8); vib.stop(t + 1.8);
    return 1.9;
  },
  uiHover(a, out, t) { a.tone(out, t, { f0: 1200, dur: 0.05, gain: 0.03, type: 'triangle' }); return 0.1; },
  uiClick(a, out, t) { a.tone(out, t, { f0: 600, f1: 300, dur: 0.12, gain: 0.12, type: 'triangle' }); a.noise(out, t, { filter: 'bandpass', f0: 1500, q: 3, dur: 0.05, gain: 0.08 }); return 0.2; },
  uiBack(a, out, t) { a.tone(out, t, { f0: 400, f1: 200, dur: 0.12, gain: 0.1, type: 'triangle' }); return 0.2; },
  titleHit(a, out, t) { boom(a, out, t, 1.4); [73.4, 110, 146.8].forEach((f) => a.tone(out, t, { type: 'sawtooth', f0: f, dur: 3, gain: 0.08, attack: 0.02, filter: 'lowpass', ff: 700 })); return 3.2; },
};
