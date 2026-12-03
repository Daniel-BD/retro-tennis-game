// Tour mode (ticket 27): rank ladder, the tour player's growing stats, and rewards. Pure logic.
import type { Stats, CharDef } from './characters';
import { charById } from './characters';

export type StatKey = keyof Stats;
export const STAT_KEYS: StatKey[] = ['speed', 'power', 'spin', 'control'];

export interface TourSave {
  stage: number; // exams passed (0 = new student)
  best: number; // highest stage ever reached
  char: string | null; // look (roster id) chosen for the tour player
  lefty: boolean;
  xp: Stats; // experience per stat
  trained: Record<StatKey, boolean>; // trained since the last exam (protects from decay)
  lob: boolean; // shots learned in the story
  drop: boolean;
  intro: boolean; // has seen the welcome
  done: boolean; // beat the final
}

export const newTour = (): TourSave => ({
  stage: 0, best: 0, char: null, lefty: false,
  xp: { speed: 0, power: 0, spin: 0, control: 0 },
  trained: { speed: false, power: false, spin: false, control: false },
  lob: false, drop: false, intro: false, done: false,
});

export const BASE_STAT = 2;
/** Each 10 XP is half a stat point; stats top out at 5. */
export const statFromXp = (xp: number) => Math.min(5, BASE_STAT + Math.floor(xp / 10) * 0.5);
export const statsOf = (t: TourSave): Stats => ({
  speed: statFromXp(t.xp.speed), power: statFromXp(t.xp.power), spin: statFromXp(t.xp.spin), control: statFromXp(t.xp.control),
});

/** The tour player as a character: their chosen look with their own stats. */
export function tourChar(t: TourSave): CharDef {
  const look = charById(t.char ?? 'rosa');
  return { ...look, id: 'tour', name: 'YOU', arch: 'ALL-AROUND', stats: statsOf(t), unlock: undefined };
}

/** XP for a drill score: 1 to 10. */
export const xpForScore = (score: number) => Math.max(1, Math.min(10, Math.floor(score / 100)));

export function train(t: TourSave, stat: StatKey, score: number) {
  const xp = xpForScore(score);
  const before = statFromXp(t.xp[stat]);
  t.xp[stat] = Math.min(60, t.xp[stat] + xp);
  t.trained[stat] = true;
  return { xp, before, after: statFromXp(t.xp[stat]) };
}

export const DECAY = 3;
/** After an exam: stats you didn't train since the last one slip a little. */
export function decay(t: TourSave): StatKey[] {
  const slipped: StatKey[] = [];
  for (const k of STAT_KEYS) {
    if (!t.trained[k] && t.xp[k] > 0) {
      t.xp[k] = Math.max(0, t.xp[k] - DECAY);
      slipped.push(k);
    }
    t.trained[k] = false;
  }
  return slipped;
}

export interface Exam {
  rank: string; // rank earned by passing
  title: string;
  rival: string; // roster id
  partner?: string; // doubles partner (roster id)
  rival2?: string; // second opponent in doubles
  level: number; // CPU level index
  format: number; // FORMATS index
  court: string;
  boss?: boolean;
  intro: string;
}

export const RANKS = ['NEW STUDENT', 'JUNIOR', 'SENIOR', 'VARSITY', 'TRAVEL TEAM', 'ISLAND CHAMP', 'LEGEND'];

export const EXAMS: Exam[] = [
  { rank: 'JUNIOR', title: 'JUNIOR EXAM', rival: 'kaito', level: 0, format: 0, court: 'hard',
    intro: 'KAITO WANTS TO SEE IF YOU CAN EVEN HOLD A RACKET. WIN ONE GAME.' },
  { rank: 'SENIOR', title: 'SENIOR EXAM', rival: 'olga', level: 1, format: 1, court: 'clay',
    intro: 'OLGA RULES THE CLAY COURT. A SHORT SET: FIRST TO 4 GAMES.' },
  { rank: 'VARSITY', title: 'VARSITY DOUBLES', rival: 'bruno', rival2: 'finn', partner: 'mei', level: 1, format: 1, court: 'grass',
    intro: 'THE VARSITY TEST IS DOUBLES. MEI WILL PLAY AT YOUR SIDE.' },
  { rank: 'TRAVEL TEAM', title: 'TEAM TRIALS', rival: 'bruno', level: 2, format: 1, court: 'carpet',
    intro: 'ONE SPOT LEFT ON THE TRAVEL TEAM. BRUNO WANTS IT TOO.' },
  { rank: 'ISLAND CHAMP', title: 'ISLAND CUP', rival: 'nova', level: 2, format: 1, court: 'beach',
    intro: 'THE ISLAND CUP FINAL. NOVA HAS NEVER LOST ON SAND. MIND THE WIND!' },
  { rank: 'LEGEND', title: 'THE FINAL', rival: 'zed', level: 3, format: 2, court: 'roof', boss: true,
    intro: 'ZED HAS WAITED ON THE ROOFTOP ALL SEASON. ONE SET. UNDER THE LIGHTS.' },
];

export const nextExam = (t: TourSave): Exam | null => EXAMS[t.stage] ?? null;

/** The boss gets a boost on top of the roster stats. */
export function examOpponent(e: Exam, which: 'rival' | 'rival2' = 'rival'): CharDef {
  const c = charById(e[which]!);
  if (!e.boss) return c;
  return { ...c, stats: { speed: 4, power: 4, spin: 5, control: 4 } };
}

export interface Reward { rank: string; lessons: string[]; unlocks: string[]; slipped: StatKey[]; done: boolean }

/** Apply a passed exam: rank up, teach shots, unlock characters. Unlock ids are returned, not granted. */
export function passExam(t: TourSave): Reward {
  const e = EXAMS[t.stage];
  const lessons: string[] = [];
  const unlocks: string[] = [];
  t.stage++;
  t.best = Math.max(t.best, t.stage);
  if (t.stage >= 1 && !t.lob) { t.lob = true; lessons.push('LOB'); }
  if (t.stage >= 2 && !t.drop) { t.drop = true; lessons.push('DROP SHOT'); }
  if (e.rival === 'nova') unlocks.push('nova');
  if (e.boss) { unlocks.push('zed'); t.done = true; }
  const slipped = decay(t);
  return { rank: e.rank, lessons, unlocks, slipped, done: t.done };
}

/** A lost exam still costs the untrained stats. */
export function failExam(t: TourSave) {
  return decay(t);
}
