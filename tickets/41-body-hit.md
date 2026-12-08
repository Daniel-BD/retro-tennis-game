# 41 — Getting hit by the ball

Status: todo
Depends on: 34

## Original
The ball flies straight into a player who doesn't swing:
1. **Impact:** the player flinches into a stiff, startled pose. They are nudged a few pixels backwards, away from where the ball came from.
2. **"!" bubble:** an exclamation-mark speech bubble pops up beside their head and stays for about a second.
3. **The ball dies:** it drops at their feet and dribbles a little. It doesn't carry on.
4. **Point:** goes straight to the hitter. The clip ends on "GAME".

## Now
There is no collision between the ball and a player's body: the ball passes through people.

## Scope
- **Collision:** while the ball is in play, it hits a player on the receiving team if it overlaps their body.
  - The body is roughly ±0.35 m sideways, ±0.3 m in depth, and from the ground to about 1.7 m high. Tune it against the sprite (ticket 34).
  - It applies before or after the bounce, and to a serve hitting the receiver before it bounces. That matches real tennis: you lose the point even if the ball was going out.
  - In doubles, either player of the receiving team can be hit, including the server's partner at the net.
  - The hitter's own team is never hit by the ball they just struck.
- **Order:** a player who is readied or charging, with the ball in their reach box, hits it normally (`checkHit` runs first). The body hit applies when the ball isn't played: no shot readied, mid-swing at the wrong moment, or the ball straight at the body outside the swing window.
- **Outcome:**
  - The point goes to the hitter's team, counted as a winner in the stats.
  - A short hitstop, a "bonk" sound and a small screen shake.
  - A centred banner isn't needed: the bubble tells the story, and score and game banners work as usual.
- **Knockback:**
  - The player is pushed about 0.5–1 m along the ball's direction over about 0.2 s, then stands dazed until the point ends.
  - New `hit` pose (stiff, startled) for both facings and all head styles, drawn with ticket 34.
- **"!" bubble:** a small white speech bubble with a black "!" beside the player's head, for about 1 s. It follows the player and the camera.
- **Ball:**
  - Most of its speed is lost.
  - It drops to the court at the player's feet and dribbles a short way, with low bounces.
  - It doesn't count as a new bounce for the in/out rules; the point is already over.
- **AI:** CPU players try not to stand in the ball's path when they can't play it. Lower levels are clumsier about it.
- **Online:** collision and knockback are simulation state, so both peers compute them identically.

## Tests
- A ball hitting a non-swinging receiver before the bounce gives the point to the hitter, even when it would have landed out.
- The same after the bounce.
- A serve hitting the receiver before the bounce gives the point to the server.
- A readied player with the ball in reach returns it instead of being hit.
- In doubles, a hit on the receiving team's net player gives the point to the hitter.
- The ball never hits the player who just struck it, or their partner.

## Acceptance
- Standing in the ball's path without playing it loses the point, with the flinch, knockback, "!" bubble and dead ball.
