# Tictoad

Three in a row on lily pads, against a toad who can be beaten. The child sets a
blossom down with a tap; the toad thinks, looks about, and puts a snail down
with its tongue. A blossom is all points and a snail all curves, so they are
told apart with no color.

**What makes it ours: the toad's eyes.** On the child's turn bubbles run from the
toad to each pad where it could finish a row next, and its eyes shine in the
water there; it leans that way and licks its lips. A sleepy toad cannot look
away. A bright one looks, and after two seconds hides it, so watching is worth
more than waiting. Nothing has to be read. A test holds that the nine pads of
the smallest phone are told apart.

- **The ponds** (`src/core/ponds.ts`), opened by fireflies. Each toad has its own
  shape, habit, croak and lines, and its own way of playing:

  | Pond | Toad | Board | Opens at | Plays |
  |---|---|---|---|---|
  | Home Pond | Dollop, a dumpling who nods off | 3 by 3, three in a row | the start | on the first empty pad it comes to |
  | Dragonfly Pond | Skitter, all eyes and knees | and a dragonfly: land on it, go again | 1 firefly | after the dragonfly |
  | Sinking Pond | Glub, a bubble | each side keeps three: the fourth sinks its oldest, which leans first | 3 | next to the child |
  | Wide Pond | Wallow, wide and flat | 4 by 4, three in a row, two pads of reeds | 6 | in the middle |
  | Big Pond | Old Moss, a boulder with a mushroom | 5 by 5, four in a row | 9 | stops nearly everything, slow to pounce |
  | Reed Pond | Thistle, a wedge with spikes | 5 by 5, four in a row, reeds and a dragonfly | 13 | always after its own row |
  | Nine Ponds | Ninepence, with spectacles | nine boards in one: your pad says where the toad plays next | 17 | corners |
  | Moon Pond | Moonwart, eyes on stalks | one of seven other boards, all of them before any comes again | 22 | across from the child |

  A new rule is shown as a small moving picture before the first game that has it.
- **Fireflies**: five to each pond's lantern, at 1, 2, 4, 7 and 11 steps there. A
  win is a step, and so are two games shared. Each one wakes that toad a little;
  a full lantern teaches it a somersault, done on the winning row and again on the
  card, where it can be tapped (a headstand with reduced motion). Then three **silver moths**, at 15, 20
  and 26.
- **Visitors**: eighteen, from a duck on the second visit to a very lost whale, who
  come one after another the longer a child plays, whoever wins, and swim or fly
  past. Those still to come are dark shapes on their shelf.
- **Painted pebbles**: twelve ways to win (a slanting row, two ways at once, on
  the last pad...), one a game at most. A pebble not found yet shows its way.
- **Looks**: eight flowers for the child, eight hats for the toads, all earned
  by play. Points buy one sooner; a basket (a problem solved), offered every four
  games over visits, gives the next.
- **The card** shows the board as it ended and says one thing that was so in that
  game (`src/core/facts.ts`): how it was won, and whether that is the first time so
  at this pond, or what the child stopped, had ready or caught.
- **Who begins**: whoever did not win the last one there; after a tie, the other
  side. On four by four needing three the child always does.
- **Where Play goes**, and the main button of every card: a new pond first; then
  the same one, until its lantern is full, its toad has won three, or two in a row
  were shared. A game left in the middle is kept at each pond.
- **The hand** shows a pad in the very first game. After that it comes only to a
  child who keeps losing at that pond, after nine seconds, twice a game at most,
  and shows a pad that does not lose and is not the best.

## How a toad thinks

`src/core/toad.ts`, on `arcade/parts/turns` and `arcade/parts/search`. It looks
for its own row, then for the child's, then a few moves ahead, and each of those
has a chance of not happening: it overlooks things, as a child does. From 0 to
10, the chance that it sees its own row goes from 16 to 97 in a hundred, the
child's from 8 to 94, and looking ahead from never to 85, one to four moves
deep. No toad is ever perfect. The mistakes come from the game's seed.

Asleep (below 1.5: at the Home Pond, until the second firefly), it never makes a move that leaves the child no way out while it
has another. From the second loss to a toad not yet won back, that toad eases a
step for each; a win takes back one. Two shared in a row count as a loss. It gives
way below where it began only for a child who looked in the last game there: who
stopped a row or took one in at least a third of the turns that offered it.

A hand that goes pad after pad (the first free one each time, the last, or the next
along) can be read. After two such pads the toad sits where the third would go, and
as often as not it is woken right up for that move. It says that it guessed.

## The curve

`node tools/strengths.ts`: games won and lost in a hundred by simulated
children, half begun by each side, with no easing. The mindless one
presses any pad; the one in order presses the first free pad every time. A test
holds that one at least ten in a hundred below the careless child at every pond, and
both of them well behind over sixty visits with easing. Who loses three at a pond
without looking is led home, to the sleepiest toad. None of them watches the toad's eyes, so a child who does will win
more.

| Pond | Fireflies | In order | Mindless | Careless | Middling | Careful | Moves |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Home Pond | 0 | 40 won, 45 lost | 58 won, 31 lost | 70 won, 17 lost | 82 won, 3 lost | 92 won, 1 lost | 7 |
| Home Pond | 5 | 4 won, 85 lost | 8 won, 81 lost | 9 won, 82 lost | 23 won, 40 lost | 29 won, 3 lost | 7 |
| Dragonfly Pond | 0 | 20 won, 71 lost | 42 won, 47 lost | 54 won, 37 lost | 72 won, 14 lost | 83 won, 10 lost | 7 |
| Dragonfly Pond | 5 | 3 won, 96 lost | 8 won, 81 lost | 12 won, 84 lost | 27 won, 55 lost | 46 won, 43 lost | 7 |
| Sinking Pond | 0 | 17 won, 83 lost | 38 won, 62 lost | 57 won, 43 lost | 85 won, 16 lost | 99 won, 1 lost | 9 |
| Sinking Pond | 5 | 6 won, 94 lost | 6 won, 95 lost | 7 won, 93 lost | 36 won, 65 lost | 70 won, 30 lost | 10 |
| Wide Pond | 0 | 11 won, 87 lost | 18 won, 80 lost | 48 won, 52 lost | 72 won, 27 lost | 95 won, 5 lost | 7 |
| Wide Pond | 5 | 4 won, 93 lost | 1 won, 97 lost | 4 won, 95 lost | 31 won, 60 lost | 84 won, 11 lost | 7 |
| Big Pond | 0 | 2 won, 81 lost | 8 won, 88 lost | 37 won, 57 lost | 67 won, 18 lost | 97 won, 1 lost | 15 |
| Big Pond | 5 | 0 won, 96 lost | 0 won, 100 lost | 0 won, 100 lost | 7 won, 86 lost | 49 won, 36 lost | 12 |
| Reed Pond | 0 | 4 won, 68 lost | 6 won, 88 lost | 24 won, 66 lost | 57 won, 20 lost | 86 won, 3 lost | 14 |
| Reed Pond | 5 | 1 won, 79 lost | 0 won, 97 lost | 2 won, 91 lost | 4 won, 60 lost | 22 won, 22 lost | 14 |
| Nine Ponds | 0 | 38 won, 56 lost | 31 won, 59 lost | 63 won, 27 lost | 87 won, 9 lost | 99 won, 1 lost | 41 |
| Nine Ponds | 5 | 2 won, 99 lost | 1 won, 98 lost | 8 won, 87 lost | 18 won, 72 lost | 53 won, 34 lost | 39 |
| Moon Pond | 0 | 8 won, 69 lost | 12 won, 74 lost | 28 won, 59 lost | 50 won, 20 lost | 83 won, 4 lost | 12 |
| Moon Pond | 5 | 1 won, 79 lost | 2 won, 89 lost | 4 won, 85 lost | 15 won, 53 lost | 37 won, 20 lost | 12 |

`node tools/career.ts --children`: thirty visits of five games, pressing only
Play, the save loaded again for each visit, no points and no problems.

| Child | Visit | Won, lost, shared so far | Ponds | Fireflies | Pebbles | Looks | Longest wait |
| --- | --- | --- | --- | --- | --- | --- | --- |
| inOrder | 1 | 3, 2, 0 | 3 | 3 | 3 | 3 |  |
| inOrder | 3 | 5, 9, 1 | 3 | 5 | 3 | 4 |  |
| inOrder | 5 | 9, 15, 1 | 4 | 7 | 7 | 7 |  |
| inOrder | 10 | 11, 34, 5 | 5 | 10 | 8 | 12 |  |
| inOrder | 20 | 18, 72, 10 | 7 | 17 | 11 | 12 |  |
| inOrder | 30 | 28, 104, 18 | 8 | 25 | 12 | 12 | 3 |
| mindless | 1 | 2, 2, 1 | 2 | 2 | 2 | 3 |  |
| mindless | 3 | 5, 9, 1 | 3 | 5 | 5 | 4 |  |
| mindless | 5 | 8, 15, 2 | 4 | 7 | 8 | 7 |  |
| mindless | 10 | 15, 32, 3 | 5 | 12 | 10 | 12 |  |
| mindless | 20 | 24, 66, 10 | 7 | 20 | 12 | 12 |  |
| mindless | 30 | 35, 101, 14 | 8 | 27 | 12 | 12 | 3 |
| careless | 1 | 3, 2, 0 | 3 | 3 | 3 | 3 |  |
| careless | 3 | 10, 5, 0 | 4 | 8 | 10 | 5 |  |
| careless | 5 | 11, 12, 2 | 5 | 9 | 10 | 7 |  |
| careless | 10 | 18, 25, 7 | 6 | 15 | 11 | 12 |  |
| careless | 20 | 38, 51, 11 | 8 | 27 | 12 | 12 |  |
| careless | 30 | 57, 74, 19 | 8 | 33 | 12 | 12 | 3 |
| middling | 1 | 3, 2, 0 | 3 | 3 | 3 | 3 |  |
| middling | 3 | 10, 5, 0 | 4 | 8 | 7 | 5 |  |
| middling | 5 | 14, 10, 1 | 5 | 11 | 9 | 7 |  |
| middling | 10 | 26, 17, 7 | 7 | 20 | 11 | 12 |  |
| middling | 20 | 49, 37, 14 | 8 | 30 | 11 | 12 |  |
| middling | 30 | 72, 56, 22 | 8 | 37 | 11 | 13 | 2 |
| careful | 1 | 4, 1, 0 | 3 | 4 | 4 | 3 |  |
| careful | 3 | 13, 2, 0 | 5 | 11 | 10 | 5 |  |
| careful | 5 | 20, 4, 1 | 6 | 15 | 11 | 7 |  |
| careful | 10 | 36, 11, 3 | 8 | 22 | 11 | 12 |  |
| careful | 20 | 64, 21, 15 | 8 | 34 | 12 | 12 |  |
| careful | 30 | 89, 34, 27 | 8 | 40 | 12 | 14 | 2 |

Each of the first ten visits brings each of them something new. A test holds
that, that no wait is longer than four visits in the first thirty, and that no
five visits go by without a win.

## What is new, and when

`node tools/career.ts --table`: a middling child's hundred visits. Fireflies and moths
are counts of wins, so they are listed and are not counted as new.

| Session | pond | firefly | moth | pebble | moon board | trick | visitor | look | New since |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 3 | 3 | 0 | 3 | 0 | 0 | 0 | 3 | 6 |
| 5 | 5 | 11 | 0 | 9 | 0 | 0 | 1 | 7 | 13 |
| 10 | 7 | 20 | 0 | 11 | 0 | 0 | 1 | 12 | 9 |
| 20 | 8 | 30 | 0 | 11 | 7 | 2 | 3 | 12 | 12 |
| 50 | 8 | 40 | 9 | 12 | 7 | 8 | 10 | 15 | 17 |
| 100 | 8 | 40 | 24 | 12 | 7 | 8 | 18 | 16 | 9 |

The longest wait for something new: 5 sessions.

## The sound

*Turn About* (`arcade/parts/music/scores/tictoad.ts`): two players at one xylophone, each in the
other's gaps, after how the amadinda of southern Uganda is played. Five
equal steps of 240 cents, never retuned, on 213.4 Hz; 92 beats a minute in
12/8. The child's blossom is a log struck and a drop of water, higher the higher
on the board; the toad's snail comes from the pit log, with its croak. The croak
is the signature.

## On a small screen

On a phone on its side the bubble stands on the toad's head, clear of its eyes;
`tools/layout.ts` measures the two at every size. The card tells two new things on a phone and three on anything larger; the rest
wait for the next card. On a phone on its side a new rule stands beside its Play
button. `tools/layout.ts` asks for the longest lines and the two fullest cards.

`npm run --silent full-save` prints a save with every field away from a new
child's (`src/full.ts`), for the check's `reload`.

## The files

| File | Holds |
|---|---|
| `src/core/board.ts` | The boards: a move makes a new one. |
| `src/core/toad.ts`, `ponds.ts`, `pebbles.ts` | The minds, the ponds and a game at one, the ways to win. |
| `src/save.ts`, `src/wardrobe.ts` | What is kept (a game in the middle with it), and the looks. |
| `src/sim/visits.ts` | A child's visits, simulated. |
| `src/core/guests.ts`, `facts.ts` | The visitors; what is so of a game that is over. |
| `src/game/lesson.ts` | A rule as a moving picture. |
| `src/game/table.ts` | Where the pads are; the lens for nine boards on a small screen. |
| `src/game/app.ts`, `art.ts`, `words.ts`, `sound.ts`, `seam.ts` | The screens and the turn, what is drawn, said, heard and earned. |
| `tools/` | The strengths, the career, every screen at every size. |
