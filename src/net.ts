// Online play (ticket 29): deterministic lockstep over a message transport.
// Both peers run the same Game with the same seed; only controller inputs cross the wire.
// The host also sends periodic state hashes; on a mismatch it ships its full state and the guest
// re-simulates the frames it already ran (so floating-point drift between browsers self-heals).
import { Game } from './game';
import { Ctrl, emptyCtrl } from './ctrl';
import { NEAR, FAR, Side, rng, seedRng } from './config';
import { Score } from './score';

export const NET_VERSION = 1;
export const DT = 1 / 60;

/** Input packed for the wire: axes ×100 as integers, then button bits. */
export type Packed = [number, number, number];
export const EMPTY: Packed = [0, 0, 0];

export function pack(c: Ctrl): Packed {
  const q = (v: number) => Math.max(-100, Math.min(100, Math.round(v * 100)));
  return [q(c.mx), q(c.my), (c.aPressed ? 1 : 0) | (c.bPressed ? 2 : 0) | (c.aDown ? 4 : 0) | (c.bDown ? 8 : 0) | (c.cancel ? 16 : 0)];
}

export function unpack(p: Packed): Ctrl {
  const b = p[2];
  return { mx: p[0] / 100, my: p[1] / 100, aPressed: !!(b & 1), bPressed: !!(b & 2), aDown: !!(b & 4), bDown: !!(b & 8), cancel: !!(b & 16) };
}

/** Fold several ticks of input into one frame without losing presses (used while the link stalls). */
export function merge(a: Ctrl | null, c: Ctrl): Ctrl {
  if (!a) return { ...c };
  return { mx: c.mx, my: c.my, aPressed: a.aPressed || c.aPressed, bPressed: a.bPressed || c.bPressed, aDown: c.aDown, bDown: c.bDown, cancel: a.cancel || c.cancel };
}

/** What a player picked in the lobby. */
export interface Pick { char: string; lefty: boolean }
export interface Setup { seed: number; format: number; court: string; host: Pick; guest: Pick; delay: number }

export type NetMsg =
  | { t: 'hello'; v: number; pick: Pick }
  | { t: 'start'; setup: Setup }
  | { t: 'in'; f: number; c: Packed }
  | { t: 'hash'; f: number; h: number }
  | { t: 'resync'; f: number }
  | { t: 'state'; f: number; s: NetState }
  | { t: 'ping'; at: number }
  | { t: 'pong'; at: number }
  | { t: 'bye' };

// ───────────────────────────── state ─────────────────────────────

/** Everything the simulation needs to continue exactly; cosmetic bits (messages, particles) are left out. */
export interface NetState { g: Record<string, unknown>; score: Record<string, unknown>; ball: Record<string, unknown>; players: Record<string, unknown>[]; rng: number }

const GAME_KEYS = [
  'phase', 'deadT', 'deadAge', 'faults', 'bounces', 'rally', 'longestRally', 'serveXSign', 'serverIdx', 'hitCount', 'time', 'frame',
  'hitstop', 'camY', 'camX', 'cheerT', 'smashMark', 'outMark', 'serveKmh', 'serveKmhT', 'showServeHint', 'stats', 'gameKey', 'nextSlot',
  'ownerKey', 'ownerIdx', 'kids', 'judges', 'marks', 'shake', 'flash',
];
const clone = <T>(x: T): T => (x === undefined ? x : JSON.parse(JSON.stringify(x)));

export function captureState(g: Game): NetState {
  const G = g as unknown as Record<string, unknown>;
  const gs: Record<string, unknown> = {};
  for (const k of GAME_KEYS) gs[k] = clone(G[k]);
  gs.walkTo = (G.walkTo as { p: { idx: number }; x: number; y: number }[] | null)?.map((w) => ({ i: w.p.idx, x: w.x, y: w.y })) ?? null;
  const { surf: _s, ...ball } = g.ball as unknown as Record<string, unknown>;
  return {
    g: gs,
    score: clone({ ...(g.score as unknown as Record<string, unknown>), format: undefined }),
    ball: clone(ball),
    players: g.players.map((p) => { const { char: _c, mod: _m, ...rest } = p as unknown as Record<string, unknown>; return clone(rest); }),
    rng: rng.state,
  };
}

export function restoreState(g: Game, s: NetState) {
  const G = g as unknown as Record<string, unknown>;
  for (const k of GAME_KEYS) G[k] = clone(s.g[k]);
  const walk = s.g.walkTo as { i: number; x: number; y: number }[] | null;
  G.walkTo = walk ? walk.map((w) => ({ p: g.players[w.i], x: w.x, y: w.y })) : null;
  const fmt = g.score.format;
  Object.assign(g.score as Score, clone(s.score), { format: fmt });
  Object.assign(g.ball, clone(s.ball));
  g.players.forEach((p, i) => Object.assign(p, clone(s.players[i])));
  g.next = g.phase === 'dead' ? () => g.startPoint() : null;
  rng.state = s.rng;
}

/** Cheap fingerprint of the parts of the state that matter, rounded so tiny drift is caught quickly. */
export function stateHash(g: Game): number {
  const b = g.ball;
  const nums = [b.x, b.y, b.z, b.vx, b.vy, b.vz, ...g.players.flatMap((p) => [p.x, p.y]), ...g.score.pts, ...g.score.games, ...g.score.sets, g.hitCount, rng.state];
  let h = 2166136261;
  for (const n of nums) {
    h ^= Math.round(n * 1000) | 0;
    h = Math.imul(h, 16777619);
  }
  return (h ^ g.phase.length) >>> 0;
}

// ───────────────────────────── lockstep ─────────────────────────────

export class Lockstep {
  frame = 0; // next frame to simulate
  delay: number;
  private nextIn: number; // next frame we will send our input for
  private local = new Map<number, Packed>();
  private remote = new Map<number, Packed>();
  private pending: Ctrl | null = null;
  private hashes = new Map<number, number>();
  private hostHashes = new Map<number, number>();
  stallT = 0; // seconds waiting for the other side
  resyncs = 0;
  rtt = 0; // round trip in ms, from pings
  private pingT = 0;
  /** Called after each simulated frame (for tests / stats). */
  onFrame?: (f: number) => void;

  constructor(
    public game: Game,
    public side: Side, // which side this peer controls
    public send: (m: NetMsg) => void,
    public isHost: boolean,
    delay = 4,
    public hashEvery = 30,
  ) {
    this.delay = delay;
    // The first `delay` frames run on empty input for both, so nobody waits at the start.
    for (let f = 0; f < delay; f++) { this.local.set(f, EMPTY); this.remote.set(f, EMPTY); }
    this.nextIn = delay;
  }

  /** One 60 Hz tick: queue this peer's input, then simulate every frame both inputs are known for (up to 2). */
  tick(c: Ctrl, now = 0): number {
    this.pending = merge(this.pending, c);
    if (this.nextIn <= this.frame + this.delay) {
      const p = pack(this.pending);
      this.pending = null;
      this.local.set(this.nextIn, p);
      this.send({ t: 'in', f: this.nextIn, c: p });
      this.nextIn++;
    }
    let ran = 0;
    while (ran < 2 && this.local.has(this.frame) && this.remote.has(this.frame)) {
      this.step(this.frame);
      this.frame++;
      ran++;
    }
    this.stallT = ran ? 0 : this.stallT + DT;
    this.pingT += DT;
    if (this.pingT > 1) { this.pingT = 0; this.send({ t: 'ping', at: now }); }
    return ran;
  }

  private ctrls(f: number): [Ctrl, Ctrl] {
    const mine = unpack(this.local.get(f)!), theirs = unpack(this.remote.get(f)!);
    // Game.update takes (near player's controller, far player's controller).
    return this.side === NEAR ? [mine, theirs] : [theirs, mine];
  }

  private step(f: number) {
    const [near, far] = this.ctrls(f);
    this.game.update(DT, near, far);
    this.game.replayReady = null; // no pausing for replays online
    if (f % this.hashEvery === 0) {
      const h = stateHash(this.game);
      this.hashes.set(f, h);
      if (this.isHost) this.send({ t: 'hash', f, h });
      else this.check(f);
    }
    // Forget old history (keep enough to re-simulate after a resync).
    this.local.delete(f - 600);
    this.remote.delete(f - 600);
    this.hashes.delete(f - 600);
    this.onFrame?.(f);
  }

  /** Guest: compare our hash for frame f with the host's. */
  private check(f: number) {
    const mine = this.hashes.get(f), theirs = this.hostHashes.get(f);
    if (mine === undefined || theirs === undefined) return;
    this.hostHashes.delete(f);
    if (mine !== theirs) this.send({ t: 'resync', f });
  }

  receive(m: NetMsg, now = 0) {
    switch (m.t) {
      case 'in': this.remote.set(m.f, m.c); break;
      case 'hash': this.hostHashes.set(m.f, m.h); this.check(m.f); break;
      case 'resync':
        // Host: send our state as of the start of our current frame.
        if (this.isHost) this.send({ t: 'state', f: this.frame, s: captureState(this.game) });
        break;
      case 'state': this.applyState(m.f, m.s); break;
      case 'ping': this.send({ t: 'pong', at: m.at }); break;
      case 'pong': this.rtt = now - m.at; break;
    }
  }

  /** Guest: take the host's state at frame f, then replay the frames we already ran past it. */
  private applyState(f: number, s: NetState) {
    this.resyncs++;
    restoreState(this.game, s);
    const upTo = this.frame;
    this.frame = f;
    while (this.frame < upTo && this.local.has(this.frame) && this.remote.has(this.frame)) {
      const [near, far] = this.ctrls(this.frame);
      this.game.update(DT, near, far);
      this.frame++;
    }
  }
}

/** Input delay in frames for a measured round trip: half the RTT one way, plus two frames of margin. */
export const delayFor = (rttMs: number) => Math.max(3, Math.min(12, Math.ceil(rttMs / 2 / (1000 / 60)) + 2));

/** Both peers build the identical match from the host's setup. */
export function seedFor(setup: Setup) { seedRng(setup.seed); }
export const sides = (isHost: boolean): Side => (isHost ? NEAR : FAR);
export { emptyCtrl };
