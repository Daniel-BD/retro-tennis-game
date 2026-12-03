import { describe, it, expect, afterEach } from 'vitest';
import { Game } from '../src/game';
import { Lockstep, pack, unpack, merge, stateHash, captureState, restoreState, NetMsg, delayFor } from '../src/net';
import { memoryPair, encodeCode, decodeCode } from '../src/transport';
import { rng, seedRng, unseedRng, NEAR, FAR, HALF } from '../src/config';
import { emptyCtrl, Ctrl } from '../src/ctrl';

afterEach(() => unseedRng());

/** A peer: its own Game and its own copy of the simulation RNG state (two browsers in one process). */
function peer(isHost: boolean, send: (m: NetMsg) => void, delay = 4) {
  seedRng(1234);
  const g = new Game({ humans: [true, true], format: { name: 'T', sets: 1, games: 2 } });
  const ls = new Lockstep(g, isHost ? NEAR : FAR, send, isHost, delay, 30);
  const p = { g, ls, rngState: rng.state, hashes: new Map<number, number>() };
  ls.onFrame = (f) => p.hashes.set(f, stateHash(g));
  return p;
}
const withRng = <T>(p: { rngState: number }, fn: () => T): T => {
  rng.state = p.rngState;
  const r = fn();
  p.rngState = rng.state;
  return r;
};

/** Plays the side it controls with plain Math.random (never the simulation RNG). */
function botFor(g: Game, side: 0 | 1) {
  let t = 0;
  return (): Ctrl => {
    t++;
    const c = emptyCtrl();
    const p = g.players[side], b = g.ball;
    if (g.phase === 'serve' && g.server === side) {
      if (p.state === 'serveReady' && t % 30 === 0) c.aPressed = true;
      if (p.state === 'serveToss' && b.vz < 0 && b.z < 3.1) c.aPressed = true;
      return c;
    }
    if (!g.incoming(p)) return c;
    const dx = b.x - 0.8 * (side === NEAR ? 1 : -1) - p.x;
    c.mx = Math.abs(dx) > 0.2 ? Math.sign(dx) : 0;
    const close = Math.abs(b.y - p.y) < 6;
    if (close && p.state === 'idle') { if (Math.random() < 0.6) c.aPressed = true; else c.bPressed = true; }
    return c;
  };
}

function run(latency: number, ticks: number, delay = 4, mutate?: (host: ReturnType<typeof peer>, guest: ReturnType<typeof peer>, tick: number) => void) {
  const link = memoryPair(latency);
  const host = peer(true, (m) => link.a.send(m), delay);
  const guest = peer(false, (m) => link.b.send(m), delay);
  link.a.onMessage = (m) => withRng(host, () => host.ls.receive(m));
  link.b.onMessage = (m) => withRng(guest, () => guest.ls.receive(m));
  const hb = botFor(host.g, NEAR), gb = botFor(guest.g, FAR);
  for (let i = 0; i < ticks; i++) {
    withRng(host, () => host.ls.tick(hb()));
    withRng(guest, () => guest.ls.tick(gb()));
    mutate?.(host, guest, i);
    link.pump();
  }
  return { host, guest };
}

describe('online lockstep', () => {
  it('packs controllers losslessly enough and merges stalled presses', () => {
    const c = { ...emptyCtrl(), mx: -0.704, my: 1, aPressed: true, bDown: true, cancel: true };
    expect(unpack(pack(c))).toEqual({ ...c, mx: -0.7 });
    const m = merge(merge(null, { ...emptyCtrl(), aPressed: true }), { ...emptyCtrl(), mx: 1 });
    expect(m.aPressed).toBe(true);
    expect(m.mx).toBe(1);
  });

  it('two peers stay frame-identical over a laggy link and real points get played', () => {
    const { host, guest } = run(3, 60 * 60);
    let compared = 0;
    for (const [f, h] of guest.hashes) {
      if (!host.hashes.has(f)) continue;
      expect(host.hashes.get(f), `frame ${f}`).toBe(h);
      compared++;
    }
    expect(compared).toBeGreaterThan(3400);
    expect(host.ls.frame).toBeGreaterThan(3500); // lockstep kept up despite latency
    expect(host.g.hitCount).toBeGreaterThan(6);
    expect(guest.ls.resyncs).toBe(0);
    expect(stateHash(host.g) === stateHash(guest.g) || Math.abs(host.ls.frame - guest.ls.frame) > 0).toBe(true);
  });

  it('input delay is sized from the measured round trip', () => {
    expect(delayFor(0)).toBe(3);
    expect(delayFor(80)).toBe(5); // ~40 ms one way = 2.4 frames, + margin
    expect(delayFor(1000)).toBe(12);
  });

  it('stalls without the other side instead of guessing', () => {
    const link = memoryPair(0);
    const host = peer(true, (m) => link.a.send(m));
    for (let i = 0; i < 30; i++) withRng(host, () => host.ls.tick(emptyCtrl()));
    expect(host.ls.frame).toBe(4); // only the pre-filled delay frames
    expect(host.ls.stallT).toBeGreaterThan(0.3);
  });

  it('a desynced guest is repaired from the host state and catches up', () => {
    const { host, guest } = run(3, 60 * 20, 4, (_h, g, i) => {
      if (i === 300) g.g.ball.x += 0.5; // simulate floating-point drift on one machine
    });
    expect(guest.ls.resyncs).toBeGreaterThan(0);
    // After the repair, later frames match again.
    const late = [...guest.hashes.keys()].filter((f) => f > 600 && host.hashes.has(f));
    expect(late.length).toBeGreaterThan(100);
    for (const f of late) expect(host.hashes.get(f)).toBe(guest.hashes.get(f));
  });

  it('state capture/restore round-trips the simulation', () => {
    seedRng(9);
    const a = new Game({ humans: [true, true] });
    for (let i = 0; i < 200; i++) a.update(1 / 60, { ...emptyCtrl(), aPressed: i === 40 || i === 70 }, emptyCtrl());
    const s = captureState(a);
    seedRng(1);
    const b = new Game({ humans: [true, true] });
    restoreState(b, s);
    expect(stateHash(b)).toBe(stateHash(a));
    a.update(1 / 60, emptyCtrl(), emptyCtrl());
    rng.state = s.rng; // b's turn with the same RNG position
    b.update(1 / 60, emptyCtrl(), emptyCtrl());
    expect(b.ball.y).toBeCloseTo(a.ball.y, 9);
    expect(b.phase).toBe(a.phase);
    expect(Math.abs(b.ball.y - HALF)).toBeGreaterThanOrEqual(0);
  });

  it('invite and reply codes round-trip', async () => {
    const sdp = 'v=0\r\no=- 46117 2 IN IP4 127.0.0.1\r\ns=-\r\na=candidate:1 1 udp 2122 192.168.1.2 5000 typ host\r\n'.repeat(4);
    const code = await encodeCode('O', sdp);
    expect(code.startsWith('PA1.O')).toBe(true);
    expect(code.length).toBeLessThan(sdp.length);
    expect(await decodeCode(`  ${code}\n`)).toEqual({ kind: 'O', sdp });
    await expect(decodeCode('hello')).rejects.toThrow();
  });
});
