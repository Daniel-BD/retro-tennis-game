// 3x5 pixel font. Each row is 3 bits, MSB = left column.
const F: Record<string, number[]> = {
  '0': [7, 5, 5, 5, 7], '1': [2, 6, 2, 2, 7], '2': [7, 1, 7, 4, 7], '3': [7, 1, 3, 1, 7],
  '4': [5, 5, 7, 1, 1], '5': [7, 4, 7, 1, 7], '6': [7, 4, 7, 5, 7], '7': [7, 1, 2, 2, 2],
  '8': [7, 5, 7, 5, 7], '9': [7, 5, 7, 1, 7],
  A: [2, 5, 7, 5, 5], B: [6, 5, 6, 5, 6], C: [3, 4, 4, 4, 3], D: [6, 5, 5, 5, 6],
  E: [7, 4, 6, 4, 7], F: [7, 4, 6, 4, 4], G: [3, 4, 5, 5, 3], H: [5, 5, 7, 5, 5],
  I: [7, 2, 2, 2, 7], J: [1, 1, 1, 5, 2], K: [5, 5, 6, 5, 5], L: [4, 4, 4, 4, 7],
  M: [5, 7, 7, 5, 5], N: [6, 5, 5, 5, 5], O: [2, 5, 5, 5, 2], P: [6, 5, 6, 4, 4],
  Q: [2, 5, 5, 6, 3], R: [6, 5, 6, 5, 5], S: [3, 4, 2, 1, 6], T: [7, 2, 2, 2, 2],
  U: [5, 5, 5, 5, 7], V: [5, 5, 5, 5, 2], W: [5, 5, 7, 7, 5], X: [5, 5, 2, 5, 5],
  Y: [5, 5, 2, 2, 2], Z: [7, 1, 2, 4, 7],
  '-': [0, 0, 7, 0, 0], '!': [2, 2, 2, 0, 2], '.': [0, 0, 0, 0, 2], ':': [0, 2, 0, 2, 0],
  '/': [1, 1, 2, 4, 4], '+': [0, 2, 7, 2, 0], ' ': [0, 0, 0, 0, 0],
  '>': [4, 2, 1, 2, 4], '<': [1, 2, 4, 2, 1], ',': [0, 0, 0, 2, 4], '?': [7, 1, 3, 0, 2], "'": [2, 2, 0, 0, 0],
  '(': [1, 2, 2, 2, 1], ')': [4, 2, 2, 2, 4], '%': [5, 1, 2, 4, 5], '*': [0, 5, 2, 5, 0], '#': [5, 7, 5, 7, 5],
  '=': [0, 7, 0, 7, 0], '_': [0, 0, 0, 0, 7], '|': [2, 2, 2, 2, 2],
};

export const textWidth = (s: string, scale = 1) => Math.max(0, s.length * 4 * scale - scale);

export function drawText(g: CanvasRenderingContext2D, s: string, x: number, y: number, col: string, scale = 1) {
  // Snap to whole pixels: a fractional origin (e.g. centring an odd-width string) antialiases every glyph into a smear.
  x = Math.round(x);
  y = Math.round(y);
  g.fillStyle = col;
  for (const ch of s.toUpperCase()) {
    const rows = F[ch] ?? F[' '];
    for (let r = 0; r < 5; r++)
      for (let c = 0; c < 3; c++) if ((rows[r] >> (2 - c)) & 1) g.fillRect(x + c * scale, y + r * scale, scale, scale);
    x += 4 * scale;
  }
}

export function drawTextOutlined(g: CanvasRenderingContext2D, s: string, x: number, y: number, col: string, outline: string, scale = 1) {
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1]]) drawText(g, s, x + dx, y + dy, outline, scale);
  drawText(g, s, x, y, col, scale);
}
