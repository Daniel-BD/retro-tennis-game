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

function noise(dur: number, vol: number, freq = 1200) {
  if (!ac || !master || !noiseBuf) return;
  const t = ac.currentTime;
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

export const sfx = {
  hit(p: number) {
    tone(420 + p * 520, 200, 0.07 + p * 0.07, 'square', 0.45);
    noise(0.05, 0.5, 2500);
  },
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
  fault() { tone(320, 140, 0.25, 'square', 0.35); },
  point(win: boolean) {
    const notes = win ? [523, 659, 784, 1046] : [392, 330, 262];
    notes.forEach((f, i) => tone(f, f, 0.09, 'square', 0.3, i * 0.08));
  },
};
