# Hopcrown

Checkers with frogs on lily pads. Hop over the rival's frogs, cross the pond,
win a crown. Eight rivals, nine ponds that each bend a rule, a book of 64
puzzles, a new one every day, and a river run that does not end.

The rules are American checkers (English draughts): one pad diagonally
forward, hop over a neighbour to the empty pad beyond and on while there is
another, a hop must be taken, the far bank crowns and ends the move, crowned
frogs step and hop both ways. A side with no move has lost. A position met
three times, or forty moves each with nothing hopped and no uncrowned frog
moved, is a draw; after ten such moves each the two may shake hands.

When a game ends the frogs of the winner sing, then the pond moves over and the
card stands beside it, so the last move stays in sight. The card says why it
ended, in a picture and a few words (`src/core/endings.ts`,
`src/game/pictures.ts`): every frog went for a swim, no pad left to hop to, the
same pond three times, and so on. A side with frogs left and no move is shown
first: its frogs shake, and the pads that stop them are ringed. Before a tie by
the same pond three times, the second time is said.

**The grand hop.** Three frogs or more in one turn: the last hop hangs in the
air while the pond leans in; where it lands a wave runs out, every pad dips,
every frog of the child's leaps with it and sings, the rival topples over, and
lotuses open on the pads it touched and stay until the game is over. A crown
sends out a smaller wave and leaves a lotus too.

A frog that is hopped is not gone: it goes for a swim, climbs out on the
other side's log and dries off there, watching.

## How it teaches

- The first game is the Little Pond (six frogs each) against a duckling. A
  hand shows a good move whenever the child waits; there is no text to read.
- A frog picked up lights the pads it can reach. A pad where it would be
  hopped at a loss is dotted, with ripples on it (a switch turns this off).
- When a hop must be taken, the frogs that can take it glow, bounce once and
  croak as the turn begins, before anything is touched.
- Touch a frog that cannot move and it shakes its head, and the ones that can
  hop up. When that is because a hop must be taken, a short word says so, a
  few times and then no more. "Hops must be taken" is a switch.
- A hop with one way on goes on by itself; at a fork the frog waits to be
  told. Each frog hopped in a turn sings the next note up.
- A frog picked up by a tap or by a hint can still be dragged. A frog and a pad
  touched while the rival thinks are played when the turn comes.
- At a fork, a take-back undoes only the half-made hop, and a hint shows the
  way on from there.
- A puzzle's goal is a row of frogs, one for each move, before a crown.
- Hints and take-backs are free and unlimited. A win without them earns the
  third flower.

## The rivals

| Rival | Manner | Looks at | Its mind wanders |
|---|---|---|---|
| Dabble, a duckling | gives frogs away | 2 moves | very often, and often picks the move kindest to you |
| Dozer, a snail | naps between moves | 1 | often |
| Zizz, a dragonfly | races for a crown | 2 | sometimes |
| Nibble, a water vole | swaps whenever it can | 3 | now and then |
| Mossback, a turtle | keeps its bank guarded | 4 | rarely |
| Tumble, an otter | plays for the middle and traps | 6 | never, a little careless |
| Duskwing, an owl | waits | 9 | never |
| Moonfin, a koi | everything | as far as 260,000 positions go | never |

`src/core/search.ts` is an alpha-beta search with a transposition table that
keeps its own stack, so it can stop after any number of positions: a bot
thinks at most 4 ms a frame, and not at all while the host holds the game.
Strength is counted in positions, not time, so a slow phone meets the same
rival. From the second loss in a row to one rival it eases, a step for each loss
up to six (more wandering, a little less depth), and a win takes back one step.
Games won in 100 at each step, from none to six (80 games each, 30 for
Mossback, so within ten or so):

    eager     v Zizz       14  23  38  54  56  80  76     Big Pond
    eager     v Nibble      0  11  21  43  51  70  83     Big Pond
    careless  v Zizz        0   9  28  26  39  39  55     Big Pond
    thinking  v Mossback   10  40  43  70  60  90  80     Big Pond

`node tools/ladder.ts 40 classic` plays them against each other and against
three simulated children (`src/core/players.ts`). Big Pond, 40 games a pair,
80 against each child:

    Dozer     v Dabble     38 won   1 lost   1 drawn
    Zizz      v Dozer      31 won   6 lost   3 drawn
    Nibble    v Zizz       36 won   1 lost   3 drawn
    Mossback  v Nibble     36 won   0 lost   4 drawn
    Tumble    v Mossback   31 won   3 lost   6 drawn
    Duskwing  v Tumble     28 won   1 lost  11 drawn
    Moonfin   v Duskwing   29 won   0 lost  11 drawn
    careless  v Dabble     68 won  11 lost   1 drawn     moves anywhere it may
    careless  v Dozer      20 won  57 lost   3 drawn
    eager     v Dozer      32 won  39 lost   9 drawn     sees hops and crowns
    eager     v Zizz        3 won  70 lost   7 drawn
    eager     v Nibble      0 won  79 lost   1 drawn
    thinking  v Nibble     59 won   4 lost  17 drawn     looks a move and its answer ahead
    thinking  v Mossback   12 won  45 lost  23 drawn

Every rival has its own lines for nine moments (a hop, a long hop, a crown,
the end): twelve or more for what is heard often, six or more for what comes
once a game, dealt like a deck, so a line does not return until the rest of its
list has been heard. None says anything about how well the child plays.

## The ponds

| Pond | Opens | Rule |
|---|---|---|
| Little Pond | at once | 6×6, six frogs each: two or three minutes |
| Big Pond | at once | the standard game |
| Crown Dash | 3 wins | eight frogs each; the first crown wins |
| Long Leaps | 6 wins | crowned frogs glide and hop from afar, all hop backward (pool checkers) |
| Topsy Pond | 10 wins | lose all your frogs to win |
| Boulder Pond | 15 wins | two rocks in the middle |
| Whirl Pond | 28 wins | eight frogs each, and every frog hops backward too |
| Topsy Puddle | 46 wins | lose all your frogs, on the small pond |
| Four Rocks | 66 wins | eight frogs each, four rocks |

Each also opens after a number of games played, won or not (6, 14, 26, 40, 62,
88 and 116), so no child waits on wins alone.

Each rival on each pond has three flowers: a win; a win with frogs to spare;
a win with no hint and no take-back. 216 in all.

- **Upstream**: a run of short games on the Little Pond, each bend with its
  own turn (rocks, four frogs each, a crown to start with, and so on) and
  rivals that get sharper. It ends when a game is lost. A draw passes. The next
  run is free and begins from the camp: the first bend of the rival who won,
  never more than three back.
- **Puzzles**: eight chapters of eight. "Win in 2" and the like, each proven:
  whatever the rival answers there is a win in that many moves, no faster
  one, and exactly one first move that does it. Any move that still wins in
  time is accepted. A wrong one is answered by the rival's way out, and the
  board comes back.
- **Today**: one puzzle a day, found on the device from the date and proven
  the same way, the same for everyone. Gentle on Monday, hardest on Sunday.
- **Feats**: 24 things to do once.
- **Looks**: twenty frogs (nineteen real ones, each with one true thing about
  it and most with a shape of their own, and one that is ours), nine ponds,
  twelve crowns. All earned by play, fourteen of them by games played, won or not. Points buy
  most of them sooner; six (the five last frogs and the Teacup)
  are never sold.

## What is new, and when

`npm run career` plays it out: a child who plays three games (one of them up the
river), a puzzle or two and most daily puzzles each session, every game move by
move against the rival as it is that day, through the real save. New is a
rival, a pond with its own rule, or a look; a flower or a bend more is not.
The middling child (`eager`):

| Session | New so far | Since the mark before |
|---|---|---|
| 1 | 3 | Crown Dash, Golden Poison Frog, Daisy Ring |
| 5 | 8 | Lotus Pond, Shell Crown, Long Leaps, Acorn Cap, Paper Boat |
| 10 | 14 | Nibble, Tomato Frog, Milk Frog, Wood Frog, Leaf Crown, Topsy Pond |
| 20 | 21 | Mossback, Strawberry Frog, Horned Frog, Rainy Pond, Boulder Pond, Star Crown, Moor Frog |
| 50 | 36 | Whirl Pond, Maple Pond, Sunset Pond, Tumble, Mossy Frog, Snowy Pond, Red-Eyed Tree Frog, Duskwing, Topsy Puddle, Flying Frog, Glass Frog, Bluebell, Four Rocks, Moonfin, Desert Rain Frog |
| 100 | 47 | Moonlit Frog, Bamboo Pond, Northern Pond, Paradox Frog, Teacup, Sun Crown, Crescent, Purple Frog, Pinocchio Frog, Corroboree Frog, Marsupial Frog |

`tools/career.test.ts` holds a careless, an eager and a thinking child to fewer
than ten sessions in a row with nothing new before the fiftieth, and something
new in the very first. Upstream and the daily puzzle do not run out.

## The seam with AMP

- **Rounds**: a game is a round, scored by its flowers (0 to 3). A bend is a
  round, scored by the furthest bend passed. A puzzle is a round, scored 1. Left
  part way, a round ends with 0 and the game stays saved.
- **Problems**: `chest` is a lotus bud on the card after every third game (won
  or lost; three puzzles count as one): solved, it gives the next look, worn
  at once. `revive` is one more try at a bend that was lost, once a run; a
  new run is always free. Each answer gets about a second and a half of the
  game's own ("It opened!", "The bud stays shut.", "Hop back in!", "The river
  rests."), which a tap skips. The count of games toward a bud is in the save, so
  one game a visit reaches it. Time the host added shows as time. Declined or
  unavailable, the same card is still there, not drawn again, with the offer only
  while it can be taken.
- **Clock**: none when `settings.hostClock`; otherwise a small chip by the menu.
  On time-up a game in progress is already saved and comes back.
- **Wallet**: prices come from the host, spends go through it, and what is
  owned comes from the host's record when it has one. A price shows only
  where it can be paid.
- **Unfinished games**: each rival on each pond, and the river, keeps its own; the
  latest is what Continue opens, up to six more wait on their rival's card.
- **Saves**: one small JSON document (`src/save.ts`, version 2; a version 1 save
  loads whole), read defensively, merged
  field by field. A game in progress is kept as its list of moves and played
  again by the rules, so a damaged one is refused.
- **Reports**: `game`, `upstream`, `puzzle`, `offer`.
- **Pilot**: `settings.pilot` plays from the title through game after game as a
  careless child does, moving anywhere it may.
- **Score**: `src/game/scene.ts` says which states a score is told (title, shelf,
  calm, thinking, puzzle, tension, danger, forced, multihop, crowning, win, loss,
  draw, card, problem, end), with the pond worn and how tight the game is.
  `Sound.scene` receives it each frame and tells the score, Nine Ponds
  (`arcade/parts/music/scores/hopcrown.ts`): a tune, a scale and a pace for each
  pond, tighter as frogs go, darker when the child is behind. Every action is a
  sound or a flourish of the score; the croaks and the rivals' voices are made
  here (`src/game/sound.ts`) and join its mix.
- **Stress**: `settings.stress` fills the pond and both logs, sets the frogs
  singing and sends one hopping across through petals and spray, on and on.

## The code

- `src/core/`: the rules and the thinking, pure and deterministic, no DOM.
  `rules.ts`, `search.ts`, `bots.ts`, `match.ts` (a game, its draws and
  take-backs), `kinds.ts`, `upstream.ts`, `puzzles.ts` and `book.ts`,
  `lines.ts`, `endings.ts`, `feats.ts`, `players.ts` (simulated).
- `src/save.ts`, `src/wardrobe.ts`: the save, and what is earned and how.
- `src/game/`: what is seen and heard. `app.ts` the screens and turns,
  `board.ts` the pond in play, `frogs.ts` and `captains.ts` the characters,
  `scenery.ts`, `themes.ts`, `fx.ts`, `title.ts`, `layout.ts`, `sound.ts`, `icons.ts`, `pictures.ts`, `scene.ts`, and `seam.ts`.

Frogs use every other square only, so a pad is drawn and felt 1.3 squares
across: 48 px on a phone 320 wide. The child's frogs are always the bright
ones and the rival's toads the dark ones, in every skin and pond.

Keys: arrows move over the pads, or with a frog picked up from one pad it can
reach to the next, Enter or Space picks up and puts down, N goes
to the next frog that can move, H hints, Z takes back, Escape lets go or opens
the menu. On other screens the arrows walk between buttons.

## Checks

    npm test                      rules, search, rivals, matches, puzzles, save, looks, seam, layout
    npm run accept                the arcade check's rules, then tools/layout.ts (every
                                  screen fits, every button sounds, a pond brings its tune)
    node tools/play.ts            a scripted child: taps, drags, keys, a pause, every offer, a reload, time-up
    node tools/ladder.ts 40       the ladder above
    node tools/puzzles.ts         finds the book again
    node tools/tour.ts out 390x844,320x568:dark      a picture of every screen, to look at

`rules.test.ts` counts the tree of moves from the start and compares it with
the published counts for English draughts (7, 49, 302, 1469, 7361, 36768,
179740, 845931) and, for Long Leaps, pool checkers; every variant is also
checked against a second move generator that shares no code with the first.

Commands: [`../README.md`](../README.md#commands).
