# DEEPSWARM in the arcade

A small bright fish swims; its light shines by itself; a whole sea of sleepy
creatures wakes. The game is in `dynawalla/games/horde`, and is played there
too, as its own first self. Nothing of it is copied here: this directory is
the seam, the measurements and the career. What only the arcade has (below) is
in that package and is never reached from Dynawalla.

## A dive

- **Seven waters**, each with its own floor, its own creatures and its own way:
  the reef is calm, the kelp has a current, the ship has treasure, the vents
  have rings that rise, the ice slides, the deep is dark, the
  moon pool breathes everything in and out
  (`horde/src/game/waters.ts`).
- **A guardian** comes a minute in. Send it home and that depth is cleared;
  the dive goes on for as long as the light lasts, with visitors. Waters open
  at 1, 3, 6, 10, 15 and 30 depths cleared, and each always has one depth more.
  After two dives that clear nothing, another water is offered.
- **OLD ROLY** guards every other depth from the fifth, in every water. It
  rolls up and goes round in a closing spiral, and light bounces off; then it
  is dizzy, and opens. It takes three openings, whatever the diver carries
  (`roly.test.ts`). While he rolls the swarm
  gives him room, and the water is no tougher than at the fifth depth. Six
  simulated careless children, starting with no easing, each sent him home by
  their third dive at the fifth depth and by their fourth at the ninth.
- **Twenty-five creatures** with faces, names and manners, drawn by the sprite
  shader (`horde/src/gfx/looks.ts`), and kept in the book with eight
  lanterns each.
- **Eleven lights.** Cards are a picture, a name, one plain change and how far
  it has grown (`deck.ts`). `deck.test.ts` reads the words off each card, takes
  it in the real game, and measures.
- **Eight divers** by depths cleared, each better at one thing and worse at
  another. The last two do something of their own: PIP slides clear when
  bumped, and MAM has a little one that wakes what comes near her; **twelve trails** by wishes. A **wish** is one small aim a dive.
  None of it is bought.
- **Harm** is what each creature declares, a second, times the depth
  (`damage.ts`, `harm.test.ts`). After two short dives, or two lost to a
  guardian, the sea is quietly gentler until a depth is cleared or a long dive
  goes well (`mercy` in `deep.ts`). A near win never makes it harder.
- Words come from bags of a dozen (`words.ts`): none again until the rest.

## The career

`npm run measure` plays the real game with three simulated children in every
water at two depths and writes `src/measured.json`. `npm run career` works a
middling child's hundred sessions out from that, through the game's own save
and rules; `src/career.test.ts` holds it, and this table.

| Session | water | depth | creature | lantern | light | diver | trail | New since |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 3 | 3 | 13 | 14 | 3 | 2 | 2 | 37 |
| 5 | 5 | 12 | 21 | 44 | 7 | 4 | 4 | 57 |
| 10 | 6 | 21 | 22 | 57 | 8 | 6 | 6 | 29 |
| 20 | 6 | 28 | 22 | 76 | 10 | 6 | 8 | 30 |
| 50 | 7 | 46 | 25 | 107 | 10 | 8 | 12 | 59 |
| 100 | 7 | 62 | 25 | 122 | 10 | 8 | 12 | 31 |

The longest wait for something new: 7 sessions.

A careless child waits at most 5 sessions for something new before the
fiftieth, a careful one 2. These are simulated children: four dives in each
place at depths 1 and 4, and depths past 4 are drawn on from those, a little
harder each. In the first water a careless child's dives last a
little over a minute, and one in four clears it.

## Its sound

The Three-Fold Sea (`arcade/parts/music/scores/deepswarm.ts`): seven steps to
the bar in a scale that comes home at three times the pitch, on hollow
instruments. `horde/src/core/score.ts` is the one place play says what is
happening: its state, with the water and depth, and every action with its
weight and pitch. `horde/src/core/band.ts` puts that in the score's words, and
`adapter.ts` brings the band. The music thickens as the water fills, thins as
life runs low, and sinks with the depth. Under Dynawalla there is no band, and
the game makes its own sounds as it always has.

| File | What it is |
|---|---|
| `src/main.ts` | Connects to the arcade and mounts the game in its arcade mode. |
| `src/adapter.ts` | The kit, as the game's two surfaces: its Dynawalla `Host`, and the `PlayHost` of its arcade mode (`horde/src/play.ts`). |
| `src/adapter.test.ts` | The seam's tests: outcomes, rounds, events, stale saves. |
| `game.json` | The manifest. |
| `src/career.ts`, `src/measured.json` | A hundred sessions, from dives measured in the real game. |
| `tools/` | `measure`, `career`. |
| `media/` | The card image and clip, captured from real play. |

The game is built from `horde/src/arcade.ts`, which never imports
`game-chrome`'s index: the arcade frame has no help button, takes its safe
area from the host's settings, and may not ship `env()`.

## How the kit maps onto the game

| Kit | Game |
|---|---|
| `settings` | Sound, reduced motion (no shake, no flash, no zoom), light (the sunlit shallows) or dark, and the safe area. `hostClock`: the host's bar shows the time left, so the centre clock is not drawn (unmetered, it shows the run's own time). |
| `pause`, `resume` | Nothing steps, draws or animates; the kit suspends the sound. |
| `clock`, `warning`, `time-up` | The centre clock shows play time left, where the host's bar does not. At 10 s the swarm stops coming, and the game says the water grows calm. In the grace a last wave of light clears the water, no cards are dealt, and the run is counted. At time-up, a still results card. |
| `round` | A run is a round. Its score is everything woken. |
| `problems.ask("chest")` | Every third upgrade deals a sealed card. Choosing it asks for a problem. On return the cards are gone at once and a moment says what it meant: right, the cache bursts open and shows the rare card it gave (1.3 s), then play; wrong, it stays sealed (1 s), then the three plain cards are dealt again without it. Any time the host added shows as `+1:00`. A tap or Enter ends a moment sooner. Declined, the four cards are as they were and the seal can still be opened. If the host could not show one after all (`unavailable`), the card becomes a cache to keep. `horde/src/game/returns.ts` plans every case. |
| `problems.ask("revive")` | Once a run, beside DIVE AGAIN on the fallen card. Right: the card goes, the light rises (1.1 s), then the revive bursts out. Wrong: the dark holds (1 s), then the card again with the run counted and DIVE AGAIN. Declined or `unavailable`: RISE AGAIN stays on offer while the host can show a problem, and goes when it cannot. |
| `problems.available` false | The sealed card is a cache to keep: it fills over 30 s of survival and opens by itself. |
| `saves` | Best run, lifetime total, the bonus lights that total earns (one starts each dive beside SPLINTER), and `deep`: depths cleared, creatures woken, wishes, and the diver and trail chosen. A save from before `deep` loads with every number it had. Every store is merged with the last state known (loaded, stored, or found stale on the server) to the larger of every number, and the merged state goes back to the game, so a device that played on with old numbers never writes them over another's. |
| `report` | `run-ended` and `seal`, as `game.json` declares them. A seal's `step` is what happened: `opened`, `shut` (wrong), `declined`, or `unavailable` when the host could not show a problem after all. |
| `settings.stress` | Declared (`"stress": true`). The water as the late game fills it, at once: the escalation clock starts seven paced minutes in (the late creature mix and toughness), the whole target population spawns at once so the water is full from the first frame, every kind of creature comes at once, the diver carries HALO, ARC, PULSE and SWARM and cannot be hurt, and every upgrade is taken at once, so nothing stops the swarm while the check times frames. Such a run saves nothing, and the host counts nothing from it. |
| `settings.pilot` | Declared (`"pilot": true`). A middling child plays by itself (`horde/src/game/pilot.ts`), falls, and dives again. |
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
