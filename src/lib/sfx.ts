// Tiny chiptune sound effects with the Web Audio API. No audio files, nothing copyrighted.
// Off by default; the HUD has a mute toggle.

let enabled = false;
let ctx: AudioContext | null = null;

export function setSoundEnabled(on: boolean) {
  enabled = on;
}

function audio(): AudioContext | null {
  if (!enabled || typeof window === "undefined") return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = "square", gain = 0.06, slideTo?: number) {
  const a = audio();
  if (!a) return;
  const t0 = a.currentTime + start;
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(a.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(start: number, dur: number, gain = 0.05) {
  const a = audio();
  if (!a) return;
  const t0 = a.currentTime + start;
  const buffer = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = a.createBufferSource();
  const filter = a.createBiquadFilter();
  filter.type = "highpass";
  filter.frequency.value = 2500;
  const g = a.createGain();
  g.gain.value = gain;
  src.buffer = buffer;
  src.connect(filter).connect(g).connect(a.destination);
  src.start(t0);
}

export const sfx = {
  blip() {
    tone(880 + Math.random() * 120, 0, 0.03, "square", 0.025);
  },
  coin() {
    tone(988, 0, 0.07, "square", 0.05);
    tone(1319, 0.07, 0.18, "square", 0.05);
  },
  sizzle() {
    noise(0, 0.35, 0.06);
    tone(220, 0, 0.25, "sawtooth", 0.03, 110);
  },
  walk() {
    tone(392, 0, 0.08, "triangle", 0.06);
    tone(330, 0.12, 0.08, "triangle", 0.06);
  },
  callback() {
    tone(523, 0, 0.1, "square", 0.06);
    tone(659, 0.1, 0.1, "square", 0.06);
    tone(784, 0.2, 0.25, "square", 0.06, 1046);
  },
  jingle() {
    const notes = [523, 659, 784, 1046, 784, 1046];
    notes.forEach((f, i) => tone(f, i * 0.11, 0.14, "square", 0.05));
    tone(1568, notes.length * 0.11, 0.4, "triangle", 0.05);
  },
  fail() {
    [392, 349, 311, 262].forEach((f, i) => tone(f, i * 0.18, 0.2, "triangle", 0.06));
  },
};
