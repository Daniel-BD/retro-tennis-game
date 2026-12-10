// Tiny square/triangle-wave sound effects in the spirit of the GBC APU.
let ac: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let muted = false;
let sfxVol = 0.7;
let musicVol = 0.5;
let sfxBus: GainNode | null = null;
/** Music plays through this bus (ticket 23). */
export let musicBus: GainNode | null = null;
export const getAudio = () => ac;

export function setVolumes(sfx: number, music: number) {
  sfxVol = sfx;
  musicVol = music;
  if (sfxBus) sfxBus.gain.value = sfxVol;
  if (musicBus) musicBus.gain.value = musicVol;
}

export function unlockAudio() {
  if (!ac) {
    ac = new AudioContext();
    master = ac.createGain();
    master.gain.value = 0.22;
    master.connect(ac.destination);
    sfxBus = ac.createGain();
    sfxBus.gain.value = sfxVol;
    sfxBus.connect(master);
    musicBus = ac.createGain();
    musicBus.gain.value = musicVol;
    musicBus.connect(master);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state === 'suspended') ac.resume();
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.22;
}

function tone(f0: number, f1: number, dur: number, type: OscillatorType = 'square', vol = 0.5, delay = 0) {
  if (!ac || !master) return;
  const t = ac.currentTime + delay;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(sfxBus!);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur: number, vol: number, freq = 1200, delay = 0) {
  if (!ac || !master || !noiseBuf) return;
  const t = ac.currentTime + delay;
  const s = ac.createBufferSource();
  s.buffer = noiseBuf;
  const f = ac.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  const g = ac.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f).connect(g).connect(sfxBus!);
  s.start(t);
  s.stop(t + dur + 0.02);
}

/** A crowd: a swell of filtered noise plus scattered claps (cheer) or a falling murmur (groan). */
function crowd(cheer: boolean, size: number) {
  if (!ac || !noiseBuf || !sfxBus) return;
  const t = ac.currentTime;
  const dur = cheer ? 0.9 + size * 0.8 : 0.9;
  const s = ac.createBufferSource();
  s.buffer = noiseBuf;
  s.loop = true;
  const f = ac.createBiquadFilter();
  f.type = cheer ? 'bandpass' : 'lowpass';
  f.Q.value = cheer ? 0.8 : 1;
  f.frequency.setValueAtTime(cheer ? 900 : 700, t);
  f.frequency.exponentialRampToValueAtTime(cheer ? 1400 : 220, t + dur);
  const g = ac.createGain();
  const vol = (cheer ? 0.25 : 0.3) * (0.6 + size * 0.4);
  g.gain.setValueAtTime(0.001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.15);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f).connect(g).connect(sfxBus);
  s.start(t);
  s.stop(t + dur + 0.05);
  if (cheer) for (let i = 0; i < 6 + size * 10; i++) noise(0.025, 0.25, 2200 + Math.random() * 1500, Math.random() * dur * 0.8);
}

/** Formants (F1, F2) of the vowels the umpire needs. */
const VOWELS: Record<string, [number, number]> = { a: [730, 1090], o: [570, 840], u: [300, 870], e: [530, 1840], i: [390, 1990], au: [650, 1000] };

/** A crude synthesized voice: a buzzy source through two formant filters, one syllable at a time. */
function voice(parts: { v: string; dur: number; pitch: number; fric?: number; stop?: boolean }[]) {
  if (!ac || !sfxBus) return;
  let t = ac.currentTime;
  for (const p of parts) {
    if (p.fric) { noise(p.fric, 0.35, 4500, t - ac.currentTime); t += p.fric * 0.8; }
    const o = ac.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(p.pitch, t);
    o.frequency.linearRampToValueAtTime(p.pitch * 0.8, t + p.dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + 0.03);
    g.gain.setValueAtTime(0.5, t + p.dur - 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, t + p.dur);
    const [f1, f2] = VOWELS[p.v];
    for (const [fq, amp] of [[f1, 1], [f2, 0.6]] as const) {
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = fq;
      bp.Q.value = 9;
      const a = ac.createGain();
      a.gain.value = amp * 2.2;
      o.connect(bp).connect(a).connect(g);
    }
    g.connect(sfxBus);
    o.start(t);
    o.stop(t + p.dur + 0.02);
    if (p.stop) noise(0.03, 0.3, 2500, t + p.dur - ac.currentTime);
    t += p.dur;
  }
}

export type Call = 'out' | 'fault' | 'let' | 'game' | 'deuce';
const CALLS: Record<Call, Parameters<typeof voice>[0]> = {
  out: [{ v: 'au', dur: 0.12, pitch: 150 }, { v: 'u', dur: 0.14, pitch: 125, stop: true }],
  fault: [{ v: 'o', dur: 0.22, pitch: 140, fric: 0.07, stop: true }],
  let: [{ v: 'e', dur: 0.18, pitch: 145, stop: true }],
  game: [{ v: 'e', dur: 0.12, pitch: 150 }, { v: 'i', dur: 0.14, pitch: 125 }],
  deuce: [{ v: 'u', dur: 0.24, pitch: 140, fric: 0.04 }],
};

export const sfx = {
  hit(p: number) {
    tone(420 + p * 520, 200, 0.07 + p * 0.07, 'square', 0.45);
    noise(0.05, 0.5, 2500);
  },
  /** Each shot type has its own sound, scaled by power 0..1. */
  shot(kind: string, p: number) {
    switch (kind) {
      case 'slice': tone(360 + p * 260, 150, 0.09 + p * 0.05, 'square', 0.4); noise(0.07, 0.45, 1400); break;
      case 'flat': tone(700 + p * 600, 260, 0.05 + p * 0.06, 'square', 0.5); noise(0.04, 0.7, 4000); break;
      case 'lob': tone(520, 760, 0.1, 'triangle', 0.5); noise(0.03, 0.3, 2000); break;
      case 'drop': tone(300, 200, 0.06, 'triangle', 0.55); noise(0.03, 0.25, 1200); break;
      default: sfx.hit(p);
    }
  },
  cheer(size = 0.5) { crowd(true, size); },
  groan() { crowd(false, 0.5); },
  call(c: Call) { voice(CALLS[c]); },
  smash() {
    tone(1100, 110, 0.28, 'sawtooth', 0.45);
    noise(0.22, 0.8, 900);
  },
  bounce() { tone(190, 90, 0.05, 'triangle', 0.7); },
  net() { noise(0.14, 0.6, 400); },
  cord() { noise(0.06, 0.5, 700); tone(260, 200, 0.05, 'triangle', 0.4); },
  toss() { tone(300, 640, 0.12, 'triangle', 0.4); },
  chargeStart() { tone(400, 520, 0.04, 'square', 0.15); },
  ready() { tone(300, 300, 0.025, 'square', 0.12); },
  volley() {
    tone(760, 420, 0.04, 'square', 0.4);
    noise(0.03, 0.45, 3500);
  },
  charged() {
    tone(880, 880, 0.05, 'square', 0.25);
    tone(1320, 1320, 0.08, 'square', 0.25, 0.05);
  },
  /** A short tune: each note a quick square blip (character victory jingles). */
  jingle(notes: number[], step = 0.11) {
    notes.forEach((f, i) => tone(f, f, step * (i === notes.length - 1 ? 2.5 : 0.9), 'square', 0.3, i * step));
  },
  combo() { tone(660, 1100, 0.07, 'square', 0.3); },
  whiff() { noise(0.09, 0.3, 3000); },
  /** Diving for a ball (ticket 40): a whoosh on take-off, a thud on landing. */
  dive() { noise(0.2, 0.35, 1800); tone(500, 260, 0.12, 'triangle', 0.2); },
  thud() { tone(130, 55, 0.12, 'triangle', 0.7); noise(0.08, 0.45, 450); },
  /** Touching down after a smash or serve jump: a soft scuff. */
  land() { noise(0.07, 0.22, 700); },
  /** The ball hits a player's body (ticket 41). */
  bonk() { tone(260, 90, 0.14, 'square', 0.55); tone(900, 1300, 0.06, 'triangle', 0.25, 0.04); },
  fault() { tone(320, 140, 0.25, 'square', 0.35); },
  point(win: boolean) {
    const notes = win ? [523, 659, 784, 1046] : [392, 330, 262];
    notes.forEach((f, i) => tone(f, f, 0.09, 'square', 0.3, i * 0.08));
  },
};
