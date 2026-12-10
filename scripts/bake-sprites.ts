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
interface Arm { pts: [number, number][]; extra?: [number, number][]; across?: boolean }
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
  // Groundstrokes (ticket 45), four steps each: the wind-up (shown while the shot is readied or charging), contact
  // with the weight going in, the follow-through sweeping the racket across, and the finish over the far
  // shoulder. Arms marked `across` reach over the front of the body, so from behind the torso hides them.
  foreW: { legH: 1, shift: 1, rk: { pts: [[1, 1], [2, 2], [4, 2]] }, off: { pts: [[-1, 1], [-3, 1]], across: true }, rkLeg: { out: 2 }, offLeg: { out: 0 } },
  fore0: { legH: 1, rk: { pts: [[1, 1], [3, 1], [5, 1]] }, off: { pts: [[1, 0], [2, 1]] }, rkLeg: { out: 1 }, offLeg: { out: 2 } },
  fore1: { legH: 2, shift: -1, lean: -1, rk: { pts: [[-1, 0], [-5, -1], [-9, -1], [-13, -2]], across: true }, off: { pts: [[0, 2]] }, offLeg: { out: 1 }, rkLeg: { lift: 1, sole: true } },
  fore2: { legH: 2, shift: -1, rk: { pts: [[-1, -1], [-6, -2], [-11, -3]], across: true }, off: A.down, offLeg: { out: 1 }, rkLeg: { lift: 1, sole: true } },
  backW: { legH: 1, shift: -1, lean: -1, rk: { pts: [[-1, 1], [-5, 2], [-9, 2], [-13, 2]], across: true }, off: { pts: [[1, 1], [2, 2]] }, offLeg: { out: 2 }, rkLeg: { out: 0 } },
  back0: { legH: 1, shift: -1, rk: { pts: [[-1, 1], [-6, 1], [-11, 1], [-14, 1]], across: true }, off: { pts: [[1, 0], [3, 1]] }, offLeg: { out: 2 }, rkLeg: { out: 1 } },
  back1: { legH: 2, shift: 1, lean: 1, rk: { pts: [[1, 0], [2, -1], [3, -3]] }, off: { pts: [[1, 1], [2, 3]] }, rkLeg: { out: 1 }, offLeg: { lift: 1, sole: true } },
  back2: { legH: 2, shift: 1, rk: { pts: [[1, -1], [1, -3]] }, off: A.down, rkLeg: { out: 1 }, offLeg: { lift: 1, sole: true } },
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
  fore: { frames: ['foreW', 'fore0', 'fore1', 'fore2'], fps: 0 }, // wind-up while readied, then by time into the swing
  back: { frames: ['backW', 'back0', 'back1', 'back2'], fps: 0 },
  smash: { frames: ['jump0', 'jump1', 'jump2', 'land'], fps: 0 }, // by time into the jump
  serve: { frames: ['serve0', 'toss0', 'toss1', 'toss2', 'reach', 'land'], fps: 0 },
  victory: { frames: ['victory0', 'victory1', 'victory2', 'victory1'], fps: 8 },
  defeat: { frames: ['defeat0', 'defeat1'], fps: 1.5 },
  dive: { frames: ['side/diveA', 'side/diveB'], fps: 0 }, // by time in the air
  down: { frames: ['side/belly', 'side/kneel', 'side/rise'], fps: 0 }, // glide, lie, then up
  run8: { frames: ['side/run0..5', 'back3/run0..5', 'front3/run0..5'], fps: 0 }, // running in 8 directions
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

/**
 * An upright frame seen from behind or from the front. `turn` (±1) turns it three-quarters toward that image
 * side (ticket 45): the head (already a three-quarter head) leans that way and both shoes point that way.
 */
function buildFrame(facing: 'back' | 'front', head: string[], body: string[], pose: Pose, turn = 0) {
  const { px, set, limb, outline } = canvas();
  const rkDir = facing === 'back' ? 1 : -1; // image direction of the racket side
  const up = pose.up ?? 0, slump = pose.slump ?? 0;
  // soles sit on row AY-1 (outline), shoes on the two rows above, then legs, torso and head
  const shoeTop = AY - 3;
  const top = shoeTop - pose.legH - BODY_H - HEAD_H - up;
  const bodyTop = top + HEAD_H;
  const bx = LEFT + (pose.shift ?? 0) * rkDir; // torso, arms and head
  const hx = bx + (pose.lean ?? 0) * rkDir + turn;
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
    const sx = turn > 0 ? x - 1 : turn < 0 ? x + 3 - w : side < 0 ? x + 2 - w : x;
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
      for (const [lx, ly] of line(cx, cy, ox, oy)) {
      if (!lx && !ly) continue;
      const X = sx + lx * out, Y = sy + ly;
      // An arm reaching across the front of the body is hidden by the torso when we see the back.
      if (arm.across && facing === 'back' && X > bx + 1 && X < bx + GW - 2 && Y >= bodyTop && Y < bodyTop + BODY_H) continue;
      limb(X, Y, 's');
    }
      [cx, cy] = [ox, oy];
    }
    for (const [ox, oy] of arm.extra ?? []) limb(sx + ox * out, sy + oy, 's');
    hands[which] = { x: sx + cx * out, y: sy + cy };
  }
  outline();
  return { px, top: top + slump, bodyTop, hands, rkDir, bx };
}



// ───────────────────────────── turned views (ticket 45) ─────────────────────────────
// Five drawn views give eight directions: back (away from us), front (toward us), side (profile, facing +x),
// back3 and front3 (three-quarter, turned toward +x). The game mirrors side, back3 and front3 for the other
// half of the compass.

/** Profile heads facing +x: hair behind, one eye, a nose. Same 14 × 11 grid as the others. */
const HEADS_SIDE: Record<string, string[]> = {
  cap: [
    '...kkkkkk.....', '..kcccccCkk...', '.kccccccccCk..', 'kcccccccccccCk', 'kCCCCCCCCCCCCk', 'khhhhhSSSSSSk.',
    'khhhhSssskssk.', 'khhhhSsssksssk', 'khhhhhsssssSk.', '.khhhhssssSk..', '..kkkHHkkkk...',
  ],
  spiky: [
    '..k..k..k.....', '.khkkhkkhkk...', 'khhhhhhhhhhk..', 'khhhhhhhhhhhk.', 'khhhhhhhhhhhk.', 'khhhhhhshhshk.',
    'khhhhSssskssk.', 'khhhhSsssksssk', 'khhhhhsssssSk.', '.khhhhssssSk..', '..kkkHHkkkk...',
  ],
  bun: [
    '.kkkk.........', 'khhhHkkkkk....', 'khhHkhhhhhkk..', '.khhhhhhhhhhk.', 'khhhhhhhhhhhk.', 'khhhhhhsssssk.',
    'khhhhSssskssk.', 'khhhhSsssksssk', 'khhhhhsssssSk.', '.khhhhssssSk..', '..kkkHHkkkk...',
  ],
  band: [
    '...kkkkkk.....', '..khhhhhHkk...', '.khhhhhhhhHk..', 'khhhhhhhhhhhk.', 'kccccccccccck.', 'kcChhhSsssssk.',
    'kcChhSssskssk.', 'khhhhSsssksssk', 'khhhhhsssssSk.', '.khhhhssssSk..', '..kkkHHkkkk...',
  ],
};
const SIDE_FACE = { eye: [9, 6], mouth: [10, 9] }; // [column, row]
for (const h of Object.values(HEADS_SIDE)) if (h.length !== HEAD_H || h.some((r) => r.length !== GW)) throw new Error('side head size');
function withSideFace(head: string[], face?: Face) {
  if (!face) return head;
  const rows = head.map((r) => [...r]);
  const [ex, ey] = SIDE_FACE.eye, [mx, my] = SIDE_FACE.mouth;
  if (face === 'happy' || face === 'ouch') rows[my][mx] = 'k';
  if (face === 'ouch') rows[my - 1][mx] = 'k';
  if (face === 'sad') rows[ey][ex] = 's';
  return rows.map((r) => r.join(''));
}

/** Seen from behind, turned toward +x: the cheek and ear show past the hair on that side. */
function back3Head(head: string[]) {
  return head.map((r, y) => {
    if (y < FACE_ROW || y > HEAD_H - 2) return r;
    const c = [...r];
    const last = c.lastIndexOf('k'); // the outline on the turned side
    c[last - 1] = 'S';
    if (y > FACE_ROW && y < HEAD_H - 2) c[last - 2] = 's';
    return c.join('');
  });
}
/** Facing us, turned toward +x: the face slides that way and the far side of the head shows hair. */
function front3Head(head: string[]) {
  return head.map((r, y) => {
    if (y < FACE_ROW) return r;
    const c = [...r];
    const first = c.indexOf('k');
    const inner = c.slice(first + 1, GW - 2); // drop the shade column next to the right edge
    return [...c.slice(0, first + 1), y < HEAD_H - 2 ? 'h' : inner[0], ...inner, ...c.slice(GW - 1)].join('');
  });
}

const BODY_SIDE = ['...kkwwwwk....', '...kwwwwwWk...', '...kwdddwWk...', '...kwwwwWWk...', '...kppppPPk...', '...kpppPPPk...'];
const SIDE_SHOULDER = 7, SIDE_HIP = 6; // grid columns: the shoulder pixel, the near leg's first column

/** A leg in profile: `dx` moves the foot forward (+) or back from under the hip, `kick` bends it up behind. */
interface SLeg { dx: number; lift?: number; kick?: boolean }
interface SidePose {
  legH: number; up?: number; lean?: number; slump?: number;
  near: Arm; far: Arm; // arm points: [forward, down] from the shoulder; the near arm holds the racket
  nl: SLeg; fl: SLeg; // near and far leg
  face?: Face;
  fold?: boolean; // kneeling: shins flat on the court behind the knees
}
const S = {
  hold: { pts: [[1, 1], [2, 2], [4, 2]] }, // racket out in front at the waist
  holdUp: { pts: [[1, 1], [3, 1], [4, 0]] },
  pumpF: { pts: [[1, 1], [2, 2]] },
  pumpB: { pts: [[-1, 1], [-2, 2]] },
  down: { pts: [[0, 3]] },
  push: { pts: [[1, 2], [2, 4]] }, // hand down on a knee
  back: { pts: [[-1, 1], [-3, 2], [-5, 1]] }, // racket taken back behind the hip
} satisfies Record<string, Arm>;
/** Step i of the six-step run in profile. */
function runSide(i: number): SidePose {
  return ([
    { legH: 2, near: S.hold, far: S.pumpB, nl: { dx: 3 }, fl: { dx: -3, lift: 1, kick: true } },
    { legH: 2, up: 1, near: S.hold, far: S.down, nl: { dx: 1 }, fl: { dx: -1, lift: 3, kick: true } },
    { legH: 2, up: 1, near: S.holdUp, far: S.pumpF, nl: { dx: -1 }, fl: { dx: 2, lift: 1 } },
    { legH: 2, near: S.hold, far: S.pumpF, nl: { dx: -3, lift: 1, kick: true }, fl: { dx: 3 } },
    { legH: 2, up: 1, near: S.hold, far: S.down, nl: { dx: -1, lift: 3, kick: true }, fl: { dx: 1 } },
    { legH: 2, up: 1, near: S.holdUp, far: S.pumpB, nl: { dx: 2, lift: 1 }, fl: { dx: -1 } },
  ] as SidePose[])[i];
}
const SIDE_POSES: Record<string, SidePose> = {
  idle0: { legH: 2, near: S.hold, far: S.pumpF, nl: { dx: 1 }, fl: { dx: -1 } },
  idle1: { legH: 1, near: S.hold, far: S.pumpF, nl: { dx: 1 }, fl: { dx: -1 } },
  // Running: a full stride, far arm pumping, the racket held out in front.
  ...Object.fromEntries([0, 1, 2, 3, 4, 5].map((i) => [`run${i}`, runSide(i)])),
  // Back up after a dive: sitting up on the knees, then one foot planted and rising.
  kneel: { legH: 0, near: S.hold, far: S.push, nl: { dx: 0 }, fl: { dx: 0 }, fold: true },
  rise: { legH: 1, near: S.hold, far: S.push, nl: { dx: 3 }, fl: { dx: -2, lift: 1, kick: true } },
  // Running sideways with a shot readied (ticket 46): the same stride, the racket already taken back.
  ...Object.fromEntries([0, 1, 2, 3, 4, 5].map((i) => [`wrun${i}`, { ...runSide(i), near: S.back }])),
  // Groundstrokes in profile (ticket 46), played on the run: the racket from behind the hip, out in front at
  // contact, up through the follow-through and over the shoulder at the finish. A raised hand goes in front of
  // the face or behind the head, never over it: the big head covers the shoulders in profile. The forehand is one-handed
  // with the free arm out for balance; on the backhand the far hand joins the racket.
  foreW: { legH: 1, near: S.back, far: { pts: [[1, 0], [3, 0]] }, nl: { dx: -2 }, fl: { dx: 3 } },
  fore0: { legH: 1, near: { pts: [[1, 1], [3, 2], [5, 2]] }, far: { pts: [[-1, 1], [-2, 2]] }, nl: { dx: 3 }, fl: { dx: -2 } },
  fore1: { legH: 2, near: { pts: [[1, 0], [4, -1], [6, -3]] }, far: S.down, nl: { dx: 2 }, fl: { dx: -2, lift: 1, kick: true } },
  fore2: { legH: 2, near: { pts: [[1, -1], [4, -3], [6, -6]] }, far: S.down, nl: { dx: 1 }, fl: { dx: -2, lift: 1, kick: true } },
  backW: { legH: 1, near: { pts: [[-1, 1], [-3, 2], [-5, 1]] }, far: { pts: [[-1, 1], [-3, 2], [-4, 1]] }, nl: { dx: -2 }, fl: { dx: 3 } },
  back0: { legH: 1, near: { pts: [[1, 1], [3, 1], [5, 1]] }, far: { pts: [[1, 1], [3, 1], [4, 1]] }, nl: { dx: 3 }, fl: { dx: -2 } },
  back1: { legH: 2, near: { pts: [[1, 0], [4, -1], [6, -3]] }, far: { pts: [[1, 0], [4, -1], [5, -3]] }, nl: { dx: 2 }, fl: { dx: -2, lift: 1, kick: true } },
  back2: { legH: 2, near: { pts: [[1, -1], [4, -3], [6, -6]] }, far: { pts: [[1, -1], [4, -3], [5, -5]] }, nl: { dx: 1 }, fl: { dx: -2, lift: 1, kick: true } },
  // Smash in profile (ticket 46): up with the racket cocked behind the head and the free arm pointing at the
  // ball, the racket straight up at the top with the knees tucked, swung down in front with the legs reaching
  // for the court, then the landing squat.
  jump0: { legH: 2, near: { pts: [[-1, -1], [-4, -3], [-7, -5]] }, far: { pts: [[1, -1], [4, -4], [6, -7]] }, nl: { dx: 1 }, fl: { dx: -1, lift: 1 } },
  jump1: { legH: 1, near: { pts: [[1, -1], [4, -4], [6, -8]] }, far: { pts: [[1, 1], [2, 2]] }, nl: { dx: 2, lift: 2 }, fl: { dx: -1, lift: 3, kick: true } },
  jump2: { legH: 2, near: { pts: [[1, 0], [3, 1], [4, 3]] }, far: { pts: [[-1, 0], [-3, 1]] }, nl: { dx: 2 }, fl: { dx: -1, lift: 1 } },
  land: { legH: 0, near: { pts: [[1, 1], [3, 2], [4, 3]] }, far: { pts: [[-1, 0], [-3, 1]] }, nl: { dx: 3 }, fl: { dx: -3 } },
};

function buildSide(head: string[], pose: SidePose) {
  const { px, set, limb, outline } = canvas();
  const up = pose.up ?? 0;
  const shoeTop = AY - 3;
  const top = shoeTop - pose.legH - BODY_H - HEAD_H - up + (pose.fold ? 2 : 0);
  const bodyTop = top + HEAD_H;
  const bx = LEFT, hx = bx + (pose.lean ?? 0);
  const blit = (rows: string[], x0: number, y0: number) =>
    rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== '.') set(x0 + x, y0 + y, ch); }));
  const hands = { near: { x: 0, y: 0 }, far: { x: 0, y: 0 } };
  const arm = (which: 'near' | 'far') => {
    const a = pose[which], sx = bx + SIDE_SHOULDER, sy = bodyTop + 1;
    const skin = which === 'near' ? 's' : 'S';
    let [cx, cy] = [0, 0];
    for (const [ox, oy] of a.pts) {
      for (const [lx, ly] of line(cx, cy, ox, oy)) if (lx || ly) limb(sx + lx, sy + ly, skin);
      [cx, cy] = [ox, oy];
    }
    hands[which] = { x: sx + cx, y: sy + cy };
  };
  // Back to front: far arm and far leg, torso and head, near leg, near arm.
  const legTop = bodyTop + BODY_H;
  const leg = (l: SLeg, near: boolean) => {
    const hip = bx + SIDE_HIP + (near ? 0 : 1);
    const [c1, c2, shoe, shoeD] = near ? ['l', 'L', 'e', 'E'] : ['L', 'L', 'E', 'E'];
    if (pose.fold) { // knee on the court under the hip, shin flat behind it, sole up at the back
      const ky = shoeTop + 1;
      for (let y = legTop; y < ky; y++) { limb(hip, y, c1); limb(hip + 1, y, c2); }
      for (let x = hip - 4; x <= hip + 1; x++) limb(x, ky, c2);
      limb(hip - 5, ky - 1, shoeD); limb(hip - 5, ky, shoeD); limb(hip - 6, ky, shoeD);
      return { x: hip, y: ky };
    }
    const st = shoeTop - (l.lift ?? 0) - up, ax = hip + l.dx;
    for (const [x, y] of line(hip, legTop, ax, st - 1)) { limb(x, y, c1); limb(x + 1, y, c2); }
    if (l.kick) { // heel up behind: the shoe tips back, sole showing
      limb(ax - 1, st, shoeD); limb(ax, st, shoeD); limb(ax - 1, st + 1, shoeD); limb(ax, st + 1, shoe);
      return { x: ax, y: st };
    }
    for (let i = 0; i < 4; i++) { limb(ax + i, st, i === 3 ? shoeD : shoe); limb(ax + i, st + 1, shoeD); }
    return { x: ax, y: st };
  };
  arm('far');
  leg(pose.fl, false);
  blit(BODY_SIDE, bx, bodyTop);
  blit(withSideFace(pose.slump ? head.slice(0, HEAD_H - pose.slump) : head, pose.face), hx, top + (pose.slump ?? 0));
  leg(pose.nl, true);
  limb(bx + SIDE_SHOULDER, bodyTop + 1, 'w');
  arm('near');
  outline();
  return { px, top, bodyTop, hands };
}

/**
 * The dive in profile (ticket 45), head first toward +x, with the head kept upright as everywhere else:
 * `diveA` just off the ground, body tilted and legs still low; `diveB` flat out with the heels kicked up;
 * `belly` landed, chest on the court, sliding on. The racket arm reaches forward under the chin.
 */
const DIVE_HAND = { x: 31, y: 0 };
function buildSideDive(head: string[], kind: 'diveA' | 'diveB' | 'belly') {
  const { px, set, limb, outline } = canvas();
  const ground = AY - 1;
  const headTop = kind === 'belly' ? ground - HEAD_H - 1 : kind === 'diveA' ? ground - HEAD_H - 7 : ground - HEAD_H - 5;
  const headX = 17; // head columns headX .. headX + 13
  // Torso, lying: the side torso turned a quarter, shoulders under the back of the head, its front (belly) down.
  const tx = headX + 1, ty = headTop + HEAD_H - 5; // shoulder column, torso top row
  const tilt = kind === 'diveA' ? 1 : 0; // diveA: the hips a little lower than the shoulders
  // Stretched out at full length: the shirt rows are drawn twice over.
  const lying = [0, 1, 1, 2, 2, 3, 3, 4, 5];
  lying.forEach((ry, i) => [...BODY_SIDE[ry]].forEach((ch, cx) => {
    if (ch === '.') return;
    set(tx - i, ty + (cx - 3) + (tilt && i > 4 ? 1 : 0), ch);
  }));
  const hipX = tx - lying.length, hipY = ty + 3 + tilt;
  // Legs trail behind the hips. In the air they kick up at the knee; on the court they lie flat.
  const legs = (y0: number, c1: string, shoe: string, back: number) => {
    if (kind === 'diveB') { // thighs back, shins up, soles to the sky
      for (let x = hipX - 3; x <= hipX; x++) { limb(x, y0, c1); limb(x, y0 + 1, 'L'); }
      for (let y = y0 - 3; y < y0; y++) { limb(hipX - 4 - back, y, c1); limb(hipX - 3 - back, y, 'L'); }
      for (let x = hipX - 5 - back; x <= hipX - 2 - back; x++) limb(x, y0 - 5, shoe);
      limb(hipX - 5 - back, y0 - 4, shoe); limb(hipX - 2 - back, y0 - 4, shoe);
      return;
    }
    const drop = kind === 'diveA' ? 2 : 0;
    for (let x = hipX - 6; x <= hipX; x++) {
      const y = y0 + Math.round(((hipX - x) / 6) * drop);
      limb(x - back, y, c1); limb(x - back, y + 1, 'L');
    }
    for (let dy = -1; dy <= 1; dy++) limb(hipX - 7 - back, y0 + drop + dy, shoe);
    limb(hipX - 8 - back, y0 + drop - 1, shoe); limb(hipX - 8 - back, y0 + drop, shoe);
  };
  legs(hipY - 2, 'L', 'E', 1); // far leg, behind
  head.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== '.') set(headX + x, headTop + y, ch); }));
  legs(hipY, 'l', 'E', 0);
  // Racket arm: from the shoulder, forward under the chin to the hand.
  const hy = headTop + HEAD_H + (kind === 'belly' ? 0 : 1);
  limb(tx + 1, hy - 1, 'w');
  for (const [x, y] of line(tx + 2, hy - 1, DIVE_HAND.x, hy)) limb(x, y, 's');
  outline();
  return { px, top: headTop, hand: { x: DIVE_HAND.x, y: hy } };
}
const SIDE_DIVES = ['diveA', 'diveB', 'belly'] as const;

/**
 * Racket angles baked per frame (degrees, 0 = up, clockwise), seen from behind for a right-hander. Strokes step
 * through these: wind-up behind the body, contact out to the side, follow-through across, finish over the far
 * shoulder. Facing us, everything turns half round.
 */
const STROKE_RA: Record<string, number> = {
  foreW: 140, fore0: 90, fore1: -40, fore2: -160, backW: -140, back0: -90, back1: 40, back2: 160,
};
/**
 * Racket angles for the profile strokes and smash (ticket 46), facing +x: groundstrokes swing from behind the
 * hip, out in front, up, and over the shoulder; the smash from behind the head, straight up, down in front.
 */
const SIDE_RA: Record<string, number> = {
  foreW: -110, fore0: 100, fore1: 35, fore2: -30, backW: -115, back0: 95, back1: 30, back2: -35,
  jump0: -150, jump1: 5, jump2: 150, land: 165,
};
const TURNED_POSES = ['idle0', 'idle1', 'run0', 'run1', 'run2', 'run3', 'run4', 'run5'];
/** Racket angle in the turned views: held out ahead, the way the body faces. */
const TURNED_RA = { back3: 45, front3: 105, side: 90 };

// Lay out: one row per view × head style, one column per pose.
const styles = Object.keys(HEADS_BACK);
interface Cell { name: string; build: (st: string) => { px: Px; info: object } }
const rel = (p: { x: number; y: number }, top: number) => ({ x: p.x - LEFT, y: p.y - top });
function upright(view: string, facing: 'back' | 'front', heads: (st: string) => string[], body: string[], turn: number) {
  return (pn: string): Cell => ({
    name: pn,
    build: (st) => {
      const b = buildFrame(facing, heads(st), body, POSES[pn], turn);
      // Hand positions relative to (bodyX, bodyY): bodyX is the grid's left column (the frame mirrors around
      // its middle), bodyY the top of the head. `fh` is the racket hand, `bh` the other hand, `up` the racket
      // hand raised beside the head: the drawn hand when the pose raises it, otherwise where the game should
      // hold an overhead. `ra`, where given, is the racket angle this frame shows.
      const fh = rel(b.hands.rk, b.top), bh = rel(b.hands.off, b.top);
      const raised = b.hands.rk.y < b.bodyTop;
      const upDefault = { x: (b.rkDir > 0 ? ARM_R + 2 : ARM_L - 2) + b.bx - LEFT, y: b.bodyTop - 6 - b.top };
      const stroke = STROKE_RA[pn];
      const ra = turn ? TURNED_RA[view as 'back3' | 'front3'] : stroke === undefined ? undefined : facing === 'back' ? stroke : stroke + 180;
      return {
        px: b.px,
        info: { bodyX: LEFT, bodyY: b.top, bodyW: GW, shoulder: b.bodyTop + 1 - b.top, fh, bh, up: raised ? fh : upDefault, ...(ra === undefined ? {} : { ra }) },
      };
    },
  });
}
const sideCells: Cell[] = [
  ...Object.keys(SIDE_POSES).map((pn): Cell => ({
    name: pn,
    build: (st) => {
      const pose = SIDE_POSES[pn];
      const b = buildSide(HEADS_SIDE[st], pose);
      const fh = rel(b.hands.near, b.top);
      return {
        px: b.px,
        info: { bodyX: LEFT, bodyY: b.top, bodyW: GW, shoulder: b.bodyTop + 1 - b.top, fh, bh: rel(b.hands.far, b.top), up: fh, ra: SIDE_RA[pn] ?? (pn.startsWith('wrun') ? SIDE_RA.foreW : pose.near === S.holdUp ? 70 : TURNED_RA.side) },
      };
    },
  })),
  ...SIDE_DIVES.map((kind): Cell => ({
    name: kind,
    build: (st) => {
      const b = buildSideDive(HEADS_SIDE[st], kind);
      // One hand, out in front: `flat` tells the game not to swap hands around the body like an upright frame.
      const h = rel(b.hand, b.top);
      return { px: b.px, info: { bodyX: LEFT, bodyY: b.top, bodyW: GW, shoulder: h.y, fh: h, bh: h, up: h, ra: 90, flat: true } };
    },
  })),
];
const views: { name: string; cells: Cell[] }[] = [
  { name: 'back', cells: Object.keys(POSES).map(upright('back', 'back', (st) => HEADS_BACK[st], BODY_BACK, 0)) },
  { name: 'front', cells: Object.keys(POSES).map(upright('front', 'front', (st) => HEADS_FRONT[st], BODY_FRONT, 0)) },
  { name: 'back3', cells: TURNED_POSES.map(upright('back3', 'back', (st) => back3Head(HEADS_BACK[st]), BODY_BACK, 1)) },
  { name: 'front3', cells: TURNED_POSES.map(upright('front3', 'front', (st) => front3Head(HEADS_FRONT[st]), BODY_FRONT, 1)) },
  { name: 'side', cells: sideCells },
];
const W = FW * Math.max(...views.map((v) => v.cells.length)), H = FH * views.length * styles.length;
const rgba = Buffer.alloc(W * H * 4);
const frames: Record<string, object> = {};
let row = 0;
for (const v of views) {
  for (const st of styles) {
    v.cells.forEach((cell, col) => {
      const ox = col * FW, oy = row * FH;
      const { px, info } = cell.build(st);
      px.forEach((r, y) => r.forEach((ch, x) => {
        if (ch === '.') return;
        const i = ((oy + y) * W + ox + x) * 4;
        const [R, G, B] = KEYS[ch];
        rgba[i] = R; rgba[i + 1] = G; rgba[i + 2] = B; rgba[i + 3] = 255;
      }));
      frames[`${v.name}/${st}/${cell.name}`] = { x: ox, y: oy, ...info };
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
