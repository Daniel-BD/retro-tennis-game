// Chiptune sequencer: two pulse channels, a triangle bass and a noise drum channel, like the GBC APU.
// Tracks are original compositions written as step strings (one token per eighth note).
import { getAudio, musicBus } from './audio';

/** Tokens: a note like C5 / F#4 starts a note, '-' holds the previous one, '.' is a rest.
 *  Drums: k = kick, s = snare, h = hat, '.' = nothing. '|' is ignored (bar lines for reading). */
export interface Track {
  bpm: number;
  loop: boolean;
  lead: string;
  harm: string;
  bass: string;
  drums: string;
  /** 0.125, 0.25 or 0.5 duty for the two pulse channels. */
  duty?: [number, number];
}

const T = (s: string) => s.split(/\s+/).filter((t) => t && t !== '|');

export const TRACKS: Record<string, Track> = {
  // Bright, bouncy C major: the attract screen.
  title: {
    bpm: 150, loop: true, duty: [0.25, 0.125],
    lead: `E5 - G5 - C6 - B5 A5 | G5 - E5 - D5 - C5 - | D5 - F5 - A5 - G5 F5 | E5 - - - G5 - - - |
           E5 - G5 - C6 - D6 E6 | D6 - B5 - G5 - A5 B5 | C6 - G5 - E5 - D5 - | C5 - - - . . . . |`,
    harm: `C5 - E5 - G5 - G5 F5 | E5 - C5 - B4 - G4 - | A4 - D5 - F5 - E5 D5 | C5 - - - B4 - - - |
           C5 - E5 - G5 - B5 C6 | B5 - G5 - D5 - F5 G5 | E5 - E5 - C5 - B4 - | G4 - - - . . . . |`,
    bass: `C3 C4 C3 C4 C3 C4 C3 C4 | E3 E4 E3 E4 G3 G4 G3 G4 | D3 D4 D3 D4 F3 F4 F3 F4 | G3 G4 G3 G4 G3 G4 B3 G3 |
           C3 C4 C3 C4 A2 A3 A2 A3 | G2 G3 G2 G3 G2 G3 G2 G3 | C3 C4 A2 A3 G2 G3 G2 G3 | C3 - C3 - C3 - . . |`,
    drums: `k . h . s . h h | k . h . s . h . | k . h . s . h h | k k h . s . s s |
            k . h . s . h h | k . h . s . h . | k . h . s . h h | k . s . k . . . |`,
  },
  // Relaxed F major loop for the menus.
  menu: {
    bpm: 112, loop: true, duty: [0.5, 0.25],
    lead: `A4 - C5 - F5 - - - | E5 - D5 - C5 - - - | Bb4 - D5 - G5 - - - | F5 - E5 - C5 - - - |
           A4 - C5 - F5 - A5 - | G5 - F5 - E5 - D5 - | C5 - D5 - E5 - G5 - | F5 - - - - - . . |`,
    harm: `. . F4 . . . A4 . | . . G4 . . . E4 . | . . G4 . . . Bb4 . | . . A4 . . . G4 . |
           . . F4 . . . C5 . | . . Bb4 . . . G4 . | . . A4 . . . Bb4 . | . . A4 . . . . . |`,
    bass: `F2 - C3 - F3 - C3 - | C3 - G2 - C3 - G2 - | G2 - D3 - G3 - D3 - | C3 - G2 - C3 - E3 - |
           F2 - C3 - F3 - C3 - | Bb2 - F3 - Bb2 - F3 - | C3 - G2 - C3 - E3 - | F2 - C3 - F2 - . . |`,
    drums: `k . . h . . h . | k . . h . . h . | k . . h . . h . | k . . h . . h h |
            k . . h . . h . | k . . h . . h . | k . . h . . h . | k . . h k . . . |`,
  },
  // Light A minor groove, kept quiet behind play.
  match: {
    bpm: 128, loop: true, duty: [0.125, 0.25],
    lead: `A4 . C5 . E5 . D5 C5 | B4 . G4 . B4 - - - | A4 . C5 . E5 . G5 E5 | D5 - - - . . . . |
           F5 . E5 . D5 . C5 B4 | C5 . A4 . C5 - - - | B4 . C5 . D5 . E5 G#4 | A4 - - - . . . . |`,
    harm: `. . A4 . . . A4 . | . . G4 . . . G4 . | . . A4 . . . C5 . | . . B4 . . . G4 . |
           . . A4 . . . F4 . | . . E4 . . . E4 . | . . G4 . . . B4 . | . . C5 . . . . . |`,
    bass: `A2 A2 A3 A2 A2 A2 A3 A2 | G2 G2 G3 G2 G2 G2 G3 G2 | F2 F2 F3 F2 F2 F2 F3 F2 | G2 G2 G3 G2 E2 E2 E3 E2 |
           D2 D2 D3 D2 D2 D2 D3 D2 | A2 A2 A3 A2 A2 A2 A3 A2 | E2 E2 E3 E2 E2 E2 E3 E2 | A2 A2 A3 A2 A2 - . . |`,
    drums: `k . h . s . h . | k . h k s . h . | k . h . s . h . | k . h k s . s h |
            k . h . s . h . | k . h k s . h . | k . h . s . h . | k k h . s s s . |`,
  },
  victory: {
    bpm: 160, loop: false, duty: [0.25, 0.125],
    lead: `G4 C5 E5 G5 - E5 G5 - | A5 - - - G5 - - - | F5 E5 D5 E5 - C5 - - | C6 - - - - - - - |`,
    harm: `E4 G4 C5 E5 - C5 E5 - | F5 - - - E5 - - - | D5 C5 B4 C5 - G4 - - | G5 - - - - - - - |`,
    bass: `C3 - C3 - C3 - C3 - | F2 - F3 - C3 - C4 - | G2 - G3 - G2 - B2 - | C3 - - - - - - - |`,
    drums: `k . h . s . h . | k . h . s . h . | k . s . k . s s | k . . . . . . . |`,
  },
  defeat: {
    bpm: 96, loop: false, duty: [0.5, 0.25],
    lead: `E5 - D5 - C5 - B4 - | A4 - - - G#4 - - - | A4 - - - - - - - |`,
    harm: `C5 - B4 - A4 - G4 - | F4 - - - E4 - - - | E4 - - - - - - - |`,
    bass: `A2 - - - E2 - - - | D2 - - - E2 - - - | A1 - - - - - - - |`,
    drums: `k . . . . . . . | k . . . s . . . | k . . . . . . . |`,
  },
};

const NOTE: Record<string, number> = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
export function freq(tok: string): number | null {
  const m = /^([A-G][#b]?)(\d)$/.exec(tok);
  if (!m) return null;
  const n = NOTE[m[1]] + (+m[2] + 1) * 12; // MIDI note number
  return 440 * Math.pow(2, (n - 69) / 12);
}

interface Parsed { steps: number; ch: string[][]; drums: string[] }
const parsed = new Map<Track, Parsed>();
function parse(t: Track): Parsed {
  let p = parsed.get(t);
  if (!p) {
    const ch = [T(t.lead), T(t.harm), T(t.bass)];
    const drums = T(t.drums);
    p = { steps: Math.max(...ch.map((c) => c.length), drums.length), ch, drums };
    parsed.set(t, p);
  }
  return p;
}

const waves = new Map<number, PeriodicWave>();
function pulse(ac: AudioContext, duty: number) {
  let w = waves.get(duty);
  if (!w) {
    // Fourier series of a pulse wave with the given duty cycle.
    const n = 32, re = new Float32Array(n), im = new Float32Array(n);
    for (let k = 1; k < n; k++) im[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty);
    w = ac.createPeriodicWave(re, im);
    waves.set(duty, w);
  }
  return w;
}

let noiseBuf: AudioBuffer | null = null;

class Sequencer {
  current: string | null = null;
  private track: Track | null = null;
  private step = 0;
  private next = 0;
  private bus: GainNode | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private duckTo = 1;

  /** Switch to a track (no-op if it is already playing). null stops the music. */
  play(name: string | null) {
    if (name === this.current) return;
    this.current = name;
    this.track = name ? TRACKS[name] ?? null : null;
    this.step = 0;
    this.next = 0;
    if (this.bus) {
      // Let the old notes fade instead of cutting them off.
      const old = this.bus, ac = getAudio()!;
      old.gain.setTargetAtTime(0, ac.currentTime, 0.05);
      setTimeout(() => old.disconnect(), 400);
      this.bus = null;
    }
    this.timer ??= setInterval(() => this.tick(), 25);
  }

  /** Quieter during rallies so the ball sounds lead. */
  duck(on: boolean) {
    const to = on ? 0.35 : 1;
    if (to === this.duckTo) return;
    this.duckTo = to;
    const ac = getAudio();
    if (ac && this.bus) this.bus.gain.setTargetAtTime(this.duckTo, ac.currentTime, 0.2);
  }

  private tick() {
    const ac = getAudio();
    if (!ac || !musicBus || !this.track) return;
    if (!this.bus) {
      this.bus = ac.createGain();
      this.bus.gain.value = this.duckTo;
      this.bus.connect(musicBus);
      this.next = ac.currentTime + 0.05;
    }
    const t = this.track, p = parse(t);
    const dur = 60 / t.bpm / 2;
    while (this.next < ac.currentTime + 0.12) {
      if (this.step >= p.steps) {
        if (!t.loop) { this.track = null; return; }
        this.step = 0;
      }
      this.schedule(ac, t, p, this.step, this.next, dur);
      this.step++;
      this.next += dur;
    }
  }

  private schedule(ac: AudioContext, t: Track, p: Parsed, i: number, at: number, dur: number) {
    const duty = t.duty ?? [0.25, 0.125];
    p.ch.forEach((ch, c) => {
      const f = freq(ch[i] ?? '.');
      if (!f) return;
      let len = 1;
      while (ch[i + len] === '-') len++;
      const o = ac.createOscillator();
      if (c < 2) o.setPeriodicWave(pulse(ac, duty[c])); else o.type = 'triangle';
      o.frequency.value = f;
      const g = ac.createGain();
      const vol = [0.16, 0.09, 0.3][c];
      const end = at + len * dur * 0.95;
      g.gain.setValueAtTime(vol, at);
      // GBC-style envelope: quick decay to a sustain level.
      if (c < 2) g.gain.exponentialRampToValueAtTime(vol * 0.55, at + Math.min(0.15, len * dur * 0.5));
      g.gain.setValueAtTime(c < 2 ? vol * 0.55 : vol, end - 0.02);
      g.gain.linearRampToValueAtTime(0, end);
      o.connect(g).connect(this.bus!);
      o.start(at);
      o.stop(end + 0.02);
    });
    const d = p.drums[i];
    if (d && d !== '.') this.drum(ac, d, at);
  }

  private drum(ac: AudioContext, d: string, at: number) {
    if (d === 'k') {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(160, at);
      o.frequency.exponentialRampToValueAtTime(40, at + 0.12);
      g.gain.setValueAtTime(0.5, at);
      g.gain.exponentialRampToValueAtTime(0.001, at + 0.14);
      o.connect(g).connect(this.bus!);
      o.start(at);
      o.stop(at + 0.16);
      return;
    }
    if (!noiseBuf) {
      noiseBuf = ac.createBuffer(1, ac.sampleRate / 2, ac.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let k = 0; k < data.length; k++) data[k] = Math.random() * 2 - 1;
    }
    const s = ac.createBufferSource();
    s.buffer = noiseBuf;
    const f = ac.createBiquadFilter();
    f.type = d === 'h' ? 'highpass' : 'bandpass';
    f.frequency.value = d === 'h' ? 7000 : 1800;
    const g = ac.createGain();
    const len = d === 'h' ? 0.03 : 0.1;
    g.gain.setValueAtTime(d === 'h' ? 0.12 : 0.28, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + len);
    s.connect(f).connect(g).connect(this.bus!);
    s.start(at);
    s.stop(at + len + 0.02);
  }
}

export const music = new Sequencer();
