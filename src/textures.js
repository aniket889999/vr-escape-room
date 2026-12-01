// Procedural canvas textures — no image downloads, so the project works offline.
import * as THREE from 'three';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

function rand(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function toTex(c, repeat = [1, 1], srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function woodFloor(repeat = [4, 4]) {
  const [c, g] = canvas(512, 512);
  const r = rand(7);
  const plankH = 64;
  for (let y = 0; y < 512; y += plankH) {
    const off = Math.floor(r() * 512);
    for (let x = -512; x < 512; x += 256) {
      const base = 70 + r() * 30;
      g.fillStyle = `hsl(${24 + r() * 8}, ${45 + r() * 10}%, ${base / 4}%)`;
      g.fillRect(x + off, y, 256, plankH);
      for (let i = 0; i < 26; i++) {
        g.strokeStyle = `rgba(20,10,4,${0.08 + r() * 0.14})`;
        g.lineWidth = 0.6 + r() * 1.4;
        g.beginPath();
        const yy = y + r() * plankH;
        g.moveTo(x + off, yy);
        g.bezierCurveTo(x + off + 80, yy + (r() - .5) * 8, x + off + 170, yy + (r() - .5) * 8, x + off + 256, yy);
        g.stroke();
      }
      g.fillStyle = 'rgba(0,0,0,.55)';
      g.fillRect(x + off, y, 2, plankH);
    }
    g.fillStyle = 'rgba(0,0,0,.6)';
    g.fillRect(0, y, 512, 2);
  }
  return toTex(c, repeat);
}

export function wallpaper(repeat = [4, 2]) {
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#1f3a36';
  g.fillRect(0, 0, 256, 256);
  const r = rand(3);
  for (let i = 0; i < 4000; i++) {
    g.fillStyle = `rgba(${r() > .5 ? 255 : 0},${r() > .5 ? 255 : 0},${r() > .5 ? 255 : 0},0.025)`;
    g.fillRect(r() * 256, r() * 256, 2, 2);
  }
  // damask-ish motif
  g.strokeStyle = 'rgba(214, 178, 96, 0.22)';
  g.lineWidth = 2;
  for (const [cx, cy] of [[64, 64], [192, 192], [192, 64], [64, 192]]) {
    const big = (cx + cy) % 256 === 128 ? 0.6 : 1;
    g.beginPath();
    g.ellipse(cx, cy, 22 * big, 38 * big, 0, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.moveTo(cx, cy - 46 * big); g.lineTo(cx, cy + 46 * big);
    g.moveTo(cx - 30 * big, cy); g.lineTo(cx + 30 * big, cy);
    g.stroke();
  }
  return toTex(c, repeat);
}

export function panelWood(repeat = [6, 1]) {
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#3a2213';
  g.fillRect(0, 0, 256, 256);
  const r = rand(11);
  for (let i = 0; i < 60; i++) {
    g.strokeStyle = `rgba(0,0,0,${0.05 + r() * .12})`;
    g.beginPath();
    const x = r() * 256;
    g.moveTo(x, 0); g.lineTo(x + (r() - .5) * 20, 256); g.stroke();
  }
  g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 6;
  g.strokeRect(20, 20, 216, 216);
  g.strokeStyle = 'rgba(255,200,120,.12)'; g.lineWidth = 2;
  g.strokeRect(26, 26, 204, 204);
  return toTex(c, repeat);
}

export function plaster(repeat = [3, 3]) {
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#cfc6b4';
  g.fillRect(0, 0, 256, 256);
  const r = rand(5);
  for (let i = 0; i < 6000; i++) {
    const v = Math.floor(r() * 40);
    g.fillStyle = `rgba(${v},${v},${v},0.05)`;
    g.fillRect(r() * 256, r() * 256, 3, 3);
  }
  return toTex(c, repeat);
}

export function rug() {
  const [c, g] = canvas(512, 320);
  g.fillStyle = '#5c1a1a'; g.fillRect(0, 0, 512, 320);
  g.strokeStyle = '#c69b4a'; g.lineWidth = 10; g.strokeRect(18, 18, 476, 284);
  g.strokeStyle = '#1d2a4a'; g.lineWidth = 16; g.strokeRect(40, 40, 432, 240);
  g.fillStyle = '#c69b4a';
  g.save(); g.translate(256, 160); g.rotate(Math.PI / 4); g.fillRect(-60, -60, 120, 120); g.restore();
  g.fillStyle = '#5c1a1a';
  g.save(); g.translate(256, 160); g.rotate(Math.PI / 4); g.fillRect(-40, -40, 80, 80); g.restore();
  const r = rand(9);
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(0,0,0,${r() * .08})`; g.fillRect(r() * 512, r() * 320, 2, 2); }
  return toTex(c, [1, 1]);
}

export function metal(color = '#3b3f44') {
  const [c, g] = canvas(128, 128);
  g.fillStyle = color; g.fillRect(0, 0, 128, 128);
  const r = rand(13);
  for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(255,255,255,${r() * .04})`; g.fillRect(0, r() * 128, 128, 1); }
  return toTex(c, [1, 1]);
}

/** Text / drawing on a canvas, returned as a texture plus a redraw helper. */
export function drawable(w, h, draw) {
  const [c, g] = canvas(w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const redraw = (...args) => { g.clearRect(0, 0, w, h); draw(g, w, h, ...args); tex.needsUpdate = true; };
  redraw();
  return { tex, redraw, canvas: c };
}

export function wrapText(g, text, x, y, maxW, lineH) {
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      const test = line ? line + ' ' + word : word;
      if (g.measureText(test).width > maxW && line) { g.fillText(line, x, y); line = word; y += lineH; }
      else line = test;
    }
    g.fillText(line, x, y); y += lineH;
  }
  return y;
}
