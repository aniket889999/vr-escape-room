# Project Report — The Archivist's Study: An Immersive VR Escape Room with Multimodal Controls

## 1. Abstract
This project is a browser-based virtual-reality escape room in which the player must solve a chain of puzzles inside a locked study within 15 minutes. It runs on a normal laptop (keyboard and mouse), on any webcam-equipped computer using **real-time hand-gesture control**, and inside VR headsets via **WebXR**. The same scene, puzzle logic and interaction system serve all three input methods. No installation, game engine or downloaded 3D assets are required: geometry, textures and sound are generated procedurally in code, and the game itself is about 2,100 lines of modular JavaScript.

## 2. Objectives
1. Build an immersive 3D escape room with lighting, shadows, atmosphere and audio feedback.
2. Provide first-person movement with **W (forward), S (back), A (left), D (right)** and mouse look.
3. Map **hand gestures** captured from an ordinary webcam onto the same W/S/A/D actions, plus look and interact.
4. Support **VR headsets** with thumbstick locomotion, snap turning, ray interaction and hand-tracking pinch.
5. Design puzzles that are logically linked, randomised per session, and supported by a hint system.
6. Keep the code modular, configurable and tested.

## 3. Existing systems and motivation
- Commercial VR escape rooms (e.g. native Unity/Unreal titles) require a headset and an app-store install.
- Meta's open-source *Cryptic Cabinet* is a mixed-reality escape room built in Unity for Quest; *Project Flowerbed* showed that Three.js + WebXR can carry full VR games in the browser.
- An earlier open-source WebXR escape room (msub2/escape-room, React XR) was left work-in-progress in 2023.
- Webcam hand-tracking demos with MediaPipe + Three.js exist, but control single objects rather than full first-person navigation.

**Gap addressed:** a complete, playable escape room that works with *or without* a headset and adds controller-free gesture navigation for users who have only a webcam.

## 4. Technology stack
| Layer | Choice | Reason |
|---|---|---|
| Rendering | Three.js r170 (WebGL 2) | Mature, built-in WebXR support |
| VR | WebXR Device API (`local-floor`, optional `hand-tracking`) | Runs in Quest Browser, Chrome, Edge without an app |
| Hand tracking | MediaPipe Tasks Vision — Hand Landmarker (WASM, GPU/CPU delegate) | 21 3D landmarks per hand in real time, fully client-side (no video leaves the device) |
| Audio | Web Audio API (synthesised) | Zero asset files |
| Textures | Canvas 2D procedural generation | Zero asset files, offline |
| Tests | Node `assert` (unit), Playwright + headless Chrome (end-to-end) | Automated verification |

## 5. System architecture

```
          ┌──────────────┐   ┌───────────────┐   ┌───────────┐
Inputs →  │ KeyboardMouse│   │GestureControl.│   │  XRInput  │
          └──────┬───────┘   └──────┬────────┘   └─────┬─────┘
                 │ {forward,back,left,right,turn}      │ thumbsticks, select
                 └──────────────┬──────────────────────┘
                                ▼
                        ┌──────────────┐  collision  ┌────────────┐
                        │    Player    │◄───────────►│   World    │
                        └──────┬───────┘             │(room, light│
                               │ camera / ray        │ colliders) │
                               ▼                     └────────────┘
                       ┌────────────────┐  onUse()  ┌──────────────┐
                       │  Interactions  │──────────►│  EscapeRoom  │
                       │ (ray pick, glow│           │ (puzzles,    │
                       │  occlusion)    │           │ state, hints)│
                       └────────────────┘           └──────┬───────┘
                                                           ▼
                                                  UI (HUD / VR wrist panel), Sound
```
Every input device produces the same small command object, so the player, puzzles and UI never need to know which device is in use.

## 6. Module description
| Module | Responsibility |
|---|---|
| `main.js` | Renderer set-up (ACES tone mapping, soft shadows, PMREM environment), game loop, screen flow, input routing, scoring |
| `world.js` | Room shell with wainscot and wallpaper, trims, doorway and exit corridor, furniture, pendant/emergency/spot lights, dust particles, power-blend function |
| `puzzles.js` | All puzzle props and the `EscapeRoom` state machine (`power → colour → safe → key → door → exit`), randomisation, objectives, progressive hints |
| `interaction.js` | Raycast picking with occlusion (walls block interaction), per-object material cloning, pulsing highlight |
| `player.js` | First-person rig; circle-vs-AABB collision with axis-separated sliding; VR head-relative movement and snap turn around the head |
| `input/keyboard.js` | Key state, pointer-lock mouse look with drag fallback, A/D swap, invert-Y |
| `input/gesture.js` | Webcam capture, MediaPipe inference, pose classification, debouncing, mapping to W/S/A/D |
| `input/xr.js` | Controller rays, grip visuals, thumbstick polling (xr-standard mapping), select events |
| `ui.js` | HUD, toasts, notes, inventory, canvas-texture wrist panel for VR |

## 7. Key algorithms

### 7.1 Gesture classification
For each frame the Hand Landmarker returns 21 normalised landmarks. With palm size `p = |wrist − middle_MCP|`:
- A finger is **extended** if `|tip − wrist| > 1.12 × |PIP − wrist|`.
- The thumb is **out** if its tip is farther from the pinky MCP than its IP joint is, and away from the index MCP.
- **Pinch** if `|thumb_tip − index_tip| < 0.32 p` *and* the index tip is more than `0.95 p` from the wrist (this second test stops a closed fist, where the thumb rests on the curled index, being misread as a pinch — a bug found by the unit tests).

| Pose | Rule | Finger mode | Joystick mode |
|---|---|---|---|
| Fist | 0 fingers | Stop | Stop |
| One | index only | **W** forward | Turn (by hand x) |
| Two | index + middle | **S** back | — |
| Three | index + middle + ring | **A** left | — |
| Four | four fingers, thumb in | **D** right | Stick |
| Open palm | four fingers + thumb | Look (hand offset → yaw/pitch) | Stick: up W, down S, left A, right D |
| Pinch | see above | Interact | Interact |

**Debouncing:** a pose must hold for 3 consecutive frames (2 for pinch) before it takes effect, and pinch fires once per gesture with a 700 ms cooldown, which removes flicker between poses. Coordinates are mirrored so "move your hand right" turns right, as in a mirror.

### 7.2 Collision
The player is a circle of radius 0.28 m. Walkable space is the room rectangle (plus the exit corridor once the door opens) minus axis-aligned boxes for furniture. Movement is tested separately on X and Z so the player slides along walls instead of sticking. Moving furniture (the bookshelf) swaps its collision box when it moves.

### 7.3 Interaction and occlusion
A ray (from the screen centre, or from each VR controller) is cast up to 2.6 m. The first mesh hit decides: if it belongs to an interactable, that object is highlighted and its prompt shown; if it's a wall or furniture, nothing can be used through it. Small items get invisible, slightly larger hit boxes so they are easy to target, particularly in VR.

### 7.4 Puzzle state machine and randomisation
Each run picks a random colour order (4! = 24 options) and a random clock time (132 options), giving 3,168 distinct solutions. Hints are tiered per sub-stage, from a nudge to the full answer, each costing 30 seconds. Rank = f(time + 45 s × hints + 10 s × mistakes).

## 8. Testing
| Test | Type | Result |
|---|---|---|
| Gesture classifier: fist, 1–4 fingers, open palm, pinch | Unit (synthetic landmarks) | Pass |
| Finger mode → W/S/A/D, stop, pinch fires once, palm-right turns right | Unit | Pass |
| Joystick mode → palm up = W, palm left = A | Unit | Pass |
| Page loads with no console errors | E2E (headless Chrome) | Pass |
| W moves forward, D strafes right | E2E | Pass |
| Locked door refuses without key | E2E | Pass |
| Drawer → fuse → breaker → lever restores power | E2E | Pass |
| Wrong colour resets sequence; correct order opens shelf | E2E | Pass |
| Keypad code from clock opens safe; key → door → walk out ends game | E2E | Pass |
| Camera unavailable / model blocked shows a clear message, game keeps working | Manual + E2E | Pass |

## 9. Results
- The full game loop, all four puzzles and the escape are verified automatically by the end-to-end test.
- Performance is kept light: one shadow-casting light, instanced books (one draw call for ~140 books) and procedural textures (no asset downloads).
- The gesture panel shows live inference FPS; record your own figures here when demonstrating:

| Measurement | Your machine |
|---|---|
| Game FPS (desktop) | ____ |
| Gesture inference FPS (GPU delegate) | ____ |
| Average completion time (n testers) | ____ |

## 10. Limitations and future work
- Gesture look is relative (rate control), so it's slower than a mouse; head-pose tracking (MediaPipe Face Landmarker) could drive look directly.
- Add grabbing physics in VR (pick up and inspect objects with both hands).
- More rooms loaded from a JSON level format; multiplayer co-op over WebRTC.
- Accessibility: subtitles for audio cues, colour-blind-safe symbols on the colour puzzle.

## 11. References
1. three.js documentation and WebXR examples — https://threejs.org
2. W3C WebXR Device API — https://www.w3.org/TR/webxr/
3. Google MediaPipe Hand Landmarker — https://developers.google.com/mediapipe/solutions/vision/hand_landmarker
4. Meta, *Project Flowerbed: A WebXR Case Study* — https://developers.meta.com/horizon/blog/project-flowerbed-a-webxr-case-study/
5. Meta, *Cryptic Cabinet* mixed-reality escape room showcase — https://developers.meta.com/vr/blog/cryptic-cabinet-mr/
6. msub2, *escape-room* (WebXR, React XR) — https://github.com/msub2/escape-room
7. C. Bassetti, *Creating a 3D Hand Controller Using a Webcam with MediaPipe and Three.js*, Codrops, 2024 — https://tympanus.net/codrops/2024/10/24/creating-a-3d-hand-controller-using-a-webcam-with-mediapipe-and-three-js/
8. J. O'Connor, *ESCape the ClassRoom* (VR escape-room framework), arXiv:2408.08273, 2024.
