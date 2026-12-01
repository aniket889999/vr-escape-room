// First-person player rig with collision. Works for desktop, gesture and VR locomotion.
import * as THREE from 'three';
import { CONFIG } from './config.js';

const P = CONFIG.player;

export class Player {
  constructor(camera, world, isDoorOpen) {
    this.camera = camera;
    this.world = world;
    this.isDoorOpen = isDoorOpen;
    this.rig = new THREE.Group();
    this.rig.add(camera);
    this.yaw = 0;
    this.pitch = 0;
    this.stepTimer = 0;
    this.moving = false;
    this._v = new THREE.Vector3();
    this.reset();
  }

  reset() {
    this.rig.position.set(0, 0, 1.2);
    this.yaw = 0; this.pitch = 0;
    this.rig.rotation.set(0, 0, 0);
    this.camera.position.set(0, P.height, 0);
    this.camera.rotation.set(0, 0, 0);
  }

  /** Called when leaving VR so the desktop camera is upright again. */
  restoreDesktopCamera() {
    this.camera.position.set(0, P.height, 0);
    this.camera.rotation.set(this.pitch, 0, 0);
  }

  look(dx, dy) {
    this.yaw -= dx;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy, -1.35, 1.35);
  }

  /** Is a circle of the player's radius allowed at (x, z)? */
  walkable(x, z) {
    const r = P.radius;
    const { HX, HZ, DW } = this.world.bounds;
    const inRoom = Math.abs(x) <= HX - r && Math.abs(z) <= HZ - r;
    const inExit = this.isDoorOpen() && Math.abs(x) <= DW - r && z <= -HZ + r + 0.05 && z >= -HZ - 3.0;
    if (!inRoom && !inExit) return false;
    for (const c of this.world.colliders) {
      if (!c.enabled) continue;
      const nx = Math.max(c.minX, Math.min(x, c.maxX));
      const nz = Math.max(c.minZ, Math.min(z, c.maxZ));
      if ((x - nx) ** 2 + (z - nz) ** 2 < r * r) return false;
    }
    return true;
  }

  /** Head position in world space (XR head may be offset from rig origin). */
  headWorld(out = this._v) { return this.camera.getWorldPosition(out); }

  /** Move by a world-space delta, sliding along obstacles axis by axis. */
  tryMove(dx, dz) {
    const head = this.headWorld();
    let moved = false;
    if (dx && this.walkable(head.x + dx, head.z)) { this.rig.position.x += dx; head.x += dx; moved = true; }
    if (dz && this.walkable(head.x, head.z + dz)) { this.rig.position.z += dz; moved = true; }
    return moved;
  }

  /**
   * Desktop / gesture movement.
   * input: { forward, back, left, right, run, turn }  (booleans; turn is -1..1)
   */
  update(input, dt, xr = false) {
    if (!xr) {
      this.yaw -= (input.turn || 0) * P.turnSpeed * dt;
      this.rig.rotation.y = this.yaw;
      this.camera.rotation.set(this.pitch, 0, 0, 'YXZ');
    }
    let f = (input.forward ? 1 : 0) - (input.back ? 1 : 0);
    let s = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (f || s) {
      const len = Math.hypot(f, s); f /= len; s /= len;
      const speed = (input.run ? P.runSpeed : P.walkSpeed) * dt;
      const yaw = xr ? this.headYaw() : this.yaw;
      const sin = Math.sin(yaw), cos = Math.cos(yaw);
      // forward is -z in local space
      const dx = (-sin * f + cos * s) * speed;
      const dz = (-cos * f - sin * s) * speed;
      this.moving = this.tryMove(dx, dz);
    } else this.moving = false;
    return this.moving;
  }

  headYaw() {
    const e = new THREE.Euler().setFromQuaternion(this.camera.getWorldQuaternion(new THREE.Quaternion()), 'YXZ');
    return e.y;
  }

  /** VR snap turn around the head, not the rig origin. */
  snapTurn(angle) {
    const head = this.headWorld().clone();
    this.rig.rotation.y += angle;
    this.yaw = this.rig.rotation.y;
    this.rig.updateMatrixWorld(true);
    const after = this.headWorld();
    this.rig.position.x += head.x - after.x;
    this.rig.position.z += head.z - after.z;
  }

  footsteps(dt, sound) {
    if (!this.moving) { this.stepTimer = 0.2; return; }
    this.stepTimer -= dt;
    if (this.stepTimer <= 0) { sound.step(); this.stepTimer = 0.46; }
  }
}
