// Loads the baked player sheet (scripts/bake-sprites.ts) and palette-swaps frames per character.
import sheetUrl from './assets/players.png';
import meta from './assets/players.json';
import type { Pal, HeadStyle } from './characters';

export interface FrameInfo { x: number; y: number; bodyX: number; bodyY: number; hand: number; shoulder: number }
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

/** One frame recoloured with a character palette (cached). `mirror` flips it for left-handers. */
export function frameCanvas(facing: 'back' | 'front', style: HeadStyle, pose: string, pal: Pal, mirror = false) {
  const name = `${facing}/${style}/${pose}`;
  const key = `${name}|${pal.c}${pal.w}${pal.h}${pal.s}${pal.p}${pal.e}|${mirror}`;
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
        const col = letter ? pal[letter] : hex(pixels.data[i], pixels.data[i + 1], pixels.data[i + 2]);
        const n = parseInt(col.slice(1), 16);
        const o = (y * w + (mirror ? w - 1 - x : x)) * 4;
        out.data[o] = n >> 16; out.data[o + 1] = (n >> 8) & 255; out.data[o + 2] = n & 255; out.data[o + 3] = 255;
      }
    g.putImageData(out, 0, 0);
  }
  cache.set(key, cv);
  return cv;
}
