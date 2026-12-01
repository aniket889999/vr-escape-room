// Puzzle objects + game state machine.
//   Stage 1  POWER  : desk drawer -> fuse -> breaker panel -> lever (lights on)
//   Stage 2  COLOUR : painting shows numbered orbs -> press pedestal buttons in order
//   Stage 3  SAFE   : bookshelf slides away -> keypad code = time on the stopped clock
//   Stage 4  ESCAPE : key from safe -> unlock door -> walk out
// Every session randomises the colour order and the clock time, so answers can't be memorised.
import * as THREE from 'three';
import { mesh, box } from './world.js';
import { drawable, wrapText } from './textures.js';
import { COLORS, CONFIG } from './config.js';
import { rememberBase } from './interaction.js';

const ROMAN = ['I', 'II', 'III', 'IV'];
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const pad2 = (n) => String(n).padStart(2, '0');
const cap = (s) => s[0].toUpperCase() + s.slice(1);

function glow(m, hex, intensity) {
  m.material.emissive.setHex(hex);
  m.material.emissiveIntensity = intensity;
  rememberBase(m.material);
}

/** Invisible, slightly larger box so small props are easy to aim at (also in VR). */
function hitProxy(w, h, d) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
  m.castShadow = m.receiveShadow = false;
  return m;
}

function makeFuse() {
  const fuse = new THREE.Group();
  fuse.add(mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.09, 16), new THREE.MeshStandardMaterial({ color: 0xe8e0c8, roughness: 0.3, transparent: true, opacity: 0.85 }), { rz: Math.PI / 2 }));
  for (const s of [-1, 1]) fuse.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.02, 16), new THREE.MeshStandardMaterial({ color: 0xb8b8b8, metalness: 1, roughness: 0.25 }), { x: s * 0.05, rz: Math.PI / 2 }));
  return fuse;
}

export class EscapeRoom {
  constructor({ scene, world, interactions, sound, ui }) {
    Object.assign(this, { scene, world, interactions, sound, ui });
    this.anims = [];
    this.root = new THREE.Group();
    scene.add(this.root);
    this.reset(true);
  }

  // ------------------------------------------------------------------ setup
  reset(first = false) {
    if (!first) {
      for (const e of [...this.interactions.entries]) this.interactions.remove(e);
      this.scene.remove(this.root);
      this.root = new THREE.Group();
      this.scene.add(this.root);
      for (const c of this.ownColliders || []) { const i = this.world.colliders.indexOf(c); if (i >= 0) this.world.colliders.splice(i, 1); }
    }
    this.anims = [];
    this.ownColliders = [];
    const hour = 1 + Math.floor(Math.random() * 12);
    const minute = 5 * (1 + Math.floor(Math.random() * 11));
    const order = shuffle(Object.keys(COLORS));
    this.secret = { order, display: shuffle(order), hour, minute, code: pad2(hour) + pad2(minute) };
    this.state = {
      stage: 'power', drawerOpen: false, hasFuse: false, fuseInserted: false, powered: false, powerK: 0,
      seqIndex: 0, colorsSolved: false, codeEntry: '', safeOpen: false, hasKey: false,
      doorOpen: false, escaped: false, hintsUsed: 0, hintLevel: {}, mistakes: 0,
    };
    this.world.setPower(0);
    this.world.corrLight.intensity = 0;
    this.buildDesk();
    this.buildClock();
    this.buildBreaker();
    this.buildPainting();
    this.buildPedestal();
    this.buildShelfAndSafe();
    this.buildDoor();
  }

  addCollider(cx, cz, w, d) { const c = this.world.addCollider(cx, cz, w, d); this.ownColliders.push(c); return c; }

  animate(duration, fn) {
    return new Promise((resolve) => this.anims.push({ t: 0, duration, fn, resolve }));
  }

  // ------------------------------------------------------------------ desk, drawer, fuse, note
  buildDesk() {
    const { mats } = this.world;
    const desk = new THREE.Group();
    desk.position.set(3.35, 0, 0.3);
    // local: x = depth (front at -x), z = width
    desk.add(mesh(box(0.8, 0.05, 1.7, 0.01), mats.midWood, { y: 0.78 }));
    desk.add(mesh(box(0.7, 0.73, 0.5), mats.darkWood, { y: 0.365, z: 0.55 }));   // drawer pedestal
    desk.add(mesh(box(0.7, 0.73, 0.06), mats.darkWood, { y: 0.365, z: -0.8 }));  // side panel
    desk.add(mesh(box(0.04, 0.4, 1.6), mats.darkWood, { x: 0.36, y: 0.56 }));    // modesty panel
    this.root.add(desk);
    this.addCollider(3.35, 0.3, 0.85, 1.75);

    // Drawer (slides toward -x)
    const drawer = new THREE.Group();
    drawer.position.set(-0.36, 0.6, 0.55);
    const front = mesh(box(0.03, 0.18, 0.44, 0.008), mats.midWood.clone(), {});
    const knob = mesh(new THREE.SphereGeometry(0.022, 12, 8), mats.brass.clone(), { x: -0.03 });
    const tray = new THREE.Group();
    tray.add(mesh(box(0.5, 0.015, 0.4), mats.darkWood, { x: 0.26, y: -0.07 }));
    tray.add(mesh(box(0.5, 0.1, 0.015), mats.darkWood, { x: 0.26, y: -0.03, z: 0.2 }));
    tray.add(mesh(box(0.5, 0.1, 0.015), mats.darkWood, { x: 0.26, y: -0.03, z: -0.2 }));
    drawer.add(front, knob, tray);
    desk.add(drawer);

    // Fuse in the drawer
    const fuse = makeFuse();
    fuse.add(hitProxy(0.16, 0.08, 0.08));
    fuse.position.set(0.18, -0.045, 0.05);
    fuse.rotation.y = 0.5;
    drawer.add(fuse);
    this.fuse = fuse;

    const drawerEntry = this.interactions.add(drawer, {
      prompt: () => 'Open drawer',
      enabled: () => !this.state.drawerOpen,
      onUse: async () => {
        this.state.drawerOpen = true;
        this.sound.creak();
        this.interactions.remove(drawerEntry);
        await this.animate(0.7, (k) => { drawer.position.x = -0.36 - 0.34 * ease(k); });
        this.ui.toast('Something glints inside the drawer.');
      },
    });
    this.interactions.add(fuse, {
      prompt: 'Take fuse',
      enabled: () => this.state.drawerOpen && !this.state.hasFuse,
      onUse: () => {
        this.state.hasFuse = true;
        fuse.visible = false;
        this.sound.pickup();
        this.ui.addItem('fuse', '🔌', 'Fuse');
        this.ui.toast('Picked up a <b>fuse</b>.', 'good');
        this.refreshObjective();
      },
    });

    // Lamp (always on — the only light at the start)
    const lamp = new THREE.Group();
    lamp.position.set(0.1, 0.805, -0.55);
    lamp.add(mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.03, 20), mats.brass, {}));
    lamp.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.38, 8), mats.brass, { y: 0.19 }));
    lamp.add(mesh(new THREE.CylinderGeometry(0.06, 0.16, 0.16, 24, 1, true), new THREE.MeshStandardMaterial({ color: 0x1c4a3a, side: THREE.DoubleSide, emissive: 0x0b2a20, emissiveIntensity: 0.6 }), { y: 0.42 }));
    lamp.add(mesh(new THREE.SphereGeometry(0.03, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffe2a8 }), { y: 0.37 }));
    const lampLight = new THREE.PointLight(0xffc77a, 2.2, 5.5, 1.5);
    lampLight.position.set(0, 0.3, 0);
    lamp.add(lampLight);
    desk.add(lamp);

    // Books + inkwell (decor)
    const bookColors = [0x5b2a1a, 0x1e3a5f, 0x2f4a2a];
    bookColors.forEach((c, i) => desk.add(mesh(box(0.22, 0.05, 0.3, 0.005), new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 }), { x: 0.15, y: 0.83 + i * 0.05, z: 0.6, ry: i * 0.12 })));
    desk.add(mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.05, 12), new THREE.MeshStandardMaterial({ color: 0x111122, roughness: 0.1 }), { x: 0.1, y: 0.83, z: 0.25 }));

    // Note
    const noteTex = drawable(256, 320, (g, w, h) => {
      g.fillStyle = '#efe4c8'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#3a2a1a'; g.font = 'italic 22px Georgia';
      wrapText(g, 'Light first.\nThe fuse is never far from my desk.\n\nThen colour.\nThen time.', 18, 40, w - 36, 28);
      g.font = '18px Georgia'; g.fillText('— I.V.', 170, 290);
    });
    const note = mesh(new THREE.PlaneGeometry(0.21, 0.27), new THREE.MeshStandardMaterial({ map: noteTex.tex, roughness: 0.9, emissive: 0x000000 }), { x: -0.12, y: 0.807, z: -0.05, rx: -Math.PI / 2, rz: -Math.PI / 2 + 0.15, cast: false });
    desk.add(note);
    this.interactions.add(note, {
      prompt: 'Read note',
      onUse: () => {
        this.sound.click();
        this.ui.note('Professor Varga\'s note', 'Light first. The fuse is never far from my desk.\nThen colour. Then time.');
      },
    });
  }

  // ------------------------------------------------------------------ clock
  buildClock() {
    const { hour, minute } = this.secret;
    const face = drawable(512, 512, (g, w) => {
      const c = w / 2;
      g.fillStyle = '#efe6cf'; g.beginPath(); g.arc(c, c, c - 4, 0, 7); g.fill();
      g.strokeStyle = '#2a1b0e'; g.lineWidth = 6; g.stroke();
      g.fillStyle = '#2a1b0e'; g.font = 'bold 54px Georgia'; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (let i = 1; i <= 12; i++) { const a = (i / 12) * Math.PI * 2; g.fillText(String(i), c + Math.sin(a) * (c - 62), c - Math.cos(a) * (c - 62)); }
      for (let i = 0; i < 60; i++) { const a = (i / 60) * Math.PI * 2; const r0 = i % 5 ? c - 22 : c - 32; g.lineWidth = i % 5 ? 2 : 5; g.beginPath(); g.moveTo(c + Math.sin(a) * r0, c - Math.cos(a) * r0); g.lineTo(c + Math.sin(a) * (c - 12), c - Math.cos(a) * (c - 12)); g.stroke(); }
      const hand = (ang, len, wid, col) => { g.strokeStyle = col; g.lineWidth = wid; g.lineCap = 'round'; g.beginPath(); g.moveTo(c, c); g.lineTo(c + Math.sin(ang) * len, c - Math.cos(ang) * len); g.stroke(); };
      hand(((hour % 12) + minute / 60) / 12 * Math.PI * 2, c * 0.48, 14, '#1a1008');
      hand((minute / 60) * Math.PI * 2, c * 0.74, 8, '#1a1008');
      g.fillStyle = '#8a1c12'; g.beginPath(); g.arc(c, c, 14, 0, 7); g.fill();
    });
    const clock = new THREE.Group();
    clock.position.set(3.97, 2.05, 0.3);
    clock.rotation.y = -Math.PI / 2;
    clock.add(mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 48), this.world.mats.brass, { rx: Math.PI / 2, z: 0.02 }));
    clock.add(mesh(new THREE.CircleGeometry(0.27, 48), new THREE.MeshStandardMaterial({ map: face.tex, roughness: 0.6, emissive: 0xffffff, emissiveMap: face.tex, emissiveIntensity: 0.08 }), { z: 0.052, cast: false }));
    this.root.add(clock);
    this.clockFace = clock.children[1];
    this.interactions.add(clock, {
      prompt: 'Examine clock',
      onUse: () => { this.sound.click(); this.ui.toast('The clock stopped long ago. Its hands haven\'t moved since.'); },
    });
  }

  // ------------------------------------------------------------------ breaker panel
  buildBreaker() {
    const g = new THREE.Group();
    g.position.set(-3.94, 1.35, 1.6);
    g.rotation.y = Math.PI / 2; // faces +x
    const steel = new THREE.MeshStandardMaterial({ color: 0x4a5056, metalness: 0.7, roughness: 0.45 });
    g.add(mesh(box(0.5, 0.72, 0.12, 0.01), steel, { z: 0.06 }));
    const label = drawable(256, 64, (c, w, h) => { c.fillStyle = '#d8c690'; c.fillRect(0, 0, w, h); c.fillStyle = '#111'; c.font = 'bold 34px Inter, sans-serif'; c.textAlign = 'center'; c.fillText('MAIN POWER', w / 2, 44); });
    g.add(mesh(new THREE.PlaneGeometry(0.3, 0.075), new THREE.MeshStandardMaterial({ map: label.tex }), { y: 0.28, z: 0.121, cast: false }));

    // fuse socket
    const socket = new THREE.Group();
    socket.position.set(-0.08, 0.1, 0.125);
    socket.add(mesh(box(0.16, 0.08, 0.03), new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.8 }), {}));
    const socketFuse = makeFuse();
    socketFuse.visible = false;
    socketFuse.position.set(0, 0, 0.02);
    socketFuse.rotation.set(0, 0, 0);
    socket.add(socketFuse);
    g.add(socket);

    // status LED
    const led = mesh(new THREE.SphereGeometry(0.018, 12, 8), new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff2a10, emissiveIntensity: 2 }), { x: 0.14, y: 0.1, z: 0.13 });
    g.add(led);

    // lever
    const leverPivot = new THREE.Group();
    leverPivot.position.set(0.08, -0.15, 0.13);
    leverPivot.add(mesh(box(0.05, 0.05, 0.05), steel, {}));
    const arm = new THREE.Group();
    arm.add(mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.2, 10), steel, { y: 0.1 }));
    arm.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.09, 14), new THREE.MeshStandardMaterial({ color: 0x9c1c12, roughness: 0.4 }), { y: 0.2, rz: Math.PI / 2 }));
    arm.rotation.x = 0.9; // up/out position = off
    leverPivot.add(arm);
    g.add(leverPivot);
    this.root.add(g);

    this.interactions.add(socket, {
      prompt: () => (this.state.hasFuse ? 'Insert fuse' : 'Empty fuse socket'),
      enabled: () => !this.state.fuseInserted,
      onUse: () => {
        if (!this.state.hasFuse) { this.sound.error(); this.ui.toast('The fuse socket is empty. You need a fuse.', 'err'); return; }
        this.state.fuseInserted = true;
        socketFuse.visible = true;
        this.ui.removeItem('fuse');
        this.sound.click();
        glow(led, 0xffa020, 2);
        this.ui.toast('Fuse seated. Now the lever.', 'good');
        this.refreshObjective();
      },
    });
    const leverEntry = this.interactions.add(leverPivot, {
      prompt: 'Pull lever',
      enabled: () => !this.state.powered,
      onUse: async () => {
        if (!this.state.fuseInserted) {
          this.sound.error();
          await this.animate(0.25, (k) => { arm.rotation.x = 0.9 - Math.sin(k * Math.PI) * 0.25; });
          this.ui.toast('The lever clunks… nothing. The fuse socket is empty.', 'err');
          return;
        }
        this.state.powered = true;
        this.interactions.remove(leverEntry);
        await this.animate(0.35, (k) => { arm.rotation.x = 0.9 - 1.8 * ease(k); });
        glow(led, 0x20ff50, 2.5);
        this.sound.power();
        await this.animate(1.6, (k) => {
          const flick = k < 0.6 ? (Math.random() > 0.5 ? k : 0) : k; // fluorescent-style flicker
          this.state.powerK = flick;
          this.world.setPower(flick);
        });
        this.world.setPower(1);
        this.state.powerK = 1;
        this.onPowered();
      },
    });
  }

  onPowered() {
    this.paintingTex.redraw(true);
    this.paintingLight.intensity = 6;
    for (const b of this.buttons) glow(b.cap, COLORS[b.color], 0.35);
    this.state.stage = 'colour';
    this.ui.toast('Power restored. The painting on the south wall has changed…', 'good');
    this.refreshObjective();
  }

  // ------------------------------------------------------------------ painting + plaque
  buildPainting() {
    const { display, order } = this.secret;
    this.paintingTex = drawable(800, 500, (g, w, h, lit = false) => {
      const sky = g.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#0c1424'); sky.addColorStop(1, '#2a2233');
      g.fillStyle = sky; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(255,255,255,.5)';
      for (let i = 0; i < 90; i++) g.fillRect((i * 137) % w, (i * 71) % (h * 0.6), 2, 2);
      g.fillStyle = '#0a0a10';
      g.beginPath(); g.moveTo(0, h); g.lineTo(0, h * 0.75); g.quadraticCurveTo(w * 0.3, h * 0.6, w * 0.55, h * 0.78); g.quadraticCurveTo(w * 0.8, h * 0.66, w, h * 0.72); g.lineTo(w, h); g.fill();
      if (!lit) return;
      const hexStr = (c) => '#' + COLORS[c].toString(16).padStart(6, '0');
      display.forEach((c, i) => {
        const x = 130 + i * 180, y = 210;
        const grd = g.createRadialGradient(x, y, 6, x, y, 70);
        grd.addColorStop(0, '#fff'); grd.addColorStop(0.25, hexStr(c)); grd.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = grd; g.beginPath(); g.arc(x, y, 70, 0, 7); g.fill();
        g.fillStyle = '#f1e3b8'; g.font = 'bold 52px Cinzel, Georgia'; g.textAlign = 'center';
        g.fillText(ROMAN[order.indexOf(c)], x, 340);
      });
    });
    const p = new THREE.Group();
    p.position.set(0, 1.75, 3.96);
    p.rotation.y = Math.PI;
    const frameMat = this.world.mats.brass;
    p.add(mesh(box(1.72, 1.12, 0.06), frameMat, {}));
    p.add(mesh(new THREE.PlaneGeometry(1.6, 1.0), new THREE.MeshStandardMaterial({ map: this.paintingTex.tex, emissive: 0xffffff, emissiveMap: this.paintingTex.tex, emissiveIntensity: 0.25, roughness: 0.8 }), { z: 0.031, cast: false }));
    this.root.add(p);
    // picture light
    const pl = new THREE.SpotLight(0xffe8c0, 0, 4, 0.7, 0.5, 1.2);
    pl.position.set(0, 2.9, 3.3);
    pl.target.position.set(0, 1.75, 3.96);
    this.root.add(pl, pl.target);
    this.paintingLight = pl;

    this.interactions.add(p, {
      prompt: 'Examine painting',
      onUse: () => {
        this.sound.click();
        if (!this.state.powered) this.ui.toast('Too dark to make anything out. Just a night sky.');
        else this.ui.toast('Four glowing orbs, each marked with a Roman numeral.');
      },
    });

    // plaque
    const plaqueTex = drawable(384, 96, (g, w, h) => {
      g.fillStyle = '#b48d3c'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#2a1a08'; g.font = 'italic 24px Georgia'; g.textAlign = 'center';
      g.fillText('Colours obey their numerals.', w / 2, 42);
      g.font = '18px Georgia'; g.fillText('I · II · III · IV', w / 2, 74);
    });
    const plaque = mesh(new THREE.PlaneGeometry(0.4, 0.1), new THREE.MeshStandardMaterial({ map: plaqueTex.tex, metalness: 0.5, roughness: 0.4 }), { x: 0, y: 1.12, z: 3.955, ry: Math.PI, cast: false });
    this.root.add(plaque);
    this.interactions.add(plaque, { prompt: 'Read plaque', onUse: () => { this.sound.click(); this.ui.note('Brass plaque', 'Colours obey their numerals.  I · II · III · IV'); } });
  }

  // ------------------------------------------------------------------ pedestal with colour buttons
  buildPedestal() {
    const { mats } = this.world;
    const g = new THREE.Group();
    g.position.set(0, 0, 3.0);
    g.add(mesh(box(0.5, 0.95, 0.4, 0.02), mats.darkWood, { y: 0.475 }));
    const top = new THREE.Group();
    top.position.set(0, 1.0, 0);
    top.rotation.x = 0.45; // tilted toward the player (who stands at lower z)
    top.add(mesh(box(0.62, 0.05, 0.36, 0.01), mats.brass, {}));
    g.add(top);
    g.rotation.y = Math.PI; // panel faces -z (into the room)
    this.root.add(g);
    this.addCollider(0, 3.0, 0.62, 0.5);

    this.buttons = [];
    Object.keys(COLORS).forEach((color, i) => {
      const btn = new THREE.Group();
      btn.position.set(-0.21 + i * 0.14, 0.04, 0);
      btn.add(mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.02, 24), new THREE.MeshStandardMaterial({ color: 0x222, metalness: .6, roughness: .4 }), {}));
      const capMesh = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.035, 24), new THREE.MeshStandardMaterial({ color: COLORS[color], roughness: 0.35, emissive: 0x000000 }), { y: 0.02 });
      btn.add(capMesh);
      top.add(btn);
      const b = { color, group: btn, cap: capMesh };
      this.buttons.push(b);
      this.interactions.add(btn, {
        prompt: `Press ${color} button`,
        enabled: () => !this.state.colorsSolved,
        onUse: () => this.pressColour(b),
      });
    });
  }

  async pressColour(b) {
    this.animate(0.18, (k) => { b.cap.position.y = 0.02 - Math.sin(k * Math.PI) * 0.012; });
    if (!this.state.powered) { this.sound.error(); this.ui.toast('Dead. The panel has no power.', 'err'); return; }
    const expected = this.secret.order[this.state.seqIndex];
    if (b.color === expected) {
      this.state.seqIndex++;
      this.sound.tone(400 + this.state.seqIndex * 140, 0.18, 'triangle', 0.2);
      glow(b.cap, COLORS[b.color], 2.2);
      if (this.state.seqIndex === 4) {
        this.state.colorsSolved = true;
        this.sound.success();
        this.ui.toast('A heavy grinding sound from the north wall…', 'good');
        await this.revealSafe();
      }
    } else {
      this.state.seqIndex = 0;
      this.state.mistakes++;
      this.sound.error();
      this.ui.toast('Wrong order. The buttons go dark.', 'err');
      for (const x of this.buttons) glow(x.cap, 0xff0000, 1.5);
      await this.animate(0.5, () => {});
      for (const x of this.buttons) glow(x.cap, COLORS[x.color], 0.35);
    }
  }

  // ------------------------------------------------------------------ bookshelf + safe
  buildShelfAndSafe() {
    const { mats } = this.world;
    // Safe (embedded in the wall behind the shelf)
    const safe = new THREE.Group();
    safe.position.set(-2.4, 1.15, -3.85);
    const safeMat = new THREE.MeshStandardMaterial({ color: 0x2b3036, metalness: 0.8, roughness: 0.35 });
    // hollow body: back, top, bottom, sides (so the key inside can be seen and picked)
    const inner = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.9 });
    safe.add(mesh(box(0.72, 0.72, 0.04), safeMat, { z: -0.13 }));
    safe.add(mesh(box(0.6, 0.6, 0.01), inner, { z: -0.105 }));
    for (const y of [-0.33, 0.33]) safe.add(mesh(box(0.72, 0.06, 0.3), safeMat, { y }));
    for (const x of [-0.33, 0.33]) safe.add(mesh(box(0.06, 0.72, 0.3), safeMat, { x }));
    // key inside
    const key = new THREE.Group();
    const gold = new THREE.MeshStandardMaterial({ color: 0xe0b24a, metalness: 1, roughness: 0.25, emissive: 0x3a2500, emissiveIntensity: 0.6 });
    key.add(mesh(new THREE.TorusGeometry(0.035, 0.01, 8, 20), gold, {}));
    key.add(mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.12, 8), gold, { y: -0.09 }));
    key.add(mesh(box(0.03, 0.012, 0.01), gold, { x: 0.015, y: -0.13 }));
    key.add(mesh(box(0.022, 0.012, 0.01), gold, { x: 0.012, y: -0.11 }));
    const keyHit = hitProxy(0.1, 0.24, 0.08); keyHit.position.y = -0.06; key.add(keyHit);
    key.position.set(0, -0.12, 0.05);
    key.rotation.z = Math.PI / 2;
    safe.add(key);
    const safeLight = new THREE.PointLight(0xffd080, 0, 1.2, 2);
    safeLight.position.set(0, 0.2, 0.05);
    safe.add(safeLight);

    // Safe door (hinged on its left edge) with keypad
    const hinge = new THREE.Group();
    hinge.position.set(0.33, 0, 0.165);   // hinged on the right so it swings away from the shelf
    safe.add(hinge);
    const door = new THREE.Group();
    door.position.set(-0.33, 0, 0.02);
    hinge.add(door);
    door.add(mesh(box(0.66, 0.66, 0.04, 0.01), safeMat, {}));
    const plate = drawable(256, 48, (g, w, h) => { g.fillStyle = '#1a1c1f'; g.fillRect(0, 0, w, h); g.fillStyle = '#c9a04a'; g.font = 'bold 22px Inter, sans-serif'; g.textAlign = 'center'; g.fillText('WHEN DID TIME STOP?', w / 2, 32); });
    door.add(mesh(new THREE.PlaneGeometry(0.4, 0.075), new THREE.MeshStandardMaterial({ map: plate.tex, emissive: 0xffffff, emissiveMap: plate.tex, emissiveIntensity: 0.3 }), { y: 0.26, z: 0.021, cast: false }));
    this.keypadDisplay = drawable(256, 64, (g, w, h, text = '_ _ : _ _', color = '#7dff9a') => {
      g.fillStyle = '#071008'; g.fillRect(0, 0, w, h);
      g.fillStyle = color; g.font = 'bold 40px ui-monospace, Menlo, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(text, w / 2, h / 2 + 2);
    });
    door.add(mesh(new THREE.PlaneGeometry(0.3, 0.075), new THREE.MeshBasicMaterial({ map: this.keypadDisplay.tex }), { x: 0.075, y: 0.16, z: 0.022, cast: false }));
    // handle wheel
    const wheel = new THREE.Group();
    wheel.position.set(-0.2, -0.08, 0.04);
    wheel.add(mesh(new THREE.TorusGeometry(0.06, 0.008, 8, 24), mats.brass, {}));
    for (let i = 0; i < 3; i++) wheel.add(mesh(box(0.12, 0.008, 0.008), mats.brass, { rz: (i * Math.PI) / 3 }));
    door.add(wheel);
    // keypad keys
    const labels = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'OK'];
    labels.forEach((lab, i) => {
      const col = i % 3, row = Math.floor(i / 3);
      const t = drawable(64, 64, (g, w, h) => { g.fillStyle = '#d9d4c7'; g.fillRect(0, 0, w, h); g.fillStyle = lab === 'OK' ? '#1b7a32' : lab === 'C' ? '#a12a1e' : '#111'; g.font = `bold ${lab.length > 1 ? 26 : 38}px Inter, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(lab, w / 2, h / 2 + 2); });
      const k = mesh(box(0.075, 0.075, 0.02, 0.006), [
        new THREE.MeshStandardMaterial({ color: 0x999 }), new THREE.MeshStandardMaterial({ color: 0x999 }),
        new THREE.MeshStandardMaterial({ color: 0x999 }), new THREE.MeshStandardMaterial({ color: 0x999 }),
        new THREE.MeshStandardMaterial({ map: t.tex, emissive: 0x000000 }), new THREE.MeshStandardMaterial({ color: 0x999 }),
      ], { x: -0.02 + col * 0.095, y: 0.075 - row * 0.09, z: 0.03 });
      door.add(k);
      this.registerKey(k, lab);
    });
    this.root.add(safe);
    this.safe = { group: safe, hinge, key, light: safeLight };

    this.interactions.add(key, {
      prompt: 'Take key',
      enabled: () => this.state.safeOpen && !this.state.hasKey,
      onUse: () => {
        this.state.hasKey = true;
        key.visible = false;
        this.sound.pickup();
        this.ui.addItem('key', '🗝️', 'Brass key');
        this.ui.toast('You took the <b>brass key</b>.', 'good');
        this.state.stage = 'door';
        this.refreshObjective();
      },
    });

    // Bookshelf in front of the safe
    const shelf = new THREE.Group();
    shelf.position.set(-2.4, 0, -3.4);
    const W = 1.4, H = 2.2, D = 0.4;
    shelf.add(mesh(box(W, H, 0.03), mats.darkWood, { y: H / 2, z: -D / 2 + 0.015 }));
    for (const x of [-W / 2 + 0.02, W / 2 - 0.02]) shelf.add(mesh(box(0.04, H, D), mats.darkWood, { x, y: H / 2 }));
    const shelfYs = [0.04, 0.45, 0.88, 1.31, 1.74, 2.18];
    for (const y of shelfYs) shelf.add(mesh(box(W, 0.035, D), mats.darkWood, { y }));
    // books (instanced)
    const bookGeo = new THREE.BoxGeometry(1, 1, 1);
    const bookMat = new THREE.MeshStandardMaterial({ roughness: 0.75 });
    const inst = new THREE.InstancedMesh(bookGeo, bookMat, 140);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color();
    const palette = [0x5b2a1a, 0x1e3a5f, 0x2f4a2a, 0x6b5a2a, 0x3a1e3a, 0x7a2e22, 0x24303a];
    let n = 0;
    for (let r = 0; r < 5; r++) {
      let x = -W / 2 + 0.06;
      while (x < W / 2 - 0.1 && n < 140) {
        const bw = 0.03 + Math.random() * 0.03, bh = 0.26 + Math.random() * 0.12;
        const lean = Math.random() < 0.08 ? 0.18 : 0;
        p.set(x + bw / 2, shelfYs[r] + 0.02 + bh / 2, 0.02);
        q.setFromEuler(new THREE.Euler(0, 0, lean));
        s.set(bw, bh, 0.24 + Math.random() * 0.06);
        m4.compose(p, q, s);
        inst.setMatrixAt(n, m4);
        inst.setColorAt(n, col.setHex(palette[n % palette.length]).multiplyScalar(0.7 + Math.random() * 0.5));
        x += bw + 0.004 + (Math.random() < 0.05 ? 0.08 : 0);
        n++;
      }
    }
    inst.count = n;
    inst.castShadow = inst.receiveShadow = true;
    shelf.add(inst);
    this.root.add(shelf);
    this.shelf = shelf;
    this.shelfCollider = this.addCollider(-2.4, -3.4, W, D + 0.04);
    this.interactions.add(shelf, {
      prompt: 'Inspect bookshelf',
      enabled: () => !this.state.colorsSolved,
      onUse: () => { this.sound.click(); this.ui.toast('A heavy bookshelf. Odd — it sits a few centimetres off the wall.'); },
    });
  }

  registerKey(k, lab) {
    this.interactions.add(k, {
      prompt: lab === 'OK' ? 'Enter code' : lab === 'C' ? 'Clear' : `Press ${lab}`,
      enabled: () => this.state.colorsSolved && !this.state.safeOpen,
      onUse: () => this.pressKey(k, lab),
    });
  }

  fmtEntry() {
    const e = this.state.codeEntry.padEnd(4, '_');
    return `${e[0]} ${e[1]} : ${e[2]} ${e[3]}`;
  }

  async pressKey(k, lab) {
    this.animate(0.15, (t) => { k.position.z = 0.03 - Math.sin(t * Math.PI) * 0.008; });
    this.sound.key();
    if (lab === 'C') { this.state.codeEntry = ''; this.keypadDisplay.redraw(this.fmtEntry()); return; }
    if (lab === 'OK') {
      if (this.state.codeEntry === this.secret.code) {
        this.state.safeOpen = true;
        this.keypadDisplay.redraw('OPEN', '#7dff9a');
        this.sound.success();
        this.sound.heavy();
        this.safe.light.intensity = 1.2;
        await this.animate(1.4, (t) => { this.safe.hinge.rotation.y = 1.9 * ease(t); });
        this.state.stage = 'key';
        this.refreshObjective();
      } else {
        this.state.mistakes++;
        this.sound.error();
        this.keypadDisplay.redraw('DENIED', '#ff5a4a');
        this.ui.toast('Access denied.', 'err');
        await this.animate(0.9, () => {});
        this.state.codeEntry = '';
        this.keypadDisplay.redraw(this.fmtEntry());
      }
      return;
    }
    if (this.state.codeEntry.length < 4) this.state.codeEntry += lab;
    this.keypadDisplay.redraw(this.fmtEntry());
  }

  async revealSafe() {
    this.state.stage = 'safe';
    this.sound.heavy();
    this.shelfCollider.enabled = false;
    const x0 = this.shelf.position.x;
    await this.animate(2.2, (k) => { this.shelf.position.x = x0 - 1.05 * ease(k); });
    // new collider where the shelf now rests
    this.addCollider(this.shelf.position.x, -3.4, 1.4, 0.44);
    this.refreshObjective();
  }

  // ------------------------------------------------------------------ exit door
  buildDoor() {
    const { DW, DH, HZ } = this.world.bounds;
    const hinge = new THREE.Group();
    hinge.position.set(-DW, 0, -HZ);
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x4a2a16, roughness: 0.5 });
    const door = new THREE.Group();
    door.position.set(DW, DH / 2, 0);
    door.add(mesh(box(DW * 2 - 0.02, DH - 0.02, 0.06), doorMat, {}));
    for (const [y, h] of [[0.45, 0.8], [-0.5, 0.8]]) door.add(mesh(box(0.85, h, 0.02), this.world.mats.darkWood, { y, z: 0.035 }));
    const brass = this.world.mats.brass;
    door.add(mesh(box(0.08, 0.22, 0.015), brass, { x: 0.45, y: -0.1, z: 0.04 }));
    door.add(mesh(new THREE.SphereGeometry(0.035, 16, 12), brass, { x: 0.45, y: -0.05, z: 0.08 }));
    door.add(mesh(box(0.012, 0.04, 0.01), new THREE.MeshBasicMaterial({ color: 0x000000 }), { x: 0.45, y: -0.16, z: 0.05 }));
    hinge.add(door);
    this.root.add(hinge);
    this.door = hinge;
    this.doorCollider = this.addCollider(0, -HZ, DW * 2, 0.12);

    this.interactions.add(door, {
      prompt: () => (this.state.hasKey ? 'Unlock door' : 'Try door'),
      enabled: () => !this.state.doorOpen,
      onUse: async () => {
        if (!this.state.hasKey) { this.sound.error(); this.ui.toast('Locked tight. There\'s a brass keyhole.', 'err'); return; }
        this.state.doorOpen = true;
        this.ui.removeItem('key');
        this.sound.click();
        this.sound.creak();
        this.doorCollider.enabled = false;
        this.world.corrLight.intensity = 6;
        this.ui.toast('The lock turns. Fresh air pours in — get out!', 'good');
        this.state.stage = 'exit';
        this.refreshObjective();
        await this.animate(1.6, (k) => { hinge.rotation.y = 1.5 * ease(k); });
      },
    });
  }

  // ------------------------------------------------------------------ objectives & hints
  objective() {
    const s = this.state;
    switch (s.stage) {
      case 'power':
        if (!s.hasFuse) return 'The lights are dead. Find a way to restore power.';
        if (!s.fuseInserted) return 'Put the fuse into the breaker panel.';
        return 'Pull the breaker lever.';
      case 'colour': return 'Something lit up on the south wall. Solve the colour panel.';
      case 'safe': return 'A hidden safe! Find the 4-digit code.';
      case 'key': return 'The safe is open. Take what\'s inside.';
      case 'door': return 'Unlock the door and escape!';
      case 'exit': return 'Walk through the door!';
      default: return '';
    }
  }

  hints() {
    const s = this.state, { order, code } = this.secret;
    switch (s.stage) {
      case 'power':
        if (!s.hasFuse) return ['Only the desk lamp works. Search around the desk on the east wall.', 'Open the desk drawer.', 'Take the fuse from the drawer.'];
        if (!s.fuseInserted) return ['The breaker panel is on the west wall.', 'Use the fuse socket on the breaker panel.'];
        return ['Pull the red lever on the breaker panel.'];
      case 'colour': return ['Look at the painting on the south wall and the plaque below it.', 'Each orb has a Roman numeral. Press colours from I to IV on the pedestal.', `Press: ${order.map(cap).join(' → ')}`];
      case 'safe': return ['The safe asks when time stopped. Which object in the room has stopped?', 'Read the clock above the desk: hours then minutes (HH:MM).', `The code is ${code.slice(0, 2)}:${code.slice(2)} — type ${code} then OK.`];
      case 'key': return ['Take the key from inside the safe.'];
      case 'door': case 'exit': return ['Use the key on the north door, then walk out.'];
      default: return [];
    }
  }

  nextHint() {
    const list = this.hints();
    const key = this.state.stage + (this.state.hasFuse ? 'f' : '') + (this.state.fuseInserted ? 'i' : '');
    const lvl = this.state.hintLevel[key] || 0;
    const text = list[Math.min(lvl, list.length - 1)];
    this.state.hintLevel[key] = lvl + 1;
    this.state.hintsUsed++;
    return text;
  }

  refreshObjective() { this.ui.setObjective(this.objective()); }

  // ------------------------------------------------------------------ per-frame
  update(dt) {
    for (const a of [...this.anims]) {
      a.t += dt;
      const k = Math.min(1, a.t / a.duration);
      a.fn(k);
      if (k >= 1) { this.anims.splice(this.anims.indexOf(a), 1); a.resolve(); }
    }
  }

  checkExit(pos) {
    if (this.state.doorOpen && !this.state.escaped && pos.z < -this.world.bounds.HZ - 0.9) {
      this.state.escaped = true;
      return true;
    }
    return false;
  }
}

export { CONFIG };
