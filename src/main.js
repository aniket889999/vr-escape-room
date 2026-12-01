// Entry point: renderer, game loop, input routing, screens.
import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { RoomEnvironment } from 'three/addons/RoomEnvironment.js';
import { CONFIG } from './config.js';
import { buildWorld } from './world.js';
import { Interactions } from './interaction.js';
import { EscapeRoom } from './puzzles.js';
import { Player } from './player.js';
import { UI } from './ui.js';
import { Sound } from './audio.js';
import { KeyboardMouse } from './input/keyboard.js';
import { GestureController } from './input/gesture.js';
import { XRInput } from './input/xr.js';

const $ = (id) => document.getElementById(id);

// ---------------------------------------------------------------- renderer & scene
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.xr.enabled = true;
$('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x050403);
scene.fog = new THREE.Fog(0x050403, 6, 16);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.05;

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 50);

// ---------------------------------------------------------------- systems
const ui = new UI();
const sound = new Sound();
const world = buildWorld(scene);
const interactions = new Interactions(scene);
const room = new EscapeRoom({ scene, world, interactions, sound, ui });
const player = new Player(camera, world, () => room.state.doorOpen);
scene.add(player.rig);

const game = { state: 'menu', timeLeft: CONFIG.timeLimit, elapsed: 0, hover: null };

const keyboard = new KeyboardMouse(renderer.domElement, {
  onInteract: () => interact(),
  onHint: () => hint(),
  onGesture: () => toggleGesture(),
  onPause: () => { if (game.state === 'playing' && !renderer.xr.isPresenting) pause(); },
  onLook: (dx, dy) => { if (game.state === 'playing') player.look(dx, dy); },
});

const gesture = new GestureController({
  video: $('gesture-video'), canvas: $('gesture-canvas'), label: $('gesture-label'), fps: $('gesture-fps'),
  onInteract: () => { if (game.state === 'playing') interact(); },
});

const xr = new XRInput(renderer, player.rig, {
  onSelect: (controller) => {
    if (game.state !== 'playing') return;
    const e = pickFromObject(controller);
    if (e) use(e);
  },
});
ui.attachVRPanel(xr.controllers[0]);

// VR button (hidden gracefully if WebXR is unavailable)
const vrBtn = VRButton.createButton(renderer, { optionalFeatures: ['hand-tracking'] });
$('vr-slot').appendChild(vrBtn);
renderer.xr.addEventListener('sessionstart', () => {
  sound.init();
  if (game.state !== 'playing') startGame();
  ui.vrPanel.visible = true;
  ui.vrPanelDirty = true;
  // Put the wrist panel on whichever controller reports as "left"
  setTimeout(() => { const l = xr.leftController(); if (l && ui.vrPanel.parent !== l) l.add(ui.vrPanel); }, 500);
});
renderer.xr.addEventListener('sessionend', () => {
  ui.vrPanel.visible = false;
  player.restoreDesktopCamera();
  if (game.state === 'playing') pause();
});

// ---------------------------------------------------------------- interaction helpers
const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion();
function pickFromCamera() {
  camera.getWorldPosition(_o);
  camera.getWorldDirection(_d);
  return interactions.pick(_o, _d);
}
function pickFromObject(obj) {
  obj.getWorldPosition(_o);
  obj.getWorldQuaternion(_q);
  _d.set(0, 0, -1).applyQuaternion(_q);
  return interactions.pick(_o, _d);
}
function use(entry) {
  sound.init();
  entry.onUse();
}
function interact() {
  if (game.state !== 'playing') return;
  const e = pickFromCamera();
  if (e) use(e);
}

function hint() {
  if (game.state !== 'playing') return;
  const text = room.nextHint();
  if (!text) return;
  game.timeLeft -= CONFIG.hintPenalty;
  sound.tone(880, 0.2, 'sine', 0.15);
  ui.toast(`💡 ${text} <span class="small muted">(−${CONFIG.hintPenalty}s)</span>`, 'hint', 8000);
}

async function toggleGesture() {
  const btn = $('btn-gesture');
  if (gesture.active) {
    gesture.stop();
    ui.hide('gesture-panel');
    btn.textContent = 'Enable hand gestures';
    btn.classList.remove('on');
    return;
  }
  ui.show('gesture-panel');
  btn.textContent = 'Starting camera…';
  try {
    await gesture.start();
    btn.textContent = 'Hand gestures: ON';
    btn.classList.add('on');
    if (game.state === 'playing') ui.toast('Hand gestures on. ☝️ forward, ✌️ back, 3/4 fingers strafe, 🖐️ look, 🤏 interact.', 'good', 6000);
  } catch (err) {
    console.warn(err);
    gesture.stop();
    ui.hide('gesture-panel');
    btn.textContent = 'Enable hand gestures';
    const msg = err?.name === 'NotAllowedError'
      ? 'Camera permission was denied.'
      : 'Could not start the camera / hand model. Run the game from http://localhost (see README) with an internet connection the first time.';
    ui.toast(msg, 'err', 7000);
    if (game.state !== 'playing') alertStart(msg);
  }
}
function alertStart(msg) { $('best').textContent = msg; }

// ---------------------------------------------------------------- game flow
function startGame() {
  ui.hide('screen-start'); ui.hide('screen-end'); ui.hide('screen-pause'); ui.hide('screen-settings');
  ui.show('hud');
  sound.init();
  keyboard.enabled = true;
  game.state = 'playing';
  room.refreshObjective();
  ui.renderInv();
  if (!renderer.xr.isPresenting) {
    try { const p = renderer.domElement.requestPointerLock?.(); p?.catch?.(() => { keyboard.lockFailed = true; }); } catch (_) { keyboard.lockFailed = true; }
    ui.toast('Darkness. A red emergency light hums over the door. Only the desk lamp still works…', '', 6000);
  }
}

function pause() {
  game.state = 'paused';
  keyboard.down.clear();
  ui.show('screen-pause');
}
function resume() {
  ui.hide('screen-pause'); ui.hide('screen-settings');
  game.state = 'playing';
  try { const p = renderer.domElement.requestPointerLock?.(); p?.catch?.(() => { keyboard.lockFailed = true; }); } catch (_) { keyboard.lockFailed = true; }
}

function restart() {
  room.reset();
  player.reset();
  ui.clearItems();
  game.timeLeft = CONFIG.timeLimit;
  game.elapsed = 0;
  ui.setTimer(game.timeLeft);
  startGame();
}

function rankFor(sec, hints, mistakes) {
  const score = sec + hints * 45 + mistakes * 10;
  if (score < 180) return 'S';
  if (score < 300) return 'A';
  if (score < 480) return 'B';
  if (score < 720) return 'C';
  return 'D';
}

function endGame(won) {
  game.state = 'ended';
  keyboard.enabled = false;
  keyboard.releaseLock();
  ui.setPrompt('');
  const used = Math.round(game.elapsed);
  const mm = `${Math.floor(used / 60)}:${String(used % 60).padStart(2, '0')}`;
  let best = null;
  if (won) {
    sound.win();
    try {
      best = Number(localStorage.getItem('escape-best') || 0) || null;
      if (!best || used < best) { localStorage.setItem('escape-best', String(used)); best = used; }
    } catch (_) { /* storage unavailable */ }
  } else sound.error();
  $('end-title').textContent = won ? 'You escaped!' : 'Time\'s up';
  $('end-text').textContent = won
    ? 'Fresh night air. Behind you, every clock in the house starts ticking again.'
    : 'The emergency light flickers out. The study keeps its secrets — for now.';
  const rank = won ? rankFor(used, room.state.hintsUsed, room.state.mistakes) : '—';
  $('end-stats').innerHTML = `
    <div class="rank" style="grid-column:1/-1">${rank}</div>
    <span>Time</span><span>${mm}</span>
    <span>Hints used</span><span>${room.state.hintsUsed}</span>
    <span>Mistakes</span><span>${room.state.mistakes}</span>
    ${best ? `<span>Best time</span><span>${Math.floor(best / 60)}:${String(best % 60).padStart(2, '0')}</span>` : ''}`;
  ui.show('screen-end');
  if (renderer.xr.isPresenting) { ui.toast(won ? 'You escaped! Rank ' + rank : 'Time\'s up', won ? 'good' : 'err', 10000); }
}

// ---------------------------------------------------------------- buttons & settings
$('btn-start').addEventListener('click', startGame);
$('btn-gesture').addEventListener('click', toggleGesture);
$('btn-resume').addEventListener('click', resume);
$('btn-restart').addEventListener('click', () => { ui.hide('screen-pause'); restart(); });
$('btn-again').addEventListener('click', restart);
let settingsFrom = 'screen-start';
const openSettings = (from) => { settingsFrom = from; ui.hide(from); ui.show('screen-settings'); };
$('btn-settings').addEventListener('click', () => openSettings('screen-start'));
$('btn-pause-settings').addEventListener('click', () => openSettings('screen-pause'));
$('btn-settings-close').addEventListener('click', () => { ui.hide('screen-settings'); ui.show(settingsFrom); saveSettings(); });

function applySettings(s) {
  keyboard.sensitivity = s.sens; keyboard.swapAD = s.swap; keyboard.invertY = s.invert;
  gesture.mode = s.gmode; sound.setVolume(s.vol);
  $('set-sens').value = s.sens; $('set-vol').value = s.vol; $('set-swap').checked = s.swap;
  $('set-gmode').value = s.gmode; $('set-invert').checked = s.invert;
}
function readSettings() {
  return { sens: +$('set-sens').value, vol: +$('set-vol').value, swap: $('set-swap').checked, gmode: $('set-gmode').value, invert: $('set-invert').checked };
}
function saveSettings() {
  const s = readSettings();
  applySettings(s);
  try { localStorage.setItem('escape-settings', JSON.stringify(s)); } catch (_) { /* ignore */ }
}
for (const id of ['set-sens', 'set-vol', 'set-swap', 'set-gmode', 'set-invert']) $(id).addEventListener('input', () => applySettings(readSettings()));
try {
  const s = JSON.parse(localStorage.getItem('escape-settings') || 'null');
  if (s) applySettings({ sens: 1, vol: 0.7, swap: false, gmode: 'fingers', invert: false, ...s });
  const best = Number(localStorage.getItem('escape-best') || 0);
  if (best) $('best').textContent = `Your best escape: ${Math.floor(best / 60)}:${String(best % 60).padStart(2, '0')}`;
} catch (_) { /* storage unavailable */ }

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------------------------------------------------------------- main loop
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  const inXR = renderer.xr.isPresenting;

  room.update(dt);
  world.update(dt, t, room.state.powered);
  scene.environmentIntensity = 0.05 + 0.25 * room.state.powerK;

  if (game.state === 'playing') {
    // ---- movement
    if (inXR) {
      const { move, snap } = xr.poll();
      if (snap) player.snapTurn(snap);
      player.update(move, dt, true);
    } else {
      const k = keyboard.state();
      const g = gesture.active ? gesture.out : null;
      const input = g ? {
        forward: k.forward || g.forward, back: k.back || g.back,
        left: k.left || g.left, right: k.right || g.right,
        run: k.run, turn: k.turn + g.turn,
      } : k;
      if (g && g.pitch) player.look(0, -g.pitch * dt * 1.2);
      player.update(input, dt, false);
    }
    player.footsteps(dt, sound);

    // ---- hover / prompts
    if (inXR) {
      for (const c of xr.controllers) {
        const e = c.userData.handedness ? pickFromObject(c) : null;
        interactions.updateHover(c, e, t);
        c.userData.line.material.color.setHex(e ? 0x7dff9a : 0xf3cf72);
      }
    } else {
      const e = pickFromCamera();
      interactions.updateHover('camera', e, t);
      ui.setPrompt(interactions.promptOf(e), gesture.active ? '🤏 / E' : 'E');
    }

    // ---- timer & win/lose
    game.elapsed += dt;
    game.timeLeft -= dt;
    ui.setTimer(game.timeLeft);
    player.headWorld(_o);
    if (room.checkExit(_o)) endGame(true);
    else if (game.timeLeft <= 0) endGame(false);
  }

  ui.updateVR();
  renderer.render(scene, camera);
});

$('loading').classList.add('hidden');

// Exposed for automated tests and debugging in the browser console.
window.__escape = { game, room, player, interactions, ui, scene, camera, renderer, startGame, interact, hint, pickFromCamera };
