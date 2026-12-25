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

What opened or was won is on the card with its picture, a pond or a rival first
(`Seam.news`). There is room for three things; the rest, and what time ran out
on, wait in the save for the next card.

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
- Take-backs are free and unlimited. The lamp (`src/core/hints.ts`) teaches and
  does not play: three hints a game, five while a rival has been easing, with
  two moves between, and the button shows how many are left. It shows a move
  that is not the best and is safe: found with 120,000 positions, every move
  weighed, then followed 200,000 further beside the best one, and dropped if it
  loses by force, gives a frog away, or lets go of a win by force. Where only one
  move will do it rings the frog and leaves the pad to be found. The only move
  there is costs no hint. While the lamp shows something the first game's hand
  does not point. In a puzzle it rings the frog first, and shows the pad on a
  second ask, once in the whole puzzle. A win with no hint and no take-back
  earns the third flower. `node tools/hints.ts 40 7`
  checks them against a referee who looks further: of 580 pads shown on nine
  ponds, one led into a forced loss, four gave a frog away and five let go of a
  forced win. `--lamp` plays a child who takes every hint against the same child alone.
  Wins in 100, alone and with every hint (80 games a pair):

      thinking  Little Pond   Nibble 74, 73    Mossback 23, 24   Tumble 5, 4
      thinking  Big Pond      Nibble 78, 75    Mossback 18, 18   Tumble 0, 5
      eager     Big Pond      Zing 4, 10       Nibble 1, 0       Mossback 0, 0
      thinking  eased 3       Mossback 78, 88  Tumble 76, 79     (Big Pond)
      eager     eased 3       Zing 50, 69      Nibble 39, 51     (Big Pond)
- A press on a screen that has only just come does nothing (`src/game/guard.ts`),
  whoever sends it: the second of two quick taps comes back from the pack SDK as
  a script's click, not as the browser's own.

## Where Play leads

`src/tour.ts`. The big button takes a child round: first a pond that has opened
and has not been seen, with somebody they can beat; then the next rival not yet
beaten; and between them, games on the ponds longest away with rivals they know,
the gentlest first after more losses than wins. A game lost is offered again.
Two in a row without a win against one rival, and somebody else is next: the
hard one comes back later, and still eased. After three games without a win
against anybody the duckling is next, on a pond where he has been beaten, easing
a step for each game of the run (`comfort`): in the careers below nobody waits
past five games for a win.

## Turned ponds

On Topsy Pond and Topsy Puddle losing every frog wins, and a child who misses
that plays them backward. So it is in sight all through the game. Every frog on
the pond stands on its head; one that is hopped turns right way up and sits on
its own side's log, smiling, where a faint place waits for each and a crown
stands over the last. A landing where a frog would be hopped has a gold star, in
place of the usual warning (the same setting turns both off). The rule stays in
the rival's bubble, and at every hop the rival counts what is left to lose
(`turnedLine`). Runs of hops are cheered when they are made over the child's
frogs. Until the child has won on one, a hand shows a good move after a wait.

And the rival forgets which pond it is on (`forgetful` in `src/tour.ts`): it
hops every frog it can, always until the child has won there once, then half the
time while it has not been beaten there, more after losses there in a row,
seldom after. The four sharp ones hardly do.

Children who only tap Play (`onlyPlay` in `tools/career-sim.ts`), twelve of each, 40 sessions of
two games, before this and now, games won on turned ponds and the first game there:

    plays as everywhere else    18 of 123   35 of 115    first  3 of 12   12 of 12
    moves anywhere              30 of 106   43 of 99     first  9 of 12   12 of 12
    looks for frogs to give     69 of 95    73 of 91     first 12 of 12   12 of 12
    thinks                      91 of 141   100 of 139   first 12 of 12   12 of 12

## The rivals

| Rival | Manner | Looks at | Its mind wanders |
|---|---|---|---|
| Dabble, a duckling | gives frogs away | 2 moves | very often, and often picks the move kindest to you |
| Dozer, a snail | naps between moves | 1 | often |
| Zing, a dragonfly | races for a crown | 2 | sometimes |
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
up to six (more wandering, and it looks less far, two moves at the last), and a
win takes back one step. The four sharp ones (Mossback and on) begin slowly and
make it up at the end, so that a child who thinks has games that could go either
way (`softened`); and a loss to one of them by four tenths of the frogs a side
began with, which is how a child who moves by eye loses, counts for two steps
(`stepsFor`), so nobody waits longer for an easier game. The river eases by equal
steps (`bendEase`). Games won in 100 at each step, from none to six (Big
Pond, 80 games each, so within ten or so):

    careless  v Zing        5  10  39  38  46  54  60
    eager     v Zing        6  26  54  44  70  74  78
    careless  v Nibble      0   0   9  21  40  49  66
    eager     v Nibble      0  15  30  51  69  75  79
    careless  v Mossback    0   0   0   0   5  21  49
    eager     v Mossback    0   0   0   0   9  41  78
    thinking  v Mossback   18  53  64  81  93 100 100
    careless  v Tumble      0   0   0   1   5  20  46
    eager     v Tumble      0   1   0   1  14  39  76
    thinking  v Tumble      1  14  48  75  93 100 100

One child against one rival, 30 games in a row, easing as the game does: the
careless child wins 31 to 38 in 100 of them, the eager one 41 to 46, the thinking
one 41 to 64, against Mossback, Tumble and Duskwing on three ponds.

`src/core/curve.test.ts` holds every rival to it (the eager child wins four in
ten or more at the last step), and holds thinking above tapping, and whoever
takes every hint below whoever thinks.

`node tools/ladder.ts 40 classic` plays them against each other and against
three simulated children (`src/core/players.ts`). Big Pond, 40 games a pair,
80 against each child:

    Dozer     v Dabble     38 won   1 lost   1 drawn
    Zing      v Dozer      31 won   6 lost   3 drawn
    Nibble    v Zing       36 won   1 lost   3 drawn
    Mossback  v Nibble     36 won   0 lost   4 drawn
    Tumble    v Mossback   31 won   3 lost   6 drawn
    Duskwing  v Tumble     28 won   1 lost  11 drawn
    Moonfin   v Duskwing   29 won   0 lost  11 drawn
    careless  v Dabble     68 won  11 lost   1 drawn     moves anywhere it may
    careless  v Dozer      20 won  57 lost   3 drawn
    eager     v Dozer      32 won  39 lost   9 drawn     sees hops and crowns
    eager     v Zing        3 won  70 lost   7 drawn
    eager     v Nibble      0 won  79 lost   1 drawn
    thinking  v Nibble     59 won   4 lost  17 drawn     looks a move and its answer ahead
    thinking  v Mossback   12 won  45 lost  23 drawn

What a line claims is so when it is said: those that claim something (a close
game, the first crown, three in one hop) stand in `CLAIMS` with what must be so.
Every rival has its own lines for nine moments (a hop, a long hop, a crown, the
end): twelve or more for what is heard often, six or more for what comes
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
  rivals that get sharper. A draw passes. A bend that is lost is played again,
  the very same one, free; and the river waits at the first bend not yet passed.
  It eases too: the rival at once, and after two losses a crowned friend comes
  along (two after four; where the first crown wins, toads stay at home). The
  eager child passes any bend up to the tenth within six tries, nine times in ten.
- **Puzzles**: eight chapters of eight. "Win in 2" and the like, each proven:
  whatever the rival answers there is a win in that many moves, no faster
  one, and exactly one first move that does it. Any move that still wins in
  time is accepted. A wrong one is answered by the rival's way out, and the
  board comes back.
- **Today**: one puzzle a day, found on the device from the date and proven
  the same way, the same for everyone. Gentle on Monday, hardest on Sunday.
- **Feats**: 24 things to do once.
- **Looks**: twenty frogs (nineteen real ones, each with one true thing about
  it and a shape of its own, and one that is ours), nine ponds,
  twelve crowns. All earned by play, half of them by games played, won or not. Points buy
  most of them sooner; six (the five last frogs and the Teacup)
  are never sold.

## What is new, and when

`npm run career` plays it out: a child who touches nothing but Play and the big
button on each card, two games a session, every game move by move against the
rival as it is that day, the save stored and loaded between sessions. No river,
no puzzle, and the child gets no better. New is a rival, a pond with its own
rule, or a look; a flower or a feat more is not. The middling child (`eager`):

| Session | New so far | Since the mark before |
|---|---|---|
| 1 | 2 | Golden Poison Frog, Daisy Ring |
| 5 | 8 | Crown Dash, Lotus Pond, Leaf Crown, Acorn Cap, Strawberry Frog, Wood Frog |
| 10 | 20 | Long Leaps, Milk Frog, Paper Boat, Nibble, Tomato Frog, Maple Pond, Shell Crown, Toadstool, Star Crown, Red-Eyed Tree Frog, Topsy Pond, Blue Dart Frog |
| 20 | 25 | Mossback, Moor Frog, Rainy Pond, Boulder Pond, Horned Frog |
| 50 | 38 | Tumble, Mossy Frog, Snowy Pond, Glass Frog, Duskwing, Whirl Pond, Sunset Pond, Moonfin, Crescent, Topsy Puddle, Moonlit Frog, Flying Frog, Northern Pond |
| 100 | 44 | Bluebell, Four Rocks, Sun Crown, Desert Rain Frog, Bamboo Pond, Paradox Frog |

`tools/career.test.ts` holds a careless, an eager and a thinking child who tap
only Play to something new in each of the first ten sessions, never ten in a row
with nothing before the fiftieth, each pond played within three sessions of
opening, and no rival but the duckling met three times running without a win. It
holds the same three to the same gap when they choose from the menus, go up the
river and solve puzzles. Upstream and the daily puzzle do not run out.

## The seam with AMP

- **Rounds**: a game is a round, scored by its flowers (0 to 3). A bend is a
  round, scored 1 if it is passed. A puzzle is a round, scored 1. Left
  part way, a round ends with 0 and the game stays saved.
- **Problems**: `chest` is a lotus bud on the card after every third game (won
  or lost; three puzzles count as one): solved, it gives the next look, worn
  at once. It is the only problem the game asks: playing
  anything again, a lost bend too, is free. Each answer gets about a second and a half of the
  game's own ("It opened!", "The bud stays shut."), which a tap skips. The count of games toward a bud is in the save, so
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
- **Saves**: one small JSON document (`src/save.ts`, version 3; an older one
  loads whole), read defensively. Two devices' saves are joined over the last one
  both had: what one has not touched is as the other has it. A game in progress is kept as its list of moves and played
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
  here (`src/game/sound.ts`) and join its mix, each note on a step of the scale
  of what is playing, over that pond's own home note. The score alone, with a
  child who only thinks, is never silent on any pond (`render.ts --intensity 0.15`).
- **Stress**: `settings.stress` fills the pond and both logs, sets the frogs
  singing and sends one hopping across through petals and spray, on and on.

## The code

- `src/core/`: the rules and the thinking, pure and deterministic, no DOM.
  `rules.ts`, `search.ts`, `bots.ts`, `match.ts` (a game, its draws and
  take-backs), `kinds.ts`, `upstream.ts`, `puzzles.ts` and `book.ts`,
  `lines.ts`, `endings.ts`, `hints.ts`, `feats.ts`, `players.ts` (simulated).
- `src/save.ts`, `src/wardrobe.ts`, `src/tour.ts`: the save, what is earned and
  how, and where Play leads.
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
    npm run accept                the arcade check's rules, then the next two
    node tools/layout.ts          every screen fits, and every line of every rival in its
                                  bubble; every button sounds, a pond brings its tune
    node tools/play.ts            a scripted child: every tile tapped twice, taps, drags, keys, a
                                  pause, every offer, a reload, time-up
    npm run full-save             a save with every field set, for the check's `reload`
    node tools/ladder.ts 40       the ladder above
    node tools/puzzles.ts         finds the book again
    node tools/tour.ts out 390x844,320x568:dark      a picture of every screen, to look at

`rules.test.ts` counts the tree of moves from the start and compares it with
the published counts for English draughts (7, 49, 302, 1469, 7361, 36768,
179740, 845931) and, for Long Leaps, pool checkers; every variant is also
checked against a second move generator that shares no code with the first.

Commands: [`../README.md`](../README.md#commands).
