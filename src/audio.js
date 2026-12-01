// Tiny synthesised sound engine (Web Audio) — no audio files needed.
export class Sound {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.volume = 0.7;
    this.hum = null;
  }

  init() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);
      this.startAmbience();
    } catch (e) { this.ctx = null; }
  }

  setVolume(v) { this.volume = v; if (this.master) this.master.gain.value = v; }

  tone(freq, dur = 0.12, type = 'sine', gain = 0.25, slide = 0, delay = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  noise(dur = 0.1, gain = 0.2, freq = 800, delay = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = freq;
    const g = this.ctx.createGain(); g.gain.value = gain;
    src.connect(f).connect(g).connect(this.master);
    src.start(t);
  }

  startAmbience() {
    const o = this.ctx.createOscillator();
    const o2 = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine'; o.frequency.value = 55;
    o2.type = 'sine'; o2.frequency.value = 82.5;
    g.gain.value = 0.035;
    o.connect(g); o2.connect(g); g.connect(this.master);
    o.start(); o2.start();
    this.hum = g;
  }

  click() { this.tone(1800, 0.04, 'square', 0.08); this.noise(0.03, 0.12, 3000); }
  key() { this.tone(980, 0.07, 'square', 0.1); }
  pickup() { this.tone(660, 0.1, 'triangle', 0.2); this.tone(990, 0.14, 'triangle', 0.2, 0, 0.08); }
  error() { this.tone(160, 0.25, 'sawtooth', 0.18); this.tone(120, 0.3, 'sawtooth', 0.14, 0, 0.12); }
  success() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.25, 'triangle', 0.18, 0, i * 0.09)); }
  heavy() { this.noise(0.6, 0.35, 300); this.tone(70, 0.6, 'sine', 0.3, -30); }
  creak() { this.tone(220, 0.9, 'sawtooth', 0.05, -120); this.noise(0.8, 0.12, 600); }
  power() { this.tone(60, 1.2, 'sawtooth', 0.15, 120); this.noise(0.3, 0.3, 2500); }
  step() { this.noise(0.07, 0.08, 500); }
  win() { [392, 523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.5, 'triangle', 0.16, 0, i * 0.12)); }
}
