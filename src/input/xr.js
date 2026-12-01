// WebXR controllers & hand tracking.
//   Left thumbstick  : move (forward/back/strafe, relative to where you look)
//   Right thumbstick : snap turn 30°
//   Trigger / pinch  : interact with whatever the ray points at
import * as THREE from 'three';
import { CONFIG } from '../config.js';

export class XRInput {
  constructor(renderer, rig, { onSelect }) {
    this.renderer = renderer;
    this.controllers = [];
    this.snapReady = true;
    this.move = { forward: false, back: false, left: false, right: false, x: 0, y: 0 };
    this.onSelect = onSelect;

    const rayGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
    for (let i = 0; i < 2; i++) {
      const c = renderer.xr.getController(i);
      const line = new THREE.Line(rayGeo, new THREE.LineBasicMaterial({ color: 0xf3cf72, transparent: true, opacity: 0.7 }));
      line.scale.z = CONFIG.interactDistance;
      line.raycast = () => {};
      c.add(line);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), new THREE.MeshBasicMaterial({ color: 0xf3cf72 }));
      tip.raycast = () => {};
      c.add(tip);
      c.userData.line = line;
      c.addEventListener('connected', (e) => { c.userData.handedness = e.data.handedness; c.userData.hand = !!e.data.hand; });
      c.addEventListener('disconnected', () => { c.userData.handedness = null; });
      c.addEventListener('selectstart', () => this.onSelect(c));
      rig.add(c);

      // Simple grip visual (works without downloading controller models)
      const grip = renderer.xr.getControllerGrip(i);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.12, 12), new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.5 }));
      body.rotation.x = -Math.PI / 2.4;
      body.raycast = () => {};
      grip.add(body);
      rig.add(grip);
      this.controllers.push(c);
    }
  }

  leftController() { return this.controllers.find((c) => c.userData.handedness === 'left') || this.controllers[0]; }

  /** Read thumbsticks each frame. Returns movement booleans + snap-turn request. */
  poll() {
    const session = this.renderer.xr.getSession();
    const m = this.move;
    m.forward = m.back = m.left = m.right = false;
    let snap = 0;
    if (!session) return { move: m, snap };
    const dz = CONFIG.vr.deadzone;
    for (const src of session.inputSources) {
      const gp = src.gamepad;
      if (!gp || gp.axes.length < 2) continue;
      // xr-standard mapping puts the thumbstick on axes 2/3; fall back to 0/1
      const ax = gp.axes.length >= 4 ? gp.axes[2] : gp.axes[0];
      const ay = gp.axes.length >= 4 ? gp.axes[3] : gp.axes[1];
      if (src.handedness === 'left' || (src.handedness === 'none')) {
        m.forward = ay < -dz; m.back = ay > dz; m.left = ax < -dz; m.right = ax > dz;
      } else if (src.handedness === 'right') {
        if (Math.abs(ax) > 0.7 && this.snapReady) { snap = -Math.sign(ax) * CONFIG.vr.snapTurn; this.snapReady = false; }
        if (Math.abs(ax) < 0.3) this.snapReady = true;
      }
    }
    return { move: m, snap };
  }
}
