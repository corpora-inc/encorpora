# Fernpatience

Patience on a woodland floor. The cards are pressed plants: berries and maple
leaves (warm), ferns and mushrooms (cool). The court is three birds whose names
begin with the letters on their cards: J a jay, Q a quail, K a kingfisher. Burr,
a hedgehog, keeps you company, watches the card in your hand and ties a ribbon
round every finished pile. The woods come to see Burr: twenty-four guests, one after
another, each for a while on Burr's back. And now and then, after a win, Burr
rolls over all fifty-two cards and stands up wearing them.

There is no clock, no score to chase and no way to be told off. Undo has no
limit, a hint is always there, and a deal that stops keeps the cards it brought home.

## The deals

- **Gentle** and **Kind** deals are proven winnable. `node tools/deals.ts`
  tries seeds in order; a best-first solver that sees every card
  (`src/core/solver.ts`) must find a way within 2,500 positions. Then a
  simulated simple child (`src/core/players.ts`: sees only the open cards,
  plays the first good thing it notices, never looks ahead, never undoes)
  plays the deal twenty times. What it wins often is gentle; the rest is kind.
  Both lists run from easiest to hardest. The game calls the second kind
  **Tricky**.
- **Which comes next** (`src/core/ladder.ts`): a child stands on a rung of the
  list, the gentle deals first and the tricky ones after them. A win goes up, a
  loss goes down, and the next deal is the nearest one not dealt before. So a
  child who loses meets deals to win again, and one who wins climbs. Within one
  patience no deal comes back before sixty others have been.
- **The first deals** of a patience are the kindest: the youngest simulated
  child, whose hand strays far from what looks best, wins them four times in
  five or better. The gentle list runs in the order that child finds them.
- **What Play deals** (`playDeal` in `src/game/seam.ts`): the child's own
  patience, the one last chosen by hand, in the mood they chose; each new one as
  it opens; and every third deal another that is open, the one played least. A
  visit is always gentle, never follows a loss, and after one that was lost Play
  stays away from that patience for 20 deals or more (Tangle, 40). After a
  choice by hand five more of it come first. So a child who never opens Games
  meets all six. After four gentle wins in a row the card offers *A trickier one*.
- `src/core/deals.json` (the seeds) ships. `src/core/proofs.json` does not: it
  holds a winning line for each of the 1,152 deals, and `npm test` replays every
  one, card by card, under the game's own rules.
- In two suits next to no plain shuffle is one the simple child wins (one in
  130,000 tried), so Tangle's gentle deals come from a loose shuffle: packets of
  up to four that follow in one suit stay together (`loose` in `rules.ts`).
- **Wild** deals are any shuffle at all, and the game says that some have no way
  home.
- A deal left for a new one, or started again, is kept: undo on the new one's
  first cards brings it back, and its cards are counted once.

| Patience | Traditional name | Gentle | Kind | The simple child wins (gentle, kind) |
|---|---|---|---|---|
| Fern Path | Klondike, draw one | 80 | 240 | 92%, 11% |
| Three Leaves | Klondike, draw three | 86 | 100 | 69%, 0% |
| Cobweb | Spiderette, one suit | 86 | 80 | 70%, 15% |
| Windfall | Yukon | 86 | 80 | 53%, 8% |
| Burrows | FreeCell | 76 | 80 | 47%, 2% |
| Tangle | Spiderette, two suits | 78 | 80 | 67%, 0% |

Three simulated children, on real deals through the real save
(`node tools/career.ts --table`; `tools/career.test.ts` holds them): the careless
one strays from what looks best, the simple one plays what it notices, the
patient one also begins a deal again up to three times.

| Share of deals won | deals 1 to 40 | 41 to 80 | 81 to 120 |
|---|---|---|---|
| Careless, gentle | 88% | 78% | 73% |
| Careless, tricky | 43% | 48% | 40% |
| Simple, gentle | 88% | 88% | 83% |
| Simple, tricky | 45% | 45% | 58% |
| Patient, gentle | 98% | 100% | 98% |
| Patient, tricky | 75% | 60% | 68% |

Whether thinking pays, and whether the hint plays the game
(`node tools/children-sim.ts`; `tools/children.test.ts` and
`children-tricky.test.ts` hold it). Forty deals from all along each list, up to
1,200 things done in each, a tricky deal begun again up to three times. The
tapper taps anything at random; the sweeper goes along the row; the hint-taker
takes every move the paw shows, every way back, and then taps whatever is lit;
the careless child thinks half the time; the careful one always, and takes moves
back when nothing comes of them. Holding Enter wins nothing anywhere.

| Deals won | Tapper | Sweeper | Hint-taker | Careless | Careful |
|---|---|---|---|---|---|
| Fern Path, gentle | 60% | 60% | 73% | 90% | 98% |
| Fern Path, tricky | 23% | 18% | 50% | 60% | 65% |
| Three Leaves, gentle | 18% | 10% | 28% | 65% | 100% |
| Three Leaves, tricky | 5% | 8% | 25% | 25% | 65% |
| Cobweb, gentle | 0% | 3% | 10% | 95% | 98% |
| Cobweb, tricky | 0% | 0% | 0% | 73% | 88% |
| Windfall, gentle | 30% | 25% | 45% | 73% | 88% |
| Windfall, tricky | 8% | 13% | 40% | 57% | 50% |
| Burrows, gentle | 3% | 3% | 0% | 45% | 83% |
| Burrows, tricky | 0% | 0% | 3% | 23% | 33% |
| Tangle, gentle | 0% | 0% | 0% | 85% | 100% |
| Tangle, tricky | 0% | 0% | 0% | 5% | 35% |

Fern Path's gentle deals are the kindest, and a hand that taps on for a
thousand taps opens more than half of them by chance. In three hundred, more
than a sitting, it wins 4% (the sweeper 4%, the hint-taker 45%), the careless
child 88% and the careful one 97%, over a hundred deals. So the first deals stay
as kind as they are.

And whether a stuck child gets unstuck (`node tools/lamp-sim.ts`;
`tools/lamp.test.ts` holds it): the young, the careless and the thinking child
play their own way, and press the lamp when nothing has come of ten moves. Deals
won of 48, with Burr's lamp, and in brackets with one that shows every move for
ever.

| Won of 48 | Young | Careless | Thinking |
|---|---|---|---|
| Fern Path, gentle | 48 (48) | 48 (48) | 48 (48) |
| Fern Path, tricky | 25 (39) | 21 (35) | 22 (36) |
| Three Leaves, gentle | 40 (42) | 40 (42) | 44 (45) |
| Three Leaves, tricky | 21 (24) | 18 (21) | 21 (25) |
| Cobweb, gentle | 37 (37) | 37 (37) | 41 (41) |
| Cobweb, tricky | 15 (16) | 17 (18) | 10 (12) |
| Windfall, gentle | 30 (30) | 32 (32) | 37 (38) |
| Windfall, tricky | 14 (20) | 12 (20) | 17 (21) |
| Burrows, gentle | 42 (44) | 45 (45) | 47 (47) |
| Burrows, tricky | 26 (32) | 34 (38) | 35 (38) |
| Tangle, gentle | 29 (29) | 37 (39) | 43 (43) |
| Tangle, tricky | 2 (2) | 1 (1) | 3 (3) |

By Play alone, over twenty careers of sixty deals with no hints, the young child
wins 93% on gentle and never loses more than two in a row.

**Today's deal** is chosen by the date alone, always from the proven lists: the
gentle ones, and for Fern Path the easiest tricky ones too. The day of the week
says which patience. One left unfinished at midnight goes on as an ordinary deal, now or
after the one in hand. Twelve can wait; should one ever have to give way, Burr
says so.

## The hand

The rules are always ahead of the picture: a move changes the game at once and
the cards glide to where they already are, so a new touch reads where they are
going and a fast player never waits.

- **Tap** a card: it goes to its best place with what lies on it (home; then
  the longest pile it fits, its own suit first in the spider kind; then an empty
  place). A card inside a run that
  cannot go alone takes the run above it along.
- **Drag** it: the card stays under the finger in the same frame, the ones on it
  follow with a little give, and each place it can go is lit. Letting go
  anywhere along a column is enough, and the place under the card always beats
  the speed of the hand; a flick over nothing reaches what it is thrown at.
  Anywhere else it glides back.
- Two taps on one spot within 420 ms are one move: nobody has seen the card
  underneath yet. A press that becomes a drag always counts.
- Undo, the draw key or a second finger's button lets go of a card in hand
  before it changes the table.
- The first card laid on one of the other family lights both, each in the warmth
  of its suit, and Burr says it once: warm and cool take turns. The paw picks
  such a move for a child who waits. The right rank on the wrong family gets a
  word too.
- **Keys**: arrows walk the piles (up and down also choose how many cards),
  Space sends to the best place, Enter lifts and then arrows choose among the
  legal places, D turns the stock, H hints, Z undoes, F finishes, Escape is the
  menu.

A covered card shows its top strip, so the rank and the suit stand side by side
there, as large as the width allows (21 px on a 40 px card at 320 px). The four
marks differ in outline and in colour. The families differ without colour: warm
cards are pale with round corners, cool ones a step darker with their corners
cut, and both show in a covered card's strip. A column spreads to use the height (38 px or more between open cards on a tall
phone, for a thumb) and draws together when it runs out of room, hidden cards
first; nothing scrolls.

**One tap, one thing** (`src/game/settle.ts`): for 420 ms after the screen changes
it takes no press, so a second tap never lands on what the first one revealed.
A thing not open yet opens a card about it; only that card has a way to buy.

## What Burr knows

`src/core/mind.ts` thinks for a few milliseconds of each frame, from the kit's
loop, so a pause stops it. It keeps a way to win from here, the last place there was one, and whether anything is left to do.
When no order of moves can do anything more (`Ahead`, an exhaustive search
checked against a naive one in `mind.test.ts`) a card says so and offers
*Back to an open path*, *Burr digs out three* (a problem) and *New deal*. It
never claims a deal is lost, only that it has lost the scent.

**A hint** (`src/core/help.ts`) teaches and does not play:

- The first press lights every card that fits somewhere, good moves and poor
  ones alike. Which to move is the child's to say. It is always there.
- Pressed again with nothing moved, the paw leads, a move at a time, along a way
  that wins, until something new comes: a card home, one turned up. The child
  makes each move. It takes one of the five leaves on the lamp (two in Windfall, and in Fern Path
  when it is not gentle); so does a way
  back to an open path. A leaf grows back for what the child
  does alone: for every two new things, or ten new tries on the table that
  bring none, so trying helps a child who is stuck (turning the pile round, or
  going back to a table seen before, does not count; a new row dealt from it in
  Cobweb and Tangle is something new).
  The leaves are kept with the deal.
- In a child's first two deals, and the first of each patience, the paw shows
  up to four moves unasked (two, if they are not gentle). After them a child who waits sees the cards lit.
- When the pile has gone round twice with nothing changed, Burr speaks up once:
  the card, if no way on is known; else the paw or the lit cards.
- When the way was lost some moves ago, Burr sniffs and the lamp glows.

## What is new, and when

Everything is earned by play. Cards count as they come home, each once, whether a
deal is won or not and however short the visit. A win presses a find into the
leaf book (48, each with one true thing about it); a wild win, and any win once
the book is full, turns one to gold. A thing just opened is shown as a picture on
the card after the win: a tap puts it on, or deals it.

`npm run --silent career` plays a hundred visits of one deal, by the simple
child, who only ever taps Play: every visit a new one, on the save the last one
stored, with no points and no problems. New things, by visit:

| Visit | New since the row before | Among them |
|---|---|---|
| 1 | 4 | Acorn cap, Ladybird; 1 find |
| 5 | 10 | Toadstool, Three Leaves, Snail, Autumn, Fireflies, Robin; 4 finds |
| 10 | 13 | Acorn, Mushroom, Cobweb, Orange tip, Windfall, Frog, Moth, Pond; 5 finds |
| 20 | 18 | Wood mouse, Bumblebee, Daisies, Burrows, Garden spider, Stag beetle, Big flower, Newt; 10 finds |
| 50 | 37 | Heather, Tangle, Wren, River, Basket, Flock, Dragonfly, Lantern, Mole; 28 finds |
| 100 | 7 | Bat, Gold leaf, Glow-worm, Little owl, Red squirrel, Caterpillar, Duckling |

A find turned to gold is not counted. The longest wait is 8 visits.
`tools/career.test.ts` holds that child, a careless and a patient one to
something new in each of the first ten visits and never ten without in the
hundred, and one who taps with no thought at all to the second. A child who
chooses from Games and plays two deals a visit is held to the same, even with
every find left out.

**A win** looks different each time (`src/game/flourish.ts`): the finale chosen
in Looks comes every other win and the others a child has take turns between;
each has three forms, and the win's own seed says which way it turns and leans
and which card goes where. The card says one true thing the child did
(`src/core/story.ts`): the longest run, the suit home first, no hints asked,
nothing taken back, out of a tight spot. Each has its turn before one comes again.

Points open one thing sooner (`skus`, priced by the host).

## The seam with AMP

- **Rounds**: a deal is a round, scored by the cards that got home (0 to 52).
  Going home keeps the deal for later and ends the round.
- **Problems**: `chest` is a basket on the card after every second win (counted in
  the save, so one win a visit is enough), while it has something to give. `revive` is Burr's digging, once a deal, when nothing is
  left to turn: the three cards wanted next come home (in the spider kind, onto
  the longest runs). Each answer gets a moment of the game's own that a tap
  skips. After a miss the card comes back without the offer; declined or
  unavailable, with it, while problems can be asked.
- **Clock**: none when `settings.hostClock`; else a small one in the bar. At
  time-up a deal in progress is saved as it stands.
- **Saves**: one JSON document (`src/save.ts`, version 3; versions 1 and
  2 are read and carried over), read defensively and joined field by
  field with the last one both devices had, so nothing spent or finished comes back. A game is its seed
  and its moves; today's deal has a place of its own. Nothing begins before the
  save has come: a tap waits for it, the hand on the title shuffling. Two games
  in progress are both kept, one waiting to go on after the other, and a game
  that is over is remembered, so no older save revives it.
- **Music**: *Four Small Dances* (`arcade/parts/music/scores/fernpatience.ts`), a
  slow minuet where each suit has a key, an instrument and a dance of its own.
  `src/game/score.ts` names where play stands (title, shelf, deal, run, nearly,
  stuck, flying, won, problem, end); `src/game/sound.ts` says it to the music, with
  how much is home and every action. A finished suit has its dance to the end.
- **Pilot**: `settings.pilot` plays gentle deals and leaves wild ones, for the checks.
- **Reports**: `game-over`, `offer`.
- **Stress**: `settings.stress` keeps all fifty-two cards flying over the table.

## The code

- `src/core/`: pure and deterministic, no DOM. `variants.ts`, `rules.ts`,
  `game.ts` (moves, undo as a replay, text for a save), `tap.ts`, `solver.ts`,
  `mind.ts`, `help.ts`, `story.ts`, `players.ts`, `deals.ts`, `ladder.ts`, `finds.ts`, `guests.ts`, `voice.ts` (what Burr says,
  with a memory).
- `src/save.ts`, `src/wardrobe.ts`: the save, and what is earned and how.
- `src/game/`: `app.ts` the screens, `table.ts` the cards and the hand,
  `layout.ts` where everything goes, `drop.ts` where a card let go lands,
  `faces.ts`, `suits.ts`, `birds.ts`,
  `backs.ts` the cards, `burr.ts`, `scenery.ts` the six tables, `flourish.ts`
  the five finales, `roll.ts` Burr's own, `finds-art.ts`, `guests-art.ts`,
  `settle.ts`, `homing.ts` the last cards going home, `score.ts`, `sound.ts` (each home has its own voice and
  each rank its note), `seam.ts` (tested against a fake
  `Arcade`).

## Checks

    npm test                rules, 1,152 proofs, solver, layout, save, ladder, hints, careers, seam
    node tools/hand.ts      whole deals dragged by finger and mouse, exact and careless
    node tools/taps.ts      every button tapped twice; a save that comes late; time up in mid-drag
    node tools/steady.ts    nothing flashes or replays; undo, double taps, the menu
    npm run accept          the arcade check's rules, then tools/layout.ts
    node tools/layout.ts --wide

`tools/layout.ts` walks every screen, dark and light, at eight frame sizes with safe-area insets
and checks that controls fit, are at least 44 px, overlap nothing and lie over no
pile and not over Burr, and that no text is cut or covered. In the game's frame,
`fernpatienceTest.pilot = "solver"` or `"simple"` plays for a script.

Commands: [`../README.md`](../README.md#commands).
