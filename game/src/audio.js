// Tiny WebAudio sound effects, synthesized — no audio files shipped.
let ctx = null;
function ac() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(freq, dur, type = 'sine', gain = 0.15, slideTo = null, delay = 0) {
  const c = ac(); if (!c) return;
  const t0 = c.currentTime + delay;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g).connect(c.destination); o.start(t0); o.stop(t0 + dur + 0.02);
}
function noise(dur, gain = 0.2, freq = 1200, delay = 0) {
  const c = ac(); if (!c) return;
  const t0 = c.currentTime + delay;
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource(); src.buffer = buf;
  const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
  const g = c.createGain(); g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(f).connect(g).connect(c.destination); src.start(t0);
}
export const sfx = {
  whistle(n = 1) { for (let i = 0; i < n; i++) tone(2350, 0.16, 'square', 0.05, 2250, i * 0.22); },
  kick() { noise(0.09, 0.3, 300); tone(110, 0.1, 'sine', 0.25, 55); },
  goal() { noise(0.9, 0.22, 900); tone(523, 0.18, 'triangle', 0.12, null, 0.02); tone(659, 0.18, 'triangle', 0.12, null, 0.14); tone(784, 0.3, 'triangle', 0.14, null, 0.26); },
  save() { noise(0.25, 0.25, 700); tone(196, 0.2, 'triangle', 0.12, 147); },
  post() { tone(1240, 0.35, 'square', 0.06, 1180); },
  miss() { tone(330, 0.25, 'sawtooth', 0.05, 196); },
  click() { tone(880, 0.05, 'square', 0.05); },
  champion() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.13, null, i * 0.15)); noise(1.4, 0.18, 1000, 0.1); },
};
