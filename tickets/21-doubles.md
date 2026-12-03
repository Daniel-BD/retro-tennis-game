# 21 — Doubles

Status: done
Depends on: 10, 13

## Scope
- 2v2 with AI partner(s); doubles sidelines (already drawn) in play.
- Serve/receive positions and rotation, partner at the net or baseline formations.
- Partner AI: cover its half, call "mine", avoid collisions.
- Human + AI vs AI first; 2 humans + 2 AI later.

## Implemented

- `Game.players` holds `[far0, near0, far1, near1]` in doubles. Each player has `idx` and `slot`, and brains, characters and handedness are per player. Human controllers are assigned near side first, so P1 is always at the bottom.
- Serve rotation: each team alternates which partner serves its service games. The receiver is the partner covering the half the serve goes to. Formation: the server's partner starts at the net and the receiver's partner on the service line.
- Rally shots use the doubles sidelines; serves still use the singles boxes.
- Shot ownership (`Game.shotOwner`): two CPUs take whoever is closer to where the ball arrives. Next to a human, the CPU partner only claims balls on its own half and sometimes calls "MINE!".
- The CPU keeps its half in doubles, and the server's partner plays at the net. Teammates are pushed apart so they never overlap.
- Exhibition modes: DOUBLES 1P (you + CPU vs 2 CPU), DOUBLES CO-OP (P1 + P2 vs 2 CPU) and DOUBLES 2P VS (P1 + CPU vs P2 + CPU). Partners are random CPU characters.
- Tests in `test/doubles.test.ts`: four-player setup, controller assignment, serve rotation through all four players in a CPU match with every player hitting, and alleys counting as in.
