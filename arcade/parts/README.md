# Arcade parts

What every arcade game needs, as small tested parts, so that a new game is
mostly its own play, art and sound. A game imports a part by path, the way it
imports the kit; its build keeps only what it uses.

```ts
import { Rng } from "../../../parts/rng/index.ts"
```

| Part | What it is |
|---|---|
| [`rng`](#rng) | Chance from a seed, streams, today's seed, no droughts, nothing said twice. |
| [`save`](#save) | What is kept: read, merged, brought up to date. |
| [`wardrobe`](#wardrobe) | Looks: earned, bought or given; the shop over them. |
| [`seam`](#seam) | The game's side of the host: the store, rounds, offers, money, events. |
| [`loop`](#loop) | One loop; what waits; equal steps; a slow device. |
| [`input`](#input) | Finger, mouse and keys as one stream; a press a moment early. |
| [`audio`](#audio) | The way out to the kit's context: buses, a room, a limiter; one-shot effects. A game's score comes from `music`. |
| [`fx`](#fx) | Springs, tweens, a shake, particles, numbers that pop. |
| [`shell`](#shell) | The screens every game has: structure and behavior, no look. |
| [`offer`](#offer) | The mark on every button that asks for a problem: 2 + 3 on a little card, the same in every game. |
| [`layout-tool`](#layout-tool) | Every screen measured at every size. |
| [`children`](#children) | Simulated children, the mindless with them, over many seeds: thinking pays, the hint does not play, the first stage is kind. |
| [`career`](#career) | A hundred sessions simulated: what is new, and when. |
| [`grid`](#grid) | A board of cells on any screen: where it goes, what a finger means, a cursor for the keys, marks told apart by shape. |
| [`deck`](#deck) | Cards by your own names, a deal from a seed, piles, what each may see; a hand on any screen, played by tap, drag or key. |
| [`turns`](#turns) | A match of two: moves, take-back, an opponent that takes its time and eases, put down and picked up. |
| [`search`](#search) | How that opponent thinks: one dial, mistakes from a seed, never a missed frame. A hint that teaches and does not play. |
| [`words`](#words) | Every word a child can read, read against what is not said to children. |

## Start a game

    node arcade/parts/bin/new-game.ts <id> "<Title>"
    cd arcade/games/<id> && npm ci && npm run dev

copies [`starter/`](starter/README.md): a small whole game on all of the parts,
to be replaced piece by piece. `games/hello` stays the sample of the bare kit.

### One install

The tools (Vite, TypeScript, Biome) are installed once, by
[`arcade/package.json`](../package.json). A game made by `new-game` names none
of its own: Node, npm and TypeScript look upward and find these. Its
`npm ci` runs [`bin/tools.ts`](bin/tools.ts), which installs them if they are
missing or out of date, one install at a time; so CI, the shelf's build and a
person type the same `npm ci` as for any game. A game that still lists its own
tools uses its own. To move one over, take `devDependencies` out of its
`package.json`, add the `postinstall` line, and make its lock file again
(`npm install --package-lock-only --ignore-scripts`).

## What the games copied, and what the part is

Read from the twelve games written before the parts (Deepswarm is a wrapper
round another game, and left out). "Lines" is the median of the copies;
"shared" is how many of those lines stand in half of the games or more, word
for word but for the game's name. What was the same with other names is not
counted.

| Thing | Games | Lines (least to most) | Shared | Started from | What varies by game | Part |
|---|---|---|---|---|---|---|
| `rng.ts` | 9 | 41 (35–51) | 27 | peekaburrow (state in the open), hopcrown (shuffle, normal), dragonjar (weights) | nothing | `rng` |
| `seam.ts` | 12 | 438 (360–526) | 180 | peekaburrow, hopcrown | what a round does to the save; what an offer gives | `seam` |
| `seam.test.ts` | 12 | 485 (372–609) | 181 | peekaburrow | the same | `seam` (tests, and `fake.ts` for the game's) |
| `save.ts` | 12 | 204 (118–295) | 26 | peekaburrow, flip-canyon (fitting) | which fields | `save` |
| `wardrobe.ts` | 10 | 84 (71–113) | 16 | peekaburrow | shelves, looks, measures | `wardrobe` |
| `sound.ts` | 12 | 287 (129–377) | 45 | peekaburrow (room), hopcrown (echo, voices), wobblejam (thinning), flip-canyon (beds) | every instrument, scale, tune | `audio`; tunes in `music` |
| `fx.ts` or `particles.ts` | 11 | 138–213 (95–295) | 27–32 | peekaburrow (pool), tidebloom (headlines), wobblejam (words kept on screen) | what flies, how it is drawn | `fx` |
| `input.ts` | 5 | 96 (75–251) | 11 | wobblejam, foldfox | what a gesture does | `input` |
| `dom.ts` | 11 | 49 (31–57) | 37 | any of seven that are identical | nothing | `shell` |
| `app.ts` | 12 | 1,572 (946–1,932) | 211 | peekaburrow, hopcrown, wobblejam, dragonjar | the play; what is on each screen | `shell`, `loop`, `seam` |
| `style.css` | 12 | 1,618 (1,322–2,240) | 663 | peekaburrow | the look; sizes | `shell` (`shell.css`) |
| `tools/layout.ts` | 12 | 381 (242–541) | 184 | peekaburrow, hopcrown (text for listeners) | the walk through the screens | `layout-tool` |

### The first port

`games/peekaburrow`, moved onto the parts with nothing changed that a child
sees or hears (a fix came after, on its own):

| | Before | After |
|---|---|---|
| Lines (code, styles, tests, tools) | 13,648 | 11,545 |
| `app.ts` | 1,932 | 1,650 |
| `style.css` | 2,240 | 1,441 |
| `seam.ts` | 451 | 240 |
| `save.ts` | 295 | 182 |
| `sound.ts` | 249 | 187 |
| `tools/layout.ts` and `tools/play.ts` | 607 | 272 |
| First load, compressed | 86.7 kB | 91.8 kB |

Checked by running both builds on one clock with chance fixed: 37 screens at
seven sizes, every element's place, text, computed style and painted pixels
the same. Every sound the game makes schedules the same voices.

## The parts

### rng

`Rng` (one integer of state, `state`, that goes in a save), `stream(seed,
name)` for a source of its own for each thing chance decides, `dayKey`,
`dayBefore` and `dailySeed` for today's puzzle, `Bag` for no droughts, `Fresh`
for lines that do not come back until the others have been. The numbers a seed
gives are pinned by a test: they are in children's saves.

### save

Describe each thing once; the empty save, the reader and the merge of two
devices come from that.

```ts
export const SAVE = defineSave({
  version: 1,
  fields: { stars: tallies(48, 3), own: keys(), gifts: keys(), seen: flags(), coat: choice("plain"), today: streak(3) },
})
export type SaveData = SaveOf<typeof SAVE>
```

Fields: `tally`, `tallies`, `flags`, `keys`, `choice`, `record`, `table`,
`streak`, `book` (a collection, a bit each), `kept` (games in progress), and
`field` for one of your own. `join` settles what hangs together across fields.
A new field needs nothing more. A field that changes its meaning raises
`version`, and `migrate[n]` says how version n becomes n + 1. There is one way
two saves join, `reconcile`, with the last save both had in hand: what one has
not touched follows the other, down to the parts of a `record` and the rows of a
`table`, so no default wins over a choice, a losing streak or a game in
progress; and what was finished or spent does not come back. A `field` of your
own is asked only when both have changed it. If its value can go down or away,
give it a `join(base, mine, theirs)`. Hold your save to it with every field set, and two whole visits:

```ts
assert.deepEqual(saveFaults(SAVE, full), [])
assert.deepEqual(await twoVisits(full, (arcade) => new Seam(arcade)), full)
```
 `fitSave` sheds
what can be spared from a save near the host's 32 KB.

### wardrobe

`defineWardrobe` takes the measures, the shelves and the order gifts come in,
and refuses a list no child could start from or finish. `Rack` is the shop
over it: `shop`, `wearing`, `wear`, `buy`, `gift`. Hold `game.json`'s skus to
`WARDROBE.skus` with a test.

### seam

Extend `Seam` with what your play does to the save.

```ts
class Seam extends HostSeam<SaveData, NamesOf<typeof import("../../game.json")>> {
  constructor(arcade: Arcade) {
    super(arcade, { game: "pond", save: SAVE, offers: { chest: { every: 3 }, revive: {} }, offerEvent: "offer" })
  }
}
```

- The store: nothing before the load answers, a stale save joined, a purchase
  tried until kept, a change made while another store fails sent after it.
- A load that fails opens play and is tried again. Nothing is sold until one has
  succeeded: on an empty save a child would be sold what they have. When it
  comes, `wireHost` calls your `save` handler (or `wallet`): draw it again.
- Play waits for the save: `startRound(play)` begins once it is here, and
  `whenLoaded(run)` is for everything else a tap on the title leads to. Read
  the save inside it, not before.
- A win is kept as it is shown: `win(keep, show)` stores, then shows.
- Rounds: one open at a time, none left open.
- Offers: one with `every` waits on a card (`rested`, `offer`, `onOffer`); one
  without is asked at the moment itself. `askFor(reason, { right, wrong })`
  gives what the answer gives on the answer, before any card, so time running
  out under the card takes nothing back. Show it with `take(seam, ask, { meant,
  back })`: it needs both ends, so an answer cannot go unshown. With
  `keepRests` the rounds toward an offer add up over visits (a `rests` tally in
  the save) and are spent when it is taken, not when it is shown.
- Money: `spend`, `owned`, `canSpend`, `award`.
- `wireHost` carries the host's events, puts `data-paused`, `data-calm` and
  `data-scheme` on the document, and ends the round a game forgot at time-up.
- `NamesOf` reads the names from `game.json`: a misspelt sku or event does not
  compile.

`fake.ts` is the host for a game's own tests: `fakeArcade({ skus })`.

### loop

`runLoop` is the one loop: held under an open menu, not drawn under a page.
`Waits` is every "a moment from now", in play time, by key, so a tap can hurry
one and a new screen cancels them all. `FixedStep` runs rules in equal steps.
`Governor` gives up pixels and effects on a slow device, in the order the game
says.

### input

`listen(arcade, element, tell)` tells of `press` (at once: answer here),
`move`, `release` (a `tap`, a swipe by its way, or a `drag`), `hold`, `hover`
and `cancel`. `meaning(key)` reads arrows, WASD, Space, Enter and Escape the
same way; `Settle` is one press, one act (below, `shell`); `Held` steers by what is down. `Grace` remembers a press made a
moment early, or the ground just left. `nearest` moves the focus on a menu.

### audio

The plumbing, and one-shot effects. **A game's score comes from
`parts/music`** (tuning, modes, instruments, an adaptive score, mastering); it
plays into this desk's music bus.

`Desk` is the way out: a master with a squeeze, a limiter that leaves ordinary
sound exactly alone and lets nothing past full, a room (early taps, or an
echo), buses, `setBus` and `duck`. It uses the kit's context, so it is silent
while paused, with sound off and after time-up. `patch` hands a node of your
own the context, a bus and a second of noise.

For effects: `tone` and `hiss`, and `struck`, `drum`, `talker` and `bed` made
from a patch. No patch has a default. `scale` lets an effect's pitch mean
something. `Vary` and `Sparse` keep what comes often from repeating exactly or
piling up. Compare games with `node arcade/check/bin/sound-compare.ts`.

### fx

`ease`, `Tween`, `Spring`, `Squash`, `Shake`, `Particles` (a pool; each kind
says its colors, gravity, drag and how it is drawn) and `Pops` (numbers and
headlines that never run off a phone). Pass reduced motion as `calm`.

### shell

`Shell` keeps one screen up at a time, sheets over it, the focus where it
should be, the arrows walking from button to button, Escape going back, and
the moment after a problem. One press is one act: a held key acts once (only a
way repeats), and on a new screen a finger or key that was already down does
nothing, nor does a second press in the same place, or of the same key, for
450 ms, and while each press follows the last that closely, for 1.2 s at most:
someone who never stops tapping is heard then. A screen
that covers the play refuses a tap anywhere, since in play a tap may fall
anywhere. A script that taps must wait as long. Play is different: only what was
already down is refused, so a hold, a pull or a jump begun at once is the
child's. Where a stray second tap would cost something (a piece dropped, a door
opened), ask for the wait: `shell.play("play", { settle: true })`. `screens.ts` has the pieces: `wordmark`,
`playButton`, `tile`, `tabs`, `topbar`, `level`, `pager`, `collection`,
`lookCard`, `resultCard`, `syncOffer`, `momentCard`, `endRows`, `menuSheet`,
`howTo`. `rooms.ts` says where the bar, the strip and the play go in any frame.

[`shell.css`](shell/shell.css) lays all of it out for a phone either way up, a
tablet and a laptop, inside the safe area, and has no color, shadow, weight,
picture or motion in it: a test holds that. It is in a CSS layer, so any rule
of the game's own wins. Import it first, then set its tokens and draw
everything:

```ts
import "../../../parts/shell/shell.css"
import "./style.css"
```

`missingTokens(css)` in a test finds a token the game forgot. One thing to know:
because the game's rules win whatever their specificity, a size the game sets
outright also wins over the shell's rule for a phone on its side. Set the
token, or set both.

Two games on the shell must not look like sisters. Letters, corners, edges,
buttons, cards, how a card arrives, every icon and the world behind are the
game's. Move the pieces too: `rooms.ts` is a starting point, not a rule.

### offer

A child, many of whom cannot read, must know before the tap that a problem
follows. `markOffer(button)` adds the mark, a card with 2 + 3 on it, after the
button's picture and words, and names the button "Open the gift: solve a
problem". Give the words when the button shows others: `markOffer(button, "Keep
running")`.

```ts
seam.onOffer ? markOffer(shell.button("offer", { on: open }, gift, h("span", { text: "Open the gift" }))) : null
```

- Every button that leads straight to `problems.ask` wears it, and no other
  does. A button that opens a sheet with the offer on it does not.
- The way on that costs nothing stays the main button, larger or first.
- It looks the same in every game, on any color, light or dark: do not redraw
  it. `--problem-mark` sets its height, 24 px if you say nothing, 20 at least.
- It takes about 46 px of the button's width: give the button a `gap`, and let
  its words wrap before the mark shrinks.
- On a canvas, put a real button over what is drawn.

Forget it and the development host logs an error the moment a problem is asked
for, which fails the layout walk and the acceptance check (`offers`).

### layout-tool

`walkGame` builds the game, mounts it as AMP does and hands the script a
`Walk`: `see`, `tap`, `key`, `test`, `host`, `seed`, `sweep`. A sweep measures
the screen at ten sizes (`measure.ts`). The game puts `relayout()` and `touch()`
(what it draws to be touched) on `globalThis.arcadeTest`.

### children

What a game rewards, asked of children who tap, hold Enter, take every hint, or
think. Most games were found to pay for no thought at all, and nothing had
tried. Give it one game as a child meets it, a `Play`:

```ts
const start = (seed: number): Play<Move> => ({
  moves,    // all that can be done now, in the order of the keys; none when it is over
  play,     // do it, and let the rest happen, up to the next choice
  outcome,  // { wins, progress, rewards }
  think,    // what a child who thinks does, by what can be seen
  hint,     // what the game shows whoever takes all its help; null when it shows none
})
const table = playChildren({ name: "The Stump", games: 100, most: 200, start })
thinkingPays(table, { by: 0.15, measure: "wins" })
hintDoesNotPlay(table, { below: 0.1, measure: "wins" })
firstIsKind(table, { least: 0.5, measure: "wins" })   // for the first stage
```

| Child | What it does |
|---|---|
| tapper | anything that can be done, at random |
| key-holder | the first thing, every time: Enter and no more |
| sweeper | one thing after another, along the row |
| holds 1, holds 2 | with a clock: one thing for the whole game |
| hint-taker | what the hint shows; with none, it taps |
| careless | thinks a little over half the time, and taps the rest |
| careful | what `think` says |

- **A match:** `ofMatch(RULES, match, { think, hint })`.
- **A puzzle:** a move is whatever is done at once. A stroke over five squares is
  one move, as a list; put the stroke along the whole open row first, or the
  swipe that finishes a puzzle blind is never tried.
- **A clock:** `play` is one step with that thing held, and `think` is called each
  step. Say `hold`, the steps a thumb keeps to one thing, about a fifth of a
  second.
- `tricks` are cheap ways of your own. They count as mindless.
- `hint` goes through the game's own `Hints` (in `search`), so that it runs out
  here as it does in play. Someone who waits takes every hint: that is this child.
- Try every stage, and an opponent as far eased as it goes. The assertions throw
  with the table. Do not lower `by` to pass: change what is rewarded.
- `mindOf(name, rng)` is one child's way of choosing: play the tapper through
  `simulateVisits` too, for a game may hold it back in a round and open
  everything to it in a month.

### career

`simulateVisits({ sessions, open, play, had })` opens the game again for every
session: a new seam, the save the last one stored, play, the save stored; and
reads what the child has by opening it once more. So a thing won and not kept is
not something new, a number cut by the reader stops growing, and a save too big
for the host stops the career. (`simulate` is the same for rules with no seam.)
Both return plain JSON:

    { "sessions": [{ "n": 1, "new": ["look coat:oak"], "totals": { "look": 2 } }], "longestDry": 3 }

`careerFaults` holds it to the bar in the game's test. `printCareer` prints
the kit's `careerReport` ([`../kit/src/career.ts`](../kit/src/career.ts)), which
is what the check's `career` rule reads; `careerTable` is the table for the
README.

### grid

`fitGrid({ cols, rows, area, frame, most })` is the largest board a room will
hold; `area` is `playRooms(...).area`. `cellRect`, `centerOf` and `cellAt` go
from cells to pixels and back. A cell is a number, along the rows from the top
left. To choose the rows and columns for so many things, `bestGrid` in `shell`
first.

`GridHands` turns touches and keys into looks and acts:

```ts
const hands = new GridHands({ grid: () => grid, live: () => match.mine, allowed: (cell) => can(cell), on: "lift", tell })
listen(arcade, shell.canvas, (act) => hands.hand(act))
shell.keys({ playing, play: (event) => hands.key(event), back })
```

- `on`: act at the `press` (a light to hit), where the finger will `lift` (a
  piece to place), or along a whole `stroke` (squares to fill in). `grabs`:
  what is picked up and carried; two taps still move it.
- A cell under 44 px makes the board `tight`: eight across at 320 wide. A touch
  then only looks (`asks` is true) and a second one, a finger's width about the
  chosen cell, acts. Draw the chosen mark when `hands.chosen` is not `null`, or
  the child will think the first tap was lost.
- Keys: the arrows and WASD move the cursor, Enter and Space act once. The first
  key shows the cursor before anything is done.
- Call `letGo()` when the position changes under the hand: the other side's
  move, a menu, a card. A pause does it by itself.
- `gridMarks({ ink, edge })` draws a cursor (corners), an allowed cell (a dot)
  and a chosen one (a ring): three shapes, each in two tones that must be 3 to 1
  apart, so one of them shows on any ground. Draw marks of your own by the same
  two rules.
- `gridTouch(grid)` is `arcadeTest.touch` for the layout tool, and `sayCell` the
  words for a child who listens.

It is for boards whose every cell is a place. One that uses every other square
(checkers) has targets larger than its cells, and wants its own hit test.

### deck

Cards, and nothing of any one game. A card is a number; its suits and ranks are
names of yours.

```ts
const DECK = defineDeck({ suits: ["moon", "acorn"], ranks: ["1", "2", "3"], copies: 2, extras: ["storm"] })
const { hands, stock } = deal(stream(seed, "deal").shuffle([...DECK.all]), 3, 5)
```

- Two ways to keep a table. A game with its own state uses `deal`, `draw` (makes
  the stock again from what was played) and `sorted`. A game of piles uses
  `Table`: named piles, some cards face down, with `carry`, `turnUp` and
  `turnOver`. They keep the cards, not the rules: ask your rules first.
- Undo, and a game put down and picked up, are `Match` in `turns`: no table is
  ever changed, and `writeMove` and `readMove` make a move a short text. A
  patience is a `Match` with `null` for the opponent. `readMatch` takes 400
  moves unless told; a long patience tells it more.
- `seenBy` is the table as one player sees it: how many cards another holds, and
  not which. Give a mind that and never the table. `guess` fills the hidden
  places by chance, for a mind that looks ahead.
- Test that `cardsOn(table)` is the whole deck after every move.

`fitHand({ count, area, ratio, most, fan })` places a hand. Each card shows 44 px
or more; a long hand draws together, then stands in rows, and never scrolls. Up
to twenty cards fit half of the play on every screen the check uses. Past what
fits it is `tight`, and a touch looks before a second one plays. Draw the suit
and rank in the part that shows: `step` wide and `rowStep` high, from the top
left. A card leans about the middle of its foot (`transform-origin: 50% 100%`).

```ts
const fingers = new Fingers({ hand: () => hand, cards: () => cards, live: () => match.mine, allowed, over, tell })
listen(arcade, shell.canvas, (act) => fingers.hand(act))
shell.keys({ playing, play: (event) => fingers.key(event), back })
```

- A tap plays, once. A finger that slides along the hand looks from card to
  card. One that goes up carries the card, and `over` says which place is under
  it. Left and right move the cursor, up and down go between rows, Enter and
  Space play once.
- Draw each card standing up by `fingers.up(card)`: that is how it is hit, and
  how what may be played is seen without color. `cardMarks({ ink, edge })` adds
  a point over it, a line round the cursor and two round the chosen.
- Call `letGo()` when the table changes under the hand.
- `fitBacks` is another player's hand from behind. `handTouch` is for
  `arcadeTest.touch`, and `sayCard` for a child who listens.

It lays out a hand, not columns of a patience: those, and a drop that forgives,
are `card-table` below.

### turns

Say what your rules are: `start(seed)`, `turn`, `moves`, `play`, `over`. A state
is never changed, `play` makes a new one, and a move is a number or a short
text. `Match` does the rest: `play` for the child, `tick(dt, ms)` in the loop
for the opponent (its move is returned once, for the screen to show), `undo` to
the child's last turn, `askHint` and `hinted`.

```ts
const match = Match.from(RULES, owl, kept) ?? new Match(RULES, owl, { seed, side: 0, ease: easeOf(save.lost, "owl") })
```

- Keep `match.data()` after every move, in a `kept` field, and read it with
  `readMatch`. It is the seed and the moves; an opponent closed in the middle
  of a thought thinks the same thing again.
- The same move meets the same answer, so taking back does not fish for a
  mistake.
- `losses(ids)` is a field of the save, `afterMatch` counts, `easeOf` says how
  far to ease the next match: nothing for a first loss, a step for each after,
  and a win takes back one step. It is there tomorrow.
- A side may move twice running; one with nothing to do passes, and a pass is a
  move. Or let `turn` stay with the side that can move.
- Who begins and which board: `new Match(RULES, owl, { seed, side: 0, begins: 1,
  board: "mill" })`. They are given to `start` and kept in `data()`. Give
  `readMatch` the list of boards there are, and a match on another is `null`.
- `match.history` is every position so far, for what is told at the end.

### search

Give the rules a `key` and a `judge` and they can be thought about:

```ts
const owl = rival(RULES, { skill: skillAt(0.8, { depth: 8, nodes: 20_000 }, UNIT), unit: UNIT, pace: [0.7, 0.3] })
const hint = guide(RULES, match.state, { depth: 8, nodes: 20_000 }, rng)
```

`skillAt` is one dial, 0 to 1, over how far it looks, how much it misjudges and
how often it does not look at all; change a part of what it returns to give a
character a manner. The mistakes come from the match's seed. `unit` is what
something that matters is worth to your `judge`. The dial is even in what it
changes, not in how often it wins: measure your opponents against each other
and against simulated children.

The budget is positions, so every device plays the same; `think(ms)` looks at
the clock every 24 of them. Only a device too slow for the opponent's
`patience` plays sooner than it would have. Start near 20,000 positions, and
time it on a phone.

Three more things a `Skill` may have. `sees: { own: 0.8, theirs: 0.5 }`: how
often it sees the move that finishes the game, its own and the child's; a small
opponent does not see the row of two. `gentle`: it never leaves the child lost
while there is another move. `poor`: it plays badly by its nature, and easing
leaves it alone, for noise would make it better. `eased` never makes anything in
a character better.

**The hint teaches.** The best move, shown to whoever waits, is the game playing
itself. `guide` gives a move that does not lose and is not the best. Its
`hint().kind` says what to do with it:

- `good`: show the move.
- `only`: every other move loses. Show what threatens, not the move.
- `lost`: say nothing of it.

`teach(scores, rng, loses)` is the same for a game with no search: any moves,
each with what it is worth. `Hints({ most, rest, wait })` says how many in a game,
and when: `ask()` for the button, `waited(dt, losing)` for the hand that comes by
itself, and only to a child who has been losing. Call `moved()` after each move,
and keep `data()` with the game. Then prove it: `hintDoesNotPlay` in `children`.

`advise` is the best move, and has no dial. It never gives a move it knows to lose while there is
another, and where the game can be followed to its end it never loses one that
is not lost. `sure()` says what is known ("wins", "holds" or only "best"):
praise no more than that.

`key` must hold everything that decides, whose turn it is with it. A draw by
repeating a position depends on the way there: leave it out of `key` and the
search is a little wrong near it, put it in and the table helps less.

### words

`readWords(gameWords(import.meta.url), { allow, also })` in a game's own
`src/words.test.ts` reads every string a child can see, `game.json` and the
page's title, against [`words/list.ts`](words/list.ts): one list for every
game, with its reasons. A word that is right in its place is allowed by name
with its reason, and the leave goes when the word does. `also` takes lines put
together from parts ("The Beavers"). A bare small word is taken for a key in
the code; if one is shown, give it in `also`.

It finds words. It does not find innuendo in plain words, a name that only
sounds like something, another language, or a word in a picture. Read new lines
aloud.

## Adding a part

A part is a directory here: `index.ts` is its face, `<name>.test.ts` its tests,
and a section above says in a few lines what it is and how it is used.

1. **Cut it from a game, not from the air.** Find the copies, take the best,
   and port that game back onto the part before anyone else uses it. If the
   game has to change to fit, the part is wrong.
2. **What it may import.** Other parts, and types from the kit. Never a game.
   No package, no framework, no global, nothing that runs on import.
3. **Rules know nothing of screens.** A kind of play (a board, a search, a
   physics step) has no DOM, no canvas, no sound and no clock: state in, state
   out, chance from an `Rng` it is given. It runs in `node --test` and in a
   simulated career.
4. **Stay out of the look and the sound.** Say what happened ("landed at 3,
   from 5, hard"); the game draws it and sounds it. Where a part must draw or
   sound, it takes a function. A default that a game could ship without
   choosing is a mistake: ask for it.
5. **Make the wrong use hard.** Required fields over defaults, names over
   booleans, an error at once over a wrong game later.
6. **Test what a child would meet**, and what a tired programmer would get
   wrong. Fast: the whole of the parts runs in a few seconds.
7. **Numbers are promises.** A part that deals or shuffles is in children's
   saves: pin its output, and never change what a seed gives.
8. A change here is a change to every game on it. CI accepts all of them.

### Next: kinds of play

Cut from what these games already have. "From" is the best place to start.

| Part | Holds | From |
|---|---|---|
| `ladder` | Opponents over `search` measured against each other and against simulated children, and the dial set from it. | plumrow `tools/ladder.ts`; hopcrown `core/players.ts` |
| `second-chance` | After a lost match, back to the latest turn that was not yet lost. | plumrow `game/match.ts` (`secondChance`) |
| `solver` | Proof that a deal can be won, kept beside it. | fernpatience `core/solver.ts`; tidebloom `core/solver.ts` |
| `card-table` | A patience over `deck`: columns that draw together to fit, a run lifted as one, a forgiving drop, where a tap sends a card. | fernpatience `core/tap.ts`, `game/table.ts`, `game/drop.ts`, `game/layout.ts` |
| `shapes` | Pieces of several cells over `grid`: what fits, what clears. | tidebloom `core/grid.ts`, `core/shapes.ts`, `core/dealer.ts` |
| `logic-grid` | A puzzle with one answer, made, graded, hinted by the easiest next step. | latticelark `core/maker.ts`, `core/solve.ts`, `core/teach.ts` |
| `memory` | A mind that notices, forgets and muddles: opponents and simulated children. | peekaburrow `core/mind.ts` |
| `physics-round` | Circles that fall, stack and settle in a jar. | dragonjar `sim/physics.ts` |
| `physics-car` | A chassis and wheels on a drawn track, the same on every device; replays as tapes. | flip-canyon `sim/sim.ts`, `sim/tape.ts`, `sim/dmath.ts` |
| `runner` | A course made as it comes, always passable, and a pilot that proves it. | foldfox `sim/track.ts`, `sim/solver.ts`; glowvine `sim/endless.ts` |
| `swing` | A rope, a hook, a let-go. | glowvine `sim/sim.ts` |
| `arena` | Many movers in a ring, knocks, a crowd of rivals each with a plan. | wobblejam `sim/sim.ts`, `sim/bots.ts` |
| `camera` | Follows, leads, settles; stays inside the world. | glowvine `game/camera.ts` |
| `idle` | Earning while away, big numbers, a next thing always named. | sparkscale `model/economy.ts`, `model/numbers.ts`, `model/advisor.ts` |
| `goals` | Three small goals at a time, met by any kind of play. | peekaburrow `core/errands.ts`; tidebloom `core/goals.ts` |
| `voice` | Lines by moment and by character. | hopcrown `core/lines.ts`; peekaburrow `game/lines.ts` |

## Commands

    npm test            every part's tests, and the starter's
    npm run typecheck
    npm run lint
    npm run build       the starter
