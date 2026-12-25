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
  After two dives that do not clear a water it waits behind the others, longer
  each time (`nextStage`).
- **A guardian opens** to a child who stays near it, keeps swimming and is not
  touched for six seconds: for four it draws the light and takes two and a half
  times as much. So care is the quick way (`guards.test.ts`). One who only
  swims straight away does not charm it, and is not followed; THE GREAT SAIL's
  charge slackens for one who holds a single course. Hands with no
  thought in them (still, anywhere, circles, one way) are measured beside the
  children in every water, and a careful child always does far better. In KELP
  WOOD, whose current does half the swimming, steering anywhere clears the first
  depth about as often as a careless child: `src/mindless.json`, held by `career.test.ts`.
- **A water a child knows changes.** Cleared four deep it has a second way
  (the reef a current, the moon pool rings that rise); cleared 7,
  10, 13, 16 and 19 deep it is met in another light: at sunset, by night, all
  gold (`also`, `HOURS` in `waters.ts`). Each change is said once, on the card
  of the dive that brought it or as the next dive there begins.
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
  bumped, and MAM has a little one that wakes what comes near her; **twenty-five trails** by wishes,
  and **fourteen things to wear** by lanterns lit in the book. A **wish** is one small aim a dive.
  None of it is bought.
- **Harm** is what each creature declares, a second, times the depth
  (`damage.ts`, `harm.test.ts`). After two short dives in a water, or two lost
  to its guardian, that water is quietly gentler, and its guardian sooner sent
  home, until its depth is cleared or a long dive there goes well (`mercy` in
  `deep.ts`). A near win never makes it harder, and nor does winning elsewhere.
- **The first dive** shows a hand that pulls the way to swim, and after its
  opening burst the sea waits: nothing hurts and no more come until the first
  stroke. The hand comes back whenever the diver has lain still for three
  seconds (`first.test.ts`).
- **The end card** has the frame to itself. It takes no press for its first
  0.45 s, so a child still tapping asks for nothing. DIVE AGAIN is first and
  larger; RISE AGAIN and the sealed cache wear the arcade's mark for a problem
  (`arcade/parts/offer`). It says one true thing
  about the dive and tells what that dive brought: the best of it in words, as
  many as fit, and the rest as small pictures (`onCard` in `deep.ts`). Nothing
  waits for another card. The farewell, after more dives than one, counts the
  whole visit.
- **A page closed in the middle of a dive** loses the dive and nothing else:
  whoever was met is kept within a second, and the count every three
  (`keepAsItGoes`).
- **Dots** on the three buttons, and on each new thing to wear, stay until that
  page has been opened (`seen` in the save).
- What harms is round with a dark heart; what is gathered is a diamond.
- Words come from bags of a dozen (`words.ts`): none again until the rest.

## The career

`npm run measure` plays the real game with three simulated children in every
water at two depths and writes `src/measured.json`. `npm run career` works a
middling child's hundred sessions out from that, through the game's own save
and rules; `src/career.test.ts` holds it, and this table.

| Session | water | depth | creature | lantern | light | change | hour | hat | diver | trail | New since |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2 | 2 | 12 | 14 | 4 | 0 | 0 | 2 | 2 | 2 | 21 |
| 5 | 5 | 10 | 18 | 40 | 7 | 1 | 0 | 7 | 4 | 6 | 24 |
| 10 | 6 | 22 | 22 | 61 | 8 | 3 | 0 | 11 | 6 | 11 | 19 |
| 20 | 7 | 43 | 25 | 89 | 9 | 6 | 4 | 13 | 8 | 16 | 21 |
| 50 | 7 | 81 | 25 | 107 | 10 | 7 | 15 | 13 | 8 | 21 | 18 |
| 100 | 7 | 126 | 25 | 119 | 10 | 7 | 29 | 14 | 8 | 25 | 19 |

The longest wait for something new: 6 sessions.

Depths cleared and lanterns lit are in the table and are not counted as new.
That is one career. Of forty with other luck, at most 8 of a careless child, 2
of a middling and 6 of a careful one have a session in the first ten with
nothing new (`career.test.ts`).
`npm run played` plays a child's first sessions for real, dive after dive, and
is what the career's easing was set by: a careless child cleared 25 and 26
depths in fifteen sessions, and was never offered one more than six times.

These are simulated children: twenty-four dives in each
place at depths 1 and 4, and depths past 4 are drawn on from those, a little
harder each.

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
| `tools/` | `measure`, `career`, `played`, `full-save` (for the check's `reload`), and `layout`: every screen at every size, in both schemes, with a new save and a full one. |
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
about half a second of long frames, and comes back after 20 s of calm,
twice at most in a visit. What it judges is how long a frame takes to draw,
not how often the display asks for one: a screen that shows 30 a second gets
the sharp sea. A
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
    npm run layout     # every screen, every size, both schemes
    npm run accept     # the arcade's check
    npm test && npm run lint && npm run typecheck

The game's own tests, typecheck and builds are in `dynawalla/games/horde`.
