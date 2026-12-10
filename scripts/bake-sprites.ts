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
  L: [102, 76, 51],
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
const FACE_ROW = HEAD_H - FACE.length; // first face row in a front head
for (const t of [...Object.values(HEADS_BACK), ...Object.values(HEADS_FRONT), BODY_BACK, BODY_FRONT])
  for (const r of t) if (r.length !== GW) throw new Error(`template row "${r}" is not ${GW} wide`);
for (const h of [...Object.values(HEADS_BACK), ...Object.values(HEADS_FRONT)]) if (h.length !== HEAD_H) throw new Error('head height');

/** Faces (front view only): open mouth for joy or pain, half-shut eyes when beaten. */
type Face = 'happy' | 'ouch' | 'sad';
function withFace(head: string[], face?: Face) {
  if (!face) return head;
  const rows = head.map((r) => [...r]);
  const put = (fr: number, x: number, ch: string) => { rows[FACE_ROW + fr][x] = ch; };
  if (face === 'happy') { put(3, 6, 'k'); put(3, 7, 'k'); }
  if (face === 'ouch') { put(2, 6, 'k'); put(2, 7, 'k'); put(3, 6, 'k'); put(3, 7, 'k'); }
  if (face === 'sad') { put(0, 4, 's'); put(0, 9, 's'); }
  return rows.map((r) => r.join(''));
}

// ───────────────────────────── poses ─────────────────────────────
// Upright poses are described for a right-hander, by the racket arm/leg (`rk`) and the other one (`off`).
// Seen from behind (back facing) the racket side is on the right of the image; facing us it is on the left.

/**
 * An arm: a polyline of [out, down] points from the shoulder (the sleeve pixel beside the top of the torso),
 * `out` pointing away from the body. The last point is the hand. `extra` pixels add spread fingers.
 */
interface Arm { pts: [number, number][]; extra?: [number, number][] }
/**
 * A leg: `lift` raises the foot, `out` spreads it sideways, `sole` shows the underside of a kicked-up shoe
 * (seen from behind), `point` narrows it to pointed toes for a foot in the air.
 */
interface Leg { lift?: number; out?: number; sole?: boolean; point?: boolean }
interface Pose {
  legH: number; // visible leg rows standing (2), knees bent (1), squatting or kneeling (0)
  up?: number; // the whole body lifted off the ground (baked in; jumps use a lift in the renderer instead)
  shift?: number; // torso and head moved toward the racket side (negative: toward the other side)
  lean?: number; // the head alone moved toward the racket side
  slump?: number; // the head sunk into the shoulders by this many rows
  rk: Arm; off: Arm;
  rkLeg?: Leg; offLeg?: Leg;
  face?: Face;
}

// Arm shapes. Hands by the hips, short (swung forward or bent), swung back, out for balance, raised, ...
const A = {
  down: { pts: [[0, 3]] },
  short: { pts: [[0, 2]] },
  back: { pts: [[0, 1], [1, 3]] },
  back2: { pts: [[1, 1], [2, 3]] },
  out: { pts: [[1, 1], [3, 2]] },
  outHigh: { pts: [[1, 0], [3, -1]] },
  forward: { pts: [[1, 1], [1, 2]] },
  raised: { pts: [[1, -1], [1, -2], [2, -3], [2, -7]] },
  raisedWide: { pts: [[1, -1], [2, -2], [3, -3], [3, -7]] },
  reach: { pts: [[1, -1], [1, -2], [2, -3], [2, -9]] }, // straight up, as high as the arm goes
  tossMid: { pts: [[1, 0], [2, -1], [2, -4]] },
  hold: { pts: [[1, 0], [1, -2]] }, // ball held up in front of the chest
  trophy: { pts: [[1, -1], [2, -2], [3, -3], [3, -5]] }, // racket arm cocked behind the head
  startle: { pts: [[1, -1], [2, -2], [3, -3]], extra: [[2, -3]] },
} satisfies Record<string, Arm>;

// Shared shapes for a few families.
const stand = (o: Partial<Pose> = {}): Pose => ({ legH: 2, rk: A.down, off: A.down, ...o });

const POSES: Record<string, Pose> = {
  // Standing ready, bouncing lightly on the toes.
  idle0: stand(),
  idle1: stand({ legH: 1, rkLeg: { out: 0 }, offLeg: { out: 0 } }),
  // Running: six steps, a kicked-up heel (sole showing from behind) and the arms swinging against the legs.
  run0: stand({ rk: A.back, off: A.short, rkLeg: { lift: 1 }, offLeg: { lift: 1, sole: true } }),
  run1: stand({ up: 1, rk: A.back2, off: A.short, offLeg: { lift: 3, sole: true } }),
  run2: stand({ rk: A.down, off: A.down, offLeg: { lift: 1 } }),
  run3: stand({ rk: A.short, off: A.back, offLeg: { lift: 1 }, rkLeg: { lift: 1, sole: true } }),
  run4: stand({ up: 1, rk: A.short, off: A.back2, rkLeg: { lift: 3, sole: true } }),
  run5: stand({ rk: A.down, off: A.down, rkLeg: { lift: 1 } }),
  // Braking hard: feet wide, knees bent, the free arm out for balance.
  slide: { legH: 1, shift: -1, rk: A.down, off: A.out, rkLeg: { out: 2 }, offLeg: { out: 1 } },
  // Coiled to hit (charging): knees bent, hands in front.
  crouch: { legH: 1, rk: A.forward, off: A.forward, rkLeg: { out: 1 }, offLeg: { out: 1 } },
  // A stretch for a wide ball: a long step out to the forehand or the backhand side.
  lungeF: { legH: 0, shift: 1, rk: A.outHigh, off: A.back2, rkLeg: { out: 3 }, offLeg: { out: 1, lift: 1, sole: true } },
  lungeB: { legH: 0, shift: -1, rk: A.back2, off: A.outHigh, offLeg: { out: 3 }, rkLeg: { out: 1, lift: 1, sole: true } },
  // Groundstrokes: contact with the weight going forward, then the follow-through with the body turned.
  fore0: { legH: 1, shift: 1, rk: A.out, off: A.forward, rkLeg: { out: 1 }, offLeg: { out: 1 } },
  fore1: { legH: 2, shift: -1, lean: -1, rk: A.short, off: A.out, offLeg: { out: 1 }, rkLeg: { lift: 1, sole: true } },
  back0: { legH: 1, shift: -1, rk: A.forward, off: A.out, rkLeg: { out: 1 }, offLeg: { out: 1 } },
  back1: { legH: 2, shift: 1, lean: 1, rk: A.out, off: A.short, rkLeg: { out: 1 }, offLeg: { lift: 1, sole: true } },
  // Smash: up with the racket arm high and the other arm pointing at the ball, knees tucked at the top,
  // legs reaching for the court on the way down, then a deep landing squat.
  jump0: { legH: 2, rk: A.reach, off: A.tossMid, rkLeg: { point: true }, offLeg: { point: true, lift: 1 } },
  jump1: { legH: 1, rk: A.raisedWide, off: A.out, rkLeg: { lift: 2, sole: true }, offLeg: { lift: 3, sole: true } },
  jump2: { legH: 2, rk: A.out, off: A.out, rkLeg: { point: true, lift: 1 }, offLeg: { point: true } },
  land: { legH: 0, rk: A.out, off: A.out, rkLeg: { out: 2 }, offLeg: { out: 2 } },
  // Serve: ball held up, the toss rising, the trophy pose with the racket cocked, knees bending under the
  // falling ball, then a hop up to full stretch to hit it.
  serve0: { legH: 2, rk: A.down, off: A.hold, offLeg: { lift: 1 }, rkLeg: { out: 1 } },
  toss0: { legH: 2, rk: A.back2, off: A.tossMid, offLeg: { lift: 1 }, rkLeg: { out: 1 } },
  toss1: { legH: 2, rk: A.trophy, off: A.reach, offLeg: { lift: 1 }, rkLeg: { out: 1 } },
  toss2: { legH: 1, rk: A.trophy, off: A.raised, offLeg: { lift: 1, out: 1 }, rkLeg: { out: 1 } },
  reach: { legH: 2, rk: A.reach, off: A.short, rkLeg: { point: true }, offLeg: { point: true, lift: 1 } },
  // Celebrating: hopping with both arms up.
  victory0: { legH: 1, rk: A.raised, off: A.raised, rkLeg: { out: 1 }, offLeg: { out: 1 }, face: 'happy' },
  victory1: { legH: 2, up: 2, rk: A.raised, off: A.raised, rkLeg: { point: true }, offLeg: { point: true }, face: 'happy' },
  victory2: { legH: 2, up: 4, rk: A.raisedWide, off: A.raisedWide, rkLeg: { lift: 1, sole: true }, offLeg: { lift: 1, sole: true }, face: 'happy' },
  // Beaten: head hanging, shoulders dropping with a sigh.
  defeat0: { legH: 2, slump: 1, rk: A.down, off: A.down, face: 'sad' },
  defeat1: { legH: 2, slump: 2, rk: A.down, off: A.down, face: 'sad' },
  // Back up after a dive (ticket 40): kneeling on one knee, then pushing up off the knees.
  getup0: { legH: 0, shift: 1, rk: A.forward, off: A.down, rkLeg: { out: 2 }, offLeg: { lift: 1, sole: true } },
  getup1: { legH: 1, rk: A.forward, off: A.forward, rkLeg: { out: 1 }, offLeg: { out: 1 } },
  // Hit by the ball (ticket 41): jolted off the ground, arms flung out, mouth open.
  hit: { legH: 2, up: 1, rk: A.startle, off: A.startle, rkLeg: { out: 1 }, offLeg: { out: 1, lift: 1 }, face: 'ouch' },
};

/** Named sequences, for reference and tools. The game picks frames itself (render.ts `animPose`). */
const ANIMS: Record<string, { frames: string[]; fps: number }> = {
  idle: { frames: ['idle0', 'idle1'], fps: 3 },
  run: { frames: ['run0', 'run1', 'run2', 'run3', 'run4', 'run5'], fps: 0 }, // advanced by distance, not time
  slide: { frames: ['slide'], fps: 1 },
  charge: { frames: ['crouch'], fps: 1 },
  lunge: { frames: ['lungeF', 'lungeB'], fps: 0 }, // by the side of the stroke
  fore: { frames: ['fore0', 'fore1'], fps: 0 }, // by time into the swing
  back: { frames: ['back0', 'back1'], fps: 0 },
  smash: { frames: ['jump0', 'jump1', 'jump2', 'land'], fps: 0 }, // by time into the jump
  serve: { frames: ['serve0', 'toss0', 'toss1', 'toss2', 'reach', 'land'], fps: 0 },
  victory: { frames: ['victory0', 'victory1', 'victory2', 'victory1'], fps: 8 },
  defeat: { frames: ['defeat0', 'defeat1'], fps: 1.5 },
  dive: { frames: ['dive'], fps: 1 },
  down: { frames: ['down'], fps: 1 },
  getup: { frames: ['getup0', 'getup1'], fps: 0 },
  hit: { frames: ['hit'], fps: 1 },
};

// Frame size and foot anchor (the row under the soles). Frames are wide enough for a body lying flat (ticket 40).
const FW = 32, FH = 32, AX = 16, AY = 31;
const LEFT = AX - GW / 2; // grid column 0
const ARM_L = 1, ARM_R = GW - 2; // the shoulder columns, outside the torso outline

type Px = string[][];
function canvas() {
  const px: Px = Array.from({ length: FH }, () => Array(FW).fill('.'));
  const inside = (x: number, y: number) => x >= 0 && x < FW && y >= 0 && y < FH;
  const set = (x: number, y: number, ch: string) => { if (inside(x, y)) px[y][x] = ch; };
  const limbs: [number, number][] = []; // code-drawn pixels that get an automatic outline
  const limb = (x: number, y: number, ch: string) => { set(x, y, ch); limbs.push([x, y]); };
  const outline = () => {
    for (const [x, y] of limbs)
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inside(x + dx, y + dy) && px[y + dy][x + dx] === '.') px[y + dy][x + dx] = 'k';
  };
  return { px, set, limb, outline };
}

/** Pixels of a line, both ends included. */
function line(x0: number, y0: number, x1: number, y1: number) {
  const out: [number, number][] = [];
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    out.push([x0, y0]);
    if (x0 === x1 && y0 === y1) return out;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

function buildFrame(facing: 'back' | 'front', head: string[], body: string[], pose: Pose) {
  const { px, set, limb, outline } = canvas();
  const rkDir = facing === 'back' ? 1 : -1; // image direction of the racket side
  const up = pose.up ?? 0, slump = pose.slump ?? 0;
  // soles sit on row AY-1 (outline), shoes on the two rows above, then legs, torso and head
  const shoeTop = AY - 3;
  const top = shoeTop - pose.legH - BODY_H - HEAD_H - up;
  const bodyTop = top + HEAD_H;
  const bx = LEFT + (pose.shift ?? 0) * rkDir; // torso, arms and head
  const hx = bx + (pose.lean ?? 0) * rkDir;
  const blit = (rows: string[], x0: number, y0: number) =>
    rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== '.') set(x0 + x, y0 + y, ch); }));
  blit(body, bx, bodyTop);
  const face = facing === 'front' ? withFace(head, pose.face) : head;
  blit(slump ? face.slice(0, HEAD_H - slump) : face, hx, top + slump); // a slumped head sinks into the shoulders

  // legs + big shoes (two rows, toes pointing outward), hips fixed under the shorts
  const legTop = bodyTop + BODY_H;
  const leg = (side: number, l: Leg = {}) => {
    const x = (side < 0 ? LEFT + 4 : LEFT + 8) + side * (l.out ?? 0) + Math.round((pose.shift ?? 0) * rkDir / 2);
    const st = shoeTop - (l.lift ?? 0) - up;
    for (let y = legTop; y < st; y++) { limb(x, y, 'l'); limb(x + 1, y, 'L'); }
    if (l.sole && facing === 'back') {
      // kicked up behind: we see the sole, a short dark block
      for (let i = 0; i < 3; i++) { limb(x - (side < 0 ? 1 : 0) + i, st, 'E'); limb(x - (side < 0 ? 1 : 0) + i, st + 1, 'E'); }
      return;
    }
    const w = l.point ? 3 : 4;
    const sx = side < 0 ? x + 2 - w : x;
    for (let i = 0; i < w; i++) {
      limb(sx + i, st, i === w - 1 ? 'E' : 'e');
      limb(sx + i, st + 1, 'E');
    }
  };
  const rkLeg = rkDir, offLeg = -rkDir;
  leg(rkLeg, pose.rkLeg);
  leg(offLeg, pose.offLeg);

  // arms, drawn over everything else
  const hands: Record<'rk' | 'off', { x: number; y: number }> = { rk: { x: 0, y: 0 }, off: { x: 0, y: 0 } };
  for (const which of ['rk', 'off'] as const) {
    const out = which === 'rk' ? rkDir : -rkDir;
    const sx = bx + (out > 0 ? ARM_R : ARM_L), sy = bodyTop + 1;
    const arm = pose[which];
    limb(sx, sy, 'w'); // sleeve
    let [cx, cy] = [0, 0];
    for (const [ox, oy] of arm.pts) {
      for (const [lx, ly] of line(cx, cy, ox, oy)) if (lx || ly) limb(sx + lx * out, sy + ly, 's');
      [cx, cy] = [ox, oy];
    }
    for (const [ox, oy] of arm.extra ?? []) limb(sx + ox * out, sy + oy, 's');
    hands[which] = { x: sx + cx * out, y: sy + cy };
  }
  outline();
  return { px, top: top + slump, bodyTop, hands, rkDir, bx };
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
  const { px, set, limb, outline } = canvas();
  const torsoX = FLAT_HEAD_X - BODY_H, torsoY = FLAT_TOP + 2;
  // torso: template row r (0 = shoulders) goes to column torsoX + BODY_H-1-r, template column c to row c-2
  body.forEach((r, ry) => [...r].forEach((ch, cx) => { if (ch !== '.') set(torsoX + BODY_H - 1 - ry, torsoY + cx - 2, ch); }));
  head.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== '.') set(FLAT_HEAD_X + x, FLAT_TOP + y, ch); }));
  // racket arm: sleeve at the shoulder, then skin out to the hand
  limb(FLAT_HEAD_X, FLAT_HAND.y, 'w');
  for (let x = FLAT_HEAD_X + 1; x <= FLAT_HAND.x; x++) limb(x, FLAT_HAND.y, 's');
  // legs trail behind the hips, shoes at the back with the soles facing away; in the air they kick up
  const kick = kind === 'dive' ? 2 : 0;
  for (const [i, ly] of [[0, torsoY + 2], [1, torsoY + 6]] as const) {
    const y = ly - (i === 0 ? kick : kick >> 1);
    for (let x = torsoX - 4; x < torsoX; x++) { limb(x, y, 'l'); limb(x, y + 1, 'L'); }
    for (let dy = -1; dy <= 2; dy++) { limb(torsoX - 6, y + dy, 'E'); limb(torsoX - 5, y + dy, dy === 2 ? 'E' : 'e'); }
  }
  outline();
  return px;
}
const FLAT_POSES = ['dive', 'down'] as const;

// Lay out: one row per facing × head style, one column per pose.
const poseNames = [...Object.keys(POSES), ...FLAT_POSES];
const styles = Object.keys(HEADS_BACK);
const facings = [
  { name: 'back' as const, heads: HEADS_BACK, body: BODY_BACK },
  { name: 'front' as const, heads: HEADS_FRONT, body: BODY_FRONT },
];
const W = FW * poseNames.length, H = FH * facings.length * styles.length;
const rgba = Buffer.alloc(W * H * 4);
const frames: Record<string, object> = {};
let row = 0;
for (const f of facings) {
  for (const st of styles) {
    poseNames.forEach((pn, col) => {
      const ox = col * FW, oy = row * FH;
      const put = (px: Px) => px.forEach((r, y) => r.forEach((ch, x) => {
        if (ch === '.') return;
        const i = ((oy + y) * W + ox + x) * 4;
        const [R, G, B] = KEYS[ch];
        rgba[i] = R; rgba[i + 1] = G; rgba[i + 2] = B; rgba[i + 3] = 255;
      }));
      if ((FLAT_POSES as readonly string[]).includes(pn)) {
        put(buildFlat(f.heads[st], f.body, pn as 'dive' | 'down'));
        // One hand, out in front: the racket hand for every stroke. `flat` tells the game not to mirror it
        // around the body like an upright frame.
        const h = { x: FLAT_HAND.x - FLAT_HEAD_X, y: FLAT_HAND.y - FLAT_TOP };
        frames[`${f.name}/${st}/${pn}`] = {
          x: ox, y: oy, bodyX: FLAT_HEAD_X, bodyY: FLAT_TOP, bodyW: GW, shoulder: h.y, fh: h, bh: h, up: h, flat: true,
        };
        return;
      }
      const pose = POSES[pn];
      const b = buildFrame(f.name, f.heads[st], f.body, pose);
      put(b.px);
      // Hand positions relative to (bodyX, bodyY): bodyX is the grid's left column (the frame mirrors around
      // its middle), bodyY the top of the head. `fh` is the racket hand, `bh` the other hand (where a
      // two-handed backhand holds the racket), `up` the racket hand raised beside the head: the drawn hand
      // when the pose raises it, otherwise where the game should hold an overhead.
      const rel = (p: { x: number; y: number }) => ({ x: p.x - LEFT, y: p.y - b.top });
      const fh = rel(b.hands.rk), bh = rel(b.hands.off);
      const raised = b.hands.rk.y < b.bodyTop;
      const upDefault = { x: (b.rkDir > 0 ? ARM_R + 2 : ARM_L - 2) + b.bx - LEFT, y: b.bodyTop - 6 - b.top };
      frames[`${f.name}/${st}/${pn}`] = {
        x: ox, y: oy, bodyX: LEFT, bodyY: b.top, bodyW: GW, shoulder: b.bodyTop + 1 - b.top, fh, bh, up: raised ? fh : upDefault,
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
