// Keyboard + mouse: W forward, S back, A/D strafe (swappable), mouse look via pointer lock.
import { CONFIG } from '../config.js';

export class KeyboardMouse {
  constructor(dom, { onInteract, onHint, onGesture, onPause, onLook }) {
    this.dom = dom;
    this.down = new Set();
    this.swapAD = false;
    this.sensitivity = 1;
    this.invertY = false;
    this.enabled = false;
    this.cb = { onInteract, onHint, onGesture, onPause, onLook };
    this.dragging = false;

    const isKey = (action, code) => CONFIG.keys[action].includes(code);
    window.addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      if (e.code === 'Escape') return; // handled via pointerlockchange / below
      this.down.add(e.code);
      if (e.repeat) return;
      if (isKey('interact', e.code)) this.cb.onInteract();
      if (isKey('hint', e.code)) this.cb.onHint();
      if (isKey('gesture', e.code)) this.cb.onGesture();
      if (e.code === 'KeyP') this.cb.onPause();
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => this.down.clear());

    // Pointer lock look; fall back to click-drag if lock is unavailable (e.g. sandboxed iframe)
    dom.addEventListener('mousedown', (e) => {
      if (!this.enabled) return;
      if (document.pointerLockElement !== dom) {
        try {
          const p = dom.requestPointerLock?.();
          if (p && p.catch) p.catch(() => { this.lockFailed = true; });
        } catch (_) { this.lockFailed = true; }
        this.dragging = true;
        this.lastX = this.startX = e.clientX; this.lastY = this.startY = e.clientY;
        this.downAt = performance.now();
      } else if (e.button === 0) this.cb.onInteract();
    });
    window.addEventListener('mouseup', () => {
      // A quick click without pointer lock still interacts.
      if (this.dragging && this.lockFailed && document.pointerLockElement !== dom &&
          performance.now() - this.downAt < 250 && Math.hypot(this.lastX - this.startX, this.lastY - this.startY) < 6) this.cb.onInteract();
      this.dragging = false;
    });
    window.addEventListener('mousemove', (e) => {
      if (!this.enabled) return;
      const k = CONFIG.player.mouseSensitivity * this.sensitivity;
      if (document.pointerLockElement === dom) {
        this.cb.onLook(e.movementX * k, e.movementY * k * (this.invertY ? -1 : 1));
      } else if (this.dragging) {
        this.cb.onLook((e.clientX - this.lastX) * k * 1.4, (e.clientY - this.lastY) * k * 1.4 * (this.invertY ? -1 : 1));
        this.lastX = e.clientX; this.lastY = e.clientY;
      }
    });
    document.addEventListener('pointerlockerror', () => { this.lockFailed = true; });
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement === dom) this.wasLocked = true;
      else if (this.enabled && this.wasLocked) { this.wasLocked = false; this.cb.onPause(); }
    });
    window.addEventListener('keydown', (e) => { if (e.code === 'Escape' && this.enabled && document.pointerLockElement !== dom) this.cb.onPause(); });
  }

  has(action) { return CONFIG.keys[action].some((c) => this.down.has(c)); }

  state() {
    let left = this.has('left'), right = this.has('right');
    if (this.swapAD) [left, right] = [right, left];
    return {
      forward: this.has('forward'),
      back: this.has('back'),
      left, right,
      run: this.has('run'),
      turn: (this.has('turnRight') ? 1 : 0) - (this.has('turnLeft') ? 1 : 0),
    };
  }

  releaseLock() { if (document.pointerLockElement) document.exitPointerLock(); }
}
