// DOM HUD + an in-world panel for VR (HTML overlays aren't visible inside a headset).
import * as THREE from 'three';
import { drawable, wrapText } from './textures.js';

const $ = (id) => document.getElementById(id);

export class UI {
  constructor() {
    this.items = new Map();
    this.prompt = $('prompt');
    this.cross = $('crosshair');
    this.lastMsg = '';
    this.objectiveText = '';
    this.timerText = '15:00';
    this.vrPanelDirty = true;

    this.vrTex = drawable(1024, 300, (g, w, h) => {
      g.fillStyle = 'rgba(14,12,10,0.82)';
      g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 26); g.fill();
      g.strokeStyle = 'rgba(217,169,63,.6)'; g.lineWidth = 3; g.stroke();
      g.fillStyle = '#f3cf72'; g.font = 'bold 44px Inter, sans-serif';
      g.fillText(this.timerText, 34, 66);
      g.fillStyle = '#d9a93f'; g.font = '600 26px Inter, sans-serif';
      g.fillText([...this.items.values()].map((i) => i.label).join(' · ') || 'Inventory empty', 220, 62);
      g.fillStyle = '#f1ead8'; g.font = '34px Inter, sans-serif';
      let y = wrapText(g, this.objectiveText, 34, 124, w - 68, 42);
      g.fillStyle = '#c8bfa9'; g.font = 'italic 30px Inter, sans-serif';
      wrapText(g, this.lastMsg.replace(/<[^>]+>/g, ''), 34, y + 14, w - 68, 38);
    });
    const mat = new THREE.MeshBasicMaterial({ map: this.vrTex.tex, transparent: true, depthTest: false });
    this.vrPanel = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.176), mat);
    this.vrPanel.renderOrder = 999;
    this.vrPanel.visible = false;
    this.vrPanel.raycast = () => {};
  }

  attachVRPanel(parent) {
    // Shown on the left controller like a wrist display.
    this.vrPanel.position.set(0, 0.08, -0.06);
    this.vrPanel.rotation.set(-1.0, 0, 0);
    this.vrPanel.scale.setScalar(0.55);
    parent.add(this.vrPanel);
  }

  show(id) { $(id).classList.remove('hidden'); }
  hide(id) { $(id).classList.add('hidden'); }

  setObjective(text) {
    this.objectiveText = text;
    $('objective-text').textContent = text;
    this.vrPanelDirty = true;
  }

  setTimer(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const t = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    if (t !== this.timerText) {
      this.timerText = t;
      $('timer').textContent = t;
      $('timer').classList.toggle('low', s <= 60);
      this.vrPanelDirty = true;
    }
  }

  setPrompt(text, inputHint = 'E') {
    if (text) {
      this.prompt.innerHTML = `<kbd>${inputHint}</kbd>${escapeHtml(text)}`;
      this.prompt.classList.remove('hidden');
      this.cross.classList.add('active');
    } else {
      this.prompt.classList.add('hidden');
      this.cross.classList.remove('active');
    }
  }

  /** html: trusted strings authored in this codebase only. */
  toast(html, kind = '', ms = 3800) {
    const el = document.createElement('div');
    el.className = 'toast ' + kind;
    el.innerHTML = html;
    $('toast').appendChild(el);
    while ($('toast').children.length > 3) $('toast').firstChild.remove();
    setTimeout(() => el.remove(), ms);
    this.lastMsg = html;
    this.vrPanelDirty = true;
  }

  note(title, text) {
    this.toast(`<b>${escapeHtml(title)}</b><br>${escapeHtml(text).replace(/\n/g, '<br>')}`, 'hint', 7000);
  }

  addItem(id, icon, label) { this.items.set(id, { icon, label }); this.renderInv(); }
  removeItem(id) { this.items.delete(id); this.renderInv(); }
  clearItems() { this.items.clear(); this.renderInv(); }
  renderInv() {
    $('inv-slots').innerHTML = [...this.items.values()].map((i) => `<div class="slot" title="${escapeHtml(i.label)}">${i.icon}</div>`).join('') || '<span class="small muted">Empty</span>';
    this.vrPanelDirty = true;
  }

  updateVR() {
    if (this.vrPanel.visible && this.vrPanelDirty) { this.vrTex.redraw(); this.vrPanelDirty = false; }
  }
}

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
