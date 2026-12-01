// Central tuning values. Change things here instead of hunting through the code.
export const CONFIG = {
  timeLimit: 15 * 60,          // seconds
  hintPenalty: 30,             // seconds removed per hint
  interactDistance: 2.6,       // metres
  room: { w: 8, d: 8, h: 3.2 },

  player: {
    height: 1.6,
    radius: 0.28,
    walkSpeed: 2.0,            // m/s
    runSpeed: 3.4,
    turnSpeed: 1.9,            // rad/s for arrow keys / gestures
    mouseSensitivity: 0.0022,
  },

  // Keyboard map (KeyboardEvent.code). A/D can be swapped in Settings.
  keys: {
    forward: ['KeyW', 'ArrowUp'],
    back: ['KeyS', 'ArrowDown'],
    left: ['KeyA'],
    right: ['KeyD'],
    turnLeft: ['ArrowLeft'],
    turnRight: ['ArrowRight'],
    run: ['ShiftLeft', 'ShiftRight'],
    interact: ['KeyE', 'Enter'],
    hint: ['KeyH'],
    gesture: ['KeyG'],
  },

  vr: {
    moveSpeed: 1.8,
    snapTurn: Math.PI / 6,     // 30°
    deadzone: 0.2,
  },

  gesture: {
    stableFrames: 3,           // frames a pose must hold before it counts
    pinchRatio: 0.32,          // pinch distance / palm size
    deadzone: 0.07,            // joystick mode, normalised image units
    interactCooldown: 700,     // ms
    // Local model first (run tools/get-model.sh), then Google's CDN.
    modelUrls: [
      './models/hand_landmarker.task',
      'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
    ],
    wasmPath: './vendor/mediapipe/wasm',
  },
};

export const COLORS = {
  red: 0xd8453b,
  green: 0x3fae5a,
  blue: 0x3b7bd8,
  yellow: 0xe8c23a,
};
