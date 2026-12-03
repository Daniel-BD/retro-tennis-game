// Versioned save data in localStorage: settings, unlocks, tour progress and records.
import { Binding, SOLO_KEYS, P1_KEYS, P2_KEYS, input } from './input';
import { TUNE, saveTune } from './config';
import { TourSave, newTour } from './tour';

export const SAVE_VERSION = 2;
const KEY = 'pixel-ace-save';

export interface Settings {
  sfxVol: number; // 0..10
  musicVol: number; // 0..10
  scale: number; // 0 = auto (largest integer that fits), else fixed integer scale
  lcd: boolean; // handheld LCD grid filter
  doubleTap: boolean; // charge mode (ticket 02)
  padSwap: boolean; // Xbox-style face buttons
  keys: { solo: Binding; p1: Binding; p2: Binding };
}

export interface SaveData {
  v: number;
  settings: Settings;
  cpuLevel: number;
  lastFormat: number;
  lastChar: string;
  lastLefty: boolean;
  /** Exhibition choices: mode index, opponent / P2 character ('random' for CPU), court id. */
  exh: { mode: number; p2: string; p2Lefty: boolean; court: string };
  unlocks: string[]; // ids of unlocked characters / courts / mini-games
  tour: TourSave;
  records: Record<string, number>; // mini-game high scores etc.
}

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));

export const defaultSave = (): SaveData => ({
  v: SAVE_VERSION,
  settings: {
    sfxVol: 7, musicVol: 5, scale: 0, lcd: false, doubleTap: true, padSwap: false,
    keys: { solo: clone(SOLO_KEYS), p1: clone(P1_KEYS), p2: clone(P2_KEYS) },
  },
  cpuLevel: 1,
  lastFormat: 2,
  lastChar: 'rosa',
  lastLefty: false,
  exh: { mode: 0, p2: 'random', p2Lefty: false, court: 'hard' },
  unlocks: [],
  tour: newTour(),
  records: {},
});

/** Bring older saves up to date. Each step handles one version bump. */
export function migrate(raw: Record<string, unknown> | null): SaveData {
  const d = defaultSave();
  if (!raw || typeof raw !== 'object') {
    // v1 had no save file, only loose keys: carry over the CPU level.
    const lvl = globalThis.localStorage?.getItem('pixel-tennis-level');
    if (lvl !== null && lvl !== undefined) d.cpuLevel = +lvl || 0;
    return d;
  }
  const s = raw as Partial<SaveData> & { v?: number };
  // v1 → v2: settings.keys gained solo/p1/p2 sets (v1 only stored a single binding).
  if ((s.v ?? 1) < 2 && s.settings && (s.settings as { keys?: unknown }).keys && !(s.settings.keys as { solo?: unknown }).solo) {
    (s.settings as Settings).keys = { solo: s.settings.keys as unknown as Binding, p1: clone(P1_KEYS), p2: clone(P2_KEYS) };
  }
  return {
    ...d,
    ...s,
    v: SAVE_VERSION,
    settings: { ...d.settings, ...(s.settings ?? {}), keys: { ...d.settings.keys, ...(s.settings?.keys ?? {}) } },
    tour: { ...d.tour, ...(s.tour ?? {}), xp: { ...d.tour.xp, ...(s.tour?.xp ?? {}) }, trained: { ...d.tour.trained, ...(s.tour?.trained ?? {}) } },
    exh: { ...d.exh, ...(s.exh ?? {}) },
    records: { ...(s.records ?? {}) },
    unlocks: [...(s.unlocks ?? [])],
  };
}

export function loadSave(): SaveData {
  try {
    const txt = globalThis.localStorage?.getItem(KEY);
    return migrate(txt ? JSON.parse(txt) : null);
  } catch {
    return defaultSave();
  }
}

export function writeSave(d: SaveData) {
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(d));
  } catch { /* storage full or blocked: keep playing */ }
}

/** Push settings into the systems that use them. */
export function applySettings(s: Settings) {
  input.padSwap = s.padSwap;
  input.sets = s.keys;
  const dt = s.doubleTap ? 1 : 0;
  if (TUNE.doubleTapCharge !== dt) {
    TUNE.doubleTapCharge = dt;
    saveTune();
  }
}
