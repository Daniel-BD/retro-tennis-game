# 29 — Online multiplayer

Status: done
Depends on: 20, 08

## Scope
- Peer-to-peer (WebRTC) with a small signalling server, or a relay.
- Deterministic lockstep or rollback netcode (the fixed 60 Hz step helps); needs deterministic randomness.
- Lobby / invite link.
Far-future; revisit after local 2P is solid.

## Implemented

- **Deterministic lockstep** (`src/net.ts`). The simulation now draws from a seedable RNG (`random()` in `config.ts`), and rendering and audio keep `Math.random`. Both peers seed it from the host's setup and exchange only packed controller input (3 numbers per frame).
  - The input delay is sized from the measured ping (`delayFor`, 3–12 frames).
  - Presses made while the link stalls are merged, never dropped. The game freezes with "WAITING FOR OPPONENT" rather than guessing.
- **Desync repair.** Every 30 frames the host sends a state hash. On a mismatch the guest asks for the host's full state, restores it and re-simulates the frames it had already run.
- **Transports** (`src/transport.ts`).
  - WebRTC data channel with no server of our own. The host's invite code or link (`#join=`, kept in the URL hash so it is never sent to a server) carries the offer, and the guest pastes back a reply code. Codes are deflated and base64url-encoded (~650 characters). Public STUN servers are used.
  - BroadcastChannel transport for trying it out in two tabs, and an in-memory pair for tests.
- **Screens** (`src/online.ts`). ONLINE sits in the main menu with host and join over the internet, host and join in two tabs, and player pick.
  - The lobby shows an HTML panel with the codes and copy buttons, plus ping and the opponent's character.
  - In a match the host plays at the bottom and the guest at the top. START opens "LEAVE?" because the opponent can't be paused.
  - After the result the host can call a rematch. If either side leaves, the other returns to the menu with "OPPONENT LEFT".
- **Tests:** `test/net.test.ts` checks that two peers stay frame-identical over a laggy link, stalling, desync repair, state round-trip and the codes.
- **Browser check:** two tabs were connected both over BroadcastChannel and over real WebRTC with pasted codes. A serve reached both sides with the same score, there were 0 resyncs, and leaving was handled on both sides.
- **Not done:** TURN relay. Players behind symmetric NAT may not connect without one.
