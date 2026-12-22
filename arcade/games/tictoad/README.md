# Tictoad

Three in a row on lily pads, against a toad who can be beaten. The child sets a
blossom down with a tap; the toad thinks, looks about, and puts a snail down
with its tongue. A blossom is all points and a snail all curves, so they are
told apart with no color.

**What makes it ours: the toad's eyes.** On the child's turn they rest on the
pad it wants, and it licks its lips. A child who watches the face learns to stop
the row before being able to say why. Nothing has to be read.

- **The ponds** (`src/core/ponds.ts`), opened by fireflies:

  | Pond | Toad | Board | Opens at |
  |---|---|---|---|
  | Home Pond | Dollop | 3 by 3, three in a row | the start |
  | Dragonfly Pond | Skitter | and a dragonfly: land on it, go again | 2 fireflies |
  | Wide Pond | Wallow | 4 by 4, three in a row, two pads of reeds; the child always begins | 5 |
  | Sinking Pond | Glub | each side keeps three: the fourth sinks its oldest, which leans first | 8 |
  | Big Pond | Old Moss | 5 by 5, four in a row | 12 |
  | Reed Pond | Thistle | 5 by 5, four in a row, reeds and a dragonfly | 16 |
  | Nine Ponds | Ninepence | nine boards in one: your pad says where the toad plays next | 20 |
  | Moon Pond | Moonwart | another board each time, without end | 25 |

- **Fireflies**: five to each pond's lantern, at 1, 2, 4, 7 and 11 wins there.
  Each one wakes that toad a little. Then three **silver moths**, at 15, 20 and 26.
- **Painted pebbles**: twelve ways to win (a slanting row, two ways at once, on
  the last pad...), one a game at most. A pebble not found yet shows its way.
- **Looks**: eight flowers for the child, eight hats for the toads, all earned
  by play. Points buy one sooner; a basket (a problem solved), offered every four
  games over visits, gives the next.
- **Who begins**: whoever lost, so a win makes the next a little harder and a loss
  a little easier.

## How a toad thinks

`src/core/toad.ts`, on `arcade/parts/turns` and `arcade/parts/search`. It looks
for its own row, then for the child's, then a few moves ahead, and each of those
has a chance of not happening: it overlooks things, as a child does. From 0 to
10, the chance that it sees its own row goes from 16 to 97 in a hundred, the
child's from 8 to 94, and looking ahead from never to 85, one to four moves
deep. No toad is ever perfect. The mistakes come from the game's seed.

Asleep (below 1), it never makes a move that leaves the child no way out while it
has another. From the second loss to a toad not yet won back, that toad eases a
step for each; a win takes back one.

## The curve

`node tools/strengths.ts`: games won and lost in a hundred by three simulated
children, half begun by each side, with no easing.

| Pond | Fireflies | Careless | Middling | Careful | Moves |
| --- | --- | --- | --- | --- | --- |
| Home Pond | 0 | 79 won, 16 lost | 91 won, 4 lost | 97 won, 1 lost | 6 |
| Home Pond | 5 | 11 won, 83 lost | 21 won, 43 lost | 36 won, 5 lost | 8 |
| Dragonfly Pond | 0 | 56 won, 40 lost | 80 won, 13 lost | 91 won, 4 lost | 7 |
| Dragonfly Pond | 5 | 13 won, 79 lost | 28 won, 53 lost | 50 won, 38 lost | 7 |
| Wide Pond | 0 | 57 won, 42 lost | 82 won, 17 lost | 98 won, 2 lost | 7 |
| Wide Pond | 5 | 7 won, 93 lost | 36 won, 54 lost | 88 won, 9 lost | 7 |
| Sinking Pond | 0 | 61 won, 39 lost | 85 won, 16 lost | 99 won, 1 lost | 8 |
| Sinking Pond | 5 | 6 won, 94 lost | 33 won, 67 lost | 65 won, 34 lost | 11 |
| Big Pond | 0 | 39 won, 57 lost | 67 won, 22 lost | 98 won, 1 lost | 13 |
| Big Pond | 5 | 2 won, 99 lost | 8 won, 84 lost | 49 won, 33 lost | 12 |
| Reed Pond | 0 | 25 won, 62 lost | 52 won, 17 lost | 84 won, 4 lost | 14 |
| Reed Pond | 5 | 1 won, 93 lost | 4 won, 56 lost | 20 won, 23 lost | 15 |
| Nine Ponds | 0 | 60 won, 29 lost | 84 won, 9 lost | 96 won, 2 lost | 42 |
| Nine Ponds | 5 | 6 won, 87 lost | 16 won, 70 lost | 52 won, 39 lost | 42 |
| Moon Pond | 0 | 32 won, 55 lost | 56 won, 14 lost | 85 won, 1 lost | 12 |
| Moon Pond | 5 | 4 won, 87 lost | 14 won, 55 lost | 37 won, 21 lost | 12 |

`node tools/career.ts --children`: thirty visits of five games, pressing only
Play, the save loaded again for each visit, no points and no problems.

| Child | Visit | Won, lost, shared so far | Ponds | Fireflies | Pebbles | Looks | Longest wait |
| --- | --- | --- | --- | --- | --- | --- | --- |
| careless | 1 | 3, 2, 0 | 2 | 3 | 3 | 3 |  |
| careless | 3 | 6, 8, 1 | 3 | 5 | 6 | 6 |  |
| careless | 5 | 12, 12, 1 | 4 | 10 | 10 | 7 |  |
| careless | 10 | 21, 27, 2 | 5 | 14 | 12 | 12 |  |
| careless | 20 | 41, 52, 7 | 7 | 24 | 12 | 12 |  |
| careless | 30 | 61, 79, 10 | 8 | 33 | 12 | 12 | 1 |
| middling | 1 | 3, 2, 0 | 2 | 3 | 3 | 3 |  |
| middling | 3 | 10, 5, 0 | 4 | 8 | 9 | 7 |  |
| middling | 5 | 17, 8, 0 | 5 | 12 | 10 | 7 |  |
| middling | 10 | 27, 18, 5 | 6 | 18 | 11 | 12 |  |
| middling | 20 | 44, 33, 23 | 8 | 27 | 11 | 12 |  |
| middling | 30 | 58, 49, 43 | 8 | 32 | 11 | 12 | 3 |
| careful | 1 | 4, 0, 1 | 2 | 4 | 4 | 4 |  |
| careful | 3 | 12, 2, 1 | 4 | 10 | 9 | 7 |  |
| careful | 5 | 21, 3, 1 | 5 | 15 | 11 | 7 |  |
| careful | 10 | 38, 5, 7 | 7 | 24 | 11 | 12 |  |
| careful | 20 | 67, 15, 18 | 8 | 34 | 12 | 12 |  |
| careful | 30 | 96, 23, 31 | 8 | 40 | 12 | 14 | 2 |

Each of the first ten visits brings each of them something new. A test holds
that, that no wait is longer than four visits in the first thirty, and that no
five visits go by without a win.

## What is new, and when

`node tools/career.ts --table`: a middling child's hundred visits.

| Session | pond | firefly | moth | pebble | look | New since |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 2 | 3 | 0 | 3 | 3 | 8 |
| 5 | 5 | 12 | 0 | 10 | 7 | 23 |
| 10 | 6 | 18 | 0 | 11 | 12 | 13 |
| 20 | 8 | 27 | 0 | 11 | 12 | 11 |
| 50 | 8 | 40 | 2 | 12 | 14 | 18 |
| 100 | 8 | 40 | 21 | 12 | 16 | 21 |

The longest wait for something new: 5 sessions.

## The sound

*Turn About* (`src/game/score.ts`): two players at one xylophone, each in the
other's gaps, after how the amadinda of southern Uganda is played. Five
equal steps of 240 cents, never retuned, on 213.4 Hz; 92 beats a minute in
12/8. The child's blossom is a log struck and a drop of water, higher the higher
on the board; the toad's snail comes from the pit log, with its croak. The croak
is the signature. The score lives here and not with the others in
`arcade/parts/music/scores`; its test asks of it what theirs asks of them.

## The files

| File | Holds |
|---|---|
| `src/core/board.ts` | The boards: a move makes a new one. |
| `src/core/toad.ts`, `ponds.ts`, `pebbles.ts` | The minds, the ponds and a game at one, the ways to win. |
| `src/save.ts`, `src/wardrobe.ts` | What is kept (a game in the middle with it), and the looks. |
| `src/sim/visits.ts` | A child's visits, simulated. |
| `src/game/table.ts` | Where the pads are; the lens for nine boards on a small screen. |
| `src/game/app.ts`, `art.ts`, `words.ts`, `sound.ts`, `score.ts`, `seam.ts` | The screens and the turn, what is drawn, said, heard and earned. |
| `tools/` | The strengths, the career, every screen at every size. |
