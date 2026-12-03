import { describe, it, expect } from 'vitest';
import { TRACKS, freq } from '../src/music';

const toks = (s: string) => s.split(/\s+/).filter((t) => t && t !== '|');

describe('music', () => {
  it('converts note names to pitches', () => {
    expect(freq('A4')).toBeCloseTo(440);
    expect(freq('C5')!).toBeCloseTo(523.25, 1);
    expect(freq('Bb2')!).toBeCloseTo(116.54, 1);
    expect(freq('.')).toBeNull();
  });

  for (const [name, t] of Object.entries(TRACKS)) {
    it(`${name}: channels line up and every token is valid`, () => {
      const chans = [t.lead, t.harm, t.bass].map(toks);
      const drums = toks(t.drums);
      const n = chans[0].length;
      expect(n % 8).toBe(0);
      for (const c of chans) {
        expect(c.length).toBe(n);
        for (const tok of c) expect(tok === '-' || tok === '.' || freq(tok) !== null, `${name}: ${tok}`).toBe(true);
        expect(c[0]).not.toBe('-');
      }
      expect(drums.length).toBe(n);
      for (const d of drums) expect('kshr.'.includes(d)).toBe(true);
    });
  }
});
