// Keyboard / mouse input with action bindings and pointer lock management.
export const BINDINGS = {
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  jump: ['Space'],
  dash: ['ShiftLeft', 'ShiftRight', 'KeyQ'],
  slide: ['KeyC'],
  reload: ['KeyR'],
  execute: ['KeyF'],
  wrath: ['KeyG'],
  interact: ['KeyE'],
  w1: ['Digit1'], w2: ['Digit2'], w3: ['Digit3'], w4: ['Digit4'],
  pause: ['Escape', 'KeyP'],
  skip: ['Space', 'Enter', 'Escape'],
};

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.down = new Set();
    this.pressed = new Set();
    this.mouseDX = 0; this.mouseDY = 0;
    this.buttons = 0; this.buttonsPressed = 0; this.buttonsReleased = 0;
    this.wheel = 0;
    this.locked = false;
    this.enabled = true;
    this.virtualLock = false; // used by automated tests
    this.onLockChange = null;
    this.anyKeyCallbacks = [];

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (!e.repeat) { this.pressed.add(e.code); for (const cb of this.anyKeyCallbacks) cb(e); }
      this.down.add(e.code);
    });
    window.addEventListener('keyup', (e) => { this.down.delete(e.code); });
    window.addEventListener('blur', () => { this.down.clear(); this.buttons = 0; });
    window.addEventListener('mousedown', (e) => {
      const bit = 1 << e.button;
      this.buttons |= bit; this.buttonsPressed |= bit;
    });
    window.addEventListener('mouseup', (e) => {
      const bit = 1 << e.button;
      this.buttons &= ~bit; this.buttonsReleased |= bit;
    });
    window.addEventListener('mousemove', (e) => {
      if (this.locked || this.virtualLock) {
        const mx = e.movementX || 0, my = e.movementY || 0;
        if (Math.abs(mx) > 350 || Math.abs(my) > 350) return; // drop spurious spikes (e.g. right after pointer lock)
        this.mouseDX += mx; this.mouseDY += my;
      }
    });
    window.addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); }, { passive: true });
    window.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.canvas;
      if (this.onLockChange) this.onLockChange(this.locked);
    });
  }

  requestLock() {
    if (this.locked) return Promise.resolve(true);
    try {
      const r = this.canvas.requestPointerLock({ unadjustedMovement: false });
      if (r && r.then) return r.then(() => true).catch(() => {
        try { const r2 = this.canvas.requestPointerLock(); if (r2 && r2.catch) r2.catch(() => {}); } catch { /* ignore */ }
        return false;
      });
      return Promise.resolve(true);
    } catch { return Promise.resolve(false); }
  }
  exitLock() { if (document.pointerLockElement) document.exitPointerLock(); }

  isDown(action) { const b = BINDINGS[action]; if (!b) return false; for (const k of b) if (this.down.has(k)) return true; return false; }
  hit(action) { const b = BINDINGS[action]; if (!b) return false; for (const k of b) if (this.pressed.has(k)) return true; return false; }
  mouse(btn) { return (this.buttons & (1 << btn)) !== 0; }
  mouseHit(btn) { return (this.buttonsPressed & (1 << btn)) !== 0; }
  mouseReleased(btn) { return (this.buttonsReleased & (1 << btn)) !== 0; }
  consumeKey(code) { this.pressed.delete(code); }
  endFrame() {
    this.pressed.clear(); this.mouseDX = 0; this.mouseDY = 0;
    this.buttonsPressed = 0; this.buttonsReleased = 0; this.wheel = 0;
  }
}
