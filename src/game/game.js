// Game: owns renderer, scenes, all systems, the main loop and the state machine
// (boot → menu → intro → playing ⇄ paused / lore → dead / victory).
import * as THREE from 'three';
import { Settings, SaveData } from '../core/settings.js';
import { Input } from '../core/input.js';
import { clamp, lerp, rand, damp } from '../core/util.js';
import { Physics } from '../world/physics.js';
import { NavGrid } from '../world/nav.js';
import { Level } from '../world/level.js';
import { generateTextures } from '../render/textures.js';
import { createMaterials } from '../render/materials.js';
import { LightManager } from '../render/lights.js';
import { createSky } from '../render/sky.js';
import { Post } from '../render/post.js';
import { AudioEngine } from '../audio/engine.js';
import { Music } from '../audio/music.js';
import { Ambience } from '../audio/ambient.js';
import { FX } from './fx.js';
import { Combat } from './combat.js';
import { Projectiles } from './projectiles.js';
import { Hazards } from './hazards.js';
import { Player } from './player.js';
import { WeaponSystem } from './weapons.js';
import { Abilities } from './abilities.js';
import { createEnemy } from './enemies/index.js';
import { Pickup, RELICS } from './pickups.js';
import { ParticleSystem } from '../render/particles.js';
import { HUD } from '../ui/hud.js';
import { Gore } from './gore.js';
import { Menus } from '../ui/menus.js';
import { LAYERS } from '../levels/registry.js';

import { VERSION } from '../version.js';

// scene exposure before the player's Brightness setting is applied
const BASE_EXPOSURE = 1.6;

const WEAPON_INFO = {
  judgement: { name: 'JUDGEMENT', desc: 'Infernal hand cannon. Six heavy slugs that pierce flesh. Headshots devastate. [RMB] Aim.' },
  abyssal: { name: 'ABYSSAL', desc: 'Channels the void. Rapid energy bolts; mind the heat. [RMB] Hold to charge a void orb. [R] Vent.' },
};

export class Game {
  constructor(canvas, root) {
    this.canvas = canvas; this.root = root;
    this.settings = new Settings(); this.save = new SaveData();
    this.input = new Input(canvas);
    this.state = 'boot'; this.time = 0; this.realTime = 0;
    this.enemies = []; this.boss = null;
    this.trauma = 0; this.hitstopT = 0; this.slowT = 0; this.slowScale = 1; this.timeScale = 1;
    this.pathBudget = 4; this.godMode = false; this.inputBlocked = false;
    this.stats = this.freshStats();
    this.checkpoint = null; this.musicT = 0; this.lastCombatT = -99; this.shownTitles = new Set();
    this.fogTarget = 0.011; this.cinematic = null;
    this._v = new THREE.Vector3();
  }
  freshStats() { return { kills: 0, executions: 0, damageDealt: 0, damageTaken: 0, deaths: 0, secrets: 0, time: 0, wraths: 0 }; }

  // ------------------------------------------------------------------ boot
  async boot(onProgress = () => {}) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = BASE_EXPOSURE;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.setClearColor(0x050202);
    const scene = this.scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x1d0906, 0.011);
    this.camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 4200);
    this.camera.rotation.order = 'YXZ';
    this.vmScene = new THREE.Scene();
    this.vmCamera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.01, 20);
    this.vmHemi = new THREE.HemisphereLight(0xff9a70, 0x200806, 1.4); this.vmScene.add(this.vmHemi);
    const vmKey = new THREE.DirectionalLight(0xffb080, 1.6); vmKey.position.set(0.5, 1, 0.6); this.vmScene.add(vmKey);
    this.hud = new HUD(this, this.root);
    this.menus = new Menus(this, this.root);
    await tick();
    const tex = await this.genTextures((p) => onProgress(p * 0.6));
    this.materials = createMaterials(tex);
    onProgress(0.62); await tick();
    // lighting
    this.hemi = new THREE.HemisphereLight(0x4a2418, 0x0a0304, 0.55); scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xff6a3a, 1.1);
    this.sun.castShadow = true;
    const sc = this.sun.shadow.camera; sc.left = -45; sc.right = 45; sc.top = 45; sc.bottom = -45; sc.near = 1; sc.far = 260;
    this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.04;
    scene.add(this.sun); scene.add(this.sun.target);
    this.sky = createSky(); scene.add(this.sky);
    // warm infernal environment map so metals and wet surfaces have something to reflect
    {
      const pm = new THREE.PMREMGenerator(r), es = new THREE.Scene();
      es.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.05, 0.02, 0.015), side: THREE.BackSide })));
      const pan = (c, x, y, z, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); es.add(m); };
      pan([2.4, 0.7, 0.2], 0, 1.2, -9, 18, 3); pan([1.2, 0.3, 0.08], 9, 0.5, 0, 3, 16); pan([1.2, 0.3, 0.08], -9, 0.5, 0, 3, 16);
      pan([0.5, 0.25, 0.2], 0, 9, 0, 12, 12); pan([0.9, 0.2, 0.05], 0, -6, 6, 16, 4);
      this.envMap = pm.fromScene(es, 0.04).texture; pm.dispose();
      scene.environment = this.envMap; scene.environmentIntensity = 0.55;
      this.vmScene.environment = this.envMap; this.vmScene.environmentIntensity = 0.9;
    }
    this.lights = new LightManager(scene, 10, 3);
    this.physics = new Physics(8);
    this.fx = new FX(this);
    this.combat = new Combat(this);
    this.projectiles = new Projectiles(this);
    this.hazards = new Hazards(this);
    this.audio = new AudioEngine();
    this.music = new Music(this.audio);
    this.ambience = new Ambience(this.audio);
    this.player = new Player(this);
    this.weapons = new WeaponSystem(this);
    this.abilities = new Abilities(this);
    this.gore = new Gore(this);
    onProgress(0.7); await tick();
    this.loadLayer('gate');
    onProgress(0.95); await tick();
    this.post = new Post(r, scene, this.camera, this.vmScene, this.vmCamera);
    r.debug.onShaderError = (gl, program, vs, fs) => {
      const log = (gl.getShaderInfoLog(fs) || '') + (gl.getShaderInfoLog(vs) || '') + (gl.getProgramInfoLog(program) || '');
      console.error('HELLBOUND shader error:', log);
      if (!this.shaderFailed) {
        this.shaderFailed = true;
        setTimeout(() => {
          if (this.post.enabled) { this.settings.set('post', false); this.settings.set('graphicsPreset', 'custom'); }
          window.__hbError && window.__hbError('A graphics effect failed on this device, so post-processing was switched off. The game will keep running.');
        }, 0);
      }
    };
    if (this.settings.get('gfxAuto') !== 2) { const d = this.detectGfx(); this.settings.applyPreset(d.preset); this.settings.set('gfxAuto', 2); this.gfxDetected = d; }
    this.applySettings();
    this.settings.onChange(() => this.applySettings());
    addEventListener('resize', () => this.resize());
    this.resize();
    this.input.onLockChange = (locked) => { if (!locked && this.state === 'playing' && !this.input.virtualLock) this.pause(); if (!locked && this.state === 'lore') { this.closeLore(); this.pause(); } };
    // warm up shaders
    this.camera.position.set(0, 2, 6); this.camera.rotation.set(0, 0, 0);
    r.compile(scene, this.camera); r.compile(this.vmScene, this.vmCamera);
    this.post.render(0.016);
    onProgress(1);
    this.state = 'menu';
    this.menus.showMain();
    this.last = performance.now();
    requestAnimationFrame((t) => this.frame(t));
    this.installDebug();
  }
  async genTextures(onProgress) {
    const res = generateTextures(onProgress);
    return res && res.then ? await res : res;
  }
  loadLayer(id) {
    const layer = LAYERS.find((l) => l.id === id);
    this.layer = layer;
    const def = layer.def;
    const level = this.level = new Level(this, def);
    level.killY = def.killY;
    level.buildStatic();
    const [x0, z0, x1, z1] = def.nav;
    this.nav = new NavGrid(this.physics, x0, z0, x1, z1, 1);
    this.nav.build();
    // environment
    this.scene.fog.color.set(def.fog.color); this.scene.fog.density = def.fog.density; this.fogTarget = def.fog.density;
    const su = this.sky.material.uniforms;
    su.uTop.value.set(def.sky.top); su.uHorizon.value.set(def.sky.horizon); su.uGlow.value.set(def.sky.glow); su.uIntensity.value = def.sky.intensity;
    this.sun.color.set(def.sun.color); this.sun.intensity = def.sun.intensity;
    this.sunDir = new THREE.Vector3(...def.sun.dir).normalize();
    this.hemi.color.set(def.ambient.sky); this.hemi.groundColor.set(def.ambient.ground); this.hemi.intensity = def.ambient.intensity * this.ambientK();
    this.fx.setFog(def.fog.density);
  }

  // ------------------------------------------------------------------ settings
  applySettings() {
    const s = this.settings, r = this.renderer;
    // shadows: off / low / high / ultra (map size, covered area, filtering)
    const sh = s.get('shadows'), shOn = sh !== 'off';
    r.shadowMap.enabled = shOn; this.sun.castShadow = shOn;
    const type = sh === 'ultra' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    if (r.shadowMap.type !== type) { r.shadowMap.type = type; this.markMaterialsDirty(); }
    r.shadowMap.autoUpdate = false; this.shadowEvery = sh === 'ultra' ? 1 : 2;
    const ms = sh === 'ultra' ? 4096 : sh === 'high' ? 2048 : 1024, ext = sh === 'ultra' ? 60 : sh === 'high' ? 45 : 32;
    const sc = this.sun.shadow.camera;
    if (this.sun.shadow.mapSize.x !== ms || sc.right !== ext) {
      this.sun.shadow.mapSize.set(ms, ms); sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.updateProjectionMatrix();
      if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
    }
    // characters only cast shadows on the higher shadow settings (each body part is a draw call)
    const actorShadows = sh === 'high' || sh === 'ultra';
    if (this.actorShadows !== actorShadows) {
      this.actorShadows = actorShadows;
      for (const a of this.actors()) a.group.traverse((o) => { if (o.isMesh) o.castShadow = actorShadows; });
    }
    this.lights.setPoolSize(s.get('lights') ?? 10);
    // fewer dynamic lights and no reflections on the low tiers: lift the ambient so they are not darker
    const nl = s.get('lights') ?? 8, prevK = this._ambK || 1;
    this._ambK = (nl <= 2 ? 1.3 : nl <= 4 ? 1.15 : nl <= 6 ? 1.05 : 1) * (s.get('materials') === 'low' ? 1.1 : 1);
    if (this.hemi && prevK !== this._ambK) { this.hemi.intensity *= this._ambK / prevK; if (this.lightTarget) this.lightTarget *= this._ambK / prevK; }
    r.toneMappingExposure = BASE_EXPOSURE * (s.get('brightness') ?? 1);
    const parts = s.get('particles');
    ParticleSystem.density = { low: 0.35, medium: 0.65, high: 1 }[parts] ?? 1;
    this.fx.maxGibs = { low: 40, medium: 80, high: 140 }[parts] ?? 140;
    const lowMats = s.get('materials') === 'low';
    this.sky.material.uniforms.uOct.value = lowMats ? 2 : parts === 'high' ? 5 : 3;
    if (this.post) {
      this.post.enabled = s.get('post') !== false;
      this.post.bloom.enabled = !!s.get('bloom'); this.post.bloom.strength = 0.75;
      this.post.bloomDiv = (s.get('lights') ?? 8) <= 4 ? 4 : 2; // cheaper bloom on the low tiers
      this.post.u.uExposure.value = this.renderer.toneMappingExposure;
      this.post.fxaa.enabled = s.get('aa') === 'fxaa';
      this.post.setFilm(s.get('filmFx') !== false);
    }
    this.swapMaterials(lowMats);
    this.applyTextureSettings();
    if (this.audio) this.audio.setVolumes(s.get('master'), s.get('music'), s.get('sfx'));
    this.hud && this.hud.setFps(s.get('showFps'));
    this.applyResolution();
  }
  applyResolution() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const base = Math.min(this.settings.get('renderScale') ?? 1, dpr);
    const drs = this.settings.get('dynamicRes') === false ? 1 : (this.drs ?? 1);
    this.pixelRatio = clamp(base * drs, 0.3, 2);
    this.resize();
  }
  ambientK() { return this._ambK || 1; }
  markMaterialsDirty() { const f = (o) => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { m.needsUpdate = true; }); }; this.scene.traverse(f); this.vmScene.traverse(f); }
  // Low material detail: swap physically based materials for Lambert (no specular, no reflections)
  swapMaterials(low) {
    if (!this.materials) return;
    if (!this.matPairs) {
      this.matPairs = new Map(); this.stdMaterials = { ...this.materials };
      for (const m of Object.values(this.stdMaterials)) {
        if (!m || !m.isMeshStandardMaterial) continue;
        const l = new THREE.MeshLambertMaterial({ color: m.color, map: m.map, emissive: m.emissive, emissiveMap: m.emissiveMap, emissiveIntensity: m.emissiveIntensity, transparent: m.transparent, opacity: m.opacity, side: m.side, fog: m.fog, depthWrite: m.depthWrite });
        l.userData = { ...m.userData };
        this.matPairs.set(m, l);
      }
    }
    if (this._lowMats === low) return;
    this._lowMats = low;
    const swap = new Map();
    for (const [std, lam] of this.matPairs) { if (low) swap.set(std, lam); else swap.set(lam, std); }
    const f = (o) => { if (o.material && swap.has(o.material)) o.material = swap.get(o.material); };
    this.scene.traverse(f); this.vmScene.traverse(f);
    for (const [k, m] of Object.entries(this.stdMaterials)) if (this.matPairs.has(m)) this.materials[k] = low ? this.matPairs.get(m) : m;
  }
  // texture filtering + environment reflections (reflections are off on low material detail)
  applyTextureSettings() {
    if (!this.materials) return;
    const aniso = Math.max(1, Math.min(this.settings.get('aniso') || 1, this.renderer.capabilities.getMaxAnisotropy()));
    const low = this.settings.get('materials') === 'low';
    const key = aniso + (low ? 'L' : 'H');
    if (this._texKey === key) return;
    this._texKey = key;
    for (const m of Object.values(this.stdMaterials || this.materials)) {
      if (!m || !m.isMaterial) continue;
      for (const t of [m.map, m.emissiveMap, m.normalMap]) if (t && t.anisotropy !== aniso) { t.anisotropy = aniso; t.needsUpdate = true; }
    }
    this.scene.environment = low ? null : this.envMap;
    this.vmScene.environment = low ? null : this.envMap;
  }
  // pick a starting preset from the GPU and device class (first launch only)
  detectGfx() {
    const order = ['potato', 'verylow', 'low', 'medium', 'high', 'ultra'], rank = (p) => order.indexOf(p);
    let name = '';
    try { const gl = this.renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info'); name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); } catch { /* ignore */ }
    const n = name.toLowerCase(), ua = navigator.userAgent || '';
    const cores = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 4;
    let p = 'high';
    if (/swiftshader|llvmpipe|softpipe|software|basic render/.test(n)) p = 'potato';
    else if (/mali|powervr|adreno|videocore|tegra|img |sgx/.test(n)) p = 'verylow';
    else if (/intel/.test(n)) p = /iris|xe|arc/.test(n) ? 'medium' : /uhd graphics (6[0-1]|5)|hd graphics ([2-5]|$)/.test(n) ? 'verylow' : 'low';
    else if (/radeon|amd/.test(n) && /stoney|r[2-5] |vega 3|vega 6|graphics$/.test(n)) p = 'low';
    if (/CrOS/.test(ua) && rank(p) > rank('low')) p = 'low';
    if (/Android|iPhone|iPad/.test(ua) && rank(p) > rank('verylow')) p = 'verylow';
    if (cores <= 4 && mem <= 4 && rank(p) > rank('verylow')) p = order[rank(p) - 1];
    return { preset: p, gpu: name };
  }
  vFov(hfovDeg) { const aspect = innerWidth / innerHeight; const h = hfovDeg * Math.PI / 180; return clamp(2 * Math.atan(Math.tan(h / 2) / aspect) * 180 / Math.PI, 45, 100); }
  resize() {
    if (!this.post) return;
    const w = innerWidth, h = innerHeight;
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(w, h, false);
    this.post.setSize(w, h, this.pixelRatio);
    this.camera.aspect = w / h; this.camera.fov = this.vFov(this.settings.get('fov')); this.camera.updateProjectionMatrix();
    this.vmCamera.aspect = w / h; this.vmCamera.updateProjectionMatrix();
    this.fx.setScale(h * this.pixelRatio, this.camera.fov * Math.PI / 180);
  }

  // ------------------------------------------------------------------ flow
  initAudio() {
    this.audio.lite = ['potato', 'verylow'].includes(this.settings.get('graphicsPreset'));
    this.audio.init();
    if (this.audio.ready) { this.music.start(); this.ambience.start(); this.applySettings(); }
  }
  newGame(difficulty) {
    this.settings.set('difficulty', difficulty);
    this.save.clearCheckpoint();
    this.stats = this.freshStats();
    this.shownTitles.clear();
    this.checkpoint = null;
    this.resetWorld(null);
    this.startIntro();
  }
  continueGame() {
    const cp = this.save.data.checkpoint;
    if (!cp) return this.newGame(this.settings.get('difficulty'));
    this.stats = cp.stats ? { ...this.freshStats(), ...cp.stats } : this.freshStats();
    this.checkpoint = cp;
    this.shownTitles.clear();
    this.resetWorld(cp);
    this.beginPlay();
  }
  // rebuild dynamic world state from a checkpoint snapshot (or a fresh start)
  resetWorld(cp) {
    for (const e of this.enemies) e.remove();
    this.enemies = [];
    this.projectiles.clear(); this.hazards.clear(); this.fx.clear(); this.abilities.reset(); this.gore.clear();
    this.hud.reset();
    this.cinematic = null; this.trauma = 0; this.hitstopT = 0; this.slowT = 0;
    this.post.u.uFade.value = 0; this.post.u.uDamage.value = 0; this.post.u.uWrath.value = 0; this.post.u.uFlash.value = 0;
    this.impactSeq = null; this.wave = null; this.camPunch = 0; this.post.u.uImpact.value = 0; this.post.u.uWaveAmp.value = 0;
    this.level.resetDynamic(cp ? cp.level : null);
    const spawn = cp ? cp.spawn : this.level.def.spawn;
    this.player.reset(spawn, cp ? cp.player : null);
    this.weapons.reset(this.player.owned, cp && cp.player ? cp.player.weapon : 'hellbreaker');
    this.inputBlocked = false;
    this.lastCombatT = -99;
    this.level.currentZone = null;
  }
  startIntro() {
    this.state = 'intro';
    this.menus.hideAll(); this.hud.show(false);
    this.ambience.setProfile('outdoor');
    this.intro = this.level.def.intro && this.level.def.intro.create ? this.level.def.intro.create(this) : null;
    this.input.requestLock().then((ok) => { if (!ok) this.input.virtualLock = true; });
  }
  endIntro() {
    this.hud.cinematicBars(false);
    this.hud.clearTitles();
    this.reachCheckpoint('start', true);
    this.beginPlay();
  }
  beginPlay() {
    this.state = 'playing';
    this.menus.hideAll(); this.hud.show(true);
    this.audio.setMuffle(0);
    this.player.locked = false;
    this.input.requestLock().then((ok) => { if (!ok) this.input.virtualLock = true; });
  }
  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.audio.setMuffle(1);
    this.menus.showPause();
    this.input.exitLock();
  }
  resume() {
    if (this.state !== 'paused') return;
    this.menus.hideAll();
    this.state = 'playing';
    this.audio.setMuffle(0);
    this.input.requestLock().then((ok) => { if (!ok) this.input.virtualLock = true; });
  }
  quitToMenu() {
    this.state = 'menu';
    this.input.exitLock();
    this.hud.show(false); this.hud.cinematicBars(false);
    this.audio.setMuffle(0);
    this.music.victoryMode = false;
    for (const e of this.enemies) e.remove();
    this.enemies = []; this.projectiles.clear(); this.hazards.clear();
    this.menus.showMain();
  }
  restartCheckpoint() {
    const cp = this.checkpoint || this.save.data.checkpoint;
    this.stats.deaths += this.state === 'dead' ? 0 : 0;
    this.resetWorld(cp);
    this.beginPlay();
  }
  reachCheckpoint(id, silent = false) {
    const cpDef = this.level.checkpoints[id];
    const spawn = cpDef ? cpDef.spawn : this.level.def.spawn;
    const p = this.player;
    const snap = {
      layer: this.layer.id, id, spawn,
      level: this.level.snapshot(),
      player: { health: Math.max(p.health, 75), ammo: { ...p.ammo }, owned: [...p.owned], weapon: this.weapons.current ? this.weapons.current.id : 'hellbreaker' },
      stats: { ...this.stats },
    };
    this.checkpoint = snap;
    this.save.setCheckpoint(snap);
    if (!silent) { this.audio.play('checkpoint', { ui: true }); this.hud.notify('CHECKPOINT — PROGRESS SEALED IN BLOOD', 'gold'); }
  }

  // ------------------------------------------------------------------ events from systems
  addTrauma(a, pos) {
    let k = 1;
    if (pos) { const d = pos.distanceTo ? pos.distanceTo(this.player.pos) : 0; k = clamp(1 - (d - 8) / 52, 0, 1); }
    this.trauma = clamp(this.trauma + a * k, 0, 1);
  }
  hitstop(t) { this.hitstopT = Math.max(this.hitstopT, t); }
  // IMPACT: realtime impact frames (inked two-tone flashes of the live scene), hitstop, camera punch,
  // screen-space shockwave and a sub-bass hit. frames: 0 = punch/ripple only.
  impact(o = {}) {
    const power = clamp(o.power ?? 0.6, 0, 1);
    let frames = o.frames ?? (power >= 0.9 ? 3 : power >= 0.6 ? 2 : 1);
    const now = this.realTime;
    if (frames > 0 && !o.force && now - (this.lastImpactT ?? -9) < 0.35) frames = 0; // never strobe
    if (frames > 0) this.lastImpactT = now;
    let cx = 0.5, cy = 0.5;
    if (o.pos) {
      const v = this._iv || (this._iv = new THREE.Vector3());
      v.copy(o.pos).project(this.camera);
      if (v.z < 1 && Math.abs(v.x) < 1.3 && Math.abs(v.y) < 1.3) { cx = clamp(v.x * 0.5 + 0.5, 0.05, 0.95); cy = clamp(v.y * 0.5 + 0.5, 0.05, 0.95); }
    }
    const step = o.step ?? 0.05;
    const inked = frames > 0 && this.settings.get('impactFrames') !== false;
    if (inked) this.impactSeq = { t: 0, frames, step, hold: o.hold || 0, mode: o.mode === 'blood' ? 1 : 0, inv0: o.invertFirst === false ? 0 : 1 };
    if (inked || frames > 0) { this.post.u.uImpactCenter.value.set(cx, cy); this.post.u.uImpactSeed.value = Math.random() * 100; this.post.u.uImpactDist.value = o.pos ? Math.max(2, o.pos.distanceTo(this.camera.position)) : 9; }
    this.hitstop(Math.max(o.hitstop ?? 0, frames > 0 ? frames * step * 0.9 + (o.hold || 0) : power * 0.05));
    this.camPunch = Math.max(this.camPunch || 0, power * (o.punch ?? 1));
    this.addTrauma((0.2 + power * 0.5) * (o.shake ?? 1));
    if (o.wave !== false) this.wave = { t: 0, cx, cy, amp: (0.012 + power * 0.03) * (o.waveScale ?? 1), dur: 0.42 };
    this.post.u.uAberr.value = Math.max(this.post.u.uAberr.value, 0.006 + power * 0.02);
    if (o.sound !== false) this.audio.play('impact', { power, important: true, frames });
  }
  updateImpact(realDt) {
    const u = this.post.u, s = this.impactSeq;
    if (s) {
      s.t += realDt;
      const k = Math.floor(s.t / s.step);
      if (k < s.frames) { u.uImpact.value = 1; u.uImpactInv.value = (k + s.inv0) % 2; u.uImpactMode.value = s.mode; if (k !== s.lastK) { s.lastK = k; u.uImpactSeed.value = Math.random() * 100; } }
      else if (s.t < s.frames * s.step + s.hold) { u.uImpact.value = 1; }
      else { const f = 1 - (s.t - s.frames * s.step - s.hold) / 0.07; u.uImpact.value = Math.max(0, f); if (f <= 0) this.impactSeq = null; }
    } else u.uImpact.value = 0;
    const w = this.wave;
    if (w) {
      w.t += realDt;
      const k = w.t / w.dur;
      u.uWave.value = k * 1.25; u.uWaveAmp.value = w.amp * (1 - k) * (1 - k); u.uWaveCenter.value.set(w.cx, w.cy);
      if (k >= 1) { this.wave = null; u.uWaveAmp.value = 0; }
    }
    this.camPunch = damp(this.camPunch || 0, 0, 7, realDt);
  }
  slowmo(scale, dur) { this.slowScale = scale; this.slowT = Math.max(this.slowT, dur); }
  targets() { if (this._tgt) return this._tgt; const t = this.enemies.filter((e) => e.alive); if (this.boss && this.boss.alive && !this.boss.untargetable) t.push(this.boss); return (this._tgt = t); }
  actors() { if (this._act) return this._act; const t = this.enemies.slice(); if (this.boss && this.boss.alive) t.push(this.boss); return (this._act = t); }
  spawnEnemy(type, x, y, z, opts = {}) { const e = createEnemy(this, type, x, y, z, opts); this.enemies.push(e); this._act = this._tgt = null; return e; }
  spawnPickup(type, x, y, z, opts = {}) { const p = new Pickup(this, type, x, y, z, opts); this.level.pickups.push(p); return p; }
  dropAmmo(pos, n = 1) {
    const p = this.player, opts = [];
    const frac = (k) => p.ammo[k] / p.maxAmmo[k];
    opts.push(['shells', frac('shells')]);
    if (p.owned.has('judgement')) opts.push(['slugs', frac('slugs')]);
    if (p.owned.has('abyssal')) opts.push(['cells', frac('cells')]);
    opts.sort((a, b) => a[1] - b[1]);
    for (let i = 0; i < n; i++) this.spawnPickup(opts[Math.min(i, opts.length - 1)][0], pos.x + rand(-0.6, 0.6), pos.y, pos.z + rand(-0.6, 0.6));
  }
  giveWeapon(id) {
    const p = this.player;
    const first = !p.owned.has(id);
    p.owned.add(id);
    if (id === 'judgement') p.ammo.slugs = Math.min(p.maxAmmo.slugs, p.ammo.slugs + 12);
    if (id === 'abyssal') p.ammo.cells = Math.min(p.maxAmmo.cells, p.ammo.cells + 150);
    this.weapons.equip(id);
    this.audio.play('pickupWeapon', { ui: true, important: true });
    const info = WEAPON_INFO[id];
    if (first && info) this.hud.card(info.name, info.desc, 'WEAPON ACQUIRED', `[${id === 'judgement' ? 3 : 4}]`);
  }
  giveRelic(id) {
    const R = RELICS[id]; if (!R) return;
    this.save.addRelic(id);
    this.player.applyRelics();
    this.audio.play('relic', { ui: true, important: true });
    this.hud.card(R.name.toUpperCase(), R.desc, 'DEMONIC RELIC', R.lore);
    this.hud.updateRelics();
  }
  onSecret(id) {
    this.stats.secrets = this.level.secrets.size;
    this.audio.play('secret', { ui: true, important: true });
    this.hud.notify(`SECRET FOUND  ${this.level.secrets.size} / ${this.level.totalSecrets}`, 'gold');
  }
  showLore(id, title, text) {
    if (this.state !== 'playing') return;
    this.state = 'lore';
    this.level.loreRead.add(id);
    this.audio.play('lore', { ui: true });
    this.hud.showLore(title, text);
  }
  closeLore() { if (this.state !== 'lore') return; this.hud.hideLore(); this.state = 'playing'; }
  onEnemyAlert() { this.lastCombatT = this.time; }
  onEnemyKilled(e, info) {
    this.stats.kills++;
    this.audio.play('killConfirm', { ui: true, volume: 0.5, throttle: 0.05 });
    if (!info.execute && Math.random() < (e.kind === 'brute' ? 0.9 : 0.22)) this.dropAmmo(e.position, e.kind === 'brute' ? 2 : 1);
    if (!info.execute && e.kind === 'brute') for (let i = 0; i < 2; i++) this.spawnPickup('orb', e.position.x, e.position.y + 1.2, e.position.z);
  }
  onEncounterStart(e) {
    this.lastCombatT = this.time;
    if (e.def.seals && e.def.seals.length) this.hud.notify('THE BLOOD SEALS CLOSE', 'red');
    this.music.setState('combat');
  }
  onEncounterComplete() {
    this.audio.play('sealOpen', { ui: true, volume: 0.8 });
    this.hud.notify('THE DAMNED ARE SILENCED', 'gold');
    this.lastCombatT = this.time - 4;
  }
  enterZone(z) {
    if (z.fog) this.fogTarget = z.fog;
    this.lightTarget = this.level.def.ambient.intensity * (z.light || 1) * this.ambientK();
    if (z.amb) this.ambience.setProfile(z.amb);
    if (z.title && !this.shownTitles.has(z.id)) { this.shownTitles.add(z.id); this.hud.areaTitle(z.title, z.sub || ''); }
  }
  onPlayerDeath() {
    this.stats.deaths++;
    this.state = 'dead'; this.deadT = 0; this.deathShown = false;
    this.audio.play('playerDeath', { important: true });
    this.music.setState('dead');
    this.slowmo(0.3, 1.2);
    this.hud.show(false);
    this.abilities.reset();
    this.weapons.setHidden(true);
    if (this.boss && this.boss.atk) this.boss.clearAttack();
  }
  // ------------------------------------------------------------------ boss hooks
  onBossIntro(boss) {
    this.cinematic = { type: 'bossIntro', t: 0, boss, yaw0: this.player.yaw, pitch0: this.player.pitch };
    this.player.locked = true; this.player.vel.set(0, 0, 0);
    this.music.setState('silence');
    this.hud.cinematicBars(true);
    this.hud.show(false);
  }
  endBossIntro(boss) {
    this.cinematic = null; this.player.locked = false;
    this.hud.cinematicBars(false); this.hud.show(true);
    this.stats.bossStart = this.stats.time;
  }
  onBossPhase(boss, n) {
    this.music.setState('boss' + n);
    if (n > 1) { this.music.stinger('phase'); this.hud.bossPhase(n); }
  }
  onBossDowned() { this.music.setState('boss3'); }
  onBossFinisher() { this.hud.show(false); this.music.stinger('phase'); }
  onBossDefeated(boss) {
    this.level.completed.add('boss');
    this.music.victoryMode = true; this.music.setState('victory'); this.music.stinger('victory');
    this.slowmo(0.35, 2.2);
    this.stats.bossTime = this.stats.time - (this.stats.bossStart || this.stats.time);
    this.victoryT = 0; this.state = 'victoryCam';
    for (const e of this.enemies) if (e.alive) e.die({});
    setTimeout(() => this.level.def.openGate && this.level.def.openGate(this.level), 1800);
    this.hud.notify('THE GATEKEEPER IS SLAIN', 'gold');
    const best = this.save.data.bestTimes.gate;
    if (!best || this.stats.time < best) this.save.data.bestTimes.gate = this.stats.time;
    this.save.data.completed = true;
    if (!this.save.data.unlocked.includes('flesh')) this.save.data.unlocked.push('flesh');
    this.save.clearCheckpoint();
  }

  // ------------------------------------------------------------------ main loop
  frame(now) {
    requestAnimationFrame((t) => this.frame(t));
    if (this.manual) return; // frame-stepped capture (test hook)
    const lim = this.settings.get('fpsLimit');
    if (lim && now - (this.lastFrameT || 0) < 1000 / lim - 1.5) return;
    this.lastFrameT = now;
    this.updateDynamicRes(Math.max(0.0001, (now - this.last) / 1000));
    const rawDt = Math.max(0.0001, (now - this.last) / 1000);
    const realDt = Math.min(0.05, rawDt);
    this.last = now;
    this.realTime += realDt;
    this.hud.fpsTick(rawDt);
    const cpu0 = performance.now();
    const steps = this.warp || 1;
    try { for (let i = 0; i < steps; i++) { this.update(realDt); if (i < steps - 1) this.input.endFrame(); } } catch (err) { console.error(err); if (!this._errShown) { this._errShown = true; window.__hbError && window.__hbError('Game error: ' + (err && err.message)); } }
    this.render(realDt);
    this.input.endFrame();
    const pf = this._perf;
    if (pf) { pf.frames++; pf.cpu += performance.now() - cpu0; pf.calls += this.renderer.info.render.calls; pf.tris += this.renderer.info.render.triangles; this.renderer.info.reset(); }
  }
  updateDynamicRes(raw) {
    if (this.settings.get('dynamicRes') === false || !['playing', 'intro', 'victoryCam'].includes(this.state)) { this.drsAcc = 0; this.drsN = 0; return; }
    this.drsAcc = (this.drsAcc || 0) + raw; this.drsN = (this.drsN || 0) + 1;
    if (this.drsAcc < 1.2) return;
    const fps = this.drsN / this.drsAcc; this.drsAcc = 0; this.drsN = 0;
    const lim = this.settings.get('fpsLimit'), target = (lim ? Math.min(lim, 60) : 60) * 0.85;
    let d = this.drs ?? 1;
    if (fps < target * 0.85) d *= fps < target * 0.5 ? 0.72 : 0.86;
    else if (fps > target * 1.1) d *= 1.07;
    d = clamp(d, 0.3, 1);
    if (Math.abs(d - (this.drs ?? 1)) > 0.015) { this.drs = d; this.applyResolution(); }
  }
  update(realDt) {
    this._act = null; this._tgt = null;
    const st = this.state;
    if (st === 'menu') { this.updateMenuCam(realDt); this.updateWorldFx(realDt); return; }
    if (st === 'intro') { this.updateIntro(realDt); this.updateImpact(realDt); this.trauma = Math.max(0, this.trauma - realDt * 1.2); this.updateWorldFx(realDt); return; }
    if (st === 'paused' || st === 'boot') { this.post.u.uImpact.value = 0; return; }
    if (st === 'lore') { if (this.input.hit('interact') || this.input.hit('pause') || this.input.mouseHit(0)) this.closeLore(); return; }
    // time scaling
    let dt = realDt;
    if (this.hitstopT > 0) { this.hitstopT -= realDt; dt = 0; }
    if (this.slowT > 0) { this.slowT -= realDt; dt *= this.slowScale; }
    this.timeScale = dt / realDt;
    this.time += dt;
    if (st === 'playing' || st === 'victoryCam') this.stats.time += realDt;
    this.pathBudget = 4;
    if (st === 'playing' && (this.input.hit('pause') && (this.input.virtualLock || !this.input.locked))) { this.pause(); return; }
    // simulation
    const alive = this.player.alive;
    if (st === 'playing' || st === 'victoryCam') this.abilities.update(dt, realDt);
    if (alive) this.player.update(dt);
    this.weapons.update(dt);
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) { this.enemies.splice(i, 1); continue; }
      e.update(dt);
    }
    if (this.boss) { this.boss.update(dt); if (!this.boss.alive && this.boss.mode !== 'finisher') { /* gone */ } }
    this.projectiles.update(dt);
    this.hazards.update(dt);
    this.gore.update(dt);
    this.level.update(dt);
    this.updateWorldFx(dt);
    // interaction prompts
    if (st === 'playing' && alive && !this.player.locked) {
      const it = this.level.nearestInteractable(this.player.pos);
      const prompt = this.abilities.promptText() || (it ? it.prompt : null);
      this.hud.setPrompt(prompt);
      if (it && this.input.hit('interact')) it.onUse();
    } else this.hud.setPrompt(null);
    // camera
    if (this.cinematic) this.updateCinematic(dt, realDt);
    else if (st === 'dead') this.updateDeathCam(realDt);
    else this.player.updateCamera(this.camera, realDt);
    if (st === 'victoryCam') this.updateVictory(realDt);
    // post fx state
    this.updateImpact(realDt);
    const u = this.post.u;
    u.uDamage.value = damp(u.uDamage.value, 0, 2.5, realDt);
    u.uFlash.value = damp(u.uFlash.value, 0, 6, realDt);
    u.uWrath.value = damp(u.uWrath.value, 0, 1.5, realDt);
    const low = alive ? clamp((35 - this.player.health) / 35, 0, 1) : 1;
    u.uLow.value = damp(u.uLow.value, low, 3, realDt);
    u.uAberr.value = damp(u.uAberr.value, this.player.dashTime > 0 ? 0.012 : this.slowT > 0 ? 0.008 : 0, 10, realDt);
    this.trauma = Math.max(0, this.trauma - realDt * 1.5);
    this.updateMusic(realDt);
    this.hud.update(realDt);
  }
  // skip level chunks and pickups the fog has fully swallowed (saves hundreds of draw calls)
  updateCulling(dt) {
    this.cullT = (this.cullT || 0) - dt;
    if (this.cullT > 0 || !this.level || !this.level.meshes) return;
    this.cullT = 0.12;
    const cam = this.camera.position, dens = Math.max(0.004, this.scene.fog.density);
    const cutoff = clamp(2.15 / dens, 70, 420);
    if (!this.cullList) this.cullList = this.level.meshes.near.map((m) => { m.geometry.computeBoundingSphere(); return { m, c: m.geometry.boundingSphere.center, r: m.geometry.boundingSphere.radius }; });
    for (const e of this.cullList) e.m.visible = cam.distanceTo(e.c) - e.r < cutoff;
    const pick = Math.min(cutoff, 75);
    for (const p of this.level.pickups) if (!p.removed && p.mesh) p.mesh.visible = p.alive && cam.distanceTo(p.base) < pick;
  }
  updateWorldFx(dt) {
    const cam = this.camera.position;
    this.updateCulling(dt || 0.016);
    this.fx.update(dt, cam);
    this.lights.update(dt, cam);
    const lava = this.materials.lava;
    if (lava.map) { lava.map.offset.x += dt * 0.006; lava.map.offset.y += dt * 0.004; }
    lava.emissiveIntensity = 2.0 + Math.sin(this.realTime * 1.3) * 0.35;
    this.sky.material.uniforms.uTime.value = this.realTime;
    this.sky.position.copy(cam);
    // fog easing
    const fog = this.scene.fog;
    fog.density = damp(fog.density, this.fogTarget, 1.2, dt || 0.016);
    if (this.lightTarget) this.hemi.intensity = damp(this.hemi.intensity, this.lightTarget, 1.5, dt || 0.016);
    this.fx.setFog(fog.density);
    // shadow camera follows the player/camera
    const focus = this.state === 'playing' || this.state === 'dead' || this.state === 'victoryCam' ? this.player.pos : cam;
    this.sun.target.position.copy(focus);
    this.sun.position.copy(focus).addScaledVector(this.sunDir, 120);
    this.ambience.update(dt, cam);
    if (this.audio.ready) this.audio.updateListener(this.camera);
  }
  updateMusic(dt) {
    this.musicT -= dt;
    if (this.musicT > 0) return;
    this.musicT = 0.4;
    const st = this.state;
    if (st === 'dead' || st === 'victoryCam' || st === 'victory') return;
    const b = this.boss;
    if (b && b.alive && b.mode !== 'dormant' && b.mode !== 'intro') return; // boss phases drive music directly
    if (this.cinematic) return;
    const enc = this.level.activeEncounter();
    let near = false;
    for (const e of this.enemies) if (e.alive && e.aware && e.distToPlayer < 45) { near = true; break; }
    if (near) this.lastCombatT = this.time;
    const zone = this.level.currentZone;
    const base = (zone && zone.music) || 'explore';
    this.music.setState(enc || near || this.time - this.lastCombatT < 3 ? 'combat' : base);
  }
  render(dt) {
    this.frameNo = (this.frameNo || 0) + 1;
    if (this.renderer.shadowMap.enabled && this.frameNo % (this.shadowEvery || 1) === 0) this.renderer.shadowMap.needsUpdate = true;
    this.post.u.uTime.value = this.realTime;
    this.post.render(dt);
  }

  // ------------------------------------------------------------------ cameras
  updateMenuCam(dt) {
    const t = this.realTime * 0.05;
    this.camera.position.set(Math.sin(t) * 8, 6 + Math.sin(t * 1.7) * 1.5, 18 + Math.cos(t) * 4);
    this.camera.lookAt(0, 70, -640);
    if (Math.abs(this.camera.fov - 62) > 0.1) { this.camera.fov = 62; this.camera.updateProjectionMatrix(); }
    this.weapons.root.visible = false;
  }
  updateIntro(dt) {
    if (!this.intro) return this.endIntro();
    const skip = (this.input.hit('skip') || this.input.mouseHit(0)) && performance.now() - this.intro.startedAt > 600;
    if (this.intro.update(dt) || skip) {
      this.intro.finish(); this.intro = null;
      this.endIntro();
      this.shownTitles.add('causeway');
      this.hud.areaTitle('THE ASHEN CAUSEWAY', 'CROSS INTO THE FORTRESS OF VIGIL');
    }
  }
  updateCinematic(dt, realDt) {
    const c = this.cinematic, p = this.player;
    c.t += realDt;
    if (c.type === 'bossIntro') {
      const b = c.boss;
      const head = b.head.getWorldPosition(this._v);
      const eye = p.eye(new THREE.Vector3());
      const dx = head.x - eye.x, dz = head.z - eye.z;
      const yaw = Math.atan2(-dx, -dz), pitch = Math.atan2(head.y - eye.y, Math.hypot(dx, dz));
      const k = 1 - Math.exp(-3 * realDt);
      let dy = yaw - p.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
      p.yaw += dy * k; p.pitch += (pitch - p.pitch) * k;
      if (!c.titled && c.t > 3.6) { c.titled = true; this.hud.bossTitle(b.name, b.title); }
      p.updateCamera(this.camera, realDt);
    }
  }
  updateDeathCam(realDt) {
    this.deadT += realDt;
    const p = this.player, k = clamp(this.deadT / 0.9, 0, 1), e = 1 - Math.pow(1 - k, 3);
    this.camera.position.set(p.pos.x, p.pos.y + lerp(1.62, 0.35, e), p.pos.z);
    this.camera.rotation.set(p.pitch * (1 - e) + 0.15 * e, p.yaw, lerp(0, 0.55, e), 'YXZ');
    this.post.u.uFade.value = clamp((this.deadT - 1.0) / 1.2, 0, 0.55);
    if (this.deadT > 1.6 && !this.deathShown) { this.deathShown = true; this.input.exitLock(); this.menus.showDeath(); }
  }
  updateVictory(realDt) {
    this.victoryT += realDt;
    if (this.victoryT > 7.5 && this.state === 'victoryCam') {
      this.state = 'victory';
      this.input.exitLock();
      this.hud.show(false);
      this.menus.showVictory(this.stats);
    }
  }

  // ------------------------------------------------------------------ test hooks
  installDebug() {
    const g = this;
    window.__HB = {
      game: g, version: VERSION,
      state: () => ({ state: g.state, hp: g.player.health, pos: g.player.pos.toArray().map((v) => +v.toFixed(2)), enemies: g.enemies.filter((e) => e.alive).length, boss: g.boss ? { mode: g.boss.mode, hp: Math.round(g.boss.hp), phase: g.boss.phase, atk: g.boss.atk && g.boss.atk.kind } : null, zone: g.level.currentZone && g.level.currentZone.id, weapon: g.weapons.current && g.weapons.current.id, encounters: g.level.encounters.map((e) => e.def.id + ':' + e.state) }),
      teleport: (x, y, z, yaw = 0) => { g.player.pos.set(x, y, z); g.player.vel.set(0, 0, 0); g.player.yaw = yaw; },
      god: (on = true) => { g.godMode = on; },
      give: (...ids) => { for (const id of ids) g.giveWeapon(id); g.player.ammo.shells = 50; g.player.ammo.slugs = 24; g.player.ammo.cells = 300; },
      killAll: () => { for (const e of g.enemies) if (e.alive) e.die({}); },
      bossHp: (frac) => { if (g.boss) g.boss.hp = g.boss.maxHp * frac; },
      damageBoss: (n) => g.boss && g.boss.takeDamage(n, {}),
      checkpoint: (id) => { const cp = g.level.checkpoints[id]; if (cp) { g.reachCheckpoint(id); g.restartCheckpoint(); } },
      skipIntro: () => { if (g.state === 'intro' && g.intro) { g.intro.t = 999; } },
      meter: () => { g.player.meter = 100; },
      warp: (n) => { g.warp = n; },
      manual: (on = true) => { g.manual = on; g.last = performance.now(); },
      step: (dt = 1 / 60) => { g.realTime += dt; g.update(dt); g.render(dt); g.input.endFrame(); },
      fps: () => g.hud.fps.textContent,
      perf: () => g._perf,
      perfReset: () => { g._perf = { frames: 0, t0: performance.now(), cpu: 0, calls: 0, tris: 0 }; g.renderer.info.autoReset = false; },
    };
  }
}
const tick = () => new Promise((r) => setTimeout(r, 0));
