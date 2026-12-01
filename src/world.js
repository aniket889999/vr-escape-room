// Static environment: room shell, furniture, lights, atmosphere.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as T from './textures.js';
import { CONFIG } from './config.js';

const { w: RW, d: RD, h: RH } = CONFIG.room;
const HX = RW / 2, HZ = RD / 2;

/** Plane whose UVs are in metres / unit so textures tile at a constant scale. */
function planeUV(w, h, unit = 1) {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / unit, uv.getY(i) * h / unit);
  return g;
}

export function mesh(geo, mat, { x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = cast; m.receiveShadow = receive;
  return m;
}

export const box = (w, h, d, r = 0) => (r > 0 ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d));

export function buildWorld(scene) {
  const colliders = [];   // {minX,maxX,minZ,maxZ,enabled}
  const addCollider = (cx, cz, w, d) => { const c = { minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2, enabled: true }; colliders.push(c); return c; };

  // ---------- materials ----------
  const mats = {
    floor: new THREE.MeshStandardMaterial({ map: T.woodFloor([1, 1]), roughness: 0.55, metalness: 0.05 }),
    wall: new THREE.MeshStandardMaterial({ map: T.wallpaper([1, 1]), roughness: 0.9 }),
    wains: new THREE.MeshStandardMaterial({ map: T.panelWood([1, 1]), roughness: 0.6 }),
    ceiling: new THREE.MeshStandardMaterial({ map: T.plaster([1, 1]), roughness: 1 }),
    trim: new THREE.MeshStandardMaterial({ color: 0x2a170c, roughness: 0.45 }),
    darkWood: new THREE.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.5 }),
    midWood: new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.55 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xc9a04a, metalness: 0.9, roughness: 0.3 }),
    leather: new THREE.MeshStandardMaterial({ color: 0x5a1e14, roughness: 0.7 }),
    fabric: new THREE.MeshStandardMaterial({ color: 0x23324a, roughness: 0.95 }),
    rug: new THREE.MeshStandardMaterial({ map: T.rug(), roughness: 1 }),
  };
  for (const k of ['floor', 'wall', 'wains', 'ceiling']) mats[k].map.wrapS = mats[k].map.wrapT = THREE.RepeatWrapping;

  // ---------- floor & ceiling ----------
  scene.add(mesh(planeUV(RW, RD, 2), mats.floor, { rx: -Math.PI / 2, cast: false }));
  scene.add(mesh(planeUV(RW, RD, 2), mats.ceiling, { y: RH, rx: Math.PI / 2, cast: false }));
  scene.add(mesh(planeUV(5.2, 3.2, 5.2), mats.rug, { y: 0.005, z: 0.3, rx: -Math.PI / 2, cast: false }));

  // ---------- walls (wallpaper above 1.0 m, wood wainscot below) ----------
  const WAIN = 1.0;
  function wallSegment(x0, x1, y0, y1, place) {
    const w = x1 - x0, cx = (x0 + x1) / 2;
    const parts = [];
    if (y0 < WAIN) parts.push([y0, Math.min(WAIN, y1), mats.wains, 1.2]);
    if (y1 > WAIN) parts.push([Math.max(WAIN, y0), y1, mats.wall, 1.4]);
    for (const [a, b, m, unit] of parts) {
      const p = mesh(planeUV(w, b - a, unit), m, { cast: false });
      place(p, cx, (a + b) / 2);
      scene.add(p);
    }
  }
  // south wall (z = +HZ) faces -z
  wallSegment(-HX, HX, 0, RH, (p, c, y) => { p.position.set(-c, y, HZ); p.rotation.y = Math.PI; });
  // east wall (x = +HX) faces -x
  wallSegment(-HZ, HZ, 0, RH, (p, c, y) => { p.position.set(HX, y, c); p.rotation.y = -Math.PI / 2; });
  // west wall (x = -HX) faces +x
  wallSegment(-HZ, HZ, 0, RH, (p, c, y) => { p.position.set(-HX, y, -c); p.rotation.y = Math.PI / 2; });
  // north wall (z = -HZ) faces +z, with a doorway 1.2 m wide, 2.25 m high
  const DW = 0.6, DH = 2.25;
  const north = (p, c, y) => { p.position.set(c, y, -HZ); };
  wallSegment(-HX, -DW, 0, RH, north);
  wallSegment(DW, HX, 0, RH, north);
  wallSegment(-DW, DW, DH, RH, north);

  // trims: chair rail, skirting, crown
  const trimAlong = (len, x, y, z, ry, h = 0.06, d = 0.04) => scene.add(mesh(box(len, h, d), mats.trim, { x, y, z, ry, cast: false }));
  for (const y of [0.06, WAIN, RH - 0.06]) {
    trimAlong(RW, 0, y, HZ - 0.02, 0);
    trimAlong(RD, HX - 0.02, y, 0, Math.PI / 2);
    trimAlong(RD, -HX + 0.02, y, 0, Math.PI / 2);
    if (y > DH) trimAlong(RW, 0, y, -HZ + 0.02, 0);
    else { trimAlong(HX - DW, -(HX + DW) / 2, y, -HZ + 0.02, 0); trimAlong(HX - DW, (HX + DW) / 2, y, -HZ + 0.02, 0); }
  }
  // door frame
  for (const x of [-DW - 0.05, DW + 0.05]) scene.add(mesh(box(0.1, DH + 0.1, 0.14), mats.trim, { x, y: (DH + 0.1) / 2, z: -HZ }));
  scene.add(mesh(box(DW * 2 + 0.2, 0.12, 0.14), mats.trim, { y: DH + 0.05, z: -HZ }));

  // ---------- corridor beyond the door (the way out) ----------
  const corr = new THREE.Group();
  const corrMat = new THREE.MeshStandardMaterial({ color: 0xe9e2d0, roughness: 0.9 });
  corr.add(mesh(planeUV(1.4, 3.2), mats.floor, { y: 0.001, z: -HZ - 1.6, rx: -Math.PI / 2, cast: false }));
  corr.add(mesh(new THREE.PlaneGeometry(3.2, DH), corrMat, { x: -0.7, y: DH / 2, z: -HZ - 1.6, ry: Math.PI / 2, cast: false }));
  corr.add(mesh(new THREE.PlaneGeometry(3.2, DH), corrMat, { x: 0.7, y: DH / 2, z: -HZ - 1.6, ry: -Math.PI / 2, cast: false }));
  corr.add(mesh(new THREE.PlaneGeometry(1.4, 3.2), corrMat, { y: DH, z: -HZ - 1.6, rx: Math.PI / 2, cast: false }));
  const exitGlow = new THREE.MeshBasicMaterial({ color: 0xfff3d6 });
  corr.add(mesh(new THREE.PlaneGeometry(1.4, DH), exitGlow, { y: DH / 2, z: -HZ - 3.2, cast: false }));
  const corrLight = new THREE.PointLight(0xfff0d0, 0, 6, 2);
  corrLight.position.set(0, 1.8, -HZ - 2.4);
  corr.add(corrLight);
  scene.add(corr);

  // ---------- furniture (decor + colliders) ----------
  // Armchair, west side
  const chair = new THREE.Group();
  chair.add(mesh(box(0.8, 0.42, 0.8, 0.06), mats.leather, { y: 0.21 }));
  chair.add(mesh(box(0.8, 0.6, 0.18, 0.06), mats.leather, { y: 0.72, z: -0.31 }));
  chair.add(mesh(box(0.16, 0.3, 0.8, 0.05), mats.leather, { x: -0.36, y: 0.55 }));
  chair.add(mesh(box(0.16, 0.3, 0.8, 0.05), mats.leather, { x: 0.36, y: 0.55 }));
  chair.position.set(-3.3, 0, -1.4); chair.rotation.y = Math.PI / 2;
  scene.add(chair); addCollider(-3.3, -1.4, 0.9, 0.9);
  // side table + globe, north-east
  const cab = new THREE.Group();
  cab.add(mesh(box(0.9, 0.85, 0.5, 0.02), mats.darkWood, { y: 0.425 }));
  cab.add(mesh(new THREE.CylinderGeometry(0.06, 0.1, 0.1, 16), mats.brass, { y: 0.9 }));
  cab.add(mesh(new THREE.TorusGeometry(0.24, 0.012, 8, 40), mats.brass, { y: 1.19, rz: 0.4 }));
  const globeTex = T.drawable(256, 128, (g, w, h) => {
    g.fillStyle = '#2b5577'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c9b07a';
    for (const [x, y, rx, ry] of [[50, 40, 30, 22], [70, 85, 16, 26], [140, 38, 40, 20], [150, 80, 18, 22], [215, 90, 20, 12]]) { g.beginPath(); g.ellipse(x, y, rx, ry, 0.3, 0, 7); g.fill(); }
  });
  cab.add(mesh(new THREE.SphereGeometry(0.22, 32, 16), new THREE.MeshStandardMaterial({ map: globeTex.tex, roughness: 0.4 }), { y: 1.19, rz: 0.4 }));
  cab.position.set(2.6, 0, -3.65);
  scene.add(cab); addCollider(2.6, -3.65, 1.0, 0.6);

  // Pendant lamps
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xffd9a0, emissiveIntensity: 0 });
  const ceilingLights = [];
  for (const [x, z] of [[-1.6, 0], [1.6, 0]]) {
    scene.add(mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.7), mats.trim, { x, y: RH - 0.35, z, cast: false }));
    const shade = mesh(new THREE.ConeGeometry(0.28, 0.22, 24, 1, true), new THREE.MeshStandardMaterial({ color: 0x1e3b33, side: THREE.DoubleSide, metalness: .4, roughness: .5 }), { x, y: RH - 0.78, z, cast: false });
    scene.add(shade);
    scene.add(mesh(new THREE.SphereGeometry(0.07, 16, 8), bulbMat, { x, y: RH - 0.86, z, cast: false }));
    const l = new THREE.PointLight(0xffd9a0, 0, 10, 1.6);
    l.position.set(x, RH - 0.95, z);
    scene.add(l);
    ceilingLights.push(l);
  }
  // main shadow light (on with power)
  const mainSpot = new THREE.SpotLight(0xffe4b8, 0, 12, Math.PI / 2.6, 0.6, 1.4);
  mainSpot.position.set(0, RH - 0.05, 0.3);
  mainSpot.target.position.set(0, 0, 0.3);
  mainSpot.castShadow = true;
  mainSpot.shadow.mapSize.set(1024, 1024);
  mainSpot.shadow.bias = -0.0005;
  scene.add(mainSpot, mainSpot.target);

  // Emergency light over the door
  const emBox = mesh(box(0.3, 0.1, 0.08), new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0xff2010, emissiveIntensity: 2 }), { y: DH + 0.35, z: -HZ + 0.05, cast: false });
  scene.add(emBox);
  const emergency = new THREE.PointLight(0xff2a14, 3.5, 9, 1.4);
  emergency.position.set(0, DH + 0.25, -HZ + 0.4);
  scene.add(emergency);

  // ambient
  const hemi = new THREE.HemisphereLight(0x8fa3c0, 0x2a1a10, 0.12);
  scene.add(hemi);

  // Dust motes
  const N = 500, pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - .5) * RW; pos[i * 3 + 1] = Math.random() * RH; pos[i * 3 + 2] = (Math.random() - .5) * RD; }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xffe7b0, size: 0.012, transparent: true, opacity: 0.45, depthWrite: false }));
  dust.raycast = () => {};
  scene.add(dust);

  function update(dt, t, powered) {
    const p = dustGeo.attributes.position;
    for (let i = 0; i < N; i++) {
      let y = p.getY(i) - dt * 0.03;
      if (y < 0) y = RH;
      p.setY(i, y);
      p.setX(i, p.getX(i) + Math.sin(t * 0.3 + i) * dt * 0.01);
    }
    p.needsUpdate = true;
    if (!powered) {
      // flicker the emergency light
      const f = 3.2 + Math.sin(t * 2.1) * 0.6 + (Math.random() < 0.02 ? -2.5 : 0);
      emergency.intensity = Math.max(0.4, f);
    }
  }

  function setPower(k) {
    // k: 0..1 blend from emergency to full power
    for (const l of ceilingLights) l.intensity = 9 * k;
    bulbMat.emissiveIntensity = 3 * k;
    mainSpot.intensity = 14 * k;
    hemi.intensity = 0.12 + 0.35 * k;
    emergency.intensity = 3.5 * (1 - k);
    emBox.material.emissiveIntensity = 2 * (1 - k) + 0.1;
  }

  return { colliders, addCollider, mats, setPower, update, corrLight, bounds: { HX, HZ, DW, DH } };
}
