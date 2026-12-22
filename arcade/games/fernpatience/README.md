# Fernpatience

Patience on a woodland floor. The cards are pressed plants: berries and maple
leaves (warm), ferns and mushrooms (cool). The court is three birds whose names
begin with the letters on their cards: J a jay, Q a quail, K a kingfisher. Burr,
a hedgehog, keeps you company, watches the card in your hand and ties a ribbon
round every finished pile.

There is no clock, no score to chase and no way to be told off. Undo has no
limit, hints are free, and a deal that stops keeps the cards it brought home.

## The deals

- **Gentle** and **Kind** deals are proven winnable. `node tools/deals.ts`
  tries seeds in order; a best-first solver that sees every card
  (`src/core/solver.ts`) must find a way within 2,500 positions. Then a
  simulated simple child (`src/core/players.ts`: sees only the open cards,
  plays the first good thing it notices, never looks ahead, never undoes)
  plays the deal twenty times. What it wins often is gentle; the rest is kind.
  Both lists run from easiest to hardest and are dealt in order.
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

**Today's deal** is chosen by the date alone, always from the proven lists. The
day of the week says which patience.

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
marks differ in outline, in colour and, by family, in the paper they lie on. A
column spreads to use the height (38 px or more between open cards on a tall
phone, for a thumb) and draws together when it runs out of room, hidden cards
first; nothing scrolls.

## What Burr knows

`src/core/mind.ts` thinks for a few milliseconds of each frame, from the kit's
loop, so a pause stops it. It keeps a way to win from here (the hint is its
first move), the last place there was one, and whether anything is left to do.
When no order of moves can do anything more (`Ahead`, an exhaustive search
checked against a naive one in `mind.test.ts`) a card says so and offers
*Back to an open path*, *Burr digs out three* (a problem) and *New deal*. When a
hint finds no way on, the same card offers the way back. It never claims a deal
is lost, only that it has lost the scent.

## What is new, and when

Everything is earned by play. Cards brought home count whether a deal is won or
not, so a child who seldom wins opens every patience too. A win presses a find
into the leaf book (48, each with one true thing about it); a wild win, and any
win once the book is full, turns one to gold.

| Session | New about then |
|---|---|
| 1 | Fern Path, taught by Burr's paw whenever a child waits; the first find, the first hat |
| 2 to 5 | Today's deal, Three Leaves, Cobweb, the first backs and tables |
| 10 | Windfall, then Burrows; ten finds; the pond, the moth back |
| 20 | Tangle; the big flower; soon the heather table and the river back |
| 50 | a full leaf book within reach, gold finds, the lantern |
| 100 | the last gold finds and the twig crown; the meadow table and the star hedgehog still ahead |

`wardrobe.test.ts` plays simulated careers of 130 sessions: something new in the
windows round sessions 1, 5, 10, 20, 50 and 100, at most 38 dry visits in the
first hundred, and something still to earn at the end of them. Points open one
thing sooner (`skus`, priced by the host).

## The seam with AMP

- **Rounds**: a deal is a round, scored by the cards that got home (0 to 52).
  Going home keeps the deal for later and ends the round.
- **Problems**: `chest` is a basket on the card after every second win, while it
  has something to give. `revive` is Burr's digging, once a deal, when nothing is
  left to turn: the three cards wanted next come home (in the spider kind, onto
  the longest runs). Each answer gets a moment of the game's own that a tap
  skips. After a miss the card comes back without the offer; declined or
  unavailable, with it, while problems can be asked.
- **Clock**: none when `settings.hostClock`; else a small one in the bar. At
  time-up a deal in progress is saved as it stands.
- **Saves**: one JSON document (`src/save.ts`), read defensively and merged field
  by field. A game is its seed and its moves; today's deal has a place of its own.
- **Reports**: `game-over`, `offer`.
- **Stress**: `settings.stress` keeps all fifty-two cards flying over the table.

## The code

- `src/core/`: pure and deterministic, no DOM. `variants.ts`, `rules.ts`,
  `game.ts` (moves, undo as a replay, text for a save), `tap.ts`, `solver.ts`,
  `mind.ts`, `players.ts`, `deals.ts`, `finds.ts`, `voice.ts` (what Burr says,
  with a memory).
- `src/save.ts`, `src/wardrobe.ts`: the save, and what is earned and how.
- `src/game/`: `app.ts` the screens, `table.ts` the cards and the hand,
  `layout.ts` where everything goes, `drop.ts` where a card let go lands,
  `faces.ts`, `suits.ts`, `birds.ts`,
  `backs.ts` the cards, `burr.ts`, `scenery.ts` the six tables, `flourish.ts`
  the five finales, `finds-art.ts`, `sound.ts` (all synthesised; each home has
  its own voice and each rank its note), `seam.ts` (tested against a fake
  `Arcade`).

## Checks

    npm test                rules, 910 proofs, solver, layout, save, careers, seam
    node tools/hand.ts      whole deals dragged by finger and mouse, exact and careless
    node tools/steady.ts    nothing flashes or replays; undo, double taps, the menu
    npm run accept          the arcade check's 12 rules, then tools/layout.ts
    node tools/layout.ts --wide

`tools/layout.ts` walks every screen at eight frame sizes with safe-area insets
and checks that controls fit, are at least 44 px, overlap nothing and lie over no
pile, and that no text is cut or covered. In the game's frame,
`fernpatienceTest.pilot = "solver"` or `"simple"` plays for a script.

Commands: [`../README.md`](../README.md#commands).
