# Wobblejam

An arena game against bot rivals. Every critter carries a wobbling tower of
jellies on a tray. Walk over jellies to stack them. Hold the bonk button to
wind up, let go to dash: a bonk knocks jellies off the tower it hits, and
the bonker snatches half of them. The tallest tower at the bell wins.

**The twist is the wall.** A tower bonked into a wall, a stump, a mushroom,
the factory's spoon or another critter is *pinned*: it spills nearly twice
as much, with a big "PINNED!". So the play is about where, not only when:
line the big one up against the wall, keep your own back off it, lure a
charger into a stump. A tall tower is also slower and leans; steer it hard
and the top jellies wobble off. Being the leader is a target on your back.

Losing is quick and funny: a splash into the pond, a dizzy wobble, the
jellies wash back onto the ice, and the critter pops back in a bubble a
second later. Nobody is ever out of a round except in Splash Out, and there
only after three splashes.

## The first 60 seconds

A first round on Picnic Green against Gobbo alone, the gentlest rival. A
thumb picture shows where to drag; it goes once the child has steered. When
Gobbo carries three or more and is near, a second picture presses the bonk
button; it goes once the child has bonked. No text tutorial. Gobbo never
starts a fight, leaves the jellies near the child alone, and dawdles while
ahead, and most new jellies drop near the child. Every simulated player
wins it; so does a child who only pushes the stick round in circles, in 13
of 20 rounds (`bots.test.ts` requires 11).
The results card then opens Scramble, and the next rounds bring in Fizz,
then Bonko, one new rival at a time.

## The rivals

Bots, and they say so: creatures and a robot with names like Gobbo and
Clank, no human names, no flags, no "joining" messages, no fake player
counts. Each plays a readable way, and a test (`src/sim/bots.test.ts`) pins
each one's signature down over many simulated rounds:

| Rival | Book line | What the simulation shows |
|---|---|---|
| Gobbo | Grabs every jelly. Never starts a fight. | most fresh jellies, the fewest bonks |
| Fizz | Quick and jumpy. Runs from big towers, steals spills. | the fewest bonks taken; runs from a charge (9+ of 12) |
| Bonko | Charges at whoever bumped him last. | the most bonks of all but Snoot |
| Clank | A tidy robot. Collects, and bonks back. | answers a charge with a charge |
| Zigzag | Sneaks round the side and bonks towers into walls. | the most pins per bonk (0.30, next best 0.20) |
| Gloop | Slow and sticky. Shoves towers off the edge. | the tallest tower (hardest to spill) |
| Snoot | Follows the tallest tower and never forgets a bonk. | more of its bonks on the leader than the other fighters; the longest grudge |
| Big Wob | The jelly giant. Stomps the ground to shake towers. | the boss: shrugs off small bonks |

Every bot shows what it means to do: a "!" over a rival that has just
picked its target (red when the target is the child), then a crouch and an
arrow on the floor for the wind-up, at least a fifth of a second before the
dash lands. Bots steer with their own reaction time, aim error, fumbles and
grudges (a bonk taken raises the grudge against the bonker, and it fades at
each rival's own rate). They never wind up near the child in a round's
first 20 seconds, never dash at the child by accident then, and Big Wob
does not stomp then; the career simulation counts zero bot hits on the
child in any round's first 20 seconds.

Rivals rank up (1 to 3) as the child beats them: quicker to react, better
aim, a shorter (never absent) wind-up.

## The quiet difficulty

`save.skill` (0 to 1000) moves up after a win, by less as it grows, and
down after a loss, by more for last place. It turns into one number,
`assist` (1 for a child who keeps losing, 0 at par, down to -0.45 for one
who keeps winning). Assist slows the rivals' reaction to the child, adds
aim error and fumbles to dashes at the child, makes them pick other targets
before the child, and leans a share of new jellies toward the child. A
negative assist does the opposite. It never changes anyone's body, speed or
the rules, and nothing on screen shows it.

## Depth

- **Arenas** (open after rounds): Picnic Green (walls, two stumps; 0),
  Bumper Bloom (mushrooms that bounce; 2), Frosty Pond (slippery ice, water
  all round: off the edge is a splash; 4), Breezy Clouds (a cloud edge and
  gusts that push every tower, with a streamer tell; 7), Jam Factory
  (conveyor belts and a rotating spoon; 10).
- **Modes**: Scramble (everyone for themselves; 1), the Daily challenge (an
  arena, a twist and five rivals from the day's date, the same for every
  child, no network; 2), Buddies (two bot buddies on the child's team, team
  totals win; 3), Big Wob (the child and two buddies against the giant;
  6), Splash Out (three hearts, last one on the ice wins; 9).
- **Powers**, picked before a round (open with stars): Sticky tray (spill
  less), Zoomies (run faster), Big bonk (bonk harder; 5), Magnet (pull
  jellies in; 12), Quick paws (bonk again sooner; 22), Bouncy (bounce back;
  34).
- **Goals**: three a round, picked to fit the mode and arena ("Pin a tower",
  "Bonk Gobbo", "Stay dry", "Carry 16"); a star each, and a star for a win.
  Their numbers grow with the career.
- **Career**: 16 trophies, the rivals book (7 rivals x 5 arenas: a stamp for
  beating a rival in an arena, gold for winning the round with it in), a
  nemesis rematch (the rival that beat the child last comes back next), and
  a crate every third round.
- **Wardrobe**: 6 coats, 5 trays and 4 toppers to earn by stars, wins or
  trophies; points buy them sooner (`skus`); a crate gives the next one.
  Nothing bought or earned makes a critter stronger.

**Does a ten-year-old want round 30?** Honestly: some will, for some
weeks. What carries a child there is the book (a visible grid with holes in
it), rivals who get smarter in ways the child can see, a new arena or mode
every two to three rounds up to round 10, and the daily. What does not:
after round 10 nothing new opens except powers and ranks, and Scramble on
the same five arenas is the same game. In the simulation the skilled player
still wins only about 45% at rounds 21 to 30 with no help left, so the
rivals still push; the risk is sameness, not ease. Next steps for depth:
more twists per arena (moving walls, a second spoon), a rival that only
appears in the daily, and seasonal arenas.

## The seam with AMP

- **Rounds**: one round of play is one `round.begin`/`round.end`, and its
  score is the child's tower at the bell (Buddies and Big Wob: the child's
  own tower). Leaving or restarting a round ends it with 0.
- **Problems**: `revive` is offered after a splash that cost five or more
  jellies, or a knock-out in Splash Out, once a round, never in the first
  round. The round freezes completely while the card is up. `chest` is the
  crate on every third results card. After a problem: about a second of the
  game's own card, which a tap skips ("Tower saved!", "Back in!", "A gift!",
  "Next time!"), and a "More time!" chip when the host added time. After a
  second chance the round counts back in over 1.8 s, and the critter comes
  back in a bubble. Declined or unavailable: the same card again, with the
  offer still there while problems are available. A missed crate is gone
  until the next. Nothing praises a miss or scolds.
- **Wallet**: prices from the host, spends through it, ownership from the
  host's record when it has one. A price shows only when it can be paid now;
  with no wallet each item shows how play earns it.
- **Clock**: the game draws no session clock. The round's own timer is a
  bell with a filling ring, not a number. When the host's grace begins, a
  round with more than 15 s left is cut to 15 s ("Last rush!").
- **Saves**: one small JSON document, read defensively, merged field by
  field when another device saved first (`src/save.ts`).
- **Reports**: `round-finished` (mode, arena, place, score, bonks) and
  `offer`.
- **Stress**: `settings.stress` plays the fullest round: Jam Factory, eight
  critters with towers of 26 to 40, the Jelly storm twist, endless.

## The code

- `src/sim/`: pure, deterministic, no DOM.
  - `sim.ts`: the model, a fixed 60 Hz step driven only by per-player
    inputs (`{x, y, charge}`, cut to a 1/64 grid) and a seed. Walking,
    stacking, the lean, the bonk, the pin, the snatch, splashes, the arenas'
    hazards, Big Wob, scoring. `serialise`/`restore`, `fingerprint`.
  - `bots.ts`: a bot is an `InputSource`: it reads the state and returns an
    input, nothing more. `cast.ts`: bodies and personalities.
    `arenas.ts`: the five arenas. `match.ts`: a round with its input
    sources, tapes and saves. `rng.ts`: the seeded stream.
- `src/career.ts`, `src/goals.ts`, `src/lineup.ts`, `src/save.ts`,
  `src/wardrobe.ts`: the career, goals, who plays where, the save, the
  wardrobe.
- `src/game/`: what is seen and heard. Rendering reads the state and never
  writes it. `app.ts` the screens, `play.ts` a round on screen, `render.ts`
  the canvas, `art.ts` the critters and jellies, `scenery.ts` the floors,
  `input.ts` the stick and button, `hud.ts`, `sound.ts` (synthesised),
  `seam.ts` the kit (tested against a fake `Arcade`).
- `tools/players.ts`: three simulated children over a career.
  `tools/layout.ts`: the layout test.

Commands: [`../README.md`](../README.md#commands).
`node tools/players.ts [rounds] [careers]` prints the career table.

## Playing with others, later

Nothing here touches the network (`multiplayer: "none"`). The model is ready
for it:

- Every seat is an `InputSource`: the child's controls, a bot, a recorded
  tape (`TapeInput`), or later a remote child. The model cannot tell them
  apart. `sanitize` cuts every input to a 1/64 grid with no negative zero,
  so an input sent as numbers comes back exactly.
- The same seed and the same inputs give the same round, to the bit
  (`sim.test.ts` replays a whole round from its tapes alone and checks the
  fingerprint). A round can be saved and restored mid-way with each bot's
  memory, and carries on to the same end.

How a rooms service would plug in, through the kit's `rooms` (a member
sends at most 64 numbers, at most 10 times a second):

1. The room agrees a seed, the lineup and who sits where (the lowest member
   id decides and sends it in one message). Empty seats are bots; every
   device runs the same bots, which are deterministic from the state.
2. Lockstep with a small delay: each device packs its child's inputs for
   six ticks (one number each: x, y and charge on the grid) with the tick
   they start at, and sends them ten times a second. A `RemoteInput` source
   holds them; the round steps a tick only when every seat has its input
   for that tick. That is about 100 ms of input delay, which suits a game of
   wind-ups and tells.
3. Once a second each device sends `fingerprint(state)`; a mismatch ends
   the round for everyone with no winner rather than letting two screens
   disagree.

The known risk is floating point across engines: the model uses `Math.sin`,
`Math.cos` and `Math.hypot`, which are not specified bit for bit across
JavaScript engines. Same-engine play (every device on one browser engine)
is safe today. For mixed engines, the fix is a server-authoritative room
(the service runs `step` itself from the same code and sends each device a
compact snapshot) or table-based trigonometry in `sim.ts`; the fingerprint
check catches the problem either way.
