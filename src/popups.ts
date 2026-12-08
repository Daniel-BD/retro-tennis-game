// Popups tied to a player on screen (ticket 39): "NICE!"/"PERFECT!" beside the hitter, and the serve marker.

/** Rows from a player's feet up to the top of their head on the sprite sheet (anchor.y 31, head at bodyY 6–10). */
export const HEAD_TOP = 22;
/** Rows from the feet up to the middle of the head. */
export const HEAD_MID = 19;
/** Gap between the head and the popup beside it. */
export const POPUP_GAP = 6;
/** Rows at the top of the screen kept clear for the score HUD. */
export const HUD_ROWS = 12;

export const STARBURST_R = 11;
export const STARBURST_COLOR = '#f88828';
export const STARBURST_CORE = '#f8b040';
/** Seconds the starburst takes to pop out to full size. */
export const STARBURST_GROW = 0.1;

/** Points on the starburst. */
export const STARBURST_SPIKES = 12;

/**
 * Filled pixels of a starburst of radius `r`, as offsets from its centre: a 12-point star whose spikes reach `r`
 * (one straight up, down, left and right) and whose notches sit at 60% of it. `core` marks the inner pixels,
 * drawn in a lighter tone.
 */
export function starburst(r: number) {
  const out: { x: number; y: number; core: boolean }[] = [];
  const rIn = r * 0.6;
  for (let y = -r; y <= r; y++) {
    for (let x = -r; x <= r; x++) {
      const d = Math.hypot(x, y);
      const f = (((Math.atan2(y, x) / (2 * Math.PI)) * STARBURST_SPIKES) % 1 + 1) % 1; // 0 at a spike tip
      const edge = rIn + (r - rIn) * (1 - 2 * Math.min(f, 1 - f));
      if (d <= edge + 0.3) out.push({ x, y, core: d <= rIn - 2 });
    }
  }
  return out;
}

/**
 * Centre of a popup `w`×`h` beside a head at screen (`hx`, `hy`): to its right, or to its left when that
 * would run off the right edge, then pulled fully on screen and below the HUD rows.
 */
export function placeBeside(hx: number, hy: number, w: number, h: number, view: number) {
  const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2);
  let x = hx + POPUP_GAP + hw;
  if (x + hw > view - 1) x = hx - POPUP_GAP - hw;
  x = Math.min(Math.max(x, hw + 1), view - 1 - hw);
  const y = Math.min(Math.max(hy, HUD_ROWS + hh), view - 1 - hh);
  return { x, y };
}

/** The serve marker's label: which serve this is. */
export const serveLabel = (faults: number) => (faults >= 1 ? '2ND' : '1ST');
export const SERVE_COLORS = { '1ST': '#f8f8f8', '2ND': '#f86060' } as const;
/** Down arrow under the serve label, one row per entry: widths 5, 3, 1. */
export const ARROW_ROWS = [5, 3, 1];

/**
 * Rows of the serve marker for a server whose feet are on screen row `feetY`: the label with a down arrow
 * above their head, or, when that would run into the HUD (a far server near the top), the arrow pointing up
 * at their feet with the label under it, so the marker never covers the player. `bob` (0/1) nudges it.
 */
export function serveMarkerLayout(feetY: number, bob: number, view: number) {
  const n = ARROW_ROWS.length;
  const top = feetY - HEAD_TOP - 2 - (5 + 1 + n) - bob;
  if (top >= HUD_ROWS) return { up: false, labelY: top, arrowY: top + 6, top };
  const arrowY = Math.min(feetY + 2 + bob, view - 1 - n - 1 - 5);
  return { up: true, labelY: arrowY + n + 1, arrowY, top: arrowY };
}
