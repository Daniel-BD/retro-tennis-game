// Bakes the player sprite sheet: src/assets/players.png + players.json.
// The PNG uses fixed "key colours" that the game palette-swaps per character at load time,
// so the sheet can be edited directly in Aseprite / any pixel editor from now on.
// Run: node scripts/bake-sprites.ts
import { deflateSync, crc32 } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';

const KEYS: Record<string, [number, number, number]> = {
  k: [16, 16, 16], c: [255, 0, 0], h: [0, 255, 0], s: [255, 204, 153], w: [255, 255, 255],
  d: [0, 0, 255], p: [255, 0, 255], e: [255, 255, 0], l: [204, 153, 102],
};

const HEADS_BACK: Record<string, string[]> = {
  cap: ['....kkkk....', '...kcccck...', '..kcccccck..', '.kcccccccck.', '..khhhhhhk..', '..khhhhhhk..', '...kssssk...'],
  spiky: ['...k.kk.k...', '..khkhhkhk..', '..khhhhhhk..', '.khhhhhhhhk.', '..khhhhhhk..', '..khhhhhhk..', '...kssssk...'],
  bun: ['.....kk.....', '....khhk....', '...kkhhkk...', '..khhhhhhk..', '..khhhhhhk..', '..khhhhhhk..', '...kssssk...'],
  band: ['....kkkk....', '...khhhhk...', '..khhhhhhk..', '..kcccccck..', '..khhhhhhk..', '..khhhhhhk..', '...kssssk...'],
};
const HEADS_FRONT: Record<string, string[]> = {
  cap: ['....kkkk....', '...kcccck...', '..kcccccck..', '.kkkkkkkkkk.', '..kssssssk..', '..kskssksk..', '..kssssssk..', '...kssssk...'],
  spiky: ['...k.kk.k...', '..khkhhkhk..', '..khhhhhhk..', '..khhhhhhk..', '..khsssshk..', '..kskssksk..', '..kssssssk..', '...kssssk...'],
  bun: ['.....kk.....', '....khhk....', '...kkhhkk...', '..khhhhhhk..', '..khsssshk..', '..kskssksk..', '..kssssssk..', '...kssssk...'],
  band: ['....kkkk....', '...khhhhk...', '..khhhhhhk..', '..kcccccck..', '..khsssshk..', '..kskssksk..', '..kssssssk..', '...kssssk...'],
};
const BODY_BACK = ['..kwwwwwwk..', '.kwwwwwwwwk.', 'kswwwwwwwwsk', 'kswwddddwwsk', '.kwwwwwwwwk.', '..kppppppk..', '..kppkkppk..'];
const BODY_FRONT = ['..kwwwwwwk..', '.kwwwwwwwwk.', 'kswwwwwwwwsk', 'kswwddddwwsk', '.kwwwwwwwwk.', '..kppppppk..', '..kppkkppk..'];

interface Pose { legH: number; liftL: number; liftR: number; spread: number; up: number; arms?: boolean; slump?: boolean }
const POSES: Record<string, Pose> = {
  idle: { legH: 4, liftL: 0, liftR: 0, spread: 0, up: 0 },
  run0: { legH: 4, liftL: 0, liftR: 0, spread: 0, up: 0 },
  run1: { legH: 4, liftL: 1, liftR: 0, spread: 0, up: 1 },
  run2: { legH: 4, liftL: 0, liftR: 0, spread: 0, up: 0 },
  run3: { legH: 4, liftL: 0, liftR: 1, spread: 0, up: 1 },
  slide: { legH: 4, liftL: 0, liftR: 0, spread: 1, up: 0 },
  crouch: { legH: 3, liftL: 0, liftR: 0, spread: 1, up: 0 },
  lunge: { legH: 3, liftL: 0, liftR: 0, spread: 2, up: 0 },
  jump: { legH: 3, liftL: 1, liftR: 1, spread: 0, up: 3 },
  victory0: { legH: 4, liftL: 0, liftR: 0, spread: 0, up: 0, arms: true },
  victory1: { legH: 3, liftL: 1, liftR: 1, spread: 0, up: 3, arms: true },
  defeat: { legH: 4, liftL: 0, liftR: 0, spread: 0, up: 0, slump: true },
};
const ANIMS: Record<string, { frames: string[]; fps: number }> = {
  idle: { frames: ['idle'], fps: 1 },
  run: { frames: ['run0', 'run1', 'run2', 'run3'], fps: 0 }, // advanced by distance, not time
  slide: { frames: ['slide'], fps: 1 },
  charge: { frames: ['crouch'], fps: 1 },
  lunge: { frames: ['lunge'], fps: 1 },
  smash: { frames: ['jump'], fps: 1 },
  victory: { frames: ['victory0', 'victory1'], fps: 4 },
  defeat: { frames: ['defeat'], fps: 1 },
};

const FW = 16, FH = 24, AX = 8, AY = 23; // frame size and foot anchor

function buildFrame(head: string[], body: string[], handRow: number, pose: Pose) {
  const px: string[][] = Array.from({ length: FH }, () => Array(FW).fill('.'));
  const set = (x: number, y: number, ch: string) => { if (x >= 0 && x < FW && y >= 0 && y < FH) px[y][x] = ch; };
  let rows = [...head, ...body];
  if (pose.slump) rows = ['............', ...head.slice(0, -1), ...body]; // head hangs one pixel lower
  if (pose.arms) {
    // hands go up beside the head instead of at the hips
    rows = rows.map((r, i) => (i === handRow || i === handRow + 1 ? '.' + r.slice(1, 11) + '.' : r));
    rows = rows.map((r, i) => (i >= 1 && i <= handRow - 1 ? 's' + r.slice(1, 11) + 's' : r));
  }
  const top = AY - pose.legH - rows.length - pose.up;
  const left = AX - 6;
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== '.') set(left + x, top + y, ch); }));
  // legs + shoes
  const legTop = top + rows.length;
  const leg = (x: number, lift: number, outer: number) => {
    const shoeY = AY - 1 - lift - pose.up;
    for (let y = legTop; y < shoeY; y++) { set(x, y, 'l'); set(x + 1, y, 'l'); }
    const sx = outer < 0 ? x - 1 : x;
    set(sx, shoeY, 'k'); set(sx + 1, shoeY, 'k'); set(sx + 2, shoeY, 'k');
    const ex = outer < 0 ? x - 1 : x + 1;
    set(ex, shoeY, 'e'); set(ex + 1, shoeY, 'e');
  };
  leg(left + 3 - pose.spread, pose.liftL, -1);
  leg(left + 7 + pose.spread, pose.liftR, 1);
  return { px, bodyX: left, bodyY: top + (pose.slump ? 1 : 0) };
}

// Lay out: one row per facing × head style, one column per pose.
const poseNames = Object.keys(POSES);
const styles = Object.keys(HEADS_BACK);
const facings = [
  { name: 'back', heads: HEADS_BACK, body: BODY_BACK, handRow: 9, shoulder: 7 },
  { name: 'front', heads: HEADS_FRONT, body: BODY_FRONT, handRow: 10, shoulder: 8 },
];
const W = FW * poseNames.length, H = FH * facings.length * styles.length;
const rgba = Buffer.alloc(W * H * 4);
const frames: Record<string, { x: number; y: number; bodyX: number; bodyY: number; hand: number; shoulder: number }> = {};
let row = 0;
for (const f of facings) {
  for (const st of styles) {
    poseNames.forEach((pn, col) => {
      const { px, bodyX, bodyY } = buildFrame(f.heads[st], f.body, f.handRow, POSES[pn]);
      const ox = col * FW, oy = row * FH;
      px.forEach((r, y) => r.forEach((ch, x) => {
        if (ch === '.') return;
        const i = ((oy + y) * W + ox + x) * 4;
        const [R, G, B] = KEYS[ch];
        rgba[i] = R; rgba[i + 1] = G; rgba[i + 2] = B; rgba[i + 3] = 255;
      }));
      frames[`${f.name}/${st}/${pn}`] = { x: ox, y: oy, bodyX, bodyY, hand: f.handRow, shoulder: f.shoulder };
    });
    row++;
  }
}

function png(w: number, h: number, data: Buffer) {
  const chunk = (type: string, body: Buffer) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(body.length);
    const tb = Buffer.concat([Buffer.from(type, 'ascii'), body]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(tb) >>> 0);
    return Buffer.concat([len, tb, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) data.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync('src/assets', { recursive: true });
writeFileSync('src/assets/players.png', png(W, H, rgba));
const keys = Object.fromEntries(Object.entries(KEYS).map(([k, [r, g, b]]) => [k, `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`]));
writeFileSync('src/assets/players.json', JSON.stringify({ frameW: FW, frameH: FH, anchor: { x: AX, y: AY }, keys, anims: ANIMS, frames }, null, 1) + '\n');
console.log(`players.png ${W}x${H}, ${Object.keys(frames).length} frames`);
