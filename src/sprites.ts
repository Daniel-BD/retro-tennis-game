// Original characters drawn as palette-indexed pixel strings.
// k outline, c cap, h hair, s skin, w shirt, d shirt stripe, p shorts, e shoes, l legs.
export type Pal = Record<string, string>;

export const PALS: [Pal, Pal] = [
  // FAR: rally partner
  { k: '#181820', c: '#8848c8', h: '#f8d048', s: '#f8c090', w: '#68d070', d: '#2c8c44', p: '#f8f8f8', e: '#583088', l: '#f8c090' },
  // NEAR: you
  { k: '#181820', c: '#f88830', h: '#603018', s: '#f8c090', w: '#f8f8f8', d: '#f88830', p: '#2840a0', e: '#c83030', l: '#f8c090' },
];

/** Seen from behind (near player). Hand row = 9. */
export const BACK = [
  '....kkkk....',
  '...kcccck...',
  '..kcccccck..',
  '.kcccccccck.',
  '..khhhhhhk..',
  '..khhhhhhk..',
  '...kssssk...',
  '..kwwwwwwk..',
  '.kwwwwwwwwk.',
  'kswwwwwwwwsk',
  'kswwddddwwsk',
  '.kwwwwwwwwk.',
  '..kppppppk..',
  '..kppkkppk..',
];

/** Facing the camera (far player). Hand row = 10. */
export const FRONT = [
  '....kkkk....',
  '...kcccck...',
  '..kcccccck..',
  '.kkkkkkkkkk.',
  '..kssssssk..',
  '..kskssksk..',
  '..kssssssk..',
  '...kssssk...',
  '..kwwwwwwk..',
  '.kwwwwwwwwk.',
  'kswwwwwwwwsk',
  'kswwddddwwsk',
  '.kwwwwwwwwk.',
  '..kppppppk..',
  '..kppkkppk..',
];

const cache = new Map<string, HTMLCanvasElement>();

export function spriteCanvas(rows: string[], pal: Pal): HTMLCanvasElement {
  const key = rows[3] + JSON.stringify(pal);
  let c = cache.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = rows[0].length;
  c.height = rows.length;
  const g = c.getContext('2d')!;
  rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (ch === '.') return;
      g.fillStyle = pal[ch];
      g.fillRect(x, y, 1, 1);
    }),
  );
  cache.set(key, c);
  return c;
}
