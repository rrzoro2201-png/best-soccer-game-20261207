// Tiny WebAudio sound effects, created lazily on the first user gesture.
let ctx = null;

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'square', gain = 0.08, slideTo = null, delay = 0) {
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, gain = 0.12, delay = 0, lowpass = 1200) {
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = lowpass;
  const g = ac.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  unlock() { ensure(); },
  click() { tone(660, 0.06, 'square', 0.05); },
  lock() { tone(880, 0.07, 'square', 0.06); tone(1320, 0.05, 'square', 0.04, null, 0.05); },
  whistle() { tone(2200, 0.16, 'square', 0.05); tone(2200, 0.22, 'square', 0.05, null, 0.2); },
  kick() { noise(0.12, 0.18, 0, 500); tone(120, 0.12, 'sine', 0.16, 50); },
  goal() {
    noise(0.9, 0.14, 0, 2400);
    [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 'square', 0.06, null, i * 0.09));
  },
  save() { noise(0.18, 0.16, 0, 700); tone(300, 0.16, 'triangle', 0.1, 140); },
  miss() { tone(400, 0.25, 'sawtooth', 0.05, 120); },
  post() { tone(1400, 0.3, 'triangle', 0.1, 900); },
  fanfare() {
    [392, 523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, 0.3, 'square', 0.07, null, i * 0.13));
    noise(1.4, 0.1, 0.2, 2600);
  },
};
