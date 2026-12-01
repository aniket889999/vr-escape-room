// Unit tests for the gesture classifier & WASD mapping, using synthetic MediaPipe landmarks.
//   node tests/gesture.test.mjs
import assert from 'node:assert/strict';
import { GestureController } from '../src/input/gesture.js';

// Build 21 landmarks for a right hand facing the camera. ext = [index, middle, ring, pinky]
function hand({ ext = [0, 0, 0, 0], thumb = false, pinch = false, dx = 0, dy = 0 } = {}) {
  const P = (x, y) => ({ x: x + dx, y: y + dy, z: 0 });
  const lm = new Array(21);
  lm[0] = P(0.5, 0.8);                                     // wrist
  const xs = [0.44, 0.49, 0.54, 0.59];                     // index..pinky columns
  [5, 9, 13, 17].forEach((mcp, i) => {
    lm[mcp] = P(xs[i], 0.62);
    const e = ext[i];
    lm[mcp + 1] = P(xs[i], e ? 0.52 : 0.56);              // pip
    lm[mcp + 2] = P(xs[i], e ? 0.46 : 0.62);              // dip
    lm[mcp + 3] = P(xs[i], e ? 0.40 : 0.67);              // tip (curled tips fold back toward wrist)
  });
  lm[1] = P(0.45, 0.75); lm[2] = P(0.41, 0.70);
  lm[3] = thumb ? P(0.37, 0.66) : P(0.45, 0.68);
  lm[4] = thumb ? P(0.31, 0.62) : P(0.48, 0.66);
  if (pinch) { lm[4] = P(lm[8].x + 0.01, lm[8].y + 0.01); }
  return lm;
}

const cases = [
  ['fist', hand()],
  ['one', hand({ ext: [1, 0, 0, 0] })],
  ['two', hand({ ext: [1, 1, 0, 0] })],
  ['three', hand({ ext: [1, 1, 1, 0] })],
  ['four', hand({ ext: [1, 1, 1, 1] })],
  ['palm', hand({ ext: [1, 1, 1, 1], thumb: true })],
  ['pinch', hand({ ext: [1, 0, 0, 0], pinch: true })],
];
for (const [want, lm] of cases) {
  const got = GestureController.classify(lm).pose;
  assert.equal(got, want, `expected ${want}, got ${got}`);
  console.log('✓ classify', want);
}

// Mapping: feed frames through interpret() and check the WASD output
const stubCanvas = { getContext: () => ({}) };
const label = { textContent: '' };
let interacts = 0;
const gc = new GestureController({ video: {}, canvas: stubCanvas, label, fps: {}, onInteract: () => interacts++ });
const feed = (lm, n = 4) => { for (let i = 0; i < n; i++) gc.interpret(lm); return { ...gc.out }; };

assert.ok(feed(hand({ ext: [1, 0, 0, 0] })).forward, '1 finger = W');
assert.ok(feed(hand({ ext: [1, 1, 0, 0] })).back, '2 fingers = S');
assert.ok(feed(hand({ ext: [1, 1, 1, 0] })).left, '3 fingers = A');
assert.ok(feed(hand({ ext: [1, 1, 1, 1] })).right, '4 fingers = D');
const stop = feed(hand());
assert.ok(!stop.forward && !stop.back && !stop.left && !stop.right, 'fist = stop');
feed(hand({ ext: [1, 0, 0, 0], pinch: true }));
assert.equal(interacts, 1, 'pinch fires interact once');
feed(hand({ ext: [1, 0, 0, 0], pinch: true }));
assert.equal(interacts, 1, 'holding pinch does not repeat');
// open palm on the user's right side of the (mirrored) image -> turn right
const look = feed(hand({ ext: [1, 1, 1, 1], thumb: true, dx: -0.3 }), 8);
assert.ok(look.turn > 0.1, 'palm to the right turns right: ' + look.turn);
console.log('✓ finger mode W/S/A/D, stop, pinch, look');

gc.mode = 'joystick';
const up = feed(hand({ ext: [1, 1, 1, 1], thumb: true, dy: -0.35 }), 10);
assert.ok(up.forward && !up.back, 'joystick: palm up = W');
const left = feed(hand({ ext: [1, 1, 1, 1], thumb: true, dx: 0.3, dy: -0.15 }), 10);
assert.ok(left.left, 'joystick: palm to user\'s left = A');
console.log('✓ joystick mode');
console.log('PASS gesture tests');
