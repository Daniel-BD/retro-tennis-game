import { describe, it, expect } from 'vitest';
import { migrate, defaultSave, SAVE_VERSION } from '../src/save';
import { SOLO_KEYS } from '../src/input';

describe('save data', () => {
  it('starts from defaults with no save', () => {
    const d = migrate(null);
    expect(d.v).toBe(SAVE_VERSION);
    expect(d.settings.keys.solo.a).toEqual(SOLO_KEYS.a);
  });
  it('fills in fields added in newer versions and keeps user values', () => {
    const old = { v: 2, settings: { sfxVol: 3 }, cpuLevel: 3 };
    const d = migrate(old as never);
    expect(d.settings.sfxVol).toBe(3);
    expect(d.settings.musicVol).toBe(defaultSave().settings.musicVol);
    expect(d.cpuLevel).toBe(3);
  });
  it('v2 saves drop tour, records and unlocks, and map old modes to 1v1 / 2v2', () => {
    const v2 = { v: 2, tour: { stage: 2 }, records: { x: 1 }, unlocks: ['zed'], exh: { mode: 3 } };
    const d = migrate(v2 as never) as unknown as Record<string, unknown> & { exh: { mode: number } };
    expect(d.tour).toBeUndefined();
    expect(d.records).toBeUndefined();
    expect(d.unlocks).toBeUndefined();
    expect(d.exh.mode).toBe(1);
  });
  it('v1 single key binding moves into the solo slot', () => {
    const v1 = { v: 1, settings: { keys: { ...SOLO_KEYS, a: ['KeyQ'] } } };
    const d = migrate(v1 as never);
    expect(d.settings.keys.solo.a).toEqual(['KeyQ']);
    expect(d.settings.keys.p2.a.length).toBeGreaterThan(0);
  });
});
