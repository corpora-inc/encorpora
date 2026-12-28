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
10, the chance that it sees its own row goes from 5 to 97 in a hundred, the
child's from 12 to 94, and looking ahead from never to 85, one to four moves
deep. No toad is ever perfect. The mistakes come from the game's seed.

Asleep (below 1.5: at the Home Pond, until the second firefly), it never makes a move that leaves the child no way out while it
has another. From the second loss to a toad not yet won back, that toad eases a
step for each; a win takes back one. Two shared in a row count as a loss.

**What watching is worth.** The eyes tell the truth: a row they have shown and
the child has left open, an awake toad goes for (nine times in ten; half asleep,
three). And a toad whose row was stopped is startled: wide-eyed, it has lost its
thread, and for some moves sees neither its rows nor the child's. The sleepier it
is, the longer that lasts; a bright one has its wits about it again at once. A win
in which a row was stopped takes back none of its ease, and a child who has lost a
few and did stop one gets a step more.

Every loss eases the toad, whoever lost it and however. After ten games without
a win, two visits, Play leads home, to a toad fast asleep, until there is one. No
toad knows in what order pads were pressed.

## The curve

`node tools/strengths.ts`: games won and lost in a hundred by simulated
children, half begun by each side, with no easing. The mindless one
presses any pad; the one in order presses the first free pad every time. None of them watches the toad's eyes, so a child who does will win
more.

| Pond | Fireflies | In order | Mindless | Careless | Middling | Careful | Moves |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Home Pond | 0 | 62 won, 28 lost | 49 won, 41 lost | 67 won, 21 lost | 79 won, 6 lost | 95 won, 1 lost | 7 |
| Home Pond | 5 | 9 won, 89 lost | 6 won, 82 lost | 14 won, 80 lost | 32 won, 36 lost | 48 won, 5 lost | 7 |
| Dragonfly Pond | 0 | 51 won, 43 lost | 42 won, 43 lost | 49 won, 40 lost | 75 won, 7 lost | 95 won, 1 lost | 7 |
| Dragonfly Pond | 5 | 4 won, 95 lost | 6 won, 81 lost | 13 won, 81 lost | 31 won, 54 lost | 50 won, 42 lost | 7 |
| Sinking Pond | 0 | 37 won, 63 lost | 32 won, 68 lost | 50 won, 50 lost | 87 won, 13 lost | 100 won, 1 lost | 8 |
| Sinking Pond | 5 | 4 won, 96 lost | 5 won, 96 lost | 8 won, 92 lost | 41 won, 60 lost | 71 won, 28 lost | 9 |
| Wide Pond | 0 | 36 won, 64 lost | 21 won, 78 lost | 46 won, 54 lost | 85 won, 14 lost | 100 won, 0 lost | 7 |
| Wide Pond | 5 | 1 won, 99 lost | 1 won, 96 lost | 6 won, 92 lost | 34 won, 58 lost | 86 won, 11 lost | 7 |
| Big Pond | 0 | 36 won, 64 lost | 11 won, 87 lost | 40 won, 59 lost | 85 won, 10 lost | 98 won, 0 lost | 13 |
| Big Pond | 5 | 0 won, 100 lost | 1 won, 100 lost | 1 won, 98 lost | 10 won, 83 lost | 51 won, 34 lost | 11 |
| Reed Pond | 0 | 20 won, 77 lost | 7 won, 81 lost | 23 won, 63 lost | 60 won, 13 lost | 84 won, 1 lost | 14 |
| Reed Pond | 5 | 0 won, 100 lost | 0 won, 97 lost | 1 won, 93 lost | 4 won, 60 lost | 21 won, 22 lost | 13 |
| Nine Ponds | 0 | 50 won, 46 lost | 49 won, 37 lost | 87 won, 9 lost | 98 won, 1 lost | 100 won, 0 lost | 42 |

Hands that press without looking, in any order, and children who try (`src/sim/trying.ts`),
in visits of five games with easing. Wins in a hundred, and the most visits
running without one. Tests hold every hand under the careless child, the three
who try at what they won before, and nobody past three visits.

| Who | First visit | Ten visits | Sixty visits | Longest without a win |
| --- | --- | --- | --- | --- |
| first free | 53 | 42 | 51 | 1 |
| last free | 59 | 41 | 51 | 1 |
| columns | 57 | 43 | 51 | 1 |
| slants | 51 | 41 | 49 | 1 |
| spiral | 43 | 37 | 45 | 2 |
| middle of what is free | 54 | 41 | 49 | 1 |
| random | 42 | 35 | 40 | 2 |
| careless | 56 | 46 | 56 | 1 |
| reading order, takes half of its rows, stops one in five | 63 | 48 | 56 | 1 |
| reading order, takes most of its rows, stops one in three | 68 | 50 | 58 | 1 |
| builds left to right, takes every row, stops one in ten | 74 | 53 | 57 | 0 |
| tries, does not watch the eyes | 59 | 45 | 53 | 1 |
| the same child, watching them | 84 | 59 | 66 | 1 |

A hand going along a line does make rows, and every loss eases the toad, so the
gap is small. At some ponds alone, the Dragonfly and Reed Ponds and with one or
two of the orders the Home Pond, a hand still does as well as the careless child
or a little better against a fresh toad: that child scatters its pads.

`node tools/career.ts --children`: thirty visits of five games, pressing only
Play, the save loaded again for each visit, no points and no problems.

| Child | Visit | Won, lost, shared so far | Ponds | Fireflies | Pebbles | Looks | Longest wait |
| --- | --- | --- | --- | --- | --- | --- | --- |
| inOrder | 1 | 2, 2, 1 | 2 | 2 | 2 | 3 |  |
| inOrder | 3 | 5, 9, 1 | 3 | 5 | 5 | 4 |  |
| inOrder | 5 | 9, 14, 2 | 4 | 8 | 8 | 7 |  |
| inOrder | 10 | 20, 27, 3 | 6 | 15 | 9 | 12 |  |
| inOrder | 20 | 42, 52, 6 | 8 | 27 | 12 | 12 |  |
| inOrder | 30 | 67, 74, 9 | 8 | 35 | 12 | 12 | 3 |
| mindless | 1 | 1, 3, 1 | 2 | 1 | 1 | 3 |  |
| mindless | 3 | 6, 7, 2 | 3 | 5 | 6 | 5 |  |
| mindless | 5 | 9, 12, 4 | 4 | 8 | 9 | 7 |  |
| mindless | 10 | 18, 24, 8 | 6 | 15 | 12 | 12 |  |
| mindless | 20 | 34, 51, 15 | 8 | 26 | 12 | 12 |  |
| mindless | 30 | 54, 76, 20 | 8 | 32 | 12 | 12 | 3 |
| careless | 1 | 2, 1, 2 | 2 | 2 | 2 | 3 |  |
| careless | 3 | 8, 4, 3 | 4 | 8 | 8 | 5 |  |
| careless | 5 | 12, 10, 3 | 5 | 11 | 9 | 7 |  |
| careless | 10 | 22, 23, 5 | 7 | 19 | 11 | 12 |  |
| careless | 20 | 43, 45, 12 | 8 | 29 | 12 | 12 |  |
| careless | 30 | 76, 62, 12 | 8 | 37 | 12 | 14 | 3 |
| middling | 1 | 3, 1, 1 | 3 | 3 | 3 | 3 |  |
| middling | 3 | 11, 3, 1 | 5 | 9 | 8 | 5 |  |
| middling | 5 | 15, 6, 4 | 5 | 12 | 10 | 7 |  |
| middling | 10 | 31, 9, 10 | 8 | 23 | 11 | 12 |  |
| middling | 20 | 58, 21, 21 | 8 | 34 | 12 | 12 |  |
| middling | 30 | 85, 31, 34 | 8 | 40 | 12 | 14 | 3 |
| careful | 1 | 5, 0, 0 | 3 | 5 | 5 | 3 |  |
| careful | 3 | 15, 0, 0 | 5 | 12 | 10 | 5 |  |
| careful | 5 | 21, 1, 3 | 6 | 16 | 11 | 7 |  |
| careful | 10 | 40, 2, 8 | 8 | 26 | 12 | 12 |  |
| careful | 20 | 77, 11, 12 | 8 | 38 | 12 | 14 |  |
| careful | 30 | 103, 20, 27 | 8 | 40 | 12 | 15 | 3 |

Each of the first ten visits brings each of them something new. A test holds
that, that no wait is longer than four visits in the first thirty, and that no
five visits go by without a win.

## What is new, and when

`node tools/career.ts --table`: a middling child's hundred visits. Fireflies and moths
are counts of wins, so they are listed and are not counted as new.

| Session | pond | firefly | moth | pebble | moon board | trick | visitor | look | New since |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 3 | 3 | 0 | 3 | 0 | 0 | 0 | 3 | 6 |
| 5 | 5 | 12 | 0 | 10 | 0 | 0 | 1 | 7 | 14 |
| 10 | 8 | 23 | 0 | 11 | 3 | 1 | 1 | 12 | 13 |
| 20 | 8 | 34 | 0 | 12 | 7 | 3 | 3 | 12 | 9 |
| 50 | 8 | 40 | 18 | 12 | 7 | 8 | 10 | 16 | 16 |
| 100 | 8 | 40 | 24 | 12 | 7 | 8 | 18 | 16 | 8 |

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
