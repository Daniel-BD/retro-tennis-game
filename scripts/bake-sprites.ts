// Bakes the player sprite sheet: src/assets/players.png + players.json.
// The PNG uses fixed "key colours" that the game palette-swaps per character at load time,
// so the sheet can be edited directly in Aseprite / any pixel editor from now on.
// Run: node scripts/bake-sprites.ts
import { deflateSync, crc32 } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';

const KEYS: Record<string, [number, number, number]> = {
  k: [16, 16, 16], c: [255, 0, 0], h: [0, 255, 0], s: [255, 204, 153], w: [255, 255, 255],
  d: [0, 0, 255], p: [255, 0, 255], e: [255, 255, 0], l: [204, 153, 102],
  // Shade tones: the game derives each one by darkening the matching lower-case palette colour.
  C: [128, 0, 0], H: [0, 128, 0], S: [153, 102, 51], W: [128, 128, 128], P: [128, 0, 128], E: [128, 128, 0],
};

// Heads and torsos on a 14-wide grid (light from the upper left, shade tones on the right).
// Arms, legs and shoes are drawn by code (they move with the pose) and get their outline added automatically.
const GW = 14;
const HEADS_BACK: Record<string, string[]> = {
  cap: [
    '....kkkkkk....', '..kkcccccCkk..', '.kccccccccCCk.', 'kccccccccccCCk', 'kCCCCkhhkCCCCk', 'khhhhhhhhhhhHk',
    'khhhhhhhhhhHHk', 'khhhhhhhhhhHHk', '.khhhhhhhhHHk.', '..khhhhhHHHk..', '...kkHHHHkk...',
  ],
  spiky: [
    '..k..k..k..k..', '.khkkhkkhkkhk.', 'khhhhhhhhhhhHk', 'khhhhhhhhhhHHk', 'khhhhhhhhhhHHk', 'khhhhhhhhhhHHk',
    'khhhhhhhhhhHHk', 'khhhhhhhhhHHHk', '.khhhhhhhhHHk.', '..khhhhhHHHk..', '...kkHHHHkk...',
  ],
  bun: [
    '.....kkkk.....', '....khhhHk....', '..kkkhhHHkkk..', '.khhhhhhhhHHk.', 'khhhhhhhhhhHHk', 'khhhhhhhhhhHHk',
    'khhhhhhhhhhHHk', 'khhhhhhhhhhHHk', '.khhhhhhhhHHk.', '..khhhhhHHHk..', '...kkHHHHkk...',
  ],
  band: [
    '....kkkkkk....', '..kkhhhhhHkk..', '.khhhhhhhhHHk.', 'khhhhhhhhhhHHk', 'kccccccccccCCk', 'khhhhhhcCkhHHk',
    'khhhhhhkcCkHHk', 'khhhhhhhkkhHHk', '.khhhhhhhhHHk.', '..khhhhhHHHk..', '...kkHHHHkk...',
  ],
};
const FACE = ['khssksssskssHk', 'kssskssssksssk', 'ksssssssssssSk', '.ksssssssssSk.', '..kksssssSkk..'];
const HEADS_FRONT: Record<string, string[]> = {
  cap: ['....kkkkkk....', '..kkcccccCkk..', '.kcccddcccCCk.', 'kccccccccccCCk', 'kCCCCCCCCCCCCk', 'khSSSSSSSSSSHk', ...FACE],
  spiky: ['..k..k..k..k..', '.khkkhkkhkkhk.', 'khhhhhhhhhhhHk', 'khhhhhhhhhhHHk', 'khhhhhhhhhhHHk', 'khshhshhshhsHk', ...FACE],
  bun: ['.....kkkk.....', '....khhhHk....', '..kkkhhHHkkk..', '.khhhhhhhhHHk.', 'khhhhhhhhhhHHk', 'khhsssssshhHHk', ...FACE],
  band: ['....kkkkkk....', '..kkhhhhhHkk..', '.khhhhhhhhHHk.', 'khhhhhhhhhhHHk', 'kccccccccccCCk', 'khssssssssshHk', ...FACE],
};
const BODY_BACK = ['..kkwwwwwwkk..', '..kwwwwwwwWk..', '..kwwddddwWk..', '..kwwwwwwWWk..', '..kpppppppPk..', '..kpppkkpPPk..'];
const BODY_FRONT = ['..kkwwsswwkk..', '..kwwwwwwwWk..', '..kwwddddwWk..', '..kwwwwwwWWk..', '..kpppppppPk..', '..kpppkkpPPk..'];
const HEAD_H = 11, BODY_H = BODY_BACK.length;
for (const t of [...Object.values(HEADS_BACK), ...Object.values(HEADS_FRONT), BODY_BACK, BODY_FRONT])
  for (const r of t) if (r.length !== GW) throw new Error(`template row "${r}" is not ${GW} wide`);
for (const h of [...Object.values(HEADS_BACK), ...Object.values(HEADS_FRONT)]) if (h.length !== HEAD_H) throw new Error('head height');

// Where the racket hand is, relative to the head's top-left corner (bodyX, bodyY).
const HAND_ROW = HEAD_H + 4, SHOULDER = HEAD_H + 1;
const ARM_L = 1, ARM_R = GW - 2; // the arm columns, outside the torso outline

interface Pose { legH: number; liftL: number; liftR: number; spread: number; up: number; arms?: boolean; slump?: boolean; startle?: boolean }
const POSES: Record<string, Pose> = {
  idle: { legH: 2, liftL: 0, liftR: 0, spread: 0, up: 0 },
  run0: { legH: 2, liftL: 0, liftR: 0, spread: 0, up: 0 },
  run1: { legH: 2, liftL: 1, liftR: 0, spread: 0, up: 1 },
  run2: { legH: 2, liftL: 0, liftR: 0, spread: 0, up: 0 },
  run3: { legH: 2, liftL: 0, liftR: 1, spread: 0, up: 1 },
  slide: { legH: 2, liftL: 0, liftR: 0, spread: 1, up: 0 },
  crouch: { legH: 1, liftL: 0, liftR: 0, spread: 1, up: 0 },
  lunge: { legH: 1, liftL: 0, liftR: 0, spread: 2, up: 0 },
  jump: { legH: 2, liftL: 1, liftR: 1, spread: 0, up: 3 },
  victory0: { legH: 2, liftL: 0, liftR: 0, spread: 0, up: 0, arms: true },
  victory1: { legH: 2, liftL: 1, liftR: 1, spread: 0, up: 3, arms: true },
  defeat: { legH: 2, liftL: 0, liftR: 0, spread: 0, up: 0, slump: true },
  getup: { legH: 0, liftL: 0, liftR: 1, spread: 2, up: 0 }, // kneeling on the way up after a dive (ticket 40)
  hit: { legH: 2, liftL: 0, liftR: 0, spread: 1, up: 1, startle: true }, // hit by the ball: jolted, arms flung out (ticket 41)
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
  dive: { frames: ['dive'], fps: 1 },
  down: { frames: ['down'], fps: 1 },
  getup: { frames: ['getup'], fps: 1 },
  hit: { frames: ['hit'], fps: 1 },
};

// Frame size and foot anchor (the row under the soles). Frames are wide enough for a body lying flat (ticket 40).
const FW = 32, FH = 32, AX = 16, AY = 31;

function buildFrame(head: string[], body: string[], pose: Pose) {
  const px: string[][] = Array.from({ length: FH }, () => Array(FW).fill('.'));
  const inside = (x: number, y: number) => x >= 0 && x < FW && y >= 0 && y < FH;
  const set = (x: number, y: number, ch: string) => { if (inside(x, y)) px[y][x] = ch; };
  const limbs: [number, number][] = []; // code-drawn pixels that get an automatic outline
  const limb = (x: number, y: number, ch: string) => { set(x, y, ch); limbs.push([x, y]); };

  // soles sit on row AY-1 (outline), shoes on the two rows above, then legs, torso and head
  const shoeTop = AY - 3;
  const top = shoeTop - pose.legH - BODY_H - HEAD_H - pose.up;
  const left = AX - GW / 2;
  const bodyTop = top + HEAD_H;
  const blit = (rows: string[], y0: number) => rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== '.') set(left + x, y0 + y, ch); }));
  blit(body, bodyTop);
  blit(pose.slump ? head.slice(0, -1) : head, top + (pose.slump ? 1 : 0)); // a slumped head hangs one pixel lower

  // arms: down at the sides with the hands by the hips, or raised beside the head
  for (const sideX of [ARM_L, ARM_R]) {
    const out = sideX === ARM_L ? -1 : 1; // outward direction
    const ax = left + sideX;
    if (pose.startle) {
      // stiff arms flung out and up from the shoulders, fingers spread
      limb(ax, bodyTop + 1, 'w');
      limb(ax + out, bodyTop, 's');
      limb(ax + 2 * out, bodyTop - 1, 's');
      limb(ax + 3 * out, bodyTop - 2, 's');
      limb(ax + 2 * out, bodyTop - 2, 's');
    } else if (pose.arms) {
      limb(ax, bodyTop + 1, 'w');
      limb(ax + out, bodyTop, 's');
      limb(ax + out, bodyTop - 1, 's');
      for (let y = bodyTop - 2; y >= bodyTop - 6; y--) limb(ax + 2 * out, y, 's');
    } else {
      limb(ax, bodyTop + 1, 'w');
      for (let y = bodyTop + 2; y <= bodyTop + 4; y++) limb(ax, y, 's');
    }
  }
  // legs + big shoes (two rows, toes pointing outward)
  const legTop = bodyTop + BODY_H;
  const leg = (x: number, lift: number, out: number) => {
    const st = shoeTop - lift - pose.up;
    for (let y = legTop; y < st; y++) { limb(x, y, 'l'); limb(x + 1, y, 'l'); }
    const sx = out < 0 ? x - 2 : x;
    for (let i = 0; i < 4; i++) {
      limb(sx + i, st, out < 0 ? (i === 3 ? 'E' : 'e') : i === 3 ? 'E' : 'e');
      limb(sx + i, st + 1, 'E');
    }
  };
  leg(left + 4 - pose.spread, pose.liftL, -1);
  leg(left + 8 + pose.spread, pose.liftR, 1);
  // outline every empty pixel next to an arm, leg or shoe
  for (const [x, y] of limbs)
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inside(x + dx, y + dy) && px[y + dy][x + dx] === '.') px[y + dy][x + dx] = 'k';
  return { px, bodyX: left, bodyY: top + (pose.slump ? 1 : 0) };
}

/**
 * A body stretched out flat, head first, diving toward +x (ticket 40); the game mirrors it for a dive to the
 * left. The head stays upright, as on every other frame. Behind it the torso lies on its side (the torso
 * template turned a quarter, shoulders by the head), the legs trail with the shoes at the back, and the racket
 * arm reaches forward under the chin. `dive` is airborne, legs kicked up a little; `down` lies on the court.
 */
const FLAT_TOP = 18; // head top row: the head sits a little above the torso so the arm fits under the chin
const FLAT_HEAD_X = 16, FLAT_HAND = { x: 30, y: 29 };
function buildFlat(head: string[], body: string[], kind: 'dive' | 'down') {
  const px: string[][] = Array.from({ length: FH }, () => Array(FW).fill('.'));
  const inside = (x: number, y: number) => x >= 0 && x < FW && y >= 0 && y < FH;
  const set = (x: number, y: number, ch: string) => { if (inside(x, y)) px[y][x] = ch; };
  const limbs: [number, number][] = [];
  const limb = (x: number, y: number, ch: string) => { set(x, y, ch); limbs.push([x, y]); };
  const torsoX = FLAT_HEAD_X - BODY_H, torsoY = FLAT_TOP + 2;
  // torso: template row r (0 = shoulders) goes to column torsoX + BODY_H-1-r, template column c to row c-2
  body.forEach((r, ry) => [...r].forEach((ch, cx) => { if (ch !== '.') set(torsoX + BODY_H - 1 - ry, torsoY + cx - 2, ch); }));
  head.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== '.') set(FLAT_HEAD_X + x, FLAT_TOP + y, ch); }));
  // racket arm: sleeve at the shoulder, then skin out to the hand
  limb(FLAT_HEAD_X, FLAT_HAND.y, 'w');
  for (let x = FLAT_HEAD_X + 1; x <= FLAT_HAND.x; x++) limb(x, FLAT_HAND.y, 's');
  // legs trail behind the hips, shoes at the back with the soles facing away
  const kick = kind === 'dive' ? 1 : 0;
  for (const [i, ly] of [[0, torsoY + 2], [1, torsoY + 6]] as const) {
    const y = ly - (i === 0 ? kick : 0);
    for (let x = torsoX - 4; x < torsoX; x++) { limb(x, y, 'l'); limb(x, y + 1, 'l'); }
    for (let dy = -1; dy <= 2; dy++) { limb(torsoX - 6, y + dy, 'E'); limb(torsoX - 5, y + dy, dy === 2 ? 'E' : 'e'); }
  }
  for (const [x, y] of limbs)
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inside(x + dx, y + dy) && px[y + dy][x + dx] === '.') px[y + dy][x + dx] = 'k';
  return { px, bodyX: FLAT_HEAD_X, bodyY: FLAT_TOP };
}
const FLAT_POSES = ['dive', 'down'] as const;

// Lay out: one row per facing × head style, one column per pose.
const poseNames = [...Object.keys(POSES), ...FLAT_POSES];
const styles = Object.keys(HEADS_BACK);
// fhX / bhX: forehand / backhand hand columns; handUp: the forehand hand when the arms are raised.
// Seen from behind (back) the right hand is on the right of the image; facing us (front) it is on the left.
const facings = [
  { name: 'back', heads: HEADS_BACK, body: BODY_BACK, fhX: ARM_R, bhX: ARM_L, upX: ARM_R + 2 },
  { name: 'front', heads: HEADS_FRONT, body: BODY_FRONT, fhX: ARM_L, bhX: ARM_R, upX: ARM_L - 2 },
];
const W = FW * poseNames.length, H = FH * facings.length * styles.length;
const rgba = Buffer.alloc(W * H * 4);
const frames: Record<string, object> = {};
let row = 0;
for (const f of facings) {
  for (const st of styles) {
    poseNames.forEach((pn, col) => {
      const flat = (FLAT_POSES as readonly string[]).includes(pn);
      const { px, bodyX, bodyY } = flat ? buildFlat(f.heads[st], f.body, pn as 'dive' | 'down') : buildFrame(f.heads[st], f.body, POSES[pn]);
      const ox = col * FW, oy = row * FH;
      px.forEach((r, y) => r.forEach((ch, x) => {
        if (ch === '.') return;
        const i = ((oy + y) * W + ox + x) * 4;
        const [R, G, B] = KEYS[ch];
        rgba[i] = R; rgba[i + 1] = G; rgba[i + 2] = B; rgba[i + 3] = 255;
      }));
      if (flat) {
        // One hand, out in front: the racket hand for every stroke. `flat` tells the game not to mirror it
        // around the head like an upright frame.
        const h = { x: FLAT_HAND.x - bodyX, y: FLAT_HAND.y - bodyY };
        frames[`${f.name}/${st}/${pn}`] = {
          x: ox, y: oy, bodyX, bodyY, bodyW: GW, hand: h.y, shoulder: h.y, fhX: h.x, bhX: h.x, handUp: h, flat: true,
        };
        return;
      }
      const slump = POSES[pn].slump ? -1 : 0; // keep the hands where the body is, not where the head is
      frames[`${f.name}/${st}/${pn}`] = {
        x: ox, y: oy, bodyX, bodyY, bodyW: GW, hand: HAND_ROW + slump, shoulder: SHOULDER + slump,
        fhX: f.fhX, bhX: f.bhX,
        // A startled frame's raised hand is the end of the flung-out arm.
        handUp: POSES[pn].startle ? { x: f.upX + Math.sign(f.upX) * 1, y: HEAD_H - 2 } : { x: f.upX, y: HEAD_H - 6 + slump },
      };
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
