# DEEPSWARM in the arcade

The Dynawalla game in `dynawalla/games/horde`, played in the arcade. Nothing
of the game is copied here: this directory is the seam.

| File | What it is |
|---|---|
| `src/main.ts` | Connects to the arcade and mounts the game in its arcade mode. |
| `src/adapter.ts` | The kit, as the game's two surfaces: its Dynawalla `Host`, and the `PlayHost` of its arcade mode (`horde/src/play.ts`). |
| `src/adapter.test.ts` | The seam's tests: outcomes, rounds, events, stale saves. |
| `game.json` | The manifest. |
| `media/` | The card image and clip, captured from real play. |

The game is built from `horde/src/arcade.ts`, which never imports
`game-chrome`'s index: the arcade frame has no help button, takes its safe
area from the host's settings, and may not ship `env()`.

## How the kit maps onto the game

| Kit | Game |
|---|---|
| `settings` | Sound, reduced motion (no shake, no flash, no zoom), light (the sunlit shallows) or dark, and the safe area. |
| `pause`, `resume` | Nothing steps, draws or animates; the kit suspends the sound. |
| `clock`, `warning`, `time-up` | The centre clock shows play time left. At 60 s a banner; at 10 s the swarm stops coming. In the grace a last wave of light clears the water and the run is counted. At time-up, a still results card. |
| `round` | A run is a round. Its score is everything slain. |
| `problems.ask("chest")` | Every third upgrade deals a sealed card. Choosing it asks for a problem: right opens a rare card (and, when the host adds time, the clock glows), wrong or declined leaves it shut and the three other cards stay. If the host could not show one after all (`unavailable`), the card becomes a cache to keep. |
| `problems.ask("revive")` | Once a run, beside DIVE AGAIN on the fallen card. `unavailable` leaves it on offer. |
| `problems.available` false | The sealed card is a cache to keep: it fills over 30 s of survival and opens by itself. |
| `saves` | Best run, lifetime total, and the bonus weapons that total earns (one starts each dive beside SPLINTER). Every store is merged with the last state known (loaded, stored, or found stale on the server) to the larger of every number, and the merged state goes back to the game, so a device that played on with old numbers never writes them over another's. |
| `report` | `run-ended` and `seal`, as `game.json` declares them. A seal's `step` is what happened: `opened`, `shut` (wrong), `declined`, or `unavailable` when the host could not show a problem after all. |
| `settings.stress` | Declared (`"stress": true`). The water as the late game fills it, at once: the escalation clock starts seven paced minutes in (the late creature mix and toughness), the whole target population spawns at once so the water is full from the first frame, the diver carries HALO, ARC, PULSE and SWARM and cannot be hurt, and every upgrade is taken at once, so nothing stops the swarm while the check times frames. Such a run saves nothing, and the host counts nothing from it. |
| `audio()` | The game's one audio context. |

## Holding the frame rate

The game drops ornament, never mechanics, when a device cannot keep up
(`horde/src/core/tiers.ts`): it starts at a quality tier from the device and,
on the title screen and in play, steps down on a slow 90th percentile or on
about half a second of long frames, and comes back after 20 s of calm. A
device that cannot hold the title steps down before the first dive. On the
CI runner, which draws in software, a title held at the mid tier at desktop
sizes drew about 8 frames a second, and the host's pause took longer than
30 s to reach the game. The low tier also leaves out the soft
halos behind creatures, gems and shock rings: pure fill, most of what a
crowded frame costs a weak GPU. Effects spend a budget from that tier
(`horde/src/game/effects.ts`): so many particles a frame and so many alive.
When a pack dies in one frame, each patch of water gets one bloom (a hot
core, a ring, a larger and brighter spray) instead of a spray per creature.

Where a frame's time goes under stress, at the check's phone size with the
CPU slowed four times: the main thread waits on drawing (the check's browser
draws in software), and the governor steps to the low tier within the
warm-up. The sprites are most of what is left: the swarm's bodies, gems,
shots and the effects. The background, the stain and the bloom passes are a
few frames a second each.

## Run it

    npm ci
    npm run dev        # the dev host, with every dial
    npm run dev -- --play --host 0.0.0.0
                       # the player's page, for a phone on the same network
    npm run accept     # the arcade's check
    npm test && npm run lint && npm run typecheck

The game's own tests, typecheck and builds are in `dynawalla/games/horde`.
