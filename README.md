# The Archivist's Study — VR Escape Room

An immersive, browser-based **virtual-reality escape room** built with **Three.js + WebXR**, playable three ways:

| Input | Move | Look | Interact |
|---|---|---|---|
| **Keyboard + mouse** | **W** forward · **S** back · **A** left · **D** right (Shift = faster) | Mouse (or ← →) | **E** / click |
| **Hand gestures (webcam)** | ☝️ 1 finger = W · ✌️ 2 = S · 3 fingers = A · 4 fingers = D · ✊ fist = stop | 🖐️ open palm, move hand left/right/up/down | 🤏 pinch |
| **VR headset** (Meta Quest, etc.) | Left thumbstick | Your head · right stick = 30° snap turn | Trigger, or pinch with hand tracking |

A second gesture layout, **Joystick mode** (palm up/down/left/right = W/S/A/D), and an **A/D swap** are in *Settings*.

> Story: Professor Ilse Varga vanished the night every clock in her house stopped. You have 15 minutes to restore power, solve her puzzles and get out.

---

## Run it

Camera access and WebXR only work on `http://localhost` or `https://`, so open the game through a local server (not by double-clicking `index.html`).

**Windows:** double-click `start.bat` → opens `http://localhost:8080`
**macOS / Linux:** `./start.sh`
**Any OS with Node:** `npm start`

Then click **Enter the study**. Click into the game to capture the mouse; **Esc** pauses.

### Hand gestures
Click **Enable hand gestures** (or press **G** in-game) and allow the camera. The tracking model (about 8 MB) downloads from Google's MediaPipe CDN the first time. To play gestures fully offline, run `tools/get-model.ps1` (Windows) or `tools/get-model.sh` once, which saves it to `models/`.

Tips: sit about an arm's length from the webcam with your palm facing it and good front lighting. Hold a gesture for a moment (it needs 3 stable frames).

### VR headset
WebXR needs HTTPS on a headset. Easiest route: push the folder to a GitHub repo → *Settings → Pages* → deploy from `main`. Open the `https://<you>.github.io/<repo>/` URL in the Quest browser and press **ENTER VR**. A wrist panel on your left controller shows the timer, objective and inventory.

---

## The puzzles

1. **Light** — Only the desk lamp works. Open the desk drawer, take the fuse, seat it in the breaker panel on the west wall, pull the lever.
2. **Colour** — Power reveals four glowing orbs in the painting, each with a Roman numeral. Press the pedestal buttons in numeral order.
3. **Time** — A bookshelf slides away to reveal a safe asking *"When did time stop?"* The code is the time on the stopped wall clock (HHMM).
4. **Escape** — Take the key from the safe, unlock the north door and walk out.

The colour order and clock time are **randomised every run**, so answers can't be memorised. Press **H** for progressive hints (−30 s each). Wrong answers reset the puzzle and count as mistakes; your end rank (S–D) weighs time, hints and mistakes. Best time is saved locally.

---

## Project structure

```
index.html              screens, HUD, import map
css/style.css           UI styling
src/
  main.js               renderer, game loop, input routing, screens
  config.js             all tuning values (speeds, keys, time limit, gesture thresholds)
  world.js              room shell, furniture, lights, dust, collision boxes
  puzzles.js            puzzle objects + state machine + hints
  interaction.js        ray picking, highlight, occlusion
  player.js             first-person rig, collision & sliding, VR snap turn
  ui.js                 HUD, toasts, inventory, in-headset wrist panel
  audio.js              synthesised sound effects (Web Audio, no files)
  textures.js           procedural textures (no image files)
  input/keyboard.js     WASD + pointer-lock mouse look
  input/gesture.js      MediaPipe hand tracking → gestures → WASD
  input/xr.js           WebXR controllers, thumbstick locomotion, select
vendor/                 three.js r170 + MediaPipe Tasks Vision 0.10.14 (offline copies)
tests/
  gesture.test.mjs      unit tests for the gesture classifier and mapping
  e2e_playthrough.py    headless-browser test that plays the whole game
docs/PROJECT_REPORT.md  course report: design, algorithms, testing
```

No build step, no bundler: plain ES modules. Everything except the hand model is in the folder.

## Tests

```bash
node tests/gesture.test.mjs                         # gesture classifier + W/S/A/D mapping
pip install playwright && playwright install chromium
python -m http.server 8080 &                        # serve the project
python tests/e2e_playthrough.py http://localhost:8080
```
The end-to-end test boots the game in headless Chrome, checks that W and D move the player, then solves every puzzle (including one deliberate wrong answer) through the same ray-picking path a player uses, and asserts the escape.

## Customising

- Keys, speeds, time limit, hint penalty: `src/config.js`
- Gesture sensitivity: `CONFIG.gesture` (`stableFrames`, `pinchRatio`, `deadzone`)
- Add a puzzle: build its objects in `src/puzzles.js`, register them with `this.interactions.add(object, { prompt, onUse, enabled })`, and add a stage to `objective()` / `hints()`.

## Credits

[three.js](https://threejs.org) (MIT) · [MediaPipe Tasks Vision](https://developers.google.com/mediapipe) (Apache-2.0). All 3D models, textures and sounds are generated in code.
