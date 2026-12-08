import { L, WORLD_W } from './config';

// Handheld-style pseudo perspective: the court narrows toward the top, rows get a little closer together
// toward the far baseline, and height lifts things up the screen. Proportions follow the original measured
// on its native 160 px screen: about 154 / 143 / 130 px wide at the near baseline / net / far baseline,
// 124 px from baseline to baseline (59 px far half, 65 px near half) and an 11 px tall net.
// The world image is wider than the screen.
export const TOP_Y = 36; // world-image row of the far baseline
export const BOT_Y = 160; // world-image row of the near baseline
export const CX = WORLD_W / 2; // world-image column of the court's centre line
export const PXM = 14; // px per meter across, at the near baseline
export const FAR_S = 0.844; // width scale at the far baseline
export const ZPX = 12.5; // px per meter of height, at the near baseline

/** Size scale at depth y: FAR_S at the far baseline, 1 at the near baseline. */
export const sAt = (y: number) => FAR_S + (1 - FAR_S) * (y / L);

// Rows per meter of depth follow the same scale as widths, so row(y) is the integral of sAt.
const QA = (1 - FAR_S) / (2 * L);
const ROWK = (BOT_Y - TOP_Y) / (FAR_S * L + QA * L * L);
export const yToRow = (y: number) => TOP_Y + ROWK * (FAR_S * y + QA * y * y);
export const rowToY = (r: number) => {
  const c = (r - TOP_Y) / ROWK;
  return (-FAR_S + Math.sqrt(FAR_S * FAR_S + 4 * QA * c)) / (2 * QA);
};
export const px = (x: number, y: number) => CX + x * PXM * sAt(y);
export const py = (y: number, z = 0) => yToRow(y) - z * ZPX * sAt(y);
