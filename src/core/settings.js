const KEY = 'hellbound.settings.v1';

// Graphics presets, cheapest first. renderScale = render pixels per CSS pixel (clamped to the display's).
export const GFX_KEYS = ['renderScale', 'shadows', 'lights', 'particles', 'post', 'bloom', 'aa', 'aniso', 'materials', 'filmFx'];
export const GFX_PRESETS = {
  potato:  { renderScale: 0.4,  shadows: 'off',   lights: 2,  particles: 'low',    post: false, bloom: false, aa: 'off',  aniso: 1,  materials: 'low',  filmFx: false },
  verylow: { renderScale: 0.55, shadows: 'off',   lights: 4,  particles: 'low',    post: true,  bloom: false, aa: 'off',  aniso: 1,  materials: 'low',  filmFx: false },
  low:     { renderScale: 0.7,  shadows: 'off',   lights: 4,  particles: 'medium', post: true,  bloom: true,  aa: 'off',  aniso: 2,  materials: 'high', filmFx: true },
  medium:  { renderScale: 1.0,  shadows: 'low',   lights: 6,  particles: 'high',   post: true,  bloom: true,  aa: 'fxaa', aniso: 4,  materials: 'high', filmFx: true },
  high:    { renderScale: 1.5,  shadows: 'high',  lights: 8, particles: 'high',   post: true,  bloom: true,  aa: 'fxaa', aniso: 8,  materials: 'high', filmFx: true },
  ultra:   { renderScale: 2.0,  shadows: 'ultra', lights: 12, particles: 'high',   post: true,  bloom: true,  aa: 'fxaa', aniso: 16, materials: 'high', filmFx: true },
};
export const GFX_PRESET_ORDER = ['potato', 'verylow', 'low', 'medium', 'high', 'ultra'];
export const GFX_PRESET_INFO = {
  potato: 'For very old or integrated graphics. Low resolution, no screen effects, minimal lights.',
  verylow: 'For weak laptops. Low resolution, no shadows or bloom, fewer lights and particles.',
  low: 'Reduced resolution, no shadows, lighter particles.',
  medium: 'Native resolution, soft shadows, anti-aliasing.',
  high: 'Sharper on high-DPI screens, detailed shadows. The intended look.',
  ultra: 'Full display resolution, highest shadows and lights. Needs a strong GPU.',
};
export const DEFAULT_SETTINGS = {
  sensitivity: 1.0,
  invertY: false,
  fov: 100,          // horizontal FOV in degrees
  brightness: 1.0,   // exposure multiplier (0.5 – 2)
  master: 0.8,
  music: 0.65,
  sfx: 0.9,
  graphicsPreset: 'high', // a GFX_PRESETS key or 'custom'
  ...GFX_PRESETS_HIGH(),
  fpsLimit: 0,       // 0 = off, else frames per second
  dynamicRes: true,  // lower the render resolution automatically when the frame rate drops
  shake: 1.0,
  showFps: false,
  gore: 'full',      // full | reduced
  impactFrames: true, // flashing two-tone impact frames on the heaviest hits
  difficulty: 'damned',
};

function GFX_PRESETS_HIGH() { return { renderScale: 1.5, shadows: 'high', lights: 8, particles: 'high', post: true, bloom: true, aa: 'fxaa', aniso: 8, materials: 'high', filmFx: true }; }
function safeGet(k) { try { return localStorage.getItem(k); } catch { return null; } }
function safeSet(k, v) { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } }

export class Settings {
  constructor() {
    this.values = { ...DEFAULT_SETTINGS };
    const raw = safeGet(KEY);
    if (raw) {
      try {
        const saved = JSON.parse(raw);
        Object.assign(this.values, saved);
        // migrate the old single "quality" setting
        if (saved.quality && !saved.graphicsPreset) { this.values.graphicsPreset = saved.quality; Object.assign(this.values, GFX_PRESETS[saved.quality] || {}); }
        delete this.values.quality;
      } catch { /* ignore */ }
    }
    this.listeners = [];
  }
  get(k) { return this.values[k]; }
  set(k, v) { this.values[k] = v; this.save(); for (const l of this.listeners) l(k, v); }
  setMany(obj) { Object.assign(this.values, obj); this.save(); for (const l of this.listeners) l('*', obj); }
  applyPreset(name) { if (GFX_PRESETS[name]) this.setMany({ ...GFX_PRESETS[name], graphicsPreset: name }); }
  reset() { this.values = { ...DEFAULT_SETTINGS }; this.save(); for (const k in this.values) for (const l of this.listeners) l(k, this.values[k]); }
  onChange(fn) { this.listeners.push(fn); }
  save() { safeSet(KEY, JSON.stringify(this.values)); }
}

const SAVE_KEY = 'hellbound.save.v1';
export class SaveData {
  constructor() {
    this.data = { relics: [], checkpoint: null, unlocked: ['gate'], bestTimes: {}, completed: false };
    const raw = safeGet(SAVE_KEY);
    if (raw) { try { Object.assign(this.data, JSON.parse(raw)); } catch { /* ignore */ } }
  }
  save() { safeSet(SAVE_KEY, JSON.stringify(this.data)); }
  hasRelic(id) { return this.data.relics.includes(id); }
  addRelic(id) { if (!this.hasRelic(id)) { this.data.relics.push(id); this.save(); } }
  setCheckpoint(cp) { this.data.checkpoint = cp; this.save(); }
  clearCheckpoint() { this.data.checkpoint = null; this.save(); }
}
