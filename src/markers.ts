// Hit and bounce markers (ticket 38): brief hollow diamonds where the ball was struck and where it landed.

/** Seconds a marker stays up. */
export const HIT_MARK_T = 0.2;
export const BOUNCE_MARK_T = 0.3;
/** Width in pixels (odd, so the diamond has a centre pixel). */
export const HIT_MARK_SIZE = 7;
export const BOUNCE_MARK_SIZE = 5;
/** In its last this-many seconds a marker blinks before it goes. */
export const MARK_BLINK_T = 0.07;

export const HIT_MARK_COLOR = '#f85830';
export const HIT_SPARK_COLOR = '#ffffff';
export const BOUNCE_MARK_COLOR = '#f8f8f8';

/** A marker at a world point (z = height, 0 for bounces), with `t` seconds left. */
export interface Mark { x: number; y: number; z: number; t: number }

/** Outline pixels of a hollow diamond `size` px across, as offsets from its centre. */
export function diamond(size: number) {
  const r = size >> 1;
  const px: { x: number; y: number }[] = [];
  for (let dy = -r; dy <= r; dy++) {
    const w = r - Math.abs(dy);
    px.push({ x: -w, y: dy });
    if (w > 0) px.push({ x: w, y: dy });
  }
  return px;
}

/** Whether to draw a marker this frame: solid, then blinking at 30 Hz once it is nearly gone. */
export function markVisible(m: Mark | null): m is Mark {
  if (!m || m.t <= 0) return false;
  return m.t > MARK_BLINK_T || Math.floor(m.t * 60) % 2 === 0;
}
