// LAYER I — THE GATE. Ashen Causeway → Fortress of Vigil → Chapel of Ash → The Burning Way →
// The Pit of Chains (large arena) → The Threshold → the Gatekeeper beneath the Great Gate.
import * as THREE from 'three';
import { brazier, sconce, candles, hoodedStatue, chainedGiant, gibbet, cage, stake, skullPile, banner, chain, rubble, corpse, crenellations, arch, crate, pew, spikes, lavaPool, lore, ruinedHouse } from '../world/props.js';
import { Box } from '../world/physics.js';
import { Gatekeeper } from '../game/boss/gatekeeper.js';
import { GateIntro } from './gateIntro.js';
import { mulberry32, rand, clamp } from '../core/util.js';

const ARENA = { cx: 0, cz: -460, y: 0, r: 30, lavaR: 22 };

const LORE = {
  causeway: ['THE ASHEN CAUSEWAY', 'Here the condemned were marched nine abreast, for nine hundred years. The stones remember every step. No one who crossed was ever counted again.'],
  vigil: ['FORTRESS OF VIGIL', 'The Wardens raised this keep to hold the Gate shut from without. They failed. Now it holds the living out — and what remains of the Wardens still walks its yard.'],
  chapel: ['CHAPEL OF ASH', 'Prayers were burned here, never spoken. The smoke still climbs toward a heaven that will not open. The weapon on the altar was left for whoever came next.'],
  pit: ['THE PIT OF CHAINS', 'Those who fought the Gate were thrown here to fight each other, forever. The chains are not to keep them in. They are to keep them fighting.'],
  keeper: ['THE GATEKEEPER', 'First to kneel before the Throne. First to be chained to its post. Its axe has severed a million pleas. It does not tire. It does not forgive. Strike when its blade is buried in stone. When it falters, aim for the burning heart.'],
};

export const GATE = {
  id: 'gate', name: 'THE GATE', layer: 'Layer I',
  spawn: { x: 0, y: 0, z: 4, yaw: 0 },
  killY: -40,
  nav: [-60, -500, 60, 20],
  fog: { color: 0x2c0e09, density: 0.011 },
  sky: { top: 0x100304, horizon: 0x5a1406, glow: 0xff4a10, intensity: 1.0 },
  sun: { color: 0xff8a5a, intensity: 2.5, dir: [0.55, 0.8, 0.35] },
  ambient: { sky: 0xc08070, ground: 0x5a3428, intensity: 2.4 },
  intro: { create: (game) => new GateIntro(game) },
  arena: ARENA,

  build(B, L) {
    const g = L.game, M = B.M;
    const floor = (x0, z0, x1, z1, y, mat = 'ground', opts) => B.solid(x0, y - 2, z0, x1, y, z1, mat, opts);
    const wall = (x0, z0, x1, z1, y0, y1, mat = 'stoneDark', opts) => B.solid(x0, y0, z0, x1, y1, z1, mat, opts);
    const R = mulberry32(1337);

    // ================================================================== 1. ASHEN CAUSEWAY
    floor(-6, -70, 6, 12, 0, 'stone');
    floor(-8, 8, 8, 14, 0, 'stone');
    for (let z = 4; z > -70; z -= 14) {
      B.deco(-5, -60, z - 2, 5, -2, z + 2, 'stoneDark', { noShadow: true });
      arch(B, 0, -16, z - 7, 9, 12, 3.5, 'stoneDark', { pier: 0.01, noPiers: true });
    }
    // broken parapets
    for (let z = 10; z > -68; z -= 6) {
      if (R() < 0.3) continue;
      const len = 2 + R() * 3;
      wall(-6.6, z - len, -6, z, 0, 0.6 + R() * 0.5, 'stone', { nav: false });
      if (R() < 0.75) wall(6, z - len, 6.6, z, 0, 0.6 + R() * 0.5, 'stone', { nav: false });
    }
    // statue buttresses
    for (const [side, z] of [[-1, -14], [1, -14], [-1, -32], [1, -32], [-1, -50]]) {
      const x0 = side < 0 ? -11.5 : 6, x1 = side < 0 ? -6 : 11.5;
      floor(x0, z - 2.5, x1, z + 2.5, 0, 'stone');
      B.deco(x0 + 0.5, -40, z - 2, x1 - 0.5, -2, z + 2, 'stoneDark', { noShadow: true });
      hoodedStatue(B, side * 9, 0, z, 0.7, side < 0 ? -Math.PI / 2 : Math.PI / 2, 'statue', { collide: true, eyes: true, swordMat: 'iron' });
    }
    for (const [x, z, r] of [[-5, -6, 0.3], [5.2, -24, Math.PI], [-5.2, -40, 0.2], [5.2, -58, Math.PI + 0.3]]) gibbet(B, L, x, 0, z, r + (x < 0 ? -Math.PI / 2 : Math.PI / 2), { cage: R() < 0.5 });
    brazier(B, L, -4.5, 0, 8, 1.1); brazier(B, L, 4.5, 0, 8, 1.1);
    brazier(B, L, -4.8, 0, -66, 1.2); brazier(B, L, 4.8, 0, -66, 1.2);
    rubble(B, 2, 0, -36, 7, 2, 0.5, 'stone', 21, true);
    rubble(B, -3, 0, -20, 5, 1.5, 0.4, 'stone', 22, false);
    for (let i = 0; i < 7; i++) corpse(B, rand(-4, 4), 0, rand(-65, 0), rand(0, 6), i + 3);
    skullPile(B, 4, 0, -12, 14, 0.9, 5);
    lore(B, -4.2, 0, 1, -Math.PI / 2);
    L.lore('causeway', -3.6, 1, 1, ...LORE.causeway);
    // secret ledge (sprint-jump across the gap) with the Ember Heart
    floor(12.5, -57, 17.5, -50, 0, 'stone');
    B.deco(13, -30, -56.5, 17, -2, -50.5, 'stoneDark', { noShadow: true });
    candles(B, L, 16.2, 0, -51.5, 7, 4);
    skullPile(B, 16.3, 0, -55.6, 10, 0.6, 9);
    L.pickup('relic', 14.8, 0, -53.5, { relic: 'ember', id: 'relic_ember' });
    L.trigger([12.5, -2, -57, 17.5, 4, -50], () => L.secret('ledge'), { id: 'sec_ledge' });
    L.pickup('shells', 3.5, 0, -28); L.pickup('health', -3.5, 0, -44); L.pickup('health', -9, 0, -32);

    // encounter 1 — first blood on the causeway
    L.encounter({ id: 'causeway', openSeals: ['gate1'], next: 'Enter the fortress gate', waves: [
      { spawns: [{ type: 'thrall', x: -3, z: -50 }, { type: 'thrall', x: 3, z: -52, delay: 0.3 }, { type: 'thrall', x: 0, z: -58, delay: 0.6 }], advanceAt: 1 },
      { spawns: [{ type: 'thrall', x: -3, z: -62 }, { type: 'acolyte', x: 0, z: -66, delay: 0.5 }, { type: 'thrall', x: 4, z: -60, delay: 1 }] },
    ], onComplete: () => g.hud.notify('THE PORTCULLIS RISES', 'gold') });
    L.trigger([-12, -5, -34, 12, 10, -26], () => L.startEncounter('causeway'), { id: 'enc_causeway' });

    // ================================================================== 2. FORTRESS OF VIGIL
    // outer wall + gatehouse
    wall(-46, -76, -4, -70, -40, 16); wall(4, -76, 46, -70, -40, 16); B.deco(-48, -90, -500 + 88, 48, -14, -76, 'rock', { noShadow: true }); wall(-4, -76, 4, -70, 9, 16);
    wall(-16, -79, -6, -67, -40, 26, 'stone'); wall(6, -79, 16, -67, -40, 26, 'stone');
    crenellations(B, -46, -70.4, -16, -70.4, 16, 1.4, 0.8, 'stoneDark'); crenellations(B, 16, -70.4, 46, -70.4, 16, 1.4, 0.8, 'stoneDark');
    for (const sx of [-1, 1]) { crenellations(B, sx * 6, -67.2, sx * 16, -67.2, 26, 1.6, 0.8, 'stone'); B.geom(B.g('cone8', () => new THREE.ConeGeometry(1, 1, 8)), sx * 11, 30, -73, 0, Math.PI / 8, 0, 6.5, 8, 6.5, 'stoneDark'); }
    arch(B, 0, 0, -69.6, 8, 9.6, 1.2, 'stone', { pier: 1.0 });
    for (let i = 0; i < 7; i++) B.deco(-3.6 + i * 1.2, 8.1, -73.2, -3.4 + i * 1.2, 9, -72.8, 'iron');
    banner(B, -11, 20, -66.9, 4, 9, 0); banner(B, 11, 20, -66.9, 4, 9, 0);
    sconce(B, L, -5.5, 4.5, -69.5, 0); sconce(B, L, 5.5, 4.5, -69.5, 0);
    L.seal('gate1', -4, 0, -70.6, 4, 9, -70.2, true);
    // courtyard
    floor(-36, -144, 36, -70, 0, 'ground');
    wall(-36, -108, -32, -76, 0, 14); wall(-36, -140, -32, -112, 0, 14); wall(-36, -112, -32, -108, 5, 14);
    wall(32, -140, 36, -76, 0, 14);
    wall(-36, -144, -4, -140, 0, 14); wall(4, -144, 36, -140, 0, 14); wall(-4, -144, 4, -140, 8, 14);
    crenellations(B, -36, -142, 36, -142, 14, 1.2, 0.8);
    arch(B, 0, 0, -139.6, 8, 8.6, 1.0, 'stone', { pier: 0.8 });
    // east rampart + Judgement
    B.stairs(27, -84, 32, -96, 0, 6, 'z-', 12, 'stone');
    wall(27, -132, 32, -96, 0, 6, 'stone');
    for (let z = -100; z > -132; z -= 6) B.deco(26.6, 0, z - 1.5, 27, 5.6, z, 'stoneDark');
    L.pickup('weapon', 29.5, 6, -127, { weapon: 'judgement', id: 'w_judgement' });
    L.pickup('slugs', 29.5, 6, -120, { id: 'slugs_rampart' });
    brazier(B, L, 30.5, 6, -131, 0.9);
    // houses and set dressing
    ruinedHouse(B, L, -27, -98, -15, -86, 7, { doors: [{ side: 'n', at: 6, w: 3 }, { side: 'e', at: 6, w: 3 }], seed: 3 });
    ruinedHouse(B, L, 10, -118, 22, -104, 7, { doors: [{ side: 'w', at: 7, w: 3 }, { side: 's', at: 4, w: 3 }], seed: 8 });
    ruinedHouse(B, L, -24, -134, -12, -120, 6, { doors: [{ side: 'e', at: 7, w: 3 }, { side: 'n', at: 5, w: 3 }], seed: 11 });
    hoodedStatue(B, 0, 0, -108, 0.85, 0, 'statue', { collide: true, eyes: true, swordMat: 'iron' });
    for (const [x, z] of [[-8, -88], [8, -88], [-8, -128], [8, -128], [-28, -80], [24, -80], [-28, -136], [20, -136]]) brazier(B, L, x, 0, z, 1.0);
    gibbet(B, L, 14, 0, -92, Math.PI / 2); gibbet(B, L, -10, 0, -114, -Math.PI / 2, { cage: false });
    for (let i = 0; i < 6; i++) stake(B, -30 + i * 1.6, 0, -84 - (i % 2) * 1.2, 3.5 + R(), i % 3 !== 0, i + 2);
    for (let i = 0; i < 4; i++) cage(B, 24 - i * 2.2, 1.0, -137.5, 1.0, i % 2 === 0);
    crate(B, 22, 0, -98, 1.2, 0.2); crate(B, 23.4, 0, -97, 1.0, 0.7); crate(B, 22.6, 1.2, -97.6, 0.9, 0.4, false);
    crate(B, -6, 0, -134, 1.2, 0.5); crate(B, -4.5, 0, -135, 1.0, 1.2);
    rubble(B, 12, 0, -128, 8, 2.5, 0.6, 'stoneDark', 31, true);
    rubble(B, -14, 0, -104, 6, 2, 0.5, 'stoneDark', 32, true);
    for (let i = 0; i < 10; i++) corpse(B, rand(-28, 24), 0, rand(-136, -80), rand(0, 6), i + 40);
    skullPile(B, -30, 0, -126, 20, 1.2, 12);
    for (const z of [-90, -110, -130]) { banner(B, -31.9, 11, z, 3, 7, -Math.PI / 2); banner(B, 31.9, 11, z, 3, 7, Math.PI / 2); }
    lore(B, -6, 0, -81, 0); L.lore('vigil', -6, 1, -81.6, ...LORE.vigil);
    L.pickup('shells', -20, 0, -100); L.pickup('health', 16, 0, -110); L.pickup('shells', -18, 0, -127); L.pickup('health', 4, 0, -136);
    L.seal('gatehouse', -4, 0, -76.6, 4, 9, -76.2);
    L.seal('courtN', -4, 0, -140.2, 4, 8, -139.8, true);
    L.encounter({ id: 'courtyard', seals: ['gatehouse'], openSeals: ['courtN'], next: 'Take the north gate', waves: [
      { spawns: [{ type: 'thrall', x: -10, z: -100 }, { type: 'thrall', x: 10, z: -96, delay: 0.3 }, { type: 'thrall', x: -4, z: -122, delay: 0.6 }, { type: 'thrall', x: 6, z: -121, delay: 0.9 }, { type: 'acolyte', x: 0, z: -132, delay: 1.2 }], advanceAt: 1 },
      { spawns: [{ type: 'acolyte', x: -20, z: -110 }, { type: 'acolyte', x: 22, z: -124, delay: 0.4 }, { type: 'thrall', x: 0, z: -98, delay: 0.8 }, { type: 'thrall', x: -14, z: -128, delay: 1.1 }, { type: 'thrall', x: 17, z: -90, delay: 1.4 }], advanceAt: 1 },
      { spawns: [{ type: 'gargoyle', x: -10, y: 7, z: -112 }, { type: 'gargoyle', x: 12, y: 7, z: -112, delay: 0.5 }, { type: 'thrall', x: 0, z: -130, delay: 1 }, { type: 'thrall', x: -6, z: -92, delay: 1.3 }] },
    ], onComplete: () => g.hud.notify('THE NORTHERN SEAL BREAKS', 'gold') });
    L.trigger([-32, -5, -92, 27, 10, -84], () => L.startEncounter('courtyard'), { id: 'enc_courtyard' });
    L.checkpoint('courtyard', [-4, -1, -147, 4, 6, -141], { x: 0, y: 0, z: -143, yaw: 0 });
    // secret crypt behind the cracked west wall
    floor(-48, -118, -36, -102, 0, 'tiles');
    wall(-50, -120, -36, -118, 0, 6); wall(-50, -102, -36, -100, 0, 6); wall(-50, -118, -48, -102, 0, 6);
    B.solid(-50, 5, -120, -36, 6, -100, 'stoneDark', { nav: false });
    L.breakable('crypt', -36, 0, -112, -32, 5, -108, { hp: 60, onBreak: () => L.secret('crypt') });
    B.solid(-47, 0, -111.5, -44, 1.1, -108.5, 'stone'); B.deco(-47.2, 1.1, -111.7, -43.8, 1.35, -108.3, 'stoneDark');
    candles(B, L, -46, 1.35, -110, 6, 14); candles(B, L, -38, 0, -116, 5, 15); candles(B, L, -38, 0, -104, 5, 16);
    skullPile(B, -47, 0, -116, 18, 1, 17); skullPile(B, -47, 0, -104, 18, 1, 18);
    L.pickup('relic', -41, 0, -110, { relic: 'hoof', id: 'relic_hoof' });
    L.pickup('healthBig', -38.5, 0, -114.5, { id: 'hb_crypt' });
    L.pickup('shells', -38.5, 0, -105.5, { id: 'sh_crypt' });

    // ================================================================== 3. CHAPEL OF ASH
    floor(-6, -154, 6, -144, 0, 'tiles');
    wall(-6, -150, -4, -144, 0, 8); wall(4, -150, 6, -144, 0, 8); B.solid(-6, 8, -150, 6, 10, -144, 'stoneDark', { nav: false });
    floor(-24, -210, 24, -150, 0, 'tiles');
    wall(-24, -154, -4, -150, 0, 20); wall(4, -154, 24, -150, 0, 20); wall(-4, -154, 4, -150, 8, 20);
    wall(-24, -196, -20, -154, 0, 20); wall(-24, -210, -20, -200, 0, 20); wall(-24, -200, -20, -196, 5, 20);
    wall(20, -210, 24, -154, 0, 20);
    wall(-24, -210, -3, -206, 0, 20); wall(3, -210, 24, -206, 0, 20); wall(-3, -210, 3, -206, 7, 20);
    B.solid(-24, 20, -210, 24, 21.5, -150, 'stoneDark', { nav: false });
    for (const z of [-162, -172, -182, -192]) { B.pillar(-11, z, 0, 20, 1.2, 'stone', { trim: true }); B.pillar(11, z, 0, 20, 1.2, 'stone', { trim: true }); }
    // ribbed vault suggestion
    for (const z of [-162, -172, -182, -192]) arch(B, 0, 0, z, 20, 19.5, 1.2, 'stone', { noPiers: true, pier: 1.0 });
    // side galleries
    for (const sx of [-1, 1]) {
      const a = sx < 0 ? -20 : 15.5, b = sx < 0 ? -15.5 : 20;
      B.stairs(a, -154, b, -160, 0, 4.5, 'z-', 9, 'stone');
      wall(a, -194, b, -160, 0, 4.5, 'stone');
      const ex = sx < 0 ? -15.5 : 15.5;
      for (let z = -164; z > -192; z -= 4) wall(ex - 0.3, z - 2.2, ex + 0.3, z, 4.5, 5.5, 'stoneDark', { nav: false });
      for (let z = -165; z > -195; z -= 10) sconce(B, L, sx * 19.8, 8, z, sx < 0 ? -Math.PI / 2 : Math.PI / 2);
      for (let z = -158; z > -204; z -= 11) {
        const x0 = sx < 0 ? -20.05 : 19.75, x1 = sx < 0 ? -19.75 : 20.05, xi = sx < 0 ? -19.7 : 19.5, xo = sx < 0 ? -19.5 : 19.7;
        B.deco(x0, 9, z - 3, x1, 17, z, 'glass', { noShadow: true });
        for (let k = 1; k < 3; k++) B.deco(xi, 9, z - 3 + k, xo, 17, z - 3 + k + 0.12, 'iron', { noShadow: true });
        for (let k = 1; k < 4; k++) B.deco(xi, 9 + k * 2, z - 3, xo, 9.12 + k * 2, z, 'iron', { noShadow: true });
      }
    }
    for (let z = -160; z > -184; z -= 3) { pew(B, -5.5, 0, z, 6.5, 0, R() < 0.3); pew(B, 5.5, 0, z, 6.5, 0, R() < 0.3); }
    // dais & altar
    wall(-8, -196, 8, -186, 0, 1.2, 'stone');
    B.stairs(-4, -183, 4, -186, 0, 1.2, 'z-', 2, 'stone');
    wall(-1.8, -194, 1.8, -192, 1.2, 2.4, 'stoneDark');
    B.deco(-2, 2.4, -194.2, 2, 2.6, -191.8, 'gold');
    candles(B, L, -1.2, 2.6, -193, 6, 41); candles(B, L, 1.2, 2.6, -193, 6, 42);
    candles(B, L, -6.5, 1.2, -189, 5, 43); candles(B, L, 6.5, 1.2, -189, 5, 44);
    hoodedStatue(B, -7.5, 0, -203, 0.9, Math.PI, 'statue', { collide: true, eyes: true, swordMat: 'iron' });
    hoodedStatue(B, 7.5, 0, -203, 0.9, Math.PI, 'statue', { collide: true, eyes: true, swordMat: 'iron' });
    B.deco(-5, 9, -206.05, 5, 18, -205.8, 'glass', { noShadow: true });
    for (let k = 1; k < 5; k++) B.deco(-5 + k * 2 - 0.08, 9, -205.8, -5 + k * 2 + 0.08, 18, -205.6, 'iron', { noShadow: true });
    for (let k = 1; k < 4; k++) B.deco(-5, 9 + k * 2.25 - 0.08, -205.8, 5, 9 + k * 2.25 + 0.08, -205.6, 'iron', { noShadow: true });
    B.geom(new THREE.TorusGeometry(2.2, 0.14, 6, 24), 0, 13.5, -205.55, 0, 0, 0, 1, 1, 1, 'gold');
    arch(B, 0, 0, -205.6, 6, 7.4, 0.8, 'stone', { pier: 0.6 });
    for (const [x, z] of [[-14, -156], [14, -156], [-5, -199], [5, -199]]) brazier(B, L, x, 0, z, 0.9);
    L.lights.add(0, 14, -205, 0xff3018, 30, 26, 0.1);
    for (let i = 0; i < 6; i++) corpse(B, rand(-14, 14), 0, rand(-185, -158), rand(0, 6), i + 70);
    banner(B, -9, 16, -205.7, 3, 8, 0); banner(B, 9, 16, -205.7, 3, 8, 0);
    lore(B, 8, 0, -158, Math.PI / 2); L.lore('chapel', 7.4, 1, -158, ...LORE.chapel);
    L.pickup('weapon', 0, 1.2, -189.5, { weapon: 'abyssal', id: 'w_abyssal', onPick: () => L.startEncounter('chapel') });
    L.pickup('cells', 3, 1.2, -189.5, { id: 'cells_altar' });
    L.pickup('shells', -17.7, 4.5, -170); L.pickup('health', 17.7, 4.5, -170); L.pickup('shells', 9, 0, -200); L.pickup('health', -9, 0, -200);
    L.seal('chapelS', -4, 0, -154.4, 4, 8, -154);
    L.seal('chapelN', -3, 0, -206.2, 3, 7, -205.8, true);
    L.encounter({ id: 'chapel', seals: ['chapelS'], openSeals: ['chapelN'], next: 'Leave by the door behind the altar', waves: [
      { spawns: [{ type: 'thrall', x: -6, z: -168 }, { type: 'thrall', x: 6, z: -168, delay: 0.2 }, { type: 'thrall', x: -6, z: -178, delay: 0.4 }, { type: 'thrall', x: 6, z: -178, delay: 0.6 }, { type: 'acolyte', x: -17.7, y: 4.5, z: -176, delay: 0.8 }, { type: 'acolyte', x: 17.7, y: 4.5, z: -182, delay: 1.0 }], advanceAt: 1 },
      { spawns: [{ type: 'brute', x: 0, z: -164 }, { type: 'thrall', x: -12, z: -198, delay: 0.6 }, { type: 'thrall', x: 12, z: -198, delay: 0.9 }], advanceAt: 0 },
      { spawns: [{ type: 'gargoyle', x: -6, y: 9, z: -176 }, { type: 'gargoyle', x: 6, y: 9, z: -184, delay: 0.4 }, { type: 'acolyte', x: -17.7, y: 4.5, z: -190, delay: 0.8 }, { type: 'acolyte', x: 17.7, y: 4.5, z: -166, delay: 1.1 }, { type: 'thrall', x: 0, z: -175, delay: 1.4 }] },
    ], onComplete: () => g.hud.notify('THE WAY NORTH IS OPEN', 'gold') });
    L.checkpoint('chapel', [-3, -1, -214, 3, 6, -208], { x: 0, y: 0, z: -211, yaw: 0 });
    // secret ossuary
    floor(-34, -204, -24, -192, 0, 'tiles');
    wall(-36, -206, -24, -204, 0, 6); wall(-36, -192, -24, -190, 0, 6); wall(-36, -204, -34, -192, 0, 6);
    B.solid(-36, 5, -206, -24, 6, -190, 'stoneDark', { nav: false });
    L.breakable('ossuary', -24, 0, -200, -20, 5, -196, { hp: 70, onBreak: () => L.secret('ossuary') });
    for (let i = 0; i < 6; i++) skullPile(B, -33 + (i % 3) * 4, 0, i < 3 ? -203 : -193, 22, 1.0, 60 + i);
    candles(B, L, -29, 0, -194, 7, 61); candles(B, L, -29, 0, -202.5, 7, 62);
    L.pickup('relic', -30, 0, -198, { relic: 'knuckle', id: 'relic_knuckle' });
    L.pickup('slugs', -26.5, 0, -194, { id: 'sl_oss' }); L.pickup('healthBig', -26.5, 0, -202, { id: 'hb_oss' });

    // ================================================================== 4. THE BURNING WAY
    floor(-5, -216, 5, -206, 0, 'tiles');
    wall(-5, -216, -3, -210, 0, 7); wall(3, -216, 5, -210, 0, 7); B.solid(-5, 7, -216, 5, 8, -210, 'stoneDark', { nav: false });
    B.stairs(-5, -242, 5, -216, -12, 0, 'z+', 24, 'stone');
    wall(-10, -242, -5, -216, -14, 6, 'rock'); wall(5, -242, 10, -216, -14, 6, 'rock');
    floor(-14, -302, 14, -242, -12, 'ground');
    lavaPool(B, L, -24, -300, -14, -244, -12.6, 40); lavaPool(B, L, 14, -300, 24, -244, -12.6, 40);
    wall(-32, -302, -24, -238, -16, 12, 'rock'); wall(24, -302, 32, -238, -16, 12, 'rock');
    wall(-24, -244, -10, -238, -16, 6, 'rock'); wall(10, -244, 24, -238, -16, 6, 'rock');
    wall(-20, -268, -16, -262, -15, -7.5, 'rock'); wall(16, -284, 20, -278, -15, -7.5, 'rock');
    wall(-19, -290, -15, -286, -15, -9, 'rock');
    for (const [x, z] of [[-12, -248], [12, -248], [-12, -296], [12, -296]]) brazier(B, L, x, -12, z, 1.1);
    for (let i = 0; i < 8; i++) stake(B, rand(-12, 12), -12, rand(-292, -252), 4 + R() * 2, R() < 0.6, i + 90);
    rubble(B, -5, -12, -262, 8, 2.2, 0.7, 'rock', 91, true); rubble(B, 6, -12, -280, 8, 2.2, 0.7, 'rock', 92, true);
    skullPile(B, 8, -12, -258, 16, 1, 93); skullPile(B, -8, -12, -288, 16, 1, 94);
    L.pickup('shells', -8, -12, -252); L.pickup('cells', 8, -12, -270); L.pickup('health', -10, -12, -284); L.pickup('slugs', 10, -12, -292);
    L.encounter({ id: 'burning', waves: [
      { spawns: [{ type: 'gargoyle', x: -6, y: -5, z: -270 }, { type: 'gargoyle', x: 6, y: -5, z: -276, delay: 0.4 }, { type: 'acolyte', x: -18, y: -7.5, z: -265, delay: 0.6 }, { type: 'acolyte', x: 18, y: -7.5, z: -281, delay: 0.8 }], advanceAt: 1 },
      { spawns: [{ type: 'thrall', x: -4, z: -286 }, { type: 'thrall', x: 4, z: -288, delay: 0.3 }, { type: 'thrall', x: 0, z: -294, delay: 0.6 }, { type: 'gargoyle', x: 0, y: -4, z: -290, delay: 1 }] },
    ] });
    L.trigger([-14, -16, -252, 14, 0, -246], () => L.startEncounter('burning'), { id: 'enc_burning' });
    L.checkpoint('pit', [-6, -14, -300, 6, -6, -296], { x: 0, y: -12, z: -297, yaw: 0 });

    // ================================================================== 5. THE PIT OF CHAINS
    const PY = -12;
    floor(-32, -364, 32, -302, PY, 'stoneDark');
    wall(-32, -306, -4, -302, PY, PY + 18); wall(4, -306, 32, -302, PY, PY + 18); wall(-4, -306, 4, -302, PY + 9, PY + 18);
    wall(-32, -364, -4, -360, PY, PY + 18); wall(4, -364, 32, -360, PY, PY + 18); wall(-4, -364, 4, -360, PY + 9, PY + 18);
    wall(-32, -360, -28, -306, PY, PY + 18); wall(28, -360, 32, -306, PY, PY + 18);
    for (const [x0, z0] of [[-28, -312], [22, -312], [-28, -360], [22, -360]]) wall(x0, z0, x0 + 6, z0 + 6, PY, PY + 22, 'stone');
    for (const sx of [-1, 1]) for (let z = -316; z > -356; z -= 8) { B.deco(sx * 28 - (sx > 0 ? 0.4 : 0), PY, z - 0.8, sx * 28 + (sx < 0 ? 0.4 : 0), PY + 16, z + 0.8, 'stone'); sconce(B, L, sx * 27.9, PY + 5, z - 4, sx < 0 ? -Math.PI / 2 : Math.PI / 2); }
    arch(B, 0, PY, -302.4, 8, 9.6, 1.0, 'stone', { pier: 0.8 }); arch(B, 0, PY, -360.4, 8, 9.6, 1.0, 'stone', { pier: 0.8 });
    // central dais and cover
    wall(-6, -339, 6, -327, PY, PY + 1.2, 'stone');
    B.stairs(-3, -327, 3, -324, PY, PY + 1.2, 'z-', 2, 'stone'); B.stairs(-3, -342, 3, -339, PY, PY + 1.2, 'z+', 2, 'stone');
    hoodedStatue(B, 0, PY + 1.2, -333, 0.6, Math.PI, 'statue', { collide: true, eyes: true, swordMat: 'iron' });
    for (const [x, z] of [[-14, -319], [14, -319], [-14, -347], [14, -347]]) { B.pillar(x, z, PY, 16, 1.5, 'stone', { trim: true }); chain(B, x, PY + 15, z, 0, PY + 9, -333, 0.18, 'iron'); }
    lavaPool(B, L, -24, -342, -19, -324, PY - 0.5, 40); lavaPool(B, L, 19, -342, 24, -324, PY - 0.5, 40);
    for (const [x, z, w, d] of [[-10, -312, 4, 1], [10, -354, 4, 1], [-8, -352, 1, 4], [9, -314, 1, 4]]) wall(x - w / 2, z - d / 2, x + w / 2, z + d / 2, PY, PY + 1.5, 'stoneDark');
    for (const [x, z] of [[-24, -316], [24, -316], [-24, -350], [24, -350]]) brazier(B, L, x, PY, z, 1.2);
    for (let i = 0; i < 6; i++) cage(B, -20 + i * 8, PY + 12, -305.5, 1.1, i % 2 === 1);
    for (let i = 0; i < 12; i++) corpse(B, rand(-24, 24), PY, rand(-356, -310), rand(0, 6), i + 120);
    lore(B, -7, PY, -308, 0); L.lore('pit', -7, PY + 1, -308.6, ...LORE.pit);
    L.pickup('shells', -24, PY, -333, { respawn: 30 }); L.pickup('shells', 24, PY, -333, { respawn: 30 });
    L.pickup('health', -18, PY, -312, { respawn: 30 }); L.pickup('health', 18, PY, -354, { respawn: 30 });
    L.pickup('cells', 18, PY, -312, { respawn: 35 }); L.pickup('slugs', -18, PY, -354, { respawn: 35 });
    L.pickup('healthBig', 0, PY + 1.2, -328.5, { respawn: 45 });
    L.seal('pitS', -4, PY, -306.4, 4, PY + 9, -306);
    L.seal('pitN', -4, PY, -360.2, 4, PY + 9, -359.8, true);
    L.encounter({ id: 'pit', seals: ['pitS'], openSeals: ['pitN'], next: 'Go through the north gate', waves: [
      { spawns: [{ type: 'thrall', x: -12, z: -326 }, { type: 'thrall', x: 12, z: -326, delay: 0.2 }, { type: 'thrall', x: -12, z: -340, delay: 0.4 }, { type: 'thrall', x: 12, z: -340, delay: 0.6 }, { type: 'thrall', x: 0, z: -350, delay: 0.8 }, { type: 'acolyte', x: -20, z: -352, delay: 1 }, { type: 'acolyte', x: 20, z: -352, delay: 1.2 }], advanceAt: 2 },
      { spawns: [{ type: 'brute', x: 0, z: -352 }, { type: 'gargoyle', x: -12, y: PY + 8, z: -333, delay: 0.5 }, { type: 'gargoyle', x: 12, y: PY + 8, z: -333, delay: 0.8 }, { type: 'thrall', x: -20, z: -320, delay: 1.1 }, { type: 'thrall', x: 20, z: -320, delay: 1.4 }], advanceAt: 1 },
      { spawns: [{ type: 'brute', x: -16, z: -344 }, { type: 'acolyte', x: -19, z: -315, delay: 0.4 }, { type: 'acolyte', x: 19, z: -315, delay: 0.6 }, { type: 'acolyte', x: 0, z: -355, delay: 0.8 }, { type: 'thrall', x: 8, z: -320, delay: 1.0 }, { type: 'thrall', x: -8, z: -320, delay: 1.2 }, { type: 'thrall', x: 16, z: -346, delay: 1.4 }], advanceAt: 1 },
      { spawns: [{ type: 'brute', x: -14, z: -352 }, { type: 'brute', x: 14, z: -352, delay: 0.8 }, { type: 'gargoyle', x: -10, y: PY + 9, z: -320, delay: 1.2 }, { type: 'gargoyle', x: 10, y: PY + 9, z: -320, delay: 1.5 }] },
    ], onComplete: () => { g.hud.notify('THE PIT FALLS SILENT', 'gold'); } });
    L.trigger([-28, PY - 2, -316, 28, PY + 8, -310], () => L.startEncounter('pit'), { id: 'enc_pit' });

    // ================================================================== 6. THE THRESHOLD
    B.stairs(-5, -364, 5, -388, PY, 0, 'z-', 24, 'stone');
    wall(-10, -388, -5, -364, -14, 9); wall(5, -388, 10, -364, -14, 9);
    for (let z = -368; z > -388; z -= 6) { sconce(B, L, -4.9, z * 0 + (-12 + (-(z + 364) / 24) * 12) + 3, z, -Math.PI / 2); sconce(B, L, 4.9, (-12 + (-(z + 364) / 24) * 12) + 3, z, Math.PI / 2); }
    floor(-16, -416, 16, -388, 0, 'tiles');
    wall(-16, -412, -12, -388, 0, 14); wall(12, -412, 16, -388, 0, 14);
    wall(-16, -416, -5, -412, 0, 18); wall(5, -416, 16, -412, 0, 18); wall(-5, -416, 5, -412, 12, 18);
    arch(B, 0, 0, -411.6, 10, 12.4, 1.2, 'stone', { pier: 1.0 });
    for (const [x, z] of [[-10, -391], [10, -391], [-10, -409], [10, -409]]) brazier(B, L, x, 0, z, 1.1, { color: 0xff4a18 });
    hoodedStatue(B, -9.5, 0, -400, 0.8, -Math.PI / 2, 'statue', { collide: true, eyes: true, swordMat: 'iron' });
    hoodedStatue(B, 9.5, 0, -400, 0.8, Math.PI / 2, 'statue', { collide: true, eyes: true, swordMat: 'iron' });
    lore(B, -4, 0, -395, -Math.PI / 4); L.lore('keeper', -3.6, 1, -395.4, ...LORE.keeper);
    L.pickup('healthBig', 4, 0, -396, { id: 'hb_thr' }); L.pickup('shells', 5, 0, -404, { id: 'sh_thr' });
    L.pickup('slugs', -5, 0, -404, { id: 'sl_thr' }); L.pickup('cells', 0, 0, -406, { id: 'ce_thr' });
    L.checkpoint('gate', [-5, -1, -393, 5, 6, -389], { x: 0, y: 0, z: -391, yaw: 0 });
    // bridge to the arena
    floor(-5, -431, 5, -416, 0, 'stone');
    wall(-5.6, -430, -5, -416, 0, 1.0, 'stone', { nav: false }); wall(5, -430, 5.6, -416, 0, 1.0, 'stone', { nav: false });
    B.deco(-4, -60, -428, 4, -2, -418, 'stoneDark', { noShadow: true });

    // ================================================================== 7. THE GATEKEEPER'S ARENA
    const A = ARENA;
    B.solid(A.cx - 31, A.y - 3, A.cz - 31, A.cx + 31, A.y, A.cz + 31, null, { invisible: true });
    B.geom(B.g('cyl64', () => new THREE.CylinderGeometry(1, 1, 1, 64)), A.cx, A.y - 1.5, A.cz, 0, 0, 0, 31.5, 3, 31.5, 'tiles', { worldUV: true });
    B.geom(B.g('cone32', () => new THREE.ConeGeometry(1, 1, 32)), A.cx, A.y - 33, A.cz, Math.PI, 0, 0, 31, 60, 31, 'rock', { worldUV: true, noShadow: true });
    const ring = (r0, r1, y, mat) => B.geom(new THREE.RingGeometry(r0, r1, 64, 1).rotateX(-Math.PI / 2), A.cx, A.y + y, A.cz, 0, 0, 0, 1, 1, 1, mat);
    ring(7.5, 8.2, 0.02, 'runeGlow'); ring(A.lavaR - 0.4, A.lavaR, 0.02, 'runeGlow'); ring(13, 13.3, 0.015, 'gold');
    // parapet (gap at the entrance, facing +z)
    const N = 60;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const dx = Math.sin(a), dz = Math.cos(a);
      if (dz > 0.985) continue;
      const x = A.cx + dx * 31.4, z = A.cz + dz * 31.4;
      B.collider(x - 1.3, A.y, z - 1.3, x + 1.3, A.y + 3.4, z + 1.3, { nav: false });
      B.collider(x - 1.3, A.y + 3.4, z - 1.3, x + 1.3, A.y + 45, z + 1.3, { nav: false, playerOnly: true, blocksShots: false });
      B.decoT(3.4, 3.2, 1.4, x, A.y + 1.6, z, 0, a, 0, 'stoneDark');
      if (i % 2 === 0) B.decoT(1.4, 1.4, 1.6, x, A.y + 3.9, z, 0, a, 0, 'stone');
      if (i % 10 === 5) { brazier(B, L, A.cx + dx * 29.2, A.y, A.cz + dz * 29.2, 1.3, { color: 0xff4a18, noCollide: false }); }
    }
    // standing pillars (diagonals) and collapsing pillars (cardinals)
    A.pillars = [];
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2, x = A.cx + Math.sin(a) * 19, z = A.cz + Math.cos(a) * 19;
      if (k % 2 === 1) { B.pillar(x, z, A.y, 22, 1.5, 'stone', { trim: true }); continue; }
      if (k === 0) continue; // keep the entrance sightline to the Gatekeeper clear
      const grp = new THREE.Group(); grp.position.set(x, A.y, z);
      const sh = new THREE.Mesh(B.g('cyl8', () => new THREE.CylinderGeometry(1, 1, 1, 8)), M.stone); sh.scale.set(1.3, 15, 1.3); sh.position.y = 7.5; grp.add(sh);
      const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.0, 3.2), M.stoneDark); base.position.y = 0.5; grp.add(base);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.0, 3.4), M.stone); cap.position.y = 15; grp.add(cap);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.2, 3.45), M.gold); trim.position.y = 14.4; grp.add(trim);
      grp.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      g.scene.add(grp);
      const box = B.collider(x - 1.4, A.y, z - 1.4, x + 1.4, A.y + 15.5, z + 1.4);
      const ix = -Math.sin(a), iz = -Math.cos(a); // inward direction
      const ex = x + ix * 14.5, ez = z + iz * 14.5;
      const fallen = B.collider(Math.min(x, ex) - 1.3, A.y, Math.min(z, ez) - 1.3, Math.max(x, ex) + 1.3, A.y + 1.5, Math.max(z, ez) + 1.3, { active: false });
      A.pillars.push({ grp, box, fallen, x, z, ix, iz, t: -1 });
    }
    A.vents = [];
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + Math.PI / 6, x = A.cx + Math.sin(a) * 12.5, z = A.cz + Math.cos(a) * 12.5;
      A.vents.push({ x, z });
      B.geom(B.g('cyl12', () => new THREE.CylinderGeometry(1, 1, 1, 12)), x, A.y + 0.02, z, 0, 0, 0, 1.8, 0.06, 1.8, 'ember');
      for (let i = -2; i <= 2; i++) B.deco(x - 1.9, A.y, z + i * 0.7 - 0.12, x + 1.9, A.y + 0.12, z + i * 0.7 + 0.12, 'iron');
      L.fx.addEmitter({ type: 'embers', x, y: A.y + 0.2, z, w: 1.2, d: 1.2, rate: 3, enabled: true, range: 80 });
    }
    A.spawnPoints = [0, 1, 2, 3].map((k) => { const a = (k / 4) * Math.PI * 2 + Math.PI / 4; return { x: A.cx + Math.sin(a) * 24, z: A.cz + Math.cos(a) * 24 }; });
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4, x = A.cx + Math.sin(a) * 13, z = A.cz + Math.cos(a) * 13;
      L.pickup(['shells', 'health', 'cells', 'slugs'][k], x, A.y, z, { respawn: 22 });
    }
    L.pickup('health', A.cx - 6, A.y, A.cz + 6, { respawn: 25 }); L.pickup('shells', A.cx + 6, A.y, A.cz - 6, { respawn: 25 });
    skullPile(B, A.cx, A.y, A.cz - 25, 30, 2.5, 140);
    // lava ring that rises in phase 3 (dynamic mesh)
    const lavaMat = M.lava.clone(); lavaMat.transparent = true; lavaMat.opacity = 0; lavaMat.userData.scroll = true;
    const lavaGeo = new THREE.RingGeometry(A.lavaR, 31.2, 72, 2).rotateX(-Math.PI / 2);
    { const uv = lavaGeo.attributes.uv, pos = lavaGeo.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / 14, pos.getZ(i) / 14); }
    A.lavaMesh = new THREE.Mesh(lavaGeo, lavaMat); A.lavaMesh.position.set(A.cx, A.y + 0.07, A.cz); A.lavaMesh.visible = false; A.lavaMesh.renderOrder = 2;
    g.scene.add(A.lavaMesh);
    A.lavaEmit = L.fx.addEmitter({ type: 'lavaSmoke', x: A.cx, y: A.y + 0.3, z: A.cz, w: 26, d: 26, rate: 0, enabled: false, range: 200 });
    A.lavaLights = [0, 1, 2, 3, 4, 5].map((k) => { const a = k / 6 * Math.PI * 2; const s = L.lights.add(A.cx + Math.sin(a) * 26, A.y + 2, A.cz + Math.cos(a) * 26, 0xff5010, 0, 20, 0.2); return s; });
    A.onPhase = (n, boss) => this.arenaPhase(L, n, boss);
    L.trigger([A.cx - 6, A.y - 2, A.cz + 25, A.cx + 6, A.y + 8, A.cz + 29], () => this.startBoss(L), { id: 'boss_start' });
    L.seal('arenaS', -5, 0, A.cz + 30.4, 5, 9, A.cz + 30.8);
    L.onUpdate((dt) => this.updateArena(L, dt));
    L.zone([-60, -100, -520, 60, 100, -431], { id: 'arena', fog: 0.0085, amb: 'arena', music: 'tension' });

    // ================================================================== BACKDROP (unfogged silhouettes)
    this.buildBackdrop(B, L, R);

    // ================================================================== zones (first match wins)
    L.zone([-50, -5, -120, -36, 10, -100], { id: 'crypt', fog: 0.022, amb: 'interior', music: 'explore', title: 'THE WARDENS\' CRYPT', secretArea: true, light: 1.8 });
    L.zone([-36, -5, -206, -24, 10, -190], { id: 'ossuary', fog: 0.022, amb: 'interior', music: 'explore', title: 'OSSUARY OF THE NAMELESS', secretArea: true, light: 1.8 });
    L.zone([-60, -60, -70, 60, 200, 30], { id: 'causeway', title: 'THE ASHEN CAUSEWAY', sub: 'LAYER I — THE GATE', fog: 0.010, amb: 'outdoor', music: 'explore' });
    L.zone([-60, -60, -146, 60, 200, -70], { id: 'vigil', title: 'FORTRESS OF VIGIL', fog: 0.012, amb: 'outdoor', music: 'explore' });
    L.zone([-36, -60, -210, 30, 200, -146], { id: 'chapel', title: 'CHAPEL OF ASH', fog: 0.017, amb: 'interior', music: 'explore', light: 2.4 });
    L.zone([-60, -60, -302, 60, 200, -206], { id: 'burning', title: 'THE BURNING WAY', fog: 0.012, amb: 'outdoor', music: 'explore' });
    L.zone([-60, -60, -364, 60, 200, -302], { id: 'pit', title: 'THE PIT OF CHAINS', fog: 0.011, amb: 'arena', music: 'explore', light: 1.6 });
    L.zone([-60, -60, -431, 60, 200, -364], { id: 'threshold', title: 'THE THRESHOLD', sub: 'IT KNOWS YOU ARE COMING', fog: 0.010, amb: 'arena', music: 'tension' });
    // move the arena zone to the end so specific zones are matched first
    const az = L.zones.find((z) => z.id === 'arena'); L.zones.splice(L.zones.indexOf(az), 1); L.zones.push(az);
    L.totalSecrets = 4;
  },

  buildBackdrop(B, L, R) {
    const far = { far: true };
    const D = 'backdropDark', BD = 'backdrop', GL = 'backdropGlow', GD = 'backdropGlowDim';
    const box = (x0, y0, z0, x1, y1, z1, m) => B.far.box(x0, y0, z0, x1, y1, z1, B.mat(m), { noShadow: true });
    const GZ = -660;
    // the Great Gate — two colossal towers and an arch, ~430m tall
    for (const sx of [-1, 1]) {
      box(sx * 78, -160, GZ - 50, sx * 160, 360, GZ + 40, D);
      box(sx * 84, 360, GZ - 40, sx * 154, 420, GZ + 30, D);
      B.geom(B.g('cone6', () => new THREE.ConeGeometry(1, 1, 6)), sx * 119, 490, GZ - 5, 0, 0, 0, 40, 140, 40, D, far);
      for (let i = 0; i < 5; i++) B.geom(B.g('cone4', () => new THREE.ConeGeometry(1, 1, 4)), sx * (90 + i * 15), 440, GZ + 28, 0, 0, 0, 3, 40 + (i % 2) * 25, 3, D, far);
      // glowing fissures down the towers
      for (let i = 0; i < 3; i++) box(sx * (100 + i * 20) - 0.35, 40 + i * 40, GZ + 40.2, sx * (100 + i * 20) + 0.35, 260 - i * 30, GZ + 41, GD);
      // buttresses
      box(sx * 160, -160, GZ - 30, sx * 200, 160, GZ + 20, BD);
      box(sx * 200, -160, GZ - 20, sx * 230, 60, GZ + 10, BD);
      // chained giants flanking the gate
      chainedGiant(B, sx * 205, 60, GZ + 70, 15, sx < 0 ? Math.PI * 0.85 : -Math.PI * 0.85, { eyes: true });
    }
    box(-80, 300, GZ - 30, 80, 380, GZ + 32, D);
    arch(B, 0, -40, GZ + 34, 156, 340, 10, D, { far: true, pier: 10, blocks: 14 });
    // the skull keystone
    B.geom(B.g('sph16', () => new THREE.SphereGeometry(1, 16, 12)), 0, 395, GZ + 30, 0, 0, 0, 26, 30, 22, BD, far);
    box(-14, 392, GZ + 50, -4, 402, GZ + 53, GL); box(4, 392, GZ + 50, 14, 402, GZ + 53, GL);
    box(-3, 375, GZ + 50, 3, 386, GZ + 53, GD);
    for (let i = 0; i < 9; i++) B.geom(B.g('cone4', () => new THREE.ConeGeometry(1, 1, 4)), -80 + i * 20, 395, GZ + 33, 0, 0, 0, 3.5, 34, 3.5, D, far);
    // light behind the doors, revealed when the gate opens
    box(-78, -40, GZ - 6, 78, 300, GZ - 4, GL);
    // the doors are dynamic so they can open after the Gatekeeper falls
    const doorMat = B.M.backdropDark, glowMat = B.M.backdropGlowDim;
    this.doors = [];
    for (const sx of [-1, 1]) {
      const grp = new THREE.Group();
      const slab = new THREE.Mesh(new THREE.BoxGeometry(78, 410, 8), doorMat); slab.position.set(sx * 39, 165, 0); grp.add(slab);
      for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.6, 240, 1), glowMat); s.position.set(sx * (14 + i * 22), 130, 4.6); grp.add(s); }
      for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(66, 0.7, 1), glowMat); s.position.set(sx * 39, 40 + i * 90, 4.6); grp.add(s); }
      const ring = new THREE.Mesh(new THREE.TorusGeometry(16, 0.9, 6, 24, Math.PI), B.M.backdropGlowDim); ring.position.set(0, 150, 5.5); ring.rotation.z = sx < 0 ? Math.PI / 2 : -Math.PI / 2; grp.add(ring);
      grp.position.set(0, -40, GZ);
      grp.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
      L.game.scene.add(grp);
      this.doors.push({ grp, sx });
    }
    // colossal hooded wardens lining the final approach
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) hoodedStatue(B, sx * (95 + i * 18), -120, -260 - i * 120, 13, sx < 0 ? -Math.PI / 2 + 0.25 : Math.PI / 2 - 0.25, 'backdropStatue', { far: true, eyes: true });
    // distant crags
    for (let i = 0; i < 46; i++) {
      const a = R() * Math.PI * 2, d = 420 + R() * 700;
      const x = Math.sin(a) * d, z = -250 + Math.cos(a) * d;
      if (Math.abs(x) < 240 && z < -500 && z > -900) continue;
      const w = 40 + R() * 90, h = 80 + R() * 260;
      B.geom(B.g('cone5', () => new THREE.ConeGeometry(1, 1, 5)), x, -150 + h / 2, z, 0, R() * 6, 0, w, h + 150, w, R() < 0.5 ? BD : D, far);
    }
    // mid-ground cliffs framing the level (fogged)
    for (let i = 0; i < 26; i++) {
      const sx = i % 2 ? 1 : -1, z = 30 - (i >> 1) * 42;
      const x = sx * (70 + R() * 40), w = 30 + R() * 30, h = 30 + R() * 70;
      B.geom(B.g('dodecR', () => new THREE.DodecahedronGeometry(1, 0)), x, -60 + h * 0.4, z, R(), R() * 6, R(), w, h, w * 0.9, 'rock', { far: true, worldUV: true });
    }
    // the burning sea far below
    B.far.box(-1400, -122, -1600, 1400, -120, 700, B.M.lava, { noShadow: true, uvScale: 40 });
    for (let i = 0; i < 6; i++) L.fx.addEmitter({ type: 'embers', x: rand(-40, 40), y: -30, z: -60 - i * 70, w: 30, d: 30, rate: 4, enabled: true, range: 120 });
  },

  // ---------------------------------------------------------------- boss flow
  spawnBoss(L) {
    const g = L.game, A = ARENA;
    if (g.boss) g.boss.remove();
    g.boss = new Gatekeeper(g, A.cx, A.y, A.cz - 13, { arena: A, facing: Math.PI });
  },
  startBoss(L) {
    const g = L.game;
    if (!g.boss || g.boss.mode !== 'dormant') return;
    L.seals.arenaS.close();
    g.boss.startIntro();
  },
  arenaPhase(L, n, boss) {
    const g = L.game, A = ARENA;
    if (n === 2) {
      g.audio.play('pillarCollapse', { important: true });
      g.hud.notify('THE PILLARS FALL', 'red', true);
      for (const p of A.pillars) {
        p.t = 0;
        p.tele = g.fx.telegraph({ shape: 'rect', x: p.x, y: A.y, z: p.z, rotY: Math.atan2(-p.ix, -p.iz), width: 3.2, length: 15, offset: 0, duration: 1.5, color: 0xff6a10 });
      }
    } else if (n === 3) {
      A.lavaMesh.visible = true; A.lavaT = 0;
      A.lavaEmit.enabled = true; A.lavaEmit.rate = 10;
      for (const s of A.lavaLights) s.intensity = 45;
      g.audio.play('eruption', { important: true }); g.audio.play('ventRumble', { important: true });
      g.addTrauma(0.5);
    }
  },
  updateArena(L, dt) {
    const g = L.game, A = ARENA;
    for (const p of A.pillars || []) {
      if (p.t < 0) continue;
      p.t += dt;
      const k = clamp((p.t - 1.5) / 1.1, 0, 1), e = k * k;
      const ang = e * Math.PI / 2;
      const ax = new THREE.Vector3(p.iz, 0, -p.ix).normalize();
      p.grp.quaternion.setFromAxisAngle(ax, ang);
      if (k > 0 && !p.cracked) { p.cracked = true; g.fx.debris(new THREE.Vector3(p.x, A.y + 1, p.z), 8, g.materials.stone, 0.4, 5); }
      if (k >= 1 && !p.landed) {
        p.landed = true; p.box.active = false; p.fallen.active = true;
        if (p.tele) p.tele.remove();
        const mx = p.x + p.ix * 8, mz = p.z + p.iz * 8;
        g.audio.play('slam', { pos: new THREE.Vector3(mx, A.y, mz), size: 1.6 }); g.addTrauma(0.4);
        g.fx.dust(new THREE.Vector3(mx, A.y + 0.5, mz), null, 24, [0.3, 0.26, 0.22]);
        g.fx.debris(new THREE.Vector3(mx, A.y + 1, mz), 14, g.materials.stone, 0.5, 7);
        const pl = g.player.pos, dx = pl.x - p.x, dz = pl.z - p.z, along = dx * p.ix + dz * p.iz, side = Math.abs(dx * p.iz - dz * p.ix);
        if (along > 0 && along < 15 && side < 1.9 && pl.y < A.y + 2) g.player.takeDamage(30, new THREE.Vector3(mx, A.y, mz), { knockback: 12 });
        g.nav.rebuildRect(p.fallen.minX, p.fallen.minZ, p.fallen.maxX, p.fallen.maxZ);
        g.nav.rebuildRect(p.box.minX, p.box.minZ, p.box.maxX, p.box.maxZ);
        p.t = -1;
      }
    }
    if (A.lavaMesh && A.lavaMesh.visible) {
      A.lavaT = (A.lavaT || 0) + dt;
      A.lavaMesh.material.opacity = clamp(A.lavaT / 1.5, 0, 0.96);
      if (Math.random() < 0.5) { const a = Math.random() * Math.PI * 2, r = A.lavaR + 0.3; g.fx.fire({ x: A.cx + Math.sin(a) * r, y: A.y + 0.1, z: A.cz + Math.cos(a) * r }, 1.2, 0.3); }
    }
    // dread before the fight: distant roars while in the threshold
    if (g.boss && g.boss.mode === 'dormant' && L.currentZone && (L.currentZone.id === 'threshold' || L.currentZone.id === 'arena')) {
      this.roarT = (this.roarT ?? 6) - dt;
      if (this.roarT <= 0) { this.roarT = rand(9, 15); g.audio.play(Math.random() < 0.5 ? 'bossRoar' : 'chainSpin', { pos: g.boss.position, volume: 0.5, dur: 1.8, ref: 30 }); g.addTrauma(0.15); }
    }
    // the gate opening after victory
    if (this.opening) {
      this.openT += dt;
      const k = clamp(this.openT / 14, 0, 1), e = k * k * (3 - 2 * k);
      for (const d of this.doors) d.grp.position.x = d.sx * e * 74;
      if (Math.random() < 0.3) g.addTrauma(0.05);
    }
  },
  openGate(L) { this.opening = true; this.openT = 0; L.game.audio.play('gateRumble', { important: true }); },
  onReset(L, state) {
    const g = L.game, A = ARENA;
    // restore the arena to its pre-fight state
    for (const p of A.pillars || []) { p.t = -1; p.landed = false; p.cracked = false; p.grp.quaternion.identity(); p.box.active = true; p.fallen.active = false; if (p.tele) { p.tele.remove(); p.tele = null; } }
    if (A.lavaMesh) { A.lavaMesh.visible = false; A.lavaMesh.material.opacity = 0; A.lavaEmit.enabled = false; for (const s of A.lavaLights) s.intensity = 0; }
    this.opening = false;
    for (const d of this.doors || []) d.grp.position.x = 0;
    if (L.completed.has('boss')) { if (g.boss) { g.boss.remove(); g.boss = null; } for (const d of this.doors) d.grp.position.x = d.sx * 74; }
    else this.spawnBoss(L);
  },
};
