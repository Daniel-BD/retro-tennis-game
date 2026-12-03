// Unlock rules for courts, mini-games and characters, checked against the save after any progress.
import { app, persist } from './app';
import type { SaveData } from './save';

export interface UnlockRule { id: string; name: string; hint: string; test: (s: SaveData) => boolean }

const rec = (s: SaveData, k: string) => s.records[k] ?? 0;

export const UNLOCK_RULES: UnlockRule[] = [
  { id: 'mg-wall', name: 'PANEL WALL', hint: 'SCORE 600 IN STAR SMASH OR 800 IN TARGET RUSH',
    test: (s) => rec(s, 'mg-star') >= 600 || rec(s, 'mg-target') >= 800 },
  { id: 'court-beach', name: 'SUNNY BEACH COURT', hint: 'SCORE 400 IN STAR SMASH OR 500 IN TARGET RUSH',
    test: (s) => rec(s, 'mg-star') >= 400 || rec(s, 'mg-target') >= 500 },
  { id: 'court-ice', name: 'FROZEN LAKE COURT', hint: 'CLEAR THE PANEL WALL', test: (s) => s.unlocks.includes('mg-rings') },
  { id: 'court-warehouse', name: 'BUMPER DEPOT COURT', hint: 'SCORE 1500 IN SKY RINGS', test: (s) => rec(s, 'mg-rings') >= 1500 },
  { id: 'court-roof', name: 'ROOFTOP NIGHT COURT', hint: 'WIN A 1 VS 2 MATCH OR REACH TOUR STAGE 3',
    test: (s) => rec(s, 'mg-1v2') >= 1 || s.tour.best >= 3 },
  { id: 'nova', name: 'NOVA (PLAYER)', hint: 'WIN THE ISLAND CUP IN TOUR', test: (s) => s.tour.best >= 5 },
  { id: 'zed', name: 'ZED (PLAYER)', hint: 'WIN THE TOUR FINAL', test: (s) => s.tour.best >= 6 },
];

/** Grant everything whose rule now passes. Returns the names of what was new. */
export function checkUnlocks(): string[] {
  const s = app.save, got: string[] = [];
  for (const r of UNLOCK_RULES) {
    if (!s.unlocks.includes(r.id) && r.test(s)) {
      s.unlocks.push(r.id);
      got.push(r.name);
    }
  }
  if (got.length) persist();
  return got;
}

export const hintFor = (id: string) => UNLOCK_RULES.find((r) => r.id === id)?.hint ?? '';
