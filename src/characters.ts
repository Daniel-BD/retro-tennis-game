// Original roster: stats, archetypes, looks. All names and designs are our own.
export type Pal = Record<string, string>;
export type HeadStyle = 'cap' | 'spiky' | 'bun' | 'band';
export const HEAD_STYLES: HeadStyle[] = ['cap', 'spiky', 'bun', 'band'];
export type Archetype = 'ALL-AROUND' | 'POWER' | 'SPEED' | 'TECHNIQUE' | 'TRICKY';

/** Stats run 1..5; 3 is neutral. */
export interface Stats { speed: number; power: number; spin: number; control: number }

export interface CharDef {
  id: string;
  name: string;
  arch: Archetype;
  stats: Stats;
  style: HeadStyle;
  /** k outline, c cap/band, h hair, s skin, w shirt, d shirt stripe, p shorts, e shoes, l legs */
  pal: Pal;
  jingle: number[]; // victory notes (Hz)
  unlock?: string; // save.unlocks id needed to pick this character
}

const K = '#181820';
const skin = ['#f8c090', '#e0a070', '#b87848', '#8a5430'];

export const ROSTER: CharDef[] = [
  { id: 'rosa', name: 'ROSA', arch: 'ALL-AROUND', stats: { speed: 3, power: 3, spin: 3, control: 3 }, style: 'cap',
    pal: { k: K, c: '#f88830', h: '#603018', s: skin[0], w: '#f8f8f8', d: '#f88830', p: '#2840a0', e: '#c83030', l: skin[0] },
    jingle: [523, 659, 784, 1047] },
  { id: 'kaito', name: 'KAITO', arch: 'SPEED', stats: { speed: 5, power: 2, spin: 3, control: 2 }, style: 'spiky',
    pal: { k: K, c: '#30a8f8', h: '#202838', s: skin[1], w: '#30a8f8', d: '#f8f8f8', p: '#202838', e: '#f8f8f8', l: skin[1] },
    jingle: [659, 784, 988, 1319] },
  { id: 'bruno', name: 'BRUNO', arch: 'POWER', stats: { speed: 2, power: 5, spin: 2, control: 3 }, style: 'band',
    pal: { k: K, c: '#e83838', h: '#402010', s: skin[2], w: '#f8d048', d: '#e83838', p: '#383838', e: '#e83838', l: skin[2] },
    jingle: [392, 392, 523, 659] },
  { id: 'mei', name: 'MEI', arch: 'TECHNIQUE', stats: { speed: 3, power: 2, spin: 3, control: 4 }, style: 'bun',
    pal: { k: K, c: '#f878c8', h: '#181818', s: skin[0], w: '#f8f8f8', d: '#f878c8', p: '#8848c8', e: '#f8f8f8', l: skin[0] },
    jingle: [784, 659, 784, 1047] },
  { id: 'olga', name: 'OLGA', arch: 'POWER', stats: { speed: 2, power: 4, spin: 3, control: 3 }, style: 'bun',
    pal: { k: K, c: '#68d070', h: '#f8e078', s: skin[0], w: '#2c8c44', d: '#f8e078', p: '#f8f8f8', e: '#2c8c44', l: skin[0] },
    jingle: [440, 554, 659, 880] },
  { id: 'finn', name: 'FINN', arch: 'SPEED', stats: { speed: 4, power: 3, spin: 2, control: 3 }, style: 'cap',
    pal: { k: K, c: '#8848c8', h: '#f8d048', s: skin[0], w: '#68d070', d: '#2c8c44', p: '#f8f8f8', e: '#583088', l: skin[0] },
    jingle: [587, 740, 880, 1175] },
  { id: 'nova', name: 'NOVA', arch: 'TECHNIQUE', stats: { speed: 3, power: 3, spin: 2, control: 4 }, style: 'band',
    pal: { k: K, c: '#f8f8f8', h: '#c8c8e8', s: skin[3], w: '#283058', d: '#f8f8f8', p: '#283058', e: '#f8d048', l: skin[3] },
    jingle: [698, 880, 1047, 1397], unlock: 'nova' },
  { id: 'zed', name: 'ZED', arch: 'TRICKY', stats: { speed: 3, power: 2, spin: 5, control: 2 }, style: 'spiky',
    pal: { k: K, c: '#58d8c8', h: '#58d8c8', s: skin[1], w: '#303030', d: '#58d8c8', p: '#303030', e: '#58d8c8', l: skin[1] },
    jingle: [466, 622, 466, 932], unlock: 'zed' },
];

export const charById = (id: string) => ROSTER.find((c) => c.id === id) ?? ROSTER[0];

/** Stat 1..5 → multiplier 0.85..1.15 (3 = 1.0). */
export const statMul = (v: number) => 0.85 + (v - 1) * 0.075;

export interface Mods { speed: number; power: number; spin: number; control: number; tricky: boolean }
export const modsOf = (c: CharDef): Mods => ({
  speed: statMul(c.stats.speed), power: statMul(c.stats.power), spin: statMul(c.stats.spin),
  control: statMul(c.stats.control), tricky: c.arch === 'TRICKY',
});
export const NEUTRAL: Mods = { speed: 1, power: 1, spin: 1, control: 1, tricky: false };
