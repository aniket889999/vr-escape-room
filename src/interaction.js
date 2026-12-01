// Ray-based interaction: crosshair (desktop / gesture) and controller rays (VR).
import * as THREE from 'three';
import { CONFIG } from './config.js';

const HILITE = new THREE.Color(0xf3c25a);
const mats = (m) => (Array.isArray(m.material) ? m.material : [m.material]);
export function rememberBase(mat) {
  if (!mat.emissive) return;
  mat.userData.baseEmissive = mat.emissive.clone();
  mat.userData.baseEmissiveIntensity = mat.emissiveIntensity ?? 1;
}

export class Interactions {
  constructor(scene) {
    this.scene = scene;
    this.ray = new THREE.Raycaster();
    this.ray.far = CONFIG.interactDistance;
    this.entries = new Set();
    this.hovered = new Map(); // source -> entry
  }

  /**
   * Register an object as interactable.
   * opts: { prompt: string|fn, onUse: fn(source), enabled: fn -> bool }
   * Materials are cloned so highlighting one object never lights up another.
   */
  add(object, opts) {
    const entry = { object, prompt: opts.prompt, onUse: opts.onUse, enabled: opts.enabled || (() => true), meshes: [] };
    object.traverse((m) => {
      if (m.isMesh) {
        m.material = Array.isArray(m.material) ? m.material.map((x) => x.clone()) : m.material.clone();
        for (const mat of mats(m)) rememberBase(mat);
        entry.meshes.push(m);
      }
    });
    object.userData.interact = entry;
    this.entries.add(entry);
    return entry;
  }

  remove(entry) {
    if (!entry) return;
    this.setHighlight(entry, 0);
    this.entries.delete(entry);
    delete entry.object.userData.interact;
    for (const [k, v] of this.hovered) if (v === entry) this.hovered.delete(k);
  }

  /** First thing hit along the ray; returns the interactable entry or null (walls block). */
  pick(origin, direction) {
    this.ray.set(origin, direction);
    const hits = this.ray.intersectObjects(this.scene.children, true);
    for (const h of hits) {
      if (!h.object.visible) continue;
      let o = h.object;
      while (o) {
        if (o.userData.interact) {
          const e = o.userData.interact;
          return this.entries.has(e) && e.enabled() ? e : null;
        }
        o = o.parent;
      }
      if (h.object.isMesh && !h.object.userData.passRay) return null; // occluded
    }
    return null;
  }

  setHighlight(entry, k) {
    for (const m of entry.meshes) for (const mat of mats(m)) {
      if (!mat.emissive || !mat.userData.baseEmissive) continue;
      if (k > 0) {
        mat.emissive.copy(mat.userData.baseEmissive).lerp(HILITE, Math.min(1, 0.35 * k));
        mat.emissiveIntensity = Math.max(mat.userData.baseEmissiveIntensity, 1);
      } else {
        mat.emissive.copy(mat.userData.baseEmissive);
        mat.emissiveIntensity = mat.userData.baseEmissiveIntensity;
      }
    }
  }

  updateHover(source, entry, t) {
    const prev = this.hovered.get(source);
    if (prev && prev !== entry) this.setHighlight(prev, 0);
    if (entry) { this.setHighlight(entry, 0.6 + 0.4 * Math.sin(t * 6)); this.hovered.set(source, entry); }
    else this.hovered.delete(source);
  }

  promptOf(entry) {
    if (!entry) return '';
    return typeof entry.prompt === 'function' ? entry.prompt() : entry.prompt;
  }
}
