// Webcam hand-gesture controller (MediaPipe Hand Landmarker, runs fully in the browser).
//
// Mode "fingers" (default) — count raised fingers:
//   ☝️ 1 = W forward   ✌️ 2 = S back   3 = A left   4 = D right
//   🖐️ open palm = look (move hand left/right to turn, up/down to tilt)
//   ✊ fist = stop      🤏 pinch (thumb + index) = interact
//
// Mode "joystick" — open palm acts as a virtual stick:
//   hand up = W, down = S, left = A, right = D (with a dead-zone); ☝️ point + move = turn
//   ✊ fist = stop, 🤏 pinch = interact
import { CONFIG } from '../config.js';

const G = CONFIG.gesture;
// Landmark indices
const WRIST = 0, THUMB_TIP = 4, THUMB_IP = 3, INDEX_MCP = 5, INDEX_PIP = 6, INDEX_TIP = 8,
  MIDDLE_MCP = 9, MIDDLE_PIP = 10, MIDDLE_TIP = 12, RING_PIP = 14, RING_TIP = 16, PINKY_MCP = 17, PINKY_PIP = 18, PINKY_TIP = 20;
const CONNECTIONS = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];

const d2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export class GestureController {
  constructor({ video, canvas, label, fps, onInteract, onStatus }) {
    Object.assign(this, { video, canvas, labelEl: label, fpsEl: fps, onInteract, onStatus });
    this.ctx = canvas.getContext('2d');
    this.mode = 'fingers';
    this.active = false;
    this.landmarker = null;
    this.stream = null;
    this.candidate = null; this.candidateFrames = 0;
    this.pose = 'none';
    this.lastInteract = -Infinity;
    this.lastVideoTime = -1;
    this.frames = 0; this.fpsT = performance.now();
    this.out = { forward: false, back: false, left: false, right: false, turn: 0, pitch: 0 };
    this.palm = { x: 0.5, y: 0.5 };
  }

  async start() {
    if (this.active) return;
    this.status('Loading hand-tracking model…');
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera API not available. Open the game over http://localhost or https.');
    if (!this.landmarker) {
      const { FilesetResolver, HandLandmarker } = await import('../../vendor/mediapipe/vision_bundle.mjs');
      const fileset = await FilesetResolver.forVisionTasks(new URL(G.wasmPath, document.baseURI).href);
      let lastErr;
      for (const url of G.modelUrls) {
        for (const delegate of ['GPU', 'CPU']) {
          try {
            this.landmarker = await HandLandmarker.createFromOptions(fileset, {
              baseOptions: { modelAssetPath: new URL(url, document.baseURI).href, delegate },
              runningMode: 'VIDEO', numHands: 1,
              minHandDetectionConfidence: 0.6, minHandPresenceConfidence: 0.6, minTrackingConfidence: 0.5,
            });
            break;
          } catch (e) { lastErr = e; }
        }
        if (this.landmarker) break;
      }
      if (!this.landmarker) throw lastErr || new Error('Could not load hand model');
    }
    this.status('Requesting camera…');
    this.stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: 'user' }, audio: false });
    this.video.srcObject = this.stream;
    await this.video.play();
    this.canvas.width = this.video.videoWidth || 640;
    this.canvas.height = this.video.videoHeight || 480;
    this.active = true;
    this.status('Show your hand to the camera');
    this.loop();
  }

  stop() {
    this.active = false;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.reset();
  }

  reset() { Object.assign(this.out, { forward: false, back: false, left: false, right: false, turn: 0, pitch: 0 }); }

  status(text) { this.labelEl.textContent = text; this.onStatus?.(text); }

  loop = () => {
    if (!this.active) return;
    const v = this.video;
    if (v.readyState >= 2 && v.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = v.currentTime;
      const res = this.landmarker.detectForVideo(v, performance.now());
      const lm = res.landmarks?.[0];
      this.draw(lm);
      this.interpret(lm);
      this.frames++;
      const now = performance.now();
      if (now - this.fpsT > 1000) { this.fpsEl.textContent = `${this.frames} fps`; this.frames = 0; this.fpsT = now; }
    }
    // rAF keeps working while the page is visible; requestVideoFrameCallback is used where available.
    if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(this.loop);
    else requestAnimationFrame(this.loop);
  };

  /** Classify a single frame into a pose name. Pure function: easy to unit-test. */
  static classify(lm) {
    if (!lm) return { pose: 'none', count: 0 };
    const palm = d2(lm[WRIST], lm[MIDDLE_MCP]) || 1e-3;
    const ext = (tip, pip) => d2(lm[tip], lm[WRIST]) > d2(lm[pip], lm[WRIST]) * 1.12;
    const fingers = [ext(INDEX_TIP, INDEX_PIP), ext(MIDDLE_TIP, MIDDLE_PIP), ext(RING_TIP, RING_PIP), ext(PINKY_TIP, PINKY_PIP)];
    const thumbOut = d2(lm[THUMB_TIP], lm[PINKY_MCP]) > d2(lm[THUMB_IP], lm[PINKY_MCP]) * 1.08 && d2(lm[THUMB_TIP], lm[INDEX_MCP]) > palm * 0.55;
    // In a fist the thumb rests on the curled index, so a pinch also needs the index tip away from the palm.
    const pinch = d2(lm[THUMB_TIP], lm[INDEX_TIP]) < palm * G.pinchRatio && d2(lm[INDEX_TIP], lm[WRIST]) > palm * 0.95;
    const count = fingers.filter(Boolean).length;
    let pose;
    if (pinch) pose = 'pinch';
    else if (count === 0) pose = 'fist';
    else if (count === 4 && thumbOut) pose = 'palm';
    else if (count === 4) pose = 'four';
    else if (count === 3 && fingers[0] && fingers[1] && fingers[2]) pose = 'three';
    else if (count === 2 && fingers[0] && fingers[1]) pose = 'two';
    else if (count === 1 && fingers[0]) pose = 'one';
    else pose = 'unknown';
    return { pose, count, fingers, thumbOut, pinch };
  }

  interpret(lm) {
    const { pose } = GestureController.classify(lm);
    // Debounce: a pose must hold for N frames (pinch reacts a bit faster)
    if (pose === this.candidate) this.candidateFrames++;
    else { this.candidate = pose; this.candidateFrames = 1; }
    const need = pose === 'pinch' ? 2 : G.stableFrames;
    if (this.candidateFrames >= need && pose !== this.pose) {
      this.pose = pose;
      if (pose === 'pinch' && performance.now() - this.lastInteract > G.interactCooldown) {
        this.lastInteract = performance.now();
        this.onInteract?.();
      }
    }

    this.reset();
    if (!lm) { this.status('No hand detected'); return; }
    // Palm centre in mirrored screen space: +x = user's right, +y = up
    const cx = 1 - (lm[WRIST].x + lm[MIDDLE_MCP].x) / 2;
    const cy = 1 - (lm[WRIST].y + lm[MIDDLE_MCP].y) / 2;
    this.palm.x += (cx - this.palm.x) * 0.5;
    this.palm.y += (cy - this.palm.y) * 0.5;
    const ox = this.palm.x - 0.5, oy = this.palm.y - 0.5;
    const o = this.out;
    let label;

    if (this.mode === 'fingers') {
      switch (this.pose) {
        case 'one': o.forward = true; label = '☝️ 1 finger → Forward (W)'; break;
        case 'two': o.back = true; label = '✌️ 2 fingers → Back (S)'; break;
        case 'three': o.left = true; label = '3 fingers → Left (A)'; break;
        case 'four': o.right = true; label = '4 fingers → Right (D)'; break;
        case 'palm':
          o.turn = Math.abs(ox) > G.deadzone ? Math.max(-1, Math.min(1, (ox - Math.sign(ox) * G.deadzone) * 4)) : 0;
          o.pitch = Math.abs(oy) > G.deadzone * 1.5 ? (oy - Math.sign(oy) * G.deadzone * 1.5) * 2 : 0;
          label = `🖐️ Look ${o.turn > 0.05 ? '→' : o.turn < -0.05 ? '←' : '•'}`; break;
        case 'fist': label = '✊ Stop'; break;
        case 'pinch': label = '🤏 Interact'; break;
        default: label = 'Hand seen — make a gesture';
      }
    } else {
      switch (this.pose) {
        case 'palm': case 'four': {
          const dz = G.deadzone;
          o.forward = oy > dz; o.back = oy < -dz; o.right = ox > dz; o.left = ox < -dz;
          const dirs = [o.forward && 'W', o.back && 'S', o.left && 'A', o.right && 'D'].filter(Boolean).join('+');
          label = `🖐️ Stick ${dirs || '• centre'}`; break;
        }
        case 'one':
          o.turn = Math.abs(ox) > G.deadzone ? Math.max(-1, Math.min(1, (ox - Math.sign(ox) * G.deadzone) * 4)) : 0;
          label = `☝️ Turn ${o.turn > 0.05 ? '→' : o.turn < -0.05 ? '←' : '•'}`; break;
        case 'fist': label = '✊ Stop'; break;
        case 'pinch': label = '🤏 Interact'; break;
        default: label = 'Open palm = stick, ☝️ = turn';
      }
    }
    this.labelEl.textContent = label;
  }

  draw(lm) {
    const { ctx, canvas } = this;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (this.mode === 'joystick') {
      ctx.strokeStyle = 'rgba(243,207,114,.5)'; ctx.lineWidth = 2;
      const w = canvas.width, h = canvas.height, dz = G.deadzone;
      ctx.strokeRect(w * (0.5 - dz), h * (0.5 - dz), w * dz * 2, h * dz * 2);
    }
    if (!lm) return;
    ctx.strokeStyle = '#f3cf72'; ctx.lineWidth = 3;
    for (const [a, b] of CONNECTIONS) {
      ctx.beginPath();
      ctx.moveTo(lm[a].x * canvas.width, lm[a].y * canvas.height);
      ctx.lineTo(lm[b].x * canvas.width, lm[b].y * canvas.height);
      ctx.stroke();
    }
    ctx.fillStyle = '#e2574c';
    for (const p of lm) { ctx.beginPath(); ctx.arc(p.x * canvas.width, p.y * canvas.height, 4, 0, 7); ctx.fill(); }
  }
}
