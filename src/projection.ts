import { L } from './config';

// Simple GBC-style pseudo perspective: the court narrows toward the top,
// depth maps linearly to rows, height lifts things up the screen.
export const TOP_Y = 36; // world-image row of the far baseline
export const BOT_Y = 164; // world-image row of the near baseline
export const CX = 80;
export const PXM = 11.6; // px per meter across, at the near baseline
export const FAR_S = 0.64; // width scale at the far baseline
export const ZPX = 7.5; // px per meter of height, at the near baseline
export const PYM = (BOT_Y - TOP_Y) / L;

export const sAt = (y: number) => FAR_S + (1 - FAR_S) * (y / L);
export const px = (x: number, y: number) => CX + x * PXM * sAt(y);
export const py = (y: number, z = 0) => TOP_Y + y * PYM - z * ZPX * sAt(y);
export const rowToY = (r: number) => (r - TOP_Y) / PYM;
export const yToRow = (y: number) => TOP_Y + y * PYM;
