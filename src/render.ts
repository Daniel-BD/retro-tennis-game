import { Game, TRAIL_COLORS, type Msg } from './game';
import { VIEW, WORLD_W, WORLD_H, L, HALF, SW, DW, SERVICE, SERVE_APEX, NET_H, NEAR, TUNE } from './config';
/** Cosmetic randomness only: never touch the simulation's generator from rendering. */
const rand = (a: number, b: number) => a + Math.random() * (b - a);
import { CX, PXM, FAR_S, ZPX, sAt, px, py, rowToY, yToRow } from './projection';
import { SHEET, frameCanvas, type FrameInfo } from './spritesheet';
import {
  BALL_MIN, SEAM_MIN, SEAM_PHASES, ballDiameter, ballRows, ghostSize, shadowRows, shadowWidth, squashRows, stepSize,
  streakStamps, trailDot,
} from './ballsprite';
import { drawText, drawTextOutlined, textWidth } from './font';
import {
  ARROW_ROWS, HEAD_MID, SERVE_COLORS, STARBURST_COLOR, STARBURST_CORE, STARBURST_GROW, STARBURST_R,
  placeBeside, serveLabel, serveMarkerLayout, starburst,
} from './popups';
import { Player } from './player';
import {
  diamond, markVisible, BOUNCE_MARK_T, HIT_MARK_SIZE, HIT_MARK_COLOR, HIT_SPARK_COLOR, BOUNCE_MARK_SIZE, BOUNCE_MARK_COLOR,
} from './markers';
import type { Court, CourtLook } from './courts';
import { blink, bumperLook, hash, drift, flake, forklift, leaf, sway, whitecap, windowLit } from './scenery';
import {
  CROWD_HAIR, CROWD_SKIN, JUDGE_PALS, KID_PALS, STAFF_AX, STAFF_AY, judgePose, kidPose, spectator, staffCanvas,
} from './staff';

const P = {
  out: '#2f6a34',
  netMesh: '#141c2c', netTape: '#f8f8f8', post: '#d0d0d8', postDark: '#606070',
  shadow: 'rgba(8,16,40,0.4)', ballShadow: 'rgba(8,12,32,0.72)',
  ball: '#e8f040', ballHi: '#ffffff', ballLo: '#98a018', ballSeam: '#c8d038',
  frame: '#202028', strings: '#e8f0f8', stringsDark: '#8890a8', grip: '#c84030',
};

let netCv: HTMLCanvasElement;
const courtCache = new Map<string, HTMLCanvasElement>();

export function initRender() {
  netCv = buildNet();
}

/** Pre-rendered court image for a court (cached). */
export function courtImage(court: Court) {
  let c = courtCache.get(court.id);
  if (!c) courtCache.set(court.id, (c = buildCourt(court.look)));
  return c;
}

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function buildCourt(look: CourtLook) {
  const [c, g] = canvas(WORLD_W, WORLD_H);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let r = 0; r < WORLD_H; r++) {
    g.fillStyle = Math.floor(r / 6) % 2 ? look.out : look.out2;
    g.fillRect(0, r, WORLD_W, 1);
    const y = rowToY(r), s = sAt(y);
    if (y >= -5 && y <= L + 4) {
      const ax = (DW + 3.4) * PXM * s;
      g.fillStyle = Math.floor((y + 5) / 2) % 2 ? look.apron : look.apron2;
      g.fillRect(Math.round(CX - ax), r, Math.round(ax * 2), 1);
    }
    if (y >= 0 && y <= L) {
      const cx = DW * PXM * s;
      const x0 = Math.round(CX - cx), w = Math.round(cx * 2) + 1;
      g.fillStyle = look.pattern === 'stripes' && Math.floor(y / 2.2) % 2 ? look.court2 : look.court;
      g.fillRect(x0, r, w, 1);
      if (look.pattern === 'dither' || look.pattern === 'noise') {
        g.fillStyle = look.court2;
        for (let x = x0; x < x0 + w; x++) {
          if (look.pattern === 'dither' ? (x + r) % 2 === 0 : rnd() < 0.22) g.fillRect(x, r, 1, 1);
        }
      }
    }
  }

  // Backdrop at the top
  const standsBottom = Math.floor(yToRow(-5));
  drawStands(g, look, standsBottom - 3, rnd);
  g.fillStyle = look.wall;
  g.fillRect(0, standsBottom - 3, WORLD_W, 3);
  g.fillStyle = look.wallTop;
  g.fillRect(0, standsBottom - 3, WORLD_W, 1);

  // Lines
  g.fillStyle = look.line;
  const hline = (yw: number, xa: number, xb: number) => {
    const r = Math.round(yToRow(yw)), s = sAt(yw);
    const x0 = Math.round(CX + xa * PXM * s), x1 = Math.round(CX + xb * PXM * s);
    g.fillRect(x0, r, x1 - x0 + 1, 1);
  };
  const vline = (xw: number, y0: number, y1: number) => {
    for (let r = Math.round(yToRow(y0)); r <= Math.round(yToRow(y1)); r++)
      g.fillRect(Math.round(CX + xw * PXM * sAt(rowToY(r))), r, 1, 1);
  };
  hline(0, -DW, DW);
  hline(L, -DW, DW);
  for (const xw of [-DW, -SW, SW, DW]) vline(xw, 0, L);
  hline(HALF - SERVICE, -SW, SW);
  hline(HALF + SERVICE, -SW, SW);
  vline(0, HALF - SERVICE, HALF + SERVICE);
  vline(0, 0, 0.5);
  vline(0, L - 0.5, L);
  return c;
}

/**
 * A small drawing of a court for menus, w × h px at (x0, y0). The full court image is too detailed to shrink:
 * its one-pixel lines would mostly drop out, so the preview draws its own court with the same proportions.
 */
export function drawCourtPreview(g: CanvasRenderingContext2D, look: CourtLook, x0: number, y0: number, w: number, h: number) {
  g.fillStyle = look.out;
  g.fillRect(x0, y0, w, h);
  const top = 3, bot = h - 4, cx = x0 + w / 2;
  const half = (t: number) => (w / 2 - 4) * (FAR_S + (1 - FAR_S) * t); // doubles half-width at depth t (0 far, 1 near)
  const row = (yw: number) => Math.round(y0 + top + ((bot - top) * yw) / L);
  for (let r = row(0); r <= row(L); r++) {
    const t = (r - y0 - top) / (bot - top), hw = half(t);
    const xl = Math.round(cx - hw), xr = Math.round(cx + hw) - 1;
    g.fillStyle = look.court;
    g.fillRect(xl, r, xr - xl + 1, 1);
    g.fillStyle = look.line;
    for (const k of [-1, -SW / DW, SW / DW, 1]) g.fillRect(k < 0 ? Math.round(cx + k * hw) : Math.round(cx + k * hw) - 1, r, 1, 1);
    if (r >= row(HALF - SERVICE) && r <= row(HALF + SERVICE)) g.fillRect(Math.round(cx - 0.5), r, 1, 1);
  }
  g.fillStyle = look.line;
  for (const yw of [0, L]) {
    const hw = half(yw / L);
    g.fillRect(Math.round(cx - hw), row(yw), Math.round(hw * 2), 1);
  }
  for (const yw of [HALF - SERVICE, HALF + SERVICE]) {
    const hw = half(yw / L) * (SW / DW);
    g.fillRect(Math.round(cx - hw), row(yw), Math.round(hw * 2), 1);
  }
  g.fillStyle = P.netMesh; // the net
  const hn = half(0.5) + 1;
  g.fillRect(Math.round(cx - hn), row(HALF) - 1, Math.round(hn * 2), 2);
}

/** Where the backdrop's pieces stand (ticket 44), shared by the static image and the live layer. */
interface Scenery {
  h: number;
  trees: { x: number; th: number; c: string }[];
  pines: { x: number; th: number }[];
  towers: { x: number; bh: number; c: string; windows: { x: number; y: number }[]; mast: boolean }[];
  crates: { x: number; ch: number; c: string; beacon: boolean }[];
}
const sceneryCache = new Map<string, Scenery>();
function scenery(look: CourtLook): Scenery {
  const key = look.stands;
  let sc = sceneryCache.get(key);
  if (sc) return sc;
  let seed = 23;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const h = Math.floor(yToRow(-5)) - 3;
  sc = { h, trees: [], pines: [], towers: [], crates: [] };
  if (look.stands === 'trees')
    for (let x = -4; x < WORLD_W; x += 9) sc.trees.push({ x, th: 6 + Math.floor(rnd() * 3), c: rnd() < 0.5 ? '#2c6a30' : '#387a38' });
  if (look.stands === 'snow') for (let x = -3; x < WORLD_W; x += 7) sc.pines.push({ x, th: 5 + Math.floor(rnd() * 4) });
  if (look.stands === 'city') {
    for (let x = 0; x < WORLD_W; x += 8) {
      const bh = 4 + Math.floor(rnd() * (h - 5)); // the tallest leave room for a mast and its light
      const windows: { x: number; y: number }[] = [];
      for (let wy = h - bh + 2; wy < h - 1; wy += 2) for (let wx = x + 1; wx < x + 6; wx += 2) windows.push({ x: wx, y: wy });
      sc.towers.push({ x, bh, c: rnd() < 0.5 ? '#283050' : '#30385c', windows, mast: bh >= h - 3 });
    }
  }
  if (look.stands === 'warehouse')
    for (let x = 0; x < WORLD_W; x += 12) {
      const ch = 3 + Math.floor(rnd() * (h - 3));
      sc.crates.push({ x, ch, c: rnd() < 0.5 ? '#8a6038' : '#7a5430', beacon: false });
    }
  // A warning beacon on every third stack, set where the tallest of each group stands.
  for (let i = 0; i + 2 < sc.crates.length; i += 3) {
    const tall = sc.crates.slice(i, i + 3).reduce((a, c) => (c.ch > a.ch ? c : a));
    tall.beacon = true;
  }
  sceneryCache.set(key, sc);
  return sc;
}

/** The backdrop's still parts, baked into the court image. Everything that moves is drawn by drawScenery. */
function drawStands(g: CanvasRenderingContext2D, look: CourtLook, h: number, rnd: () => number) {
  g.fillStyle = look.standsBg;
  g.fillRect(0, 0, WORLD_W, h);
  const sc = scenery(look);
  switch (look.stands) {
    case 'crowd': {
      const crowd = ['#f8d878', '#e86848', '#68a8f8', '#f8f8f8', '#a8e070', '#f8a8c8'];
      for (let y = 1; y < h - 1; y += 3)
        for (let x = (y % 2) * 2; x < WORLD_W; x += 4) {
          g.fillStyle = crowd[Math.floor(rnd() * crowd.length)];
          g.fillRect(x, y, 2, 2);
        }
      break;
    }
    case 'trees': // trunks and a darker hedge; the crowns sway live
      g.fillStyle = '#163018';
      g.fillRect(0, h - 2, WORLD_W, 2);
      g.fillStyle = '#4a3420';
      for (const t of sc.trees) g.fillRect(t.x + 4, h - 3, 1, 1);
      break;
    case 'sea': {
      const sky = Math.floor(h / 2);
      g.fillStyle = '#88c8f8';
      g.fillRect(0, 0, WORLD_W, sky);
      g.fillStyle = '#a8d8f8'; // haze along the horizon
      g.fillRect(0, sky - 1, WORLD_W, 1);
      g.fillStyle = '#3880d0';
      g.fillRect(0, sky, WORLD_W, h - sky);
      g.fillStyle = '#2c70c0';
      for (let r = sky + 1; r < h; r += 2) g.fillRect(0, r, WORLD_W, 1);
      g.fillStyle = '#f8f0a0'; // the sun, with its glitter path drawn live
      g.fillRect(CX - 67, 1, 2, 4);
      g.fillRect(CX - 68, 2, 4, 2);
      break;
    }
    case 'city':
      g.fillStyle = '#f8f8f8'; // stars
      for (let i = 0; i < 26; i++) g.fillRect(Math.floor(rnd() * WORLD_W), Math.floor(rnd() * (h - 4)), 1, 1);
      for (const b of sc.towers) {
        g.fillStyle = b.c;
        g.fillRect(b.x, h - b.bh, 7, b.bh);
        g.fillStyle = '#1c2440';
        g.fillRect(b.x + 6, h - b.bh, 1, b.bh);
        if (b.mast) { g.fillStyle = '#606878'; g.fillRect(b.x + 3, h - b.bh - 1, 1, 1); }
      }
      break;
    case 'warehouse':
      g.fillStyle = '#3a3438'; // shelving uprights behind the stacks
      for (let x = 5; x < WORLD_W; x += 24) g.fillRect(x, 0, 1, h);
      g.fillRect(0, 2, WORLD_W, 1);
      for (const c of sc.crates) {
        g.fillStyle = c.c;
        g.fillRect(c.x + 1, h - c.ch, 10, c.ch);
        g.fillStyle = '#5a3820';
        g.fillRect(c.x + 1, h - c.ch, 10, 1);
        g.fillRect(c.x + 5, h - c.ch, 1, c.ch);
        g.fillStyle = '#a07448';
        g.fillRect(c.x + 1, h - c.ch + 1, 1, c.ch - 1);
      }
      break;
    case 'snow':
      for (const p of sc.pines) {
        g.fillStyle = '#285a48';
        for (let k = 0; k < p.th; k++) g.fillRect(p.x + 3 - Math.floor(k / 2), h - p.th + k, 1 + Math.floor(k / 2) * 2, 1);
        g.fillStyle = '#f8f8f8'; // snow on the tips and branches
        g.fillRect(p.x + 3, h - p.th, 1, 1);
        g.fillRect(p.x + 2, h - p.th + 3, 1, 1);
        g.fillRect(p.x + 5, h - p.th + 4, 1, 1);
      }
      g.fillStyle = '#e8f0f8';
      g.fillRect(0, h - 1, WORLD_W, 1);
      break;
  }
}

/**
 * The backdrop's moving parts (ticket 44), over the court image. Pass 'back' draws before everything else;
 * 'glow' draws after the night overlay, for lights that shine through the dark.
 */
function drawScenery(g: CanvasRenderingContext2D, game: Game, cam: number, pass: 'back' | 'glow') {
  const look = game.opts.court.look, sc = scenery(look), h = sc.h, t = game.time;
  if (h - cam <= 0 && look.stands !== 'snow') return;
  const dot = (x: number, y: number, w = 1, hh = 1) => g.fillRect(x, y - cam, w, hh);
  if (pass === 'glow') {
    if (look.stands !== 'city') return;
    g.fillStyle = '#f8e078';
    let i = 0;
    for (const b of sc.towers) for (const w of b.windows) if (windowLit(i++, t)) dot(w.x, w.y);
    g.fillStyle = '#f84838'; // aircraft warning lights on the tallest towers
    sc.towers.forEach((b, j) => { if (b.mast && blink(t, 0.8, 0.35, j * 0.37)) dot(b.x + 3, h - b.bh - 2); });
    const px0 = drift(t, 7, WORLD_W, 10, 40); // a plane crossing high up
    g.fillStyle = '#f8f8f8';
    dot(px0, 1);
    if (blink(t, 1.5, 0.3)) { g.fillStyle = '#f84838'; dot(px0 - 1, 1); }
    return;
  }
  switch (look.stands) {
    case 'trees':
      sc.trees.forEach((tr, j) => {
        const s = sway(t, tr.x), top = h - tr.th - 1;
        g.fillStyle = tr.c;
        dot(tr.x, top + 3, 9, tr.th - 4); // lower crown: steady
        g.fillStyle = '#1e4a22'; // its shaded side keeps neighbouring trees apart
        dot(tr.x + 8, top + 3, 1, tr.th - 4);
        g.fillStyle = tr.c;
        dot(tr.x + s, top + 1, 9, 2); // upper crown leans with the breeze
        dot(tr.x + 2 + s, top - 1, 5, 2);
        g.fillStyle = '#4c9a48'; // sunlit leaves
        dot(tr.x + 2 + s, top + (j % 2), 2, 1);
        dot(tr.x + 5 + s, top + 2, 1, 1);
      });
      g.fillStyle = '#78c060';
      for (let i = 0; i < 4; i++) { const l = leaf(i, t, WORLD_W, h); if (l) dot(l.x, l.y); }
      break;
    case 'sea': {
      const sky = Math.floor(h / 2), wind = game.ball.wind ?? 0;
      g.fillStyle = '#f8f8f8';
      for (let i = 0; i < 30; i++) {
        const c = whitecap(i, t, wind, WORLD_W);
        if (c.len) dot(c.x, sky + 1 + (i % (h - sky - 1)), c.len);
      }
      g.fillStyle = '#f8f0a0'; // glitter under the sun
      for (let r = sky; r < h; r++) if (blink(t, 2.5, 0.5, r * 0.31)) dot(CX - 68 + Math.round(Math.sin(t * 2 + r) * 2), r, 2);
      const bx = drift(t, 2 + wind * 1.2, WORLD_W, 8, 120); // a sailboat, pushed along by the wind
      g.fillStyle = '#f8f8f8';
      dot(bx + 2, sky - 3, 1, 3);
      dot(bx + 1, sky - 2, 1, 2);
      g.fillStyle = '#c84030';
      dot(bx, sky, 5, 1);
      dot(bx + 1, sky + 1, 3, 1);
      const gx = drift(t, -11, WORLD_W, 6, 60), up = blink(t, 3); // a gull
      g.fillStyle = '#404858';
      dot(gx, up ? 1 : 2);
      dot(gx + 1, 2);
      dot(gx + 2, up ? 1 : 2);
      break;
    }
    case 'warehouse': {
      sc.crates.forEach((c, j) => {
        if (!c.beacon) return;
        const on = blink(t, 1.2, 0.5, j * 0.29);
        g.fillStyle = on ? '#f8a838' : '#804018';
        dot(c.x + 3, h - c.ch - 1, 2, 1);
        if (on) { g.fillStyle = 'rgba(248,168,56,0.35)'; dot(c.x + 1, h - c.ch - 2, 6, 1); }
      });
      const f = forklift(t, WORLD_W), x = f.x, y = h - 1; // facing its direction of travel
      const at = (dx: number) => (f.dir > 0 ? x + dx : x + 7 - dx);
      g.fillStyle = '#f8c838'; // body and cab
      dot(Math.min(at(0), at(4)), y - 3, 5, 2);
      dot(Math.min(at(1), at(3)), y - 5, 3, 1);
      g.fillStyle = '#202028';
      dot(at(1), y - 4, 1, 1);
      dot(at(3), y - 4, 1, 1);
      g.fillStyle = '#383840'; // mast and forks, raised while loading
      dot(at(5), y - 5, 1, 4);
      const fy = f.moving ? y - 1 : y - 2;
      dot(Math.min(at(6), at(7)), fy, 2, 1);
      if (f.loaded) { // a fresh crate, lighter than the stacks behind
        g.fillStyle = '#d8a060';
        dot(Math.min(at(6), at(8)), fy - 3, 3, 3);
        g.fillStyle = '#7a5430';
        dot(Math.min(at(6), at(8)), fy - 3, 3, 1);
      }
      g.fillStyle = f.wheel ? '#101018' : '#303038';
      dot(at(1), y - 1, 1, 1);
      dot(at(4), y - 1, 1, 1);
      break;
    }
    case 'snow':
      g.fillStyle = '#f8f8f8';
      for (let i = 0; i < 24; i++) { const s = flake(i, t, WORLD_W, h); dot(s.x, s.y); }
      break;
  }
}

/** Snow over the frozen lake (ticket 44): a few flakes drifting down across the whole view. */
function drawSnowfall(g: CanvasRenderingContext2D, game: Game, camX: number) {
  if (game.opts.court.look.stands !== 'snow') return;
  for (let i = 0; i < 28; i++) {
    const s = flake(i + 100, game.time, VIEW, VIEW, 9);
    g.fillStyle = i % 3 ? '#ffffff' : '#d8e8f8';
    g.fillRect(camX + s.x, s.y, 1, 1);
  }
}

function buildNet() {
  const [c, g] = canvas(WORLD_W, WORLD_H);
  const r = Math.round(yToRow(HALF)), s = sAt(HALF);
  const xl = Math.round(CX - (DW + 0.3) * PXM * s), xr = Math.round(CX + (DW + 0.3) * PXM * s);
  // shadow of the net on the court
  g.fillStyle = 'rgba(8,16,40,0.25)';
  g.fillRect(xl, r + 1, xr - xl, 1);
  const h = Math.round(NET_H * ZPX * s); // the tape is one straight row
  for (let x = xl; x <= xr; x++) {
    for (let k = 1; k < h; k++) {
      g.fillStyle = (x + k) % 2 === 0 ? P.netMesh : 'rgba(20,28,44,0.35)';
      g.fillRect(x, r - k, 1, 1);
    }
    g.fillStyle = P.netTape;
    g.fillRect(x, r - h, 1, 1);
    g.fillStyle = P.netMesh;
    g.fillRect(x, r, 1, 1);
  }
  const hp = h + 1; // posts end one pixel above the tape
  for (const x0 of [xl - 1, xr]) {
    g.fillStyle = P.post;
    g.fillRect(x0, r - hp, 2, hp + 1);
    g.fillStyle = P.postDark;
    g.fillRect(x0 + 1, r - hp + 1, 1, hp);
  }
  return c;
}

// ───────────────────────────── frame ─────────────────────────────

export function render(g: CanvasRenderingContext2D, game: Game) {
  const cam = Math.round(game.camY);
  const camX = Math.round(game.camX);
  const b = game.ball;
  g.save();
  if (game.shake > 0) g.translate(Math.round(Math.random() * 4 - 2), Math.round(Math.random() * 4 - 2));
  // Everything up to the HUD is drawn in world-image columns; rows still subtract `cam` themselves.
  g.translate(-camX, 0);
  g.fillStyle = P.out;
  g.fillRect(camX - 4, -4, VIEW + 8, VIEW + 8);
  g.drawImage(courtImage(game.opts.court), 0, -cam);
  drawCrowd(g, game, cam);
  drawScenery(g, game, cam, 'back');
  if (game.outMark && game.outMark.t > 0 && Math.floor(game.outMark.t * 6) % 2 === 0) {
    // Ring around the spot where the ball landed out.
    const ox = Math.round(px(game.outMark.x, game.outMark.y)), oy = Math.round(py(game.outMark.y)) - cam;
    g.fillStyle = '#f8f8f8';
    g.fillRect(ox - 1, oy - 2, 3, 1);
    g.fillRect(ox - 1, oy + 2, 3, 1);
    g.fillRect(ox - 3, oy - 1, 1, 3);
    g.fillRect(ox + 3, oy - 1, 1, 3);
    g.fillRect(ox - 2, oy - 2, 1, 1); g.fillRect(ox + 2, oy - 2, 1, 1);
    g.fillRect(ox - 2, oy + 2, 1, 1); g.fillRect(ox + 2, oy + 2, 1, 1);
    g.fillStyle = '#f86060';
    g.fillRect(ox, oy, 1, 1);
  }
  // Hit and bounce markers (ticket 38), on the ground layer under players and ball.
  if (markVisible(game.bounceMark)) {
    const m = game.bounceMark;
    plotDiamond(g, Math.round(px(m.x, m.y)), Math.round(py(m.y)) - cam, BOUNCE_MARK_SIZE, BOUNCE_MARK_COLOR);
  }
  if (markVisible(game.hitMark)) {
    // Centred where the ball sprite was at contact (a bigger ball sits higher, see drawBall).
    const m = game.hitMark;
    const hx = Math.round(px(m.x, m.y)), hy = Math.round(py(m.y, m.z)) - cam - lift(stepSize(ballDiameter(m.y, m.z), 0));
    plotDiamond(g, hx, hy, HIT_MARK_SIZE, HIT_MARK_COLOR);
    g.fillStyle = HIT_SPARK_COLOR;
    g.fillRect(hx, hy, 1, 1);
  }
  // clay ball marks
  g.fillStyle = 'rgba(120,50,20,0.55)';
  for (const m of game.marks) g.fillRect(Math.round(px(m.x, m.y)) - 1, Math.round(py(m.y)) - cam, 3, 1);

  // Smash star
  if (game.smashMark && Math.floor(game.time * 10) % 2 === 0) {
    const sx = Math.round(px(game.smashMark.x, game.smashMark.y)), sy = Math.round(py(game.smashMark.y)) - cam;
    g.fillStyle = '#f8f848';
    g.fillRect(sx, sy - 2, 1, 1);
    g.fillRect(sx - 3, sy - 1, 7, 1);
    g.fillRect(sx - 1, sy, 3, 1);
    g.fillRect(sx - 2, sy + 1, 2, 1);
    g.fillRect(sx + 1, sy + 1, 2, 1);
  }

  // Ground layer: shadows
  g.fillStyle = P.shadow;
  for (const p of game.players) {
    const fx = Math.round(px(p.x, p.y)), fy = Math.round(py(p.y)) - cam;
    const k = p.airLift > 0.5 ? 2 : p.airLift > 0.15 ? 1 : 0; // the shadow tightens under a jumping player
    g.fillRect(fx - 4 + k, fy - 1, 9 - 2 * k, 1);
    g.fillRect(fx - 6 + k, fy, 13 - 2 * k, 1);
    g.fillRect(fx - 4 + k, fy + 1, 9 - 2 * k, 1);
  }
  for (const o of [...game.kids, ...game.judges]) { // small shadows under the court staff
    const fx = Math.round(px(o.x, o.y)), fy = Math.round(py(o.y)) - cam;
    g.fillRect(fx - 2, fy - 1, 5, 1);
    g.fillRect(fx - 3, fy, 7, 1);
  }
  if (b.visible) {
    ballPx = stepSize(ballDiameter(b.y, b.z), ballPx);
    shadowPx = stepSize(shadowWidth(b.y, b.z), shadowPx, 2, 4);
    trackGhost(b);
    const sx = Math.round(px(b.x, b.y)), sy = Math.round(py(b.y)) - cam;
    g.fillStyle = P.ballShadow;
    shadowRows(shadowPx).forEach((row, j) => {
      const i0 = row.indexOf('#'), w = row.lastIndexOf('#') - i0 + 1;
      g.fillRect(sx - Math.floor(shadowPx / 2) + i0, sy + j, w, 1);
    });
  } else { ballPx = shadowPx = 0; ghosts.length = 0; }

  // Depth-sorted: players, ball, net
  const items: { y: number; draw: () => void }[] = [
    { y: HALF, draw: () => g.drawImage(netCv, 0, -cam) },
    ...game.players.map((p) => ({ y: p.y, draw: () => drawPlayer(g, p, cam, game) })),
  ];
  game.kids.forEach((k, i) => items.push({ y: k.y, draw: () => drawKid(g, k, i, cam, game) }));
  game.judges.forEach((j, i) => items.push({ y: j.y, draw: () => drawJudge(g, j, i, cam, game) }));
  if (b.visible) items.push({ y: b.y + 0.01, draw: () => drawBall(g, game, cam) });
  game.bumpers.forEach((u, i) => items.push({ y: u.y, draw: () => drawBumper(g, u, i, cam, game.time) }));
  items.sort((a, c) => a.y - c.y).forEach((i) => i.draw());

  if (game.gimmick === 'night') drawNight(g, game, cam, camX);
  drawScenery(g, game, cam, 'glow');
  drawSnowfall(g, game, camX);
  for (const p of game.parts) {
    if (p.life < p.max * 0.3 && Math.floor(game.time * 30) % 2) continue;
    g.fillStyle = p.color;
    g.fillRect(Math.round(p.x), Math.round(p.y) - cam, 1, 1);
  }

  for (const p of game.players) if (p.state === 'hit' && p.stateT < BUBBLE_T) drawBubble(g, p, cam);

  if (game.debug) drawDebug(g, game, cam, camX);
  g.restore();

  if (!game.replaying) drawHud(g, game);
  if (game.flash > 0) {
    g.fillStyle = 'rgba(255,255,255,0.6)';
    g.fillRect(0, 0, VIEW, VIEW);
  }
}

/** Ball sizes drawn this frame (ticket 36): render-only, stepped with hysteresis so they don't flicker. */
let ballPx = 0, shadowPx = 0;
const ballSprites = new Map<string, HTMLCanvasElement>();
/** A ball of diameter d with its seam at `phase` (-1: none), or squashed flat on a bounce (cached). */
function ballSprite(d: number, phase = -1, squash = false) {
  const key = `${d}|${phase}|${squash}`;
  let c = ballSprites.get(key);
  if (c) return c;
  const rows = squash ? squashRows(d) : ballRows(d, phase);
  const [cv, bg] = canvas(rows[0].length, rows.length);
  const cols: Record<string, string> = { b: P.ball, h: P.ballHi, l: P.ballLo, s: P.ballSeam };
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (!cols[ch]) return;
    bg.fillStyle = cols[ch];
    bg.fillRect(x, y, 1, 1);
  }));
  ballSprites.set(key, cv);
  return cv;
}

/**
 * The ball's roll (ticket 43), render-only: screen pixels travelled, which turn the seam a phase every
 * ROLL_PX. A jump (new point, replay seek) doesn't count.
 */
let roll = 0, rollAt: { x: number; y: number } | null = null;
const ROLL_PX = 2.5;
function trackRoll(x: number, y: number) {
  const d = rollAt ? Math.hypot(x - rollAt.x, y - rollAt.y) : 0;
  if (d < 40) roll += d;
  rollAt = { x, y };
  return Math.floor(roll / ROLL_PX) % SEAM_PHASES;
}
/** Seconds after a bounce that the ball shows squashed flat. */
const SQUASH_T = 0.05;

/**
 * Ghost image (ticket 37): the ball's last few distinct positions, newest first, index 0 being the current
 * one. Render-only, kept out of `ball.trail` (which is simulation state). A position only counts when the ball
 * moved, so a fast display or a hitstop freeze doesn't shorten the after-image; a jump (new point, replay
 * seek) starts over.
 */
const ghosts: { x: number; y: number; z: number }[] = [];
// Drawn back to front. A tick moves the ball well under a pixel on most shots, so the after-images sit a few
// ticks back to be seen at all.
const GHOST_LAGS = [6, 3] as const;
const GHOST_ALPHA = [0.25, 0.45];
function trackGhost(b: { x: number; y: number; z: number }) {
  const h = ghosts[0];
  if (h && h.x === b.x && h.y === b.y && h.z === b.z) return;
  if (h && Math.hypot(b.x - h.x, b.y - h.y, b.z - h.z) > 3) ghosts.length = 0;
  ghosts.unshift({ x: b.x, y: b.y, z: b.z });
  if (ghosts.length > GHOST_LAGS[0] + 1) ghosts.length = GHOST_LAGS[0] + 1;
}

/** A filled round dot of width w in one colour, for the streak; cached per colour and width. */
const discs = new Map<string, HTMLCanvasElement>();
function disc(w: number, col: string) {
  const key = col + w;
  let c = discs.get(key);
  if (c) return c;
  const [cv, dg] = canvas(w, w);
  dg.fillStyle = col;
  if (w < 3) dg.fillRect(0, 0, w, w);
  else ballRows(w).forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '.') dg.fillRect(x, y, 1, 1); }));
  discs.set(key, cv);
  return cv;
}
/** A ball of width w sits higher than its ground point, so its bottom touches the shadow on a bounce. */
function plotDiamond(g: CanvasRenderingContext2D, x: number, y: number, size: number, color: string) {
  g.fillStyle = color;
  for (const d of diamond(size)) g.fillRect(x + d.x, y + d.y, 1, 1);
}

const lift = (w: number) => Math.max(0, (w >> 1) - 1);

function drawBall(g: CanvasRenderingContext2D, game: Game, cam: number) {
  const b = game.ball;
  const d = ballPx || BALL_MIN;
  const col = TRAIL_COLORS[b.kind] ?? '#f8f8f8';
  const n = b.trail.length;
  const streak = n > 0 && (b.power >= 0.6 || b.kind === 'smash');
  const scr = (t: { x: number; y: number; z: number }) => ({ x: px(t.x, t.y), y: py(t.y, t.z) - cam });
  const sv = game.players[game.serverIdx];
  const tossing = sv.state === 'serveReady' || sv.state === 'serveToss';
  if (streak) {
    // Power shot: one solid comet tail from the ball back along the trail, as wide as the ball, tapering.
    // After the bounce the trail no longer follows the ball, so the tail shrinks away on its own.
    const pts = b.trail.slice().reverse().map(scr);
    if (b.spinActive) pts.unshift(scr(b));
    for (const s of streakStamps(pts, d).reverse()) {
      g.drawImage(disc(s.w, col), s.x - (s.w >> 1), s.y - lift(s.w) - (s.w >> 1));
    }
  } else {
    // Faint after-images a few ticks behind, one size smaller, on every shot (not on the serve toss, where
    // the timing glint needs a clean ball).
    const gs = ghostSize(d), spr = ballSprite(gs);
    GHOST_LAGS.forEach((lag, i) => {
      const t = ghosts[lag];
      if (!t || tossing) return;
      const p = scr(t);
      g.globalAlpha = GHOST_ALPHA[i];
      g.drawImage(spr, Math.round(p.x) - (gs >> 1), Math.round(p.y) - lift(gs) - (gs >> 1));
    });
    g.globalAlpha = 1;
    // Coloured shots below streak power keep a dotted trail, dots scaled to the ball.
    const dot = trailDot(d);
    g.fillStyle = col;
    for (const t of b.trail) {
      const p = scr(t);
      g.fillRect(Math.round(p.x) - (dot >> 1), Math.round(p.y) - lift(dot) - (dot >> 1), dot, dot);
    }
  }
  if (n && (b.power >= 1 || b.kind === 'smash') && Math.random() < 0.6) {
    // full-power sparkle along the trail
    const t = b.trail[Math.floor(Math.random() * n)];
    g.fillStyle = '#ffffff';
    g.fillRect(Math.round(px(t.x, t.y) + rand(-3, 3)), Math.round(py(t.y, t.z) + rand(-3, 3)) - cam, 1, 1);
  }
  // Centre of the sprite. A bigger ball sits higher, so on a bounce its bottom touches the shadow.
  const x = Math.round(px(b.x, b.y)), y = Math.round(py(b.y, b.z)) - cam - lift(d);
  if (sv.state === 'serveToss' && game.brains[sv.idx] === null && Math.abs(b.z - SERVE_APEX) < 0.168) {
    // serve timing cue: the ball glints at the perfect height, in a ring just outside the ball
    const r = (d >> 1) + 2;
    g.fillStyle = '#f8f8f8';
    g.fillRect(x - r, y, 1, 1);
    g.fillRect(x + r, y, 1, 1);
    g.fillRect(x, y - r, 1, 1);
    g.fillRect(x, y + r, 1, 1);
  }
  const phase = trackRoll(x, y + cam);
  const bm = game.bounceMark;
  if (bm && BOUNCE_MARK_T - bm.t < SQUASH_T && b.z < 0.3) {
    // Just bounced: squashed flat for a couple of frames, sitting on the same bottom row.
    const sq = ballSprite(d, -1, true), bottom = y - (d >> 1) + d;
    g.drawImage(sq, x - (sq.width >> 1), bottom - sq.height);
    return;
  }
  g.drawImage(ballSprite(d, d >= SEAM_MIN ? phase : -1), x - (d >> 1), y - (d >> 1));
}

// ───────────────────────────── players ─────────────────────────────

const easeOut = (u: number) => 1 - (1 - u) * (1 - u);

/**
 * Racket pose: hand position in sprite coords + angle in degrees (0 = up, clockwise). The racket sits in the
 * hand the frame draws, so it follows the arms through runs, strokes, the toss and the jumps. `near` picks the
 * angles for a player seen from behind (normally the near player) rather than facing us.
 */
function racketPose(p: Player, game: Game, f: FrameInfo, near: boolean): { hx: number; hy: number; a: number; side?: number } {
  const { fh, bh, up, shoulder } = f;
  const mid = (f.bodyW - 1) / 2;
  const ballFore = (game.ball.x - p.x) * p.fhSign >= 0;
  switch (p.state) {
    case 'ready':
    case 'charging': {
      const wob = p.state === 'charging' && p.charge() >= 1 ? Math.sin(game.time * 40) * 6 : 0;
      // High ball: racket cocked in the raised hand, beside the head where the big racket stays visible.
      if (game.ball.z > 2.3) return { hx: up.x, hy: up.y + 2, a: (near ? 175 : -15) + wob };
      if (ballFore) return { hx: fh.x, hy: fh.y, a: (near ? 135 : -55) + wob };
      return { hx: bh.x, hy: bh.y, a: (near ? -135 : 55) + wob };
    }
    case 'swing': {
      const u = easeOut(Math.min(1, p.stateT / (TUNE.swingTime * 0.75)));
      const tbl = near
        ? { fore: [135, -60], back: [-135, 60], smash: [15, -150], serve: [15, -150], volley: [50, -10] }
        // The far player's overhead sweeps outward and down, so the racket never passes behind the head.
        : { fore: [-55, -220], back: [55, 220], smash: [-15, -200], serve: [-15, -200], volley: [-130, -190] };
      const [a0, a1] = tbl[p.swingKind];
      const over = p.swingKind === 'smash' || p.swingKind === 'serve';
      // Overheads start from the hand raised in the jump frames; strokes from the hand at the hip.
      const h0 = p.swingKind === 'back' ? bh : fh;
      const a = a0 + (a1 - a0) * u;
      if (!near || p.swingKind === 'volley') return { hx: h0.x, hy: h0.y, a };
      const side = h0.x > mid ? 1 : -1; // the hand the swing started on; hx itself crosses the middle below
      // Near player (seen from behind): the follow-through carries the hand across the body to the other arm,
      // so the racket (drawn under the sprite by then) wraps out past the opposite shoulder, or to the opposite
      // hip on an overhead, instead of disappearing behind the back and the big head.
      const w = Math.max(0, Math.min(1, (u - 0.45) / 0.55));
      // Just past the far shoulder column, wherever the frame happens to swing the other arm.
      const crossX = h0.x > mid ? 0 : f.bodyW - 1;
      const crossY = over ? shoulder + 4 : shoulder - 2;
      return { hx: h0.x + (crossX - h0.x) * w, hy: h0.y + (crossY - h0.y) * w, a, side };
    }
    case 'serveToss': // racket swung back, then cocked behind the head (the trophy pose)
      return { hx: fh.x, hy: fh.y, a: near ? 160 : -20 };
    case 'serveReady':
      return { hx: fh.x, hy: fh.y, a: near ? 150 : -150 };
    default:
      return { hx: fh.x, hy: fh.y, a: near ? 40 : -40 };
  }
}

/** Peak height in pixels of a smash jump and of the hop into a serve. */
export const JUMP_PX = { smash: 8, serve: 3 };
/** How many pixels a jumping player is lifted off their shadow right now. */
export function jumpLift(p: Player) {
  return Math.round(p.airLift * (p.swingKind === 'smash' ? JUMP_PX.smash : JUMP_PX.serve));
}

/** Metres run per step of the six-step run cycle. */
const RUN_STEP = 0.3;

/**
 * The five drawn views (ticket 45). With side, back3 and front3 mirrored they face eight directions: back is
 * away from the camera (up the screen), front toward it, side in profile, the others three-quarter.
 */
export type View = 'back' | 'front' | 'side' | 'back3' | 'front3';
/** Screen compass sector (0 = right, then clockwise in 45° steps, 6 = up) → view, mirrored or not. */
const SECTOR_VIEW: [View, boolean][] = [
  ['side', false], ['front3', false], ['front', false], ['front3', true],
  ['side', true], ['back3', true], ['back', false], ['back3', false],
];
/** Running slower than this (m/s) counts as standing: the player turns back to face the net. */
const FACE_SPEED = 0.6;
/** A new direction only takes over once the run is this far (radians) from the middle of the old one... */
const FACE_HOLD = Math.PI / 6;
/** ...and has lasted this long (seconds), so a quick wiggle doesn't flip the body round. */
const FACE_MIN_T = 0.08;
/** Below this speed (m/s) a run away from the net is a backpedal, still facing the net. */
const TURN_AWAY_SPEED = 3.2;
/** Per player: the direction shown (-1: squared up to the net), and a new one waiting to take over since `t`. */
const faceMemo = new WeakMap<Player, { k: number; next: number; t: number }>();

/**
 * Which way a player running freely faces (screen compass sector, 0 = right, 6 = up), or null to stay squared
 * up to the net. From their direction on the court (+y runs toward the near baseline, down the screen): on
 * screen the depth is foreshortened, which would make nearly every run look sideways. A change of direction
 * has to last a moment before the body turns, and only a real run away from the net turns the player's back
 * on it.
 */
export function runSector(p: Player, time: number): number | null {
  const speed = Math.hypot(p.vx, p.vy);
  const ang = Math.atan2(p.vy, p.vx);
  let k = ((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8;
  const away = p.side === NEAR ? k >= 1 && k <= 3 : k >= 5 && k <= 7;
  if (away && speed < TURN_AWAY_SPEED) k = -1; // backpedalling
  let m = faceMemo.get(p);
  if (!m) faceMemo.set(p, (m = { k, next: k, t: time }));
  if (k === m.k) m.next = k;
  else {
    const d = m.k < 0 || k < 0 ? Math.PI : Math.abs(((ang - (m.k * Math.PI) / 4 + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
    if (d >= FACE_HOLD) {
      if (m.next !== k) { m.next = k; m.t = time; }
      if (time - m.t >= FACE_MIN_T) m.k = k;
    }
  }
  return m.k < 0 ? null : m.k;
}

/**
 * Is this swing played in profile (ticket 46), and facing left? Decided once, as the swing starts: a player
 * running sideways when it starts swings sideways, a player squared up to the net swings facing it. Null for
 * swings facing the net (and always for serves).
 */
const swingMemo = new WeakMap<Player, { start: number; mirror: boolean | null }>();
export function swingSide(p: Player, game: Game): boolean | null {
  if (p.swingKind === 'serve') return null;
  const start = Math.round((game.time - p.stateT) * 1000);
  const m = swingMemo.get(p);
  if (m && Math.abs(m.start - start) <= 1) return m.mirror;
  const k = faceMemo.get(p)?.k;
  const mirror = Math.hypot(p.vx, p.vy) > FACE_SPEED && (k === 0 || k === 4) ? k === 4 : null;
  swingMemo.set(p, { start, mirror });
  return mirror;
}

/** How long a stroke's finish shows on after the swing has ended, unless the player runs off. */
export const FINISH_T = 0.12;

/** Which view and sheet frame a player shows right now, and whether the frame is mirrored to face left. */
export function animFrame(p: Player, game: Game): { view: View; pose: string; mirror: boolean } {
  const net: View = p.side === NEAR ? 'back' : 'front';
  const at = (pose: string, view: View = net, mirror = p.lefty) => ({ view, pose, mirror });
  const sc = game.score;
  if (game.phase === 'over' && sc.winner !== null) {
    if (sc.winner === p.side) return at(['victory0', 'victory1', 'victory2', 'victory1'][Math.floor(game.time * 8) % 4]);
    return at(Math.floor(game.time * 1.5) % 2 ? 'defeat1' : 'defeat0');
  }
  if (p.state === 'hit') return at('hit');
  // Diving (ticket 45): in profile, launched low and then flat out; on landing the belly glide, then up on the
  // knees and back on the feet.
  if (p.state === 'dive') return at(p.stateT / TUNE.diveTime < 0.3 ? 'diveA' : 'diveB', 'side', p.diveDir < 0);
  if (p.state === 'down') {
    const t = p.stateT;
    const pose = t < TUNE.diveSlideTime + 0.15 ? 'belly' : t < TUNE.downTime + TUNE.getupTime * 0.4 ? 'kneel' : 'rise';
    return at(pose, 'side', p.diveDir < 0);
  }
  // Swings on the run sideways are played in profile (ticket 46).
  const prof = p.state === 'swing' ? swingSide(p, game) : null;
  const sideAt = (pose: string) => at(pose, 'side', prof === true);
  // Jumps: up with the arm high, knees tucked at the top, legs reaching down, then a squat on landing.
  if (p.airT >= 0) {
    if (p.swingKind === 'serve') return at('reach');
    const u = p.airT / p.airDur;
    const pose = u < 0.35 ? 'jump0' : u < 0.7 ? 'jump1' : 'jump2';
    return prof === null ? at(pose) : sideAt(pose);
  }
  if (p.landT >= 0) {
    const early = p.landT < TUNE.landTime * 0.6;
    return prof === null ? at(early ? 'land' : 'crouch') : sideAt(early ? 'land' : 'rise');
  }
  if (p.state === 'serveReady') return at('serve0');
  if (p.state === 'serveToss') return at(p.stateT < 0.08 ? 'toss0' : game.ball.vz > 0 ? 'toss1' : 'toss2');
  const running = Math.hypot(p.vx, p.vy) > FACE_SPEED;
  if (p.state === 'swing' && prof !== null && p.swingKind !== 'smash') {
    // In profile: the volley punches and the stretch reaches with the contact frame.
    const kind = p.swingKind === 'back' ? 'back' : 'fore', t = p.stateT / TUNE.swingTime;
    if (p.swingKind === 'volley' || p.lunge) return sideAt(`${kind}0`);
    return sideAt(`${kind}${t < 0.3 ? 0 : t < 0.7 ? 1 : 2}`);
  }
  if (p.state === 'swing') {
    const back = p.swingKind === 'back';
    if (p.lunge) return at(back ? 'lungeB' : 'lungeF');
    const t = p.stateT / TUNE.swingTime;
    if (p.swingKind === 'volley') { if (t < 0.75) return at('fore0'); }
    // Groundstrokes: contact, the follow-through sweeping across, then the finish over the far shoulder.
    else if (p.swingKind === 'fore' || back) return at(`${back ? 'back' : 'fore'}${t < 0.3 ? 0 : t < 0.7 ? 1 : 2}`);
  }
  // The finish holds a moment after the swing, unless the player is already running off.
  if (p.state === 'idle' && p.prev === 'swing' && p.stateT < FINISH_T && !running && (p.swingKind === 'fore' || p.swingKind === 'back') && !p.lunge) {
    const was = swingMemo.get(p)?.mirror ?? null;
    return was === null ? at(`${p.swingKind}2`) : at(`${p.swingKind}2`, 'side', was);
  }
  if (p.sliding) return at('slide');
  if (p.preparing && !running) {
    // Readied or charging: the racket taken back on the side the ball is coming to (a high ball keeps the
    // old crouch, the racket cocked overhead).
    if (game.ball.z > 2.3) return at(p.state === 'charging' ? 'crouch' : 'idle0');
    return at((game.ball.x - p.x) * p.fhSign >= 0 ? 'foreW' : 'backW');
  }
  if (running) {
    const step = `run${Math.floor(p.animDist / RUN_STEP) % 6}`;
    const k = runSector(p, game.time);
    if (p.preparing) {
      // Racket ready: squared up to the net, unless running sideways, then in profile with the racket back.
      if (k === 0 || k === 4) return at(`w${step}`, 'side', k === 4);
      return at(step);
    }
    if (k === null) return at(step);
    const [view, mirror] = SECTOR_VIEW[k];
    return at(step, view, view === 'back' || view === 'front' ? p.lefty : mirror);
  }
  faceMemo.delete(p);
  // Standing in play: bouncing lightly on the toes, partners out of step.
  if (game.phase === 'rally' || game.phase === 'serve') return at(`idle${Math.floor(game.time * 3 + p.idx * 0.5) % 2}`);
  return at('idle0');
}
/** The frame name alone (the view and mirroring aside). */
export const animPose = (p: Player, game: Game) => animFrame(p, game).pose;

/** Blink rates (flashes per second) while preparing a shot: readied, charging, fully charged. */
export const BLINK_HZ = { ready: 4, charging: 8, full: 15 };

/**
 * Is the player drawn in the white flash palette this frame? Preparing a shot makes the sprite blink, and the
 * blink speed shows the state. The phase follows the time in the state, so the first frame of a press flashes.
 */
export function chargeFlash(p: Player) {
  if (!p.preparing) return false;
  const hz = p.state === 'ready' ? BLINK_HZ.ready : p.charge() >= 1 ? BLINK_HZ.full : BLINK_HZ.charging;
  return Math.floor(p.stateT * hz * 2) % 2 === 0;
}

function drawPlayer(g: CanvasRenderingContext2D, p: Player, cam: number, game: Game) {
  const { view, pose, mirror } = animFrame(p, game);
  const f = SHEET.frames[`${view}/${p.char.style}/${pose}`];
  const fx = Math.round(px(p.x, p.y)), fy = Math.round(py(p.y)) - cam;
  // In a jump the body rises off its shadow and comes back down (the shadow stays on the court).
  const ox = fx - SHEET.anchor.x, oy = fy - SHEET.anchor.y - jumpLift(p);
  const flash = chargeFlash(p);
  const body = () => g.drawImage(frameCanvas(view, p.char.style, pose, p.char.pal, mirror, flash), ox, oy);
  if (!f || pose.startsWith('defeat')) { body(); return; }
  if (f.flat) { drawFlat(g, p, f, view, pose, mirror, ox, oy); return; }
  const mirrorX = (x: number) => (mirror ? f.bodyW - 1 - x : x);
  if (pose.startsWith('victory') || pose === 'hit') { // racket held up high in the raised hand (flung out when hit)
    const ux = mirrorX(f.up.x);
    const tilt = pose === 'hit' ? 50 : 15;
    body();
    drawRacket(g, ox + f.bodyX + ux, oy + f.bodyY + f.up.y, ux > f.bodyW / 2 ? tilt : -tilt);
    return;
  }
  const rp: { hx: number; hy: number; a: number; side?: number } = bakedRacket(p, f) ? bakedPose(p, game, f) : racketPose(p, game, f, view === 'back');
  const mid = (f.bodyW - 1) / 2;
  let hx = rp.hx, a = rp.a, side = rp.side ?? (hx > mid ? 1 : -1);
  if (mirror) { hx = mirrorX(hx); a = -a; side = -side; } // mirror the racket along with the frame
  const racket = () => drawRacket(g, ox + f.bodyX + hx, oy + f.bodyY + rp.hy, a);
  // A racket on the far side of the body from the camera goes under the sprite, so the body hides it. In
  // profile the racket is in the near hand, in front of the body.
  // In profile the racket is in the near hand, in front, except when it points up and back over the head.
  const behind = view === 'side' ? rp.a > -90 && rp.a < -5 : racketBehind(view === 'back' || view === 'back3', side, a);
  if (behind) { racket(); body(); } else { body(); racket(); }
}

/** Frames that carry their own racket angle (`ra`): the turned views and the stroke steps (not a volley's punch). */
function bakedRacket(p: Player, f: FrameInfo) {
  return f.ra !== undefined && !(p.state === 'swing' && p.swingKind === 'volley');
}
/** The racket as the frame bakes it, with the charge wobble while it waits wound up. */
function bakedPose(p: Player, game: Game, f: FrameInfo) {
  const wob = p.state === 'charging' && p.charge() >= 1 ? Math.sin(game.time * 40) * 6 : 0;
  return { hx: f.fh.x, hy: f.fh.y, a: f.ra! + wob };
}

/** How long the "!" bubble shows over a player hit by the ball (ticket 41). */
export const BUBBLE_T = 1.0;
const BUBBLE = [
  '.kkkkkk.',
  'kwwwwwwk',
  'kwwkkwwk',
  'kwwkkwwk',
  'kwwkkwwk',
  'kwwwwwwk',
  'kwwkkwwk',
  'kwwwwwwk',
  '.kkkkkk.',
  '..kwk...',
  '..kk....',
];
let bubbleCv: HTMLCanvasElement | null = null;
/**
 * A white speech bubble with a black "!" beside the head of a player hit by the ball. It pops up a couple of
 * pixels on its first frames, and its tail points down at the head.
 */
function drawBubble(g: CanvasRenderingContext2D, p: Player, cam: number) {
  if (!bubbleCv) {
    bubbleCv = document.createElement('canvas');
    bubbleCv.width = BUBBLE[0].length;
    bubbleCv.height = BUBBLE.length;
    const c = bubbleCv.getContext('2d')!;
    BUBBLE.forEach((r, y) => [...r].forEach((ch, x) => {
      if (ch === '.') return;
      c.fillStyle = ch === 'k' ? '#000000' : '#f8f8f8';
      c.fillRect(x, y, 1, 1);
    }));
  }
  const fx = Math.round(px(p.x, p.y)), fy = Math.round(py(p.y)) - cam;
  const pop = p.stateT < 0.06 ? 2 : p.stateT < 0.12 ? 1 : 0;
  g.drawImage(bubbleCv, fx + 4, fy - 34 + pop);
}

/**
 * A player diving or lying on the court (tickets 40, 45), in profile. The frame is drawn diving toward +x and
 * mirrored for a dive to the left. In the air the body rises and falls in a low arc while the shadow stays on
 * the ground; the racket points straight out from the outstretched hand.
 */
function drawFlat(g: CanvasRenderingContext2D, p: Player, f: FrameInfo, view: View, pose: string, mirror: boolean, ox: number, oy: number) {
  const u = Math.min(1, p.stateT / TUNE.diveTime);
  const lift = p.state === 'dive' ? Math.round(Math.sin(Math.PI * u) * 6) : 0;
  g.drawImage(frameCanvas(view, p.char.style, pose, p.char.pal, mirror), ox, oy - lift);
  const hand = f.bodyX + f.fh.x;
  drawRacket(g, ox + (mirror ? SHEET.frameW - 1 - hand : hand), oy - lift + f.bodyY + f.fh.y, mirror ? -90 : 90);
}

/**
 * Is the racket on the far side of the player's body, as seen by the camera?
 * Screen-up is toward the far baseline, so a racket pointing up is away from the camera for both players:
 * in front of the near player (who shows us their back) and behind the far player (who faces us).
 * The near player's follow-through also wraps across the front of the body to the other hip, which points
 * down-screen but is still in front of them, so it goes under the sprite too.
 */
function racketBehind(near: boolean, handSide: number, deg: number) {
  const a = (deg * Math.PI) / 180;
  if (Math.cos(a) > 0.2) return true;
  return near && handSide * Math.sin(a) < -0.2;
}

/** Racket geometry, in pixels along the handle from the hand: grip length, head centre and head radii. */
const RACKET = { grip: 4, reach: 8, ru: 3.6, rv: 2.8 };

/**
 * A face-sized racket at any angle: a grip from the hand, then an elliptical head with a one-pixel dark
 * frame (any head pixel next to a non-head pixel) and checkerboard strings in two tones.
 */
function drawRacket(g: CanvasRenderingContext2D, ox: number, oy: number, deg: number) {
  const a = (deg * Math.PI) / 180;
  const dx = Math.sin(a), dy = -Math.cos(a);
  const { grip, reach, ru, rv } = RACKET;
  g.fillStyle = P.grip;
  for (let t = 1; t <= grip; t++) g.fillRect(Math.round(ox + dx * t), Math.round(oy + dy * t), 1, 1);
  const cx = Math.round(ox + dx * reach), cy = Math.round(oy + dy * reach);
  const inHead = (xx: number, yy: number) => {
    const u = xx * dx + yy * dy, v = -xx * dy + yy * dx;
    return (u * u) / (ru * ru) + (v * v) / (rv * rv) <= 1;
  };
  const R = Math.ceil(ru) + 1;
  for (let yy = -R; yy <= R; yy++)
    for (let xx = -R; xx <= R; xx++) {
      if (!inHead(xx, yy)) continue;
      const rim = !inHead(xx - 1, yy) || !inHead(xx + 1, yy) || !inHead(xx, yy - 1) || !inHead(xx, yy + 1);
      g.fillStyle = rim ? P.frame : (xx + yy) & 1 ? P.stringsDark : P.strings;
      g.fillRect(cx + xx, cy + yy, 1, 1);
    }
}

// ───────────────────────────── court gimmicks (ticket 26) ─────────────────────────────

/**
 * A pinball bumper (ticket 44): rim lights chase round while it waits; when the ball bounces off, it flashes
 * white, the cap sinks in and a ring spreads out across the floor.
 */
function drawBumper(g: CanvasRenderingContext2D, u: Game['bumpers'][number], i: number, cam: number, t: number) {
  const x = Math.round(px(u.x, u.y)), y = Math.round(py(u.y)) - cam;
  const k = bumperLook(t, u.flash, i * 0.25);
  if (k.ring) { // the ring, an ellipse outline on the floor, thinning out as it spreads
    const rx = k.ring, ry = Math.max(2, Math.round(k.ring / 2));
    g.fillStyle = k.ring > 9 ? 'rgba(248,248,72,0.45)' : '#f8f848';
    for (let a = 0; a < 32; a++) {
      if (k.ring > 9 && a % 2) continue;
      const th = (a / 32) * Math.PI * 2;
      g.fillRect(Math.round(x + Math.cos(th) * rx), Math.round(y - 1 + Math.sin(th) * ry), 1, 1);
    }
  }
  const top = y - 7 + k.press;
  g.fillStyle = '#202028'; // foot and metal rim
  g.fillRect(x - 3, y, 7, 1);
  g.fillStyle = '#585868';
  g.fillRect(x - 4, y - 1, 9, 1);
  g.fillStyle = '#a0a0b0';
  g.fillRect(x - 3, y - 1, 2, 1);
  g.fillStyle = k.lit ? '#f8f8f8' : '#c05020'; // body: darker below, bright on top
  g.fillRect(x - 4, top + 3, 9, y - 1 - (top + 3));
  g.fillStyle = k.lit ? '#f8f8f8' : '#f87838';
  g.fillRect(x - 3, top + 1, 7, 2);
  g.fillRect(x - 4, top + 2, 9, 1);
  g.fillStyle = k.lit ? '#f8f8f8' : '#f8d048'; // cap
  g.fillRect(x - 2, top, 5, 2);
  g.fillStyle = '#ffffff';
  g.fillRect(x - 1, top, 1, 1);
  // Rim lights round the front: left, front-left, front-right, right.
  const lights: [number, number][] = [[-4, top + 3], [-2, y - 3], [2, y - 3], [4, top + 3]];
  lights.forEach(([dx, ly], j) => {
    g.fillStyle = k.lit || j === k.light ? '#f8f848' : '#802818';
    g.fillRect(x + dx, ly, 1, 1);
  });
}

let nightCv: HTMLCanvasElement | null = null;
/** Night court: everything is dark except floodlight pools, the players and the glowing ball. */
function drawNight(g: CanvasRenderingContext2D, game: Game, cam: number, camX: number) {
  if (!nightCv) [nightCv] = canvas(VIEW, VIEW);
  const n = nightCv.getContext('2d')!;
  n.globalCompositeOperation = 'source-over';
  n.clearRect(0, 0, VIEW, VIEW);
  n.fillStyle = 'rgba(4,8,28,0.62)';
  n.fillRect(0, 0, VIEW, VIEW);
  n.globalCompositeOperation = 'destination-out';
  const hole = (x: number, y: number, rx: number, ry: number, a: number) => {
    n.fillStyle = `rgba(0,0,0,${a})`;
    n.beginPath();
    n.ellipse(Math.round(x) - camX, Math.round(y), rx, ry, 0, 0, Math.PI * 2);
    n.fill();
  };
  // Floodlights over each half, flickering very slightly.
  const fl = 0.55 + Math.sin(game.time * 23) * 0.02;
  for (const yw of [HALF - 6, HALF + 6]) hole(CX, py(yw) - cam, 96 * sAt(yw), 26 * sAt(yw), fl);
  for (const p of game.players) hole(px(p.x, p.y), py(p.y) - cam - 8, 10, 13, 0.8);
  const b = game.ball;
  if (b.visible) { const r = 5 + (ballPx || BALL_MIN) / 2; hole(px(b.x, b.y), py(b.y, b.z) - cam, r, r, 1); }
  g.drawImage(nightCv, camX, 0);
}

// ───────────────────────────── court staff and crowd ─────────────────────────────

/** Screen x distance from a figure at world (x, y) to the ball, for eyes that follow it (null: no ball). */
function ballDx(game: Game, x: number, y: number) {
  const b = game.ball;
  return b.visible ? px(b.x, b.y) - px(x, y) : null;
}

/** A ball kid (ticket 43): waiting crouched by the post, running out, stooping, running back with the ball up. */
function drawKid(g: CanvasRenderingContext2D, k: Game['kids'][number], i: number, cam: number, game: Game) {
  const x = Math.round(px(k.x, k.y)), y = Math.round(py(k.y)) - cam;
  const pose = kidPose(k, game.time, ballDx(game, k.x, k.y), i * 1.7);
  g.drawImage(staffCanvas(pose, KID_PALS[i % KID_PALS.length]), x - STAFF_AX, y - STAFF_AY);
}

/** A line judge (ticket 43): seated, watching the ball; on an out call, up with the arm out toward the court. */
function drawJudge(g: CanvasRenderingContext2D, j: Game['judges'][number], i: number, cam: number, game: Game) {
  const x = Math.round(px(j.x, j.y)), y = Math.round(py(j.y)) - cam;
  const pose = judgePose(j.call, j.x > 0 ? -1 : 1, game.time, ballDx(game, j.x, j.y), 0.9 + i * 1.3);
  g.drawImage(staffCanvas(pose, JUDGE_PALS[i % JUDGE_PALS.length]), x - STAFF_AX, y - STAFF_AY);
}

interface Dot { x: number; y: number; c: string; skin: string; hair: string; ph: number }
/** Seats: rows of spectators behind the far baseline and along both sidelines. */
const crowdCache = new Map<string, { dots: Dot[]; h: number; side: { r: number; w: number }[] }>();

/** The crowd as live pixels: watching the ball, fidgeting, jumping and clapping while they cheer. */
function drawCrowd(g: CanvasRenderingContext2D, game: Game, cam: number) {
  const look = game.opts.court.look;
  if (look.stands !== 'crowd') return;
  const h = Math.floor(yToRow(-5)) - 3;
  let c = crowdCache.get(game.opts.court.id);
  if (!c) {
    let seed = 11;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const cols = ['#f8d878', '#e86848', '#68a8f8', '#f8f8f8', '#a8e070', '#f8a8c8'];
    const dots: Dot[] = [];
    const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
    const dot = (x: number, y: number) => dots.push({ x, y, c: pick(cols), skin: pick(CROWD_SKIN), hair: pick(CROWD_HAIR), ph: rnd() * 6.28 });
    for (let y = 2; y < h - 1; y += 3)
      for (let x = (y % 2) * 2; x < WORLD_W; x += 4) dot(x, y);
    // Side seats fill the strip between the screen edge and the apron.
    const side: { r: number; w: number }[] = [];
    for (let r = h + 4; r < WORLD_H; r++) {
      const y = rowToY(r);
      if (y > L + 3) break;
      const w = Math.floor(CX - (DW + 3.4) * PXM * sAt(y)) - 3;
      if (w < 4) continue;
      side.push({ r, w });
      if (r % 3 === 0) for (let x = 1 + (r % 2) * 2; x + 2 < w; x += 4) { dot(x, r); dot(WORLD_W - 2 - x, r); }
    }
    crowdCache.set(game.opts.court.id, (c = { dots, h, side }));
  }
  g.fillStyle = look.standsBg;
  if (h - cam > 0) g.fillRect(0, -cam, WORLD_W, h);
  for (const s of c.side) {
    if (s.r < cam - 2 || s.r > cam + VIEW + 2) continue;
    g.fillStyle = look.standsBg;
    g.fillRect(0, s.r - cam, s.w, 1);
    g.fillRect(WORLD_W - s.w, s.r - cam, s.w, 1);
    g.fillStyle = look.wallTop; // rail in front of the seats
    g.fillRect(s.w, s.r - cam, 1, 1);
    g.fillRect(WORLD_W - s.w - 1, s.r - cam, 1, 1);
  }
  // Little people (ticket 43): hair, a face that turns to follow the ball, a shirt; back rows first, so each
  // row's heads sit in front of the shirts of the row behind.
  const t = game.time, cheer = game.cheerT > 0;
  const b = game.ball, bx = b.visible ? px(b.x, b.y) : null;
  const snap = Math.floor(t * 12);
  c.dots.forEach((d, i) => {
    if (d.y < cam - 4 || d.y > cam + VIEW + 2) return;
    const s = spectator(t, d.ph, cheer, bx === null ? null : bx - d.x);
    const y = d.y - s.up - cam;
    g.fillStyle = d.c;
    g.fillRect(d.x, y, 2, 2);
    g.fillStyle = d.hair;
    g.fillRect(d.x, y - 2, 2, 2);
    g.fillStyle = d.skin; // face: both pixels facing the court, one when turned (the other shows hair)
    if (s.look <= 0) g.fillRect(d.x, y - 1, 1, 1);
    if (s.look >= 0) g.fillRect(d.x + 1, y - 1, 1, 1);
    if (s.arms === 'up') {
      g.fillRect(d.x - 1, y - 2, 1, 2);
      g.fillRect(d.x + 2, y - 2, 1, 2);
    } else if (s.arms === 'clap') g.fillRect(d.x + (Math.floor(t * 12 + d.ph) & 1), y, 1, 1);
    if (cheer && hash(i, snap) < 0.004) { // a camera flash (ticket 44)
      g.fillStyle = '#ffffff';
      g.fillRect(d.x, y - 2, 2, 2);
      g.fillStyle = 'rgba(255,255,255,0.5)';
      g.fillRect(d.x - 1, y - 3, 4, 4);
    }
  });
}

// ───────────────────────────── HUD ─────────────────────────────

/** Between points: a panel with sets, games and the point score. */
function drawScorePanel(g: CanvasRenderingContext2D, game: Game, ink: string) {
  const sc = game.score;
  const [farName, nearName] = game.opts.names;
  const x = 22, y = 120, w = VIEW - 44;
  g.fillStyle = '#f8d048';
  g.fillRect(x, y, w, 23);
  g.fillStyle = '#0c1020';
  g.fillRect(x + 1, y + 1, w - 2, 21);
  const rows: [string, 0 | 1, string][] = [[nearName, NEAR, '#f8b848'], [farName, 0, '#b888f8']];
  rows.forEach(([name, s, col], i) => {
    const ry = y + 3 + i * 10;
    if (game.server === s) { g.fillStyle = '#e8f040'; g.fillRect(x + 3, ry + 2, 2, 2); }
    drawText(g, name.slice(0, 6), x + 7, ry, col);
    let cx = x + 44;
    for (const h of sc.history) { drawText(g, `${h[s]}`, cx, ry, '#8890b0'); cx += 8; }
    drawText(g, `${sc.games[s]}`, cx, ry, '#f8f8f8');
    const p = sc.pointText(s);
    drawTextOutlined(g, p, x + w - 4 - textWidth(p), ry, sc.tiebreak ? '#58b8f8' : '#f8d048', ink);
  });
}

function drawHud(g: CanvasRenderingContext2D, game: Game) {
  const ink = '#101018';
  const sc = game.score;
  const [farName, nearName] = game.opts.names;
  drawTextOutlined(g, `${nearName} ${sc.games[NEAR]}`, 3, 3, '#f8b848', ink);
  const right = `${sc.games[0]} ${farName}`;
  drawTextOutlined(g, right, VIEW - 3 - textWidth(right), 3, '#b888f8', ink);
  // sets won: little pips under the names
  g.fillStyle = '#f8d048';
  for (let i = 0; i < sc.sets[NEAR]; i++) g.fillRect(3 + i * 4, 10, 2, 2);
  for (let i = 0; i < sc.sets[0]; i++) g.fillRect(VIEW - 5 - i * 4, 10, 2, 2);
  const pl = sc.label(NEAR, nearName, farName);
  drawTextOutlined(g, pl, Math.round((VIEW - textWidth(pl)) / 2), 3, sc.tiebreak ? '#58b8f8' : '#f8f8f8', ink);
  if (game.gimmick === 'wind' && game.ball.wind) {
    const w = game.ball.wind, n = Math.max(1, Math.round(Math.abs(w) / 0.8));
    const t = `WIND ${(w < 0 ? '<' : '>').repeat(n)}`;
    drawTextOutlined(g, t, 3, 17, '#c8e8f8', ink);
  }
  if (game.serveKmhT > 0) {
    const t = `${game.serveKmh} KM/H`;
    drawTextOutlined(g, t, VIEW - 3 - textWidth(t), 11, '#c8e8f8', ink);
  }

  const markTop = drawServeMarker(g, game, ink);
  const near = game.players[game.serverIdx];
  if (game.showServeHint && near.side === NEAR && game.brains[near.idx] === null && (near.state === 'serveReady' || near.state === 'serveToss') &&
    Math.floor(game.time * 3) % 3 !== 0) {
    const t = near.state === 'serveReady' ? 'X OR Z: TOSS' : 'A/B/A+B AT THE TOP!';
    drawTextOutlined(g, t, Math.round((VIEW - textWidth(t)) / 2), Math.min(112, markTop - 9), '#f8f8f8', ink); // above the serve marker
  }

  if (game.phase === 'dead' && game.next && game.deadAge > 0.8 && game.msgs.length === 0) drawScorePanel(g, game, ink);
  drawMsgs(g, game, ink);
}

/** Screen position of a player's feet (the HUD is drawn without the camera transform). */
function feetOnScreen(game: Game, x: number, y: number) {
  return { x: Math.round(px(x, y)) - Math.round(game.camX), y: Math.round(py(y)) - Math.round(game.camY) };
}

/**
 * "1ST"/"2ND" and a bobbing down arrow over the server's head while they get ready and toss (ticket 39).
 * Returns the marker's top row (the screen height when there is none), so the serve hint can sit above it.
 */
function drawServeMarker(g: CanvasRenderingContext2D, game: Game, ink: string) {
  const sv = game.players[game.serverIdx];
  if (game.phase !== 'serve' || (sv.state !== 'serveReady' && sv.state !== 'serveToss')) return VIEW;
  const label = serveLabel(game.faults), col = SERVE_COLORS[label];
  const f = feetOnScreen(game, sv.x, sv.y);
  const m = serveMarkerLayout(f.y, Math.floor(game.time * 4) % 2, VIEW);
  drawTextOutlined(g, label, f.x - (textWidth(label) >> 1), m.labelY, col, ink);
  const rows = m.up ? [...ARROW_ROWS].reverse() : ARROW_ROWS;
  // Outlined like the font: the shape in ink, nudged around, then in colour on top.
  for (const [c, offs] of [[ink, [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1]]], [col, [[0, 0]]]] as const) {
    g.fillStyle = c;
    for (const [dx, dy] of offs) rows.forEach((w, i) => g.fillRect(f.x - (w >> 1) + dx, m.arrowY + i + dy, w, 1));
  }
  return m.top;
}

/** A message anchored beside a player's head, over an orange starburst (ticket 39). */
function drawAnchoredMsg(g: CanvasRenderingContext2D, game: Game, m: Msg & { at: { x: number; y: number } }, ink: string) {
  const f = feetOnScreen(game, m.at.x, m.at.y);
  const w = textWidth(m.text);
  const c = placeBeside(f.x, f.y - HEAD_MID, Math.max(w, 2 * STARBURST_R + 1), 2 * STARBURST_R + 1, VIEW);
  const r = Math.max(2, Math.round(STARBURST_R * Math.min(1, 0.5 + m.t / STARBURST_GROW / 2)));
  for (const p of starburst(r)) {
    g.fillStyle = p.core ? STARBURST_CORE : STARBURST_COLOR;
    g.fillRect(c.x + p.x, c.y + p.y, 1, 1);
  }
  drawTextOutlined(g, m.text, c.x - (w >> 1), c.y - 2, m.color, ink);
}

function drawDebug(g: CanvasRenderingContext2D, game: Game, cam: number, camX: number) {
  for (const p of game.players) {
    // sweet spot on both sides of the body, at the ideal contact depth
    g.fillStyle = 'rgba(80,255,80,0.8)';
    const sy = Math.round(py(p.y + 0.12 * p.front)) - cam;
    for (const s of [-1, 1]) {
      const a = Math.round(px(p.x + s * TUNE.sweetMin, p.y)), c = Math.round(px(p.x + s * TUNE.sweetMax, p.y));
      g.fillRect(Math.min(a, c), sy, Math.abs(c - a) + 1, 1);
    }
    g.fillStyle = 'rgba(255,80,80,0.5)';
    for (const rel of [-0.55, 0.8]) {
      const y = p.y + rel * p.front;
      const x0 = Math.round(px(p.x - TUNE.reach, y)), x1 = Math.round(px(p.x + TUNE.reach, y));
      g.fillRect(x0, Math.round(py(y)) - cam, x1 - x0, 1);
    }
  }
  // AI intent: contact point (magenta), body target (cyan), chosen shot
  for (const ai of game.brains) {
    if (!ai) continue;
    const p = game.players[ai.idx];
    const fy = Math.round(py(p.y)) - cam;
    const tag = `${ai.level.name[0]}${ai.netMode ? ' NET' : ''}${ai.choice ? ' ' + ai.choice.toUpperCase() : ''}`;
    drawText(g, tag, Math.round(px(p.x, p.y)) - 8, fy + 3, '#ff80ff');
    if (!ai.plan) continue;
    g.fillStyle = '#ff00ff';
    g.fillRect(Math.round(px(ai.plan.x, ai.plan.y)) - 1, Math.round(py(ai.plan.y)) - cam - 1, 3, 3);
    g.fillStyle = '#00ffff';
    g.fillRect(Math.round(px(ai.target.x, ai.target.y)), Math.round(py(ai.target.y)) - cam, 2, 1);
  }
  const b = game.ball;
  drawText(g, `Z${b.z.toFixed(1)} V${Math.hypot(b.vx, b.vy).toFixed(0)}`, camX + 2, 150, '#ffffff');
}

function drawMsgs(g: CanvasRenderingContext2D, game: Game, ink: string) {
  let y = 60;
  for (const m of game.msgs) {
    if (m.t > m.dur - 0.25 && Math.floor(m.t * 20) % 2) continue;
    if (m.at) { drawAnchoredMsg(g, game, m as Msg & { at: { x: number; y: number } }, ink); continue; }
    const scale = m.text.length > 8 ? 1 : 2;
    const pop = m.t < 0.08 ? -2 : 0;
    drawTextOutlined(g, m.text, Math.round((VIEW - textWidth(m.text, scale)) / 2), y + pop, m.color, ink, scale);
    y += 14;
  }
}
