// Controller state for one simulation step. DOM-free so the game runs headless (tests, AI).
export interface Ctrl {
  mx: number;
  my: number;
  aPressed: boolean; // A = topspin
  bPressed: boolean; // B = slice
  aDown: boolean;
  bDown: boolean;
  cancel: boolean; // Select: drop a readied/charging shot
}

export const emptyCtrl = (): Ctrl => ({ mx: 0, my: 0, aPressed: false, bPressed: false, aDown: false, bDown: false, cancel: false });
