# Fernpatience

Patience on a woodland floor. The cards are pressed plants: berries and maple
leaves (warm), ferns and mushrooms (cool). The court is three birds whose names
begin with the letters on their cards: J a jay, Q a quail, K a kingfisher. Burr,
a hedgehog, keeps you company, watches the card in your hand and ties a ribbon
round every finished pile. The woods come to see Burr: twenty-four guests, one after
another, each for a while on Burr's back. And now and then, after a win, Burr
rolls over all fifty-two cards and stands up wearing them.

There is no clock, no score to chase and no way to be told off. Undo has no
limit, hints are free, and a deal that stops keeps the cards it brought home.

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
  list. A win goes up, a loss goes down, below the first tricky deal too, and the
  next deal is the nearest one not dealt before. So a child who loses meets
  deals to win again, and one who wins climbs to the hardest within a hundred.
  After four gentle wins in a row the card offers *A trickier one*.
- `src/core/deals.json` (the seeds) ships. `src/core/proofs.json` does not: it
  holds a winning line for each of the 910 deals, and `npm test` replays every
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
| Three Leaves | Klondike, draw three | 30 | 100 | 56%, 0% |
| Cobweb | Spiderette, one suit | 40 | 80 | 65%, 15% |
| Windfall | Yukon | 40 | 80 | 47%, 8% |
| Burrows | FreeCell | 40 | 80 | 43%, 2% |
| Tangle | Spiderette, two suits | 20 | 80 | 65%, 0% |

Three simulated children, on real deals through the real save
(`node tools/career.ts --table`; `tools/career.test.ts` holds them): the careless
one strays from what looks best, the simple one plays what it notices, the
patient one also begins a deal again up to three times.

| Share of deals won | deals 1 to 40 | 41 to 80 | 81 to 120 |
|---|---|---|---|
| Careless, gentle | 75% | 48% | 63% |
| Careless, tricky | 48% | 50% | 48% |
| Simple, gentle | 85% | 50% | 68% |
| Simple, tricky | 48% | 53% | 38% |
| Patient, gentle | 98% | 95% | 83% |
| Patient, tricky | 73% | 60% | 65% |

A child who only taps, with no thought at all, wins about two in five of Fern
Path's twenty easiest deals in 1,200 taps.

**Today's deal** is chosen by the date alone, always from the proven lists: the
gentle ones, and for Fern Path the easiest tricky ones too. The day of the week
says which patience. One left unfinished at midnight goes on as an ordinary deal.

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
loop, so a pause stops it. It keeps a way to win from here (the hint is its
first move), the last place there was one, and whether anything is left to do.
When no order of moves can do anything more (`Ahead`, an exhaustive search
checked against a naive one in `mind.test.ts`) a card says so and offers
*Back to an open path*, *Burr digs out three* (a problem) and *New deal*. When a
hint finds no way on, the same card offers the way back; and when the way was lost
some moves ago and nobody asked, Burr sniffs and the hint button glows. It never claims a deal
is lost, only that it has lost the scent.

## What is new, and when

Everything is earned by play. Cards count as they come home, each once, whether a
deal is won or not and however short the visit. A win presses a find into the
leaf book (48, each with one true thing about it); a wild win, and any win once
the book is full, turns one to gold. A thing just opened is shown as a picture on
the card after the win: a tap puts it on, or deals it.

`npm run --silent career` plays a hundred visits of two deals, by the simple
child, with no points and no problems. New things, by visit:

| Visit | So far | Among them |
|---|---|---|
| 1 | 7 | Three Leaves, Toadstool, Acorn cap, Ladybird; 2 finds |
| 5 | 20 | Autumn, Snail, tricky deals, Cobweb, Robin, Fireflies, Orange tip, Frog; 3 finds |
| 10 | 31 | Windfall, Acorn, Mushroom, Wood mouse, Bumblebee, Garden spider, Stag beetle, Newt; 3 finds |
| 20 | 48 | Burrows, Moth, Pond, Scarf, Daisies, Wren, Big flower; 9 finds |
| 50 | 87 | Tangle, Heather, Dragonfly, Snow, River, Mole, Basket, Flock, Bat; 26 finds |
| 100 | 101 | Lantern, Little owl, Gold leaf, Red squirrel, Caterpillar, Duckling, Grasshopper, Leveret, Twig crown; 5 finds |

A find turned to gold is not counted. Over twelve careers (three children, four
seeds each) the longest wait is 7 visits. `tools/career.test.ts` holds them: something
new in each of the first ten visits, never ten without in the hundred, even with
every find left out, and something still ahead after the hundredth.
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
- **Saves**: one JSON document (`src/save.ts`, version 2; version 1 is read and
  carried over), read defensively and merged field by field. A game is its seed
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
  `mind.ts`, `players.ts`, `deals.ts`, `ladder.ts`, `finds.ts`, `guests.ts`, `voice.ts` (what Burr says,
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

    npm test                rules, 910 proofs, solver, layout, save, ladder, careers, seam
    node tools/hand.ts      whole deals dragged by finger and mouse, exact and careless
    node tools/taps.ts      every button tapped twice; a save that comes late; time up in mid-drag
    node tools/steady.ts    nothing flashes or replays; undo, double taps, the menu
    npm run accept          the arcade check's rules, then tools/layout.ts
    node tools/layout.ts --wide

`tools/layout.ts` walks every screen at eight frame sizes with safe-area insets
and checks that controls fit, are at least 44 px, overlap nothing and lie over no
pile, and that no text is cut or covered. In the game's frame,
`fernpatienceTest.pilot = "solver"` or `"simple"` plays for a script.

Commands: [`../README.md`](../README.md#commands).
