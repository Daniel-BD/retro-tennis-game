// Loads the baked player sheet (scripts/bake-sprites.ts) and palette-swaps frames per character.
import sheetUrl from './assets/players.png';
import meta from './assets/players.json';
import type { Pal, HeadStyle } from './characters';

export interface Pt { x: number; y: number }
/**
 * One frame on the sheet. bodyX is the left of the body grid (bodyW wide, centred in the frame), bodyY the top
 * of the head. Hand positions are relative to (bodyX, bodyY), where the pose draws them: `fh` the racket hand,
 * `bh` the other hand (a two-handed backhand holds the racket there), `up` the racket hand raised beside the
 * head, `shoulder` the shoulder row.
 */
export interface FrameInfo {
  x: number; y: number; bodyX: number; bodyY: number; bodyW: number;
  shoulder: number; fh: Pt; bh: Pt; up: Pt;
  /** A body lying flat (dive, down), drawn diving toward +x: one hand, out in front (ticket 40). */
  flat?: boolean;
  /** The racket angle this frame shows (degrees, 0 = up, clockwise), where it bakes one (ticket 45). */
  ra?: number;
}
export const SHEET = meta as unknown as {
  frameW: number; frameH: number; anchor: { x: number; y: number }; keys: Record<string, string>;
  anims: Record<string, { frames: string[]; fps: number }>; frames: Record<string, FrameInfo>;
};

let pixels: ImageData | null = null;
const cache = new Map<string, HTMLCanvasElement>();

export async function loadSprites() {
  const img = new Image();
  img.src = sheetUrl;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const g = c.getContext('2d')!;
  g.drawImage(img, 0, 0);
  pixels = g.getImageData(0, 0, c.width, c.height);
}

const hex = (r: number, g: number, b: number) => `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
const keyToLetter = Object.fromEntries(Object.entries(SHEET.keys).map(([k, v]) => [v, k]));

/**
 * Shade tones (upper-case keys) are not in the roster palettes: they are the matching base colour, darkened,
 * and a touch bluer so white shirts shade to a cool grey.
 */
export function shadeOf(col: string) {
  const n = parseInt(col.slice(1), 16);
  const r = Math.round((n >> 16) * 0.62), g = Math.round(((n >> 8) & 255) * 0.62), b = Math.round((n & 255) * 0.72);
  return hex(r, g, b);
}

/** How far the charge flash pushes each colour toward white (the outline stays dark). */
const FLASH_MIX = 0.75;

/**
 * One frame recoloured with a character palette (cached). `mirror` flips it for left-handers.
 * `flash` gives the washed-out, near-white version used for the charge blink.
 */
export function frameCanvas(facing: 'back' | 'front' | 'side' | 'back3' | 'front3', style: HeadStyle, pose: string, pal: Pal, mirror = false, flash = false) {
  const name = `${facing}/${style}/${pose}`;
  const key = `${name}|${pal.c}${pal.w}${pal.h}${pal.s}${pal.p}${pal.e}|${mirror}|${flash}`;
  let cv = cache.get(key);
  if (cv) return cv;
  const f = SHEET.frames[name];
  const { frameW: w, frameH: h } = SHEET;
  cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const g = cv.getContext('2d')!;
  if (pixels && f) {
    const out = g.createImageData(w, h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = ((f.y + y) * pixels.width + f.x + x) * 4;
        if (pixels.data[i + 3] < 128) continue;
        const letter = keyToLetter[hex(pixels.data[i], pixels.data[i + 1], pixels.data[i + 2])];
        const col = letter ? pal[letter] ?? shadeOf(pal[letter.toLowerCase()]) : hex(pixels.data[i], pixels.data[i + 1], pixels.data[i + 2]);
        const n = parseInt(col.slice(1), 16);
        let r = n >> 16, gr = (n >> 8) & 255, bl = n & 255;
        if (flash && letter !== 'k') {
          r += (255 - r) * FLASH_MIX; gr += (255 - gr) * FLASH_MIX; bl += (255 - bl) * FLASH_MIX;
        }
        const o = (y * w + (mirror ? w - 1 - x : x)) * 4;
        out.data[o] = r; out.data[o + 1] = gr; out.data[o + 2] = bl; out.data[o + 3] = 255;
      }
    g.putImageData(out, 0, 0);
  }
  cache.set(key, cv);
  return cv;
}
