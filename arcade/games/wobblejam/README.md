# Wobblejam

An arena game against bot rivals. Every critter carries a wobbling tower of
jellies on a tray. Walk over jellies to stack them. Hold the bonk button to
wind up, let go to dash: a bonk knocks jellies off the tower it hits, and
the bonker snatches half of them. The tallest tower at the bell wins.

**The twist is the wall.** A tower bonked into a wall, a stump, a mushroom,
the factory's spoon or another critter is *pinned*: it spills nearly twice
as much, with a big "PINNED!", and the bonker keeps every jelly of it. So the play is about where, not only when:
line the big one up against the wall, keep your own back off it, lure a
charger into a stump. A tall tower is also slower and leans; steer it hard
and the top jellies wobble off. Being the leader is a target on your back.

Losing is quick and funny: a splash into the pond, a dizzy wobble, the
jellies wash back onto the ice, and the critter pops back in a bubble a
second later. Nobody is ever out of a round except in Splash Out, and there
only after three splashes; then the child floats on as a bubble that can puff
the others about, and the round has at most 12 seconds left.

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
then Bonko, one new rival at a time. On a laptop the pictures are keys: the
arrows, then the space bar.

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
| Pip | A moon moth. Only out for the daily. Jellies drift to it. | in the daily on about half the days, never elsewhere, not in the book |

Every bot shows what it means to do: a "!" over a rival that has just
picked its target (red when the target is the child), then a crouch and an
arrow on the floor for the wind-up, at least a fifth of a second before the
dash lands. Bots steer with their own reaction time, aim error, fumbles and
grudges (a bonk taken raises the grudge against the bonker, and it fades at
each rival's own rate). They never wind up near the child in a round's
first 20 seconds, never dash at the child by accident then, and Big Wob
does not stomp then. Over 720 simulated rounds (three players, 8 careers of
30) the career simulation counts one bot bonk on the child in a round's
first 20 seconds: a dash at someone else that the simulated child walked
into (one jelly lost, round 29). None knocked the child out.

Rivals rank up (1 to 3) as the child beats them: quicker to react, better
aim, a shorter (never absent) wind-up. It takes 4 beats to the second rank and
10 to the third, and a rank once shown is never taken back.

**Tricks.** From round 13 each rival learns a signature move, one every two
or three rounds. A rival uses it now and then at rank 1, more at rank 2, and
at every chance at rank 3. Each has a tell and an answer, and the rivals book
shows the answer once the trick is learned (`src/sim/later.test.ts` checks
each one):

| Rival | Trick | Tell | Answer |
|---|---|---|---|
| Gobbo | Slurp: winds up and pulls loose jellies in | breath lines toward its mouth | bonk mid-slurp |
| Fizz | Hop: jumps clear of a bonk | bubbles under its feet | wait for the landing |
| Bonko | Again!: a landed bonk allows a second bonk at once | "Again!" overhead | step aside after the first |
| Clank | Shell: blocks a bonk from the front, the bonker bounces off dizzy | a shell arc during the wind-up | go round the side |
| Zigzag | Bank shot: one bounce off a wall or stump per dash | "Zing!" on the bounce | stay off the wall it aims at |
| Gloop | Jam: a big bonk leaves a sticky puddle (up to 3) | a glossy pink puddle | go round it |
| Snoot | Swipe: keeps every jelly it knocks off | glowing paws | bonk first |
| Big Wob | Cross (from round 23): at half time, faster, wider stomps | red glow and steam, "Big Wob is cross!" | keep moving, stay out of reach |

## The quiet difficulty

`save.skill` (0 to 1000) moves up after a win, by less as it grows, and
down after a loss, by more for last place. It turns into one number,
`assist` (1 for a child who keeps losing, 0 at par, down to -0.2 for one
who keeps winning). Assist slows the rivals' reaction to the child, adds
aim error and fumbles to dashes at the child, makes them pick other targets
before the child, and leans a share of new jellies toward the child. A
negative assist does the opposite. A positive one, near an open edge, also
gives the child's feet a little grip once the knock of
a bonk has passed (more in Splash Out, where a slip ends a life), so a
child who keeps losing on the ice is not swept off by momentum alone. In
the first four rounds after the lesson, a child with at most one win meets
two rivals instead of three or four. Later, a child who keeps losing meets
one or two rivals fewer.

The help goes to whoever keeps losing, however they play: a child who only
gathers, and one who presses often and misses, get the same as any other. A
bonk that hits nothing takes nothing off the bonker's tray. A child who has let
half a minute go by without landing one is shown the button being pressed again
when a rival worth it is near: in its first twenty rounds, and after them until
it has landed its first. In Splash Out nobody is left alone for having no
jellies: one who only stands there is bonked like the rest.

Assist never changes anyone's body, speed or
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
  6), Splash Out (three hearts, last one on the ice wins; those who are out
  are placed by who stayed on longest; 9), Duels (one rival alone; from 30)
  and the Jam Cup (rung after rung, no end; 51).
- **Powers**, picked before a round (open with stars): Sticky tray (spill
  less), Zoomies (run faster), Big bonk (bonk harder; 5), Magnet (pull
  jellies in; 12), Quick paws (bonk again sooner; 22), Bouncy (bounce back;
  34).
- **Goals**: three a round, picked to fit the mode and arena ("Pin a tower",
  "Bonk Gobbo", "Stay dry", "Carry 16"), and in the first round only what a new
  child can do there; a star each, a star for a win, and
  one for a tie in the team modes. Their numbers grow with the career. The
  count-in tells them, a picture and its words each; at "go" they fly to the
  corner and stay as pictures with their numbers, a ring filling round each.
  The menu has them in words again.
- **Career**: 20 trophies, each with its own picture, the rivals book (7 rivals x 5 arenas: a stamp for
  beating a rival in an arena, gold for winning the round with it in), a
  nemesis rematch (the rival that beat the child last comes back next), and
  a crate every third round.
- **Wardrobe**: 7 coats, 7 trays and 6 toppers to earn (beside what every
  child starts with); points buy most of them sooner (`skus`); a crate gives
  the next one. Five are only ever earned, by friends and pennants.
  Nothing bought or earned makes a critter stronger.

### Rounds 11 to 30

Something new to meet at least every three rounds (the round it is first
met; `later.test.ts` checks the gaps, and the round after an opening always
shows it):

| Round | New |
|---|---|
| 11 | Jam Factory |
| 12 | Jelly rain: eight seconds of jellies from the sky, called two seconds ahead |
| 13 | Gobbo's slurp |
| 14 | Snoot joins |
| 15 | Night rounds: lanterns, fireflies, pools of light |
| 16 | The big gold jelly: worth five, everyone sees where it will land |
| 17 | Fizz's hop |
| 19 | Bonko's double bonk |
| 20 | Second layouts: four stumps in a diamond, a ring of mushrooms, snowmen on the pond, posts in the clouds, side belts and a three-armed spoon |
| 21 | The squeeze: the field closes in over the last 20 seconds |
| 22 | Clank's shell |
| 23 | Big Wob gets cross at half time |
| 25 | Zigzag's bank shot |
| 26 | Breezy days on walled arenas |
| 28 | Gloop's jam |
| 30 | Snoot's swipe |

Pip, a moon moth, is in the daily on about half the days from round 3, and
nowhere else; beating it is a trophy.

### Rounds 31 on: friends, twists and the cup

**Friends.** From round 31 each rival in turn asks for a duel: the two of
them alone, in its own place, at its smartest. Win, and it is a friend for
good: from then on, in every round, it wears a scarf in the colour of the
child's coat, plays on the title, and comes over to the child's side first in
Buddies. Lose, and it asks again a few rounds later, a little less sharp each
time, with a few jellies already on the child's tray. The last to ask is Big
Wob. A duel never touches the quiet difficulty.

**The Jam Cup** (from round 52) has no end. Each rung is one round made from
its number, the same for every child: an arena in one of its three layouts, a
way to play, one or two twists, more and smarter rivals. A win goes up; a loss
is another try at the same rung, a little kinder. Every third rung hangs a new
pennant on the title.

| Round | New | Round | New |
|---|---|---|---|
| 31 | Gobbo's duel | 67 | Snoot's duel |
| 34 | Giants | 70 | Big Wob's golden tower |
| 37 | Fizz's duel | 73 | Quick bonks |
| 40 | Third layouts | 76 | Full house: all seven rivals |
| 43 | Bonko's duel | 79 | Jelly storm |
| 46 | Moon day: everything flies further | 82 | Gold shower: three big golds |
| 49 | Clank's duel | 85 | Gold rain |
| 52 | The Jam Cup | 88 | Big Wob's duel |
| 55 | Zigzag's duel | 91 | Tiny day |
| 58 | Slippery day | 94 | Two twists at once |
| 61 | Gloop's duel | 97 | The first golden rival |
| 64 | Head start: ten on every tray | 100 | Steady towers |

A golden rival is all gold, at its smartest, with gold on its tray for
whoever bonks it. The other six follow at rounds 105, 113, 123, 135, 149 and
165.

### What Play plays

A child who only ever taps Play sees all of it (`src/tour.ts`). Whatever has
just opened comes in the next round. In between, a scramble in the open arena
played least, then one of the other ways to play, turn about; a duel when a
rival is waiting. A choice made in Pick holds for the visit, except that
something new still gets its one round. The results card says what Play will
play, and Same again repeats the last.

`src/tour.test.ts` plays a hundred rounds as such a child, twice, and holds
it: every arena, every way to play, every duel, never two scrambles running in
one arena, and never ten rounds with nothing new.

### A career, simulated

`npm run --silent career` (what the acceptance check reads) or
`node tools/career.ts --table`: the middle child, tapping only Play, no points
and no problems, about four rounds a session. The first 120 rounds are played
out; after that who wins is drawn at the rate that child had been winning.

| Session | Things met or won so far | New since the row above |
|---|---|---|
| 1 | 19 | way first, arena green, rival gobbo, perk sticky, perk zoomies, item topper:candle, trophy first-win, way scramble, rival fizz, perk bigbonk, item coat:mint, trophy tall, arena bloom, rival bonko and 5 more |
| 5 | 63 | arena pond, rival clank, way daily, rival snoot, rival pip, twist slick, item tray:waffle, item topper:star, trophy pip, way boss, rival zigzag, rival wob, perk quick, item coat:night and 30 more |
| 10 | 82 | happening squeeze, trick clank, Big Wob cross, item coat:gold, trick zigzag, twist breezy, twist giant, trick gloop, trick snoot, way duel, duel gobbo, item topper:sprout, trophy friend, friend gobbo and 5 more |
| 20 | 102 | duel bonko, twist moon, duel clank, way cup, duel zigzag, item coat:jam, friend zigzag, friend clank, duel gloop, head start, duel snoot, trophy book-full, item tray:drum, friend bonko and 6 more |
| 50 | 125 | gold shower, item topper:flag, pennant 1, twist gold, duel wob, twist tiny, golden gobbo, twist steady, pennant 2, golden fizz, trophy friends, friend wob, golden bonko, item tray:moon and 9 more |
| 100 | 131 | pennant 7, pennant 8, pennant 9, pennant 10, pennant 11, pennant 12 |

The longest wait for something new: 8 sessions, after session 62.

### Who wins

Rounds won by three simulated children who only tap Play, four careers each of
a hundred rounds (`node tools/players.ts 100 4`), against one to seven rivals:

| Child | 1 | 2-4 | 5-10 | 11-20 | 21-30 | 31-50 | 51-100 |
|---|---|---|---|---|---|---|---|
| Clumsy | 100% | 75% | 38% | 45% | 45% | 39% | 39% |
| Middle | 100% | 83% | 54% | 38% | 43% | 43% | 44% |
| Skilled | 100% | 83% | 54% | 53% | 58% | 46% | 41% |

The same children beside hands with no thought in them, rounds 5 to 60 of five
careers, 280 rounds a row (`node tools/players.ts table`). The walker sees
every jelly and goes straight to the nearest, which no real child does:

| Hand | Wins |
|---|---|
| Idle, or holds the bonk | 0% to 3% |
| Random stick, mashes | 6% |
| Circles and mashes | 13% |
| Nearest jelly, never bonks | 39% |
| Nearest jelly, mashes | 44% |
| Clumsy child | 40% |
| Middle child | 50% |
| Skilled child | 49% |

Young hands, which look again once or twice a second and steer a good way off
(`YOUNG` in `tools/players.ts`), rounds 5 to 40 of twelve careers, 432 rounds a
row, beside the same hands on the same seeds before the bonk was made to pay
(5fbcc3fc8):

| Child | Wins before | Wins now | Longest losing run, before and now |
|---|---|---|---|
| Only gathers | 31% | 31% | 9, 9 |
| Tries most, misses most | 21% | 23% | 26, 15 |
| Tries often, misses often | 34% | 38% | 9, 7 |
| Tries now and then | 34% | 36% | 12, 7 |
| Goes for rivals | 37% | 41% | 9, 9 |

`tools/curve.test.ts` holds it: the skilled child and the clumsy one at least
ten in a hundred over circling or a random stick with the button mashed; and
the first two of the young ones to as many wins as before, within chance, and
to no long run of losses. The walker does as well as a clumsy child, and
that is left be: what would hold it down falls on the child who only gathers.

`src/tour.test.ts` holds the hundred-round rate between 18% and 70%, and at
least one friend made.

## The feel

- **A bonk lands.** Hit-stop (a few frames, longer for a hit on or by the
  child), squash on both critters, the struck tower whipping over with its
  jellies flying off in arcs, a starburst, a low thump, a kick of the screen
  the way the hit went, and the crowd at the edge jumping.
- **A pin is more.** A longer hold, half a second of slow motion, a white
  flash, a gold starburst behind the critters, the stump jolting or the
  wall dented, a crunch and the crowd's "ooh".
- **The bell** is on screen on the tick it rings: a bell swings over a big
  call, the winner hops under a crown in confetti, the rest sit down, and the
  camera takes in the child and the winner. The card comes after.
- **The big gold jelly** lands on the child's tray with its own fanfare, a
  burst, "+5" and a cheer.
- **A big call** never lies on the child's own number (`src/game/place.ts`).
- **A tap a moment too soon** (a fifth of a second before the rest after a
  bonk ends) is kept, and the bonk comes as soon as it can.
- **A splash-out** is a comic beat: the critter tumbles over the edge, a
  splash (or a whoosh over the clouds), then bobs in a striped rubber ring
  while the camera stays to watch, and only then does anything ask.
- **The camera** comes in close: it frames the child and the nearest critter,
  and any rival winding up at the child, zooming out fast when something
  comes near and in slowly when it is quiet. Edge bubbles point to the
  rest; the leader's has a star.
- **The higher tower has the higher score.** So where each plays alone the tallest
  one wins (in Buddies the side's towers together do; in Splash Out, staying on).
  How high a tower stands is a sum of its score alone (`src/game/tall.ts`), the same for every critter on the screen, and
  it always rises: a gold jelly, worth three, stands three high. It rises a jelly
  a jelly at first, and slower as towers grow, so that 75 still fits a phone on
  its side; a taller one goes on up behind the strip, and none is pressed to fit.
  Every ten jellies set into one ribbed block as high as the ten were; a bonk
  cracks it back. The number stays on every tower and the leader's is gold with a
  crown. The card's towers are drawn the same way. `tall.test.ts` holds it for
  every count to 300 at eight sizes and every zoom.
- **The place**: spectators on two rows round the edge cheer the leader and
  react to bonks, bunting along the far side, fish and light in the pond
  water, butterflies, petals, snow or steam by arena, soft shadows under
  everything.
- **Reduced motion**: no shake, kick, flash, slow motion or ambient motion;
  the hit-stop stays (it is stillness).

## The seam with AMP

- **Rounds**: one round of play is one `round.begin`/`round.end`, and its
  score is the child's tower at the bell (Buddies and Big Wob: the child's
  own tower). Leaving or restarting a round ends it with 0.
- **Problems**: `revive` is offered after a splash that cost five or more
  jellies, or a knock-out in Splash Out, once a round, never in the first
  round. The round freezes completely while the card is up. `chest` is the
  crate on every third results card. After a problem: about a second of the
  game's own card, which a tap skips ("Tower saved!", "Back in!", "A gift!",
  "Next time!" and a dozen others of each), and a "More time!" chip when the host added time. A kept
  tower is the whole tower, jelly for jelly (`fair.test.ts`). After a
  second chance the round counts back in over 1.8 s, and the critter comes
  back in a bubble. Declined or unavailable: the same card again, with the
  offer still there while problems are available. A missed crate is gone
  until the next. Nothing praises a miss or scolds.
- **Wallet**: prices from the host, spends through it, ownership from the
  host's record when it has one. A price shows only when it can be paid now;
  with no wallet each item shows how play earns it.
- **Clock**: the game draws no session clock. The round's own timer is a
  bell with a filling ring, not a number. When the host's grace begins, a
  round with more than 15 s left is cut to 15 s ("Last rush!"), and a menu or
  an offer left open closes, so the round reaches its bell. A round cut off by
  time-up is kept, and ends with the tower the child had.
- **Saves**: one small JSON document, read defensively, merged field by
  field when another device saved first (`src/save.ts`). Version 2; a version
  1 save loads whole. A round left part-way (closed, reloaded, out of time) is
  in it too, stored on a pause, five seconds in, and every 15 s of play (`src/game/held.ts`):
  the title then says Keep playing.
- **Cards**: a key or a thumb still playing never answers a card
  (`src/game/guard.ts`): it waits for a moment of quiet.
- **Words**: a dozen or more of everything said often, none back until the
  rest have been (`src/game/lines.ts`). A title is said only when it is true:
  `lines.test.ts` lists what each one claims and tries it against every way a
  round can end. The card shows both numbers that decided the round.
- **The score**: "The Jelly Nine" (`arcade/parts/music/scores/wobblejam.ts`):
  a lopsided dance in nine, in quarter-comma meantone, with a key and a lead
  for each arena. `src/game/sound.ts` tells it where the child is and what has
  just happened; every sound of the hand is played in the key of the moment.
  How a round ends is danced once. A pin is the signature.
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
  `input.ts` the stick and button, `hud.ts`, `sound.ts` (what play says to the score),
  `seam.ts` the kit (tested against a fake `Arcade`), `crowd.ts` the
  spectators and the arena's life, `fx.ts` particles and words, `stage.ts`
  moments set up for the frame strips (test hooks only).
- `tools/players.ts`: three simulated children over a career.
  `tools/layout.ts`: the layout test. `tools/career.ts`: the hundred sessions.

Commands: [`../README.md`](../README.md#commands).
`node tools/players.ts [rounds] [careers] [clumsy|middle|skilled]` prints the career table.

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
- Hit-stop and slow motion are presentation only: they hold back when the
  screen steps the round, never what a step does, so a remote device that
  skips them stays in lockstep.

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
