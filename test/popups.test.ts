import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Game } from '../src/game';
import { HEAD_TOP, HUD_ROWS, POPUP_GAP, placeBeside, serveLabel, serveMarkerLayout, starburst } from '../src/popups';
import { VIEW } from '../src/config';
import { bot, seed } from './helpers';

beforeEach(() => vi.restoreAllMocks());

describe('popups by the player (ticket 39)', () => {
  it('the starburst is a symmetric burst with longer straight rays than diagonal ones', () => {
    const r = 11;
    const px = starburst(r);
    const has = (x: number, y: number) => px.some((p) => p.x === x && p.y === y);
    expect(has(0, 0)).toBe(true);
    for (const p of px) {
      expect(has(-p.x, p.y)).toBe(true);
      expect(has(p.x, -p.y)).toBe(true);
      expect(has(p.y, p.x)).toBe(true);
    }
    expect(has(r, 0) && has(0, -r)).toBe(true);
    const diag = Math.max(...px.filter((p) => p.x === p.y).map((p) => p.x));
    expect(diag).toBeLessThan(r);
    expect(diag).toBeGreaterThan(r / 3);
    expect(has(r - 1, 1)).toBe(false); // gaps between the rays
    expect(px.some((p) => p.core)).toBe(true);
  });

  it('sits beside the head, flips side at the right edge and stays on screen', () => {
    const w = 19, h = 17;
    const mid = placeBeside(80, 90, w, h, VIEW);
    expect(mid.x - Math.ceil(w / 2)).toBe(80 + POPUP_GAP); // just right of the head
    expect(mid.y).toBe(90);

    const right = placeBeside(150, 90, w, h, VIEW);
    expect(right.x).toBeLessThan(150); // flipped to the left
    expect(right.x + Math.ceil(w / 2)).toBe(150 - POPUP_GAP);

    for (const [hx, hy] of [[-30, -20], [200, 300], [2, 5], [158, 158]]) {
      const p = placeBeside(hx, hy, w, h, VIEW);
      expect(p.x - Math.ceil(w / 2)).toBeGreaterThanOrEqual(1);
      expect(p.x + Math.ceil(w / 2)).toBeLessThanOrEqual(VIEW - 1);
      expect(p.y - Math.ceil(h / 2)).toBeGreaterThanOrEqual(HUD_ROWS); // clear of the score
      expect(p.y + Math.ceil(h / 2)).toBeLessThanOrEqual(VIEW - 1);
    }
  });

  it('labels first and second serves', () => {
    expect(serveLabel(0)).toBe('1ST');
    expect(serveLabel(1)).toBe('2ND');
  });

  it('puts the serve marker above the head, or under the feet when the HUD is in the way', () => {
    for (const bob of [0, 1]) {
      const near = serveMarkerLayout(150, bob, VIEW); // near server, low on screen
      expect(near.up).toBe(false);
      expect(near.labelY).toBeGreaterThanOrEqual(HUD_ROWS);
      expect(near.arrowY + 3).toBeLessThanOrEqual(150 - HEAD_TOP); // arrow ends above the head
      expect(near.arrowY).toBeGreaterThan(near.labelY + 4); // label, then the arrow under it

      const far = serveMarkerLayout(28, bob, VIEW); // far server just under the HUD
      expect(far.up).toBe(true);
      expect(far.arrowY).toBeGreaterThan(28); // below the feet: never over the player
      expect(far.labelY).toBeGreaterThan(far.arrowY + 2);
      expect(far.labelY + 5).toBeLessThanOrEqual(VIEW - 1);
    }
  });

  it('NICE!/PERFECT! are anchored to the hitter; other messages stay centred', () => {
    seed(3);
    const g = new Game({ humans: [false, true] });
    const c = bot(g);
    const seen: { text: string; at?: { x: number; y: number }; px: number; py: number }[] = [];
    const msg = g.msg.bind(g);
    g.msg = (text, color, dur, at) => {
      seen.push({ text, at: at && { x: at.x, y: at.y }, px: g.near.x, py: g.near.y });
      msg(text, color, dur, at);
    };
    for (let f = 0; f < 60 * 120; f++) g.update(1 / 60, c());

    const praise = seen.filter((m) => m.text === 'NICE!' || m.text === 'PERFECT!');
    expect(praise.length).toBeGreaterThan(0);
    for (const m of praise) expect(m.at).toEqual({ x: m.px, y: m.py }); // the near player who hit it
    const rest = seen.filter((m) => !praise.includes(m));
    expect(rest.length).toBeGreaterThan(0);
    for (const m of rest) expect(m.at).toBeUndefined();
    // The stored message keeps only the anchor point, not the player.
    g.msg('NICE!', '#fff', 1, g.near);
    expect(Object.keys(g.msgs.at(-1)!.at!)).toEqual(['x', 'y']);
  });
});
