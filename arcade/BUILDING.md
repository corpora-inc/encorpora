# Building a game that meets the bar

For whoever starts the next game. [`QUALITY.md`](QUALITY.md) says what a child
should find. This says how to build so that they find it the first time.

On 2026-12-22 thirteen games were audited against the bar, fixed, and read
again by people who had fixed none of them. No game was A+, and the second
reading found faults that the audits and the fixes had both missed. Most were
the same few faults, in game after game. They are listed below with the way of
building that rules each one out. A game named beside a fault is where it was
found; most are mended there, and a linked test holds it.

## Where to start

From the repository's root:

    node arcade/parts/bin/new-game.ts <id> "<Title>"
    cd arcade/games/<id> && npm ci && npm run dev

You get a small whole game on the [parts](parts/README.md), to be replaced
piece by piece. It already waits for the save, keeps a win as it is shown,
gives on the answer, and takes one press as one act. Its own tests
([`app.test.ts`](parts/starter/src/game/app.test.ts)) play it with a slow
load, a held key and time running out: keep them and make them play your game.

It says `"bar": true` in `game.json`, so the check's newer rules fail it from
the first day; for a game that does not, they only report. Leave it in.

Two things it does not have, and you must add:

- A score, in `arcade/parts/music/scores/<id>.ts`. When it plays through a
  round, say `"music": true` in `game.json`.
- A `career` script in `package.json`, once there is enough to find.

| For | Use |
|---|---|
| chance, today's puzzle, lines that do not come back | `rng`: `Rng`, `stream`, `dailySeed`, `Bag`, `Fresh` |
| what is kept | `save`: `defineSave`; `saveFaults` in the test |
| rounds, wins, offers, money, the host's events | `seam`: `startRound`, `win`, `askFor`, `take`, `wireHost`; `fakeArcade` and `twoVisits` in tests |
| looks | `wardrobe` |
| the loop, and "a moment from now" | `loop`: `runLoop`, `Waits`, `FixedStep`, `Governor` |
| finger, mouse, keys | `input`: `listen`, `meaning`, `Grace`, `Settle` |
| screens, sheets, focus | `shell` |
| weight, particles, numbers that pop | `fx` |
| the score, and the sounds of the hand | `music` |
| effects a score cannot say | `audio` |
| every screen at ten sizes | `layout-tool` |
| a hundred sessions | `career`: `simulateVisits`, `careerFaults` |

Kinds of play (a match of two, a deck, a grid, a runner) are not parts yet.
The parts' README lists [which game to cut each from](parts/README.md#next-kinds-of-play).
Read that game before you write your own.

## The host's rules, in five lines

1. The host owns time, points, prices, pause and sound. Draw no clock when
   `settings.hostClock` is true, and never a pause or mute button.
2. Name no amount of time or points, in any line on any screen.
3. A problem is an offer, and its button says so before the tap
   ([`markOffer`](parts/README.md#offer)). Trying again never needs one, and
   after one the game shows what the answer meant.
4. No network, no free text, no browser dialog, no `env(safe-area-inset-*)`.
5. What `game.json` does not declare, the game cannot use.

In full: [`games/README.md`](games/README.md#rules-every-game-meets).

## The order to build in

1. **The toy.** The rules in `src/core/`, with no screen, sound or clock; then
   the one thing the hand does, on an empty board. Go on when it is a pleasure
   with no goal.
2. **The ten seconds.** Title, one tap, playing. Show with a moving hand, not a
   sentence. Then make every wrong move first, and see the lesson through.
3. **The curve.** Simulated children who play through your real rules:
   careless, middling and careful, and one who does not think at all. Write
   them now. The pilot, the win rates and the career all stand on them.
4. **The save.** Every field in `defineSave`, each choice a field of its own:
   two saves join one top-level field at a time, so a choice inside a `record`
   can be undone. Write the two tests in "What to test" the same day.
5. **The sound.** Read [`COMPOSING.md`](parts/music/COMPOSING.md), then
   [`SCORES.md`](parts/music/SCORES.md) for what is taken and what is free. Tell
   the score what play is doing (`intensity`, `danger`, `progress`), and give
   each act of the hand a sound in it.
6. **The look.** A world, drawn by one hand. Replace every token, letter, icon
   and corner of the starter's.
7. **The small screens.** Walk every screen in `tools/layout.ts`, with a new
   child's save and with the fullest one. 320x568 and 568x276 break first.

Then the shelf: what is new to the fiftieth session, the words, the pilot.

## The faults, and how to make them impossible

### What a child has

- **The coat they chose is off again at the next visit.** The load merged the kept save into an empty one, and the empty one's choices won. `Seam` joins the two with `reconcile`, where what this visit has not touched is the kept save's; write no merge of your own at load, and hold it with `saveFaults` and `twoVisits`. (Wobblejam, Glowvine, Tidebloom.)
- **Yesterday's losses are forgotten, so the easier game never comes.** The merge took the lower of two counts, and a new visit's is 0. `reconcile` covers it too, if the count is a field of the save. (Plumrow, [`seam.test.ts`](games/plumrow/src/game/seam.test.ts).)
- **Play tapped at once starts a first game, and that is stored over the real save.** Begin with `startRound`; put everything else a tap on the title leads to in `whenLoaded`, and read the save inside it. (Hopcrown, Latticelark, Fernpatience.)
- **The first look cannot be chosen again.** The default was read as "no choice made". A default can be a choice. (Deepswarm: "a child who wore SHELLY can go back to LUMI", [`adapter.test.ts`](games/deepswarm/src/adapter.test.ts).)
- **A game left half done is gone.** Looking in on another wrote an empty one over it, or there was one place for all. Keep games in progress in a `kept` field, one of each kind, and store only when there is a move to keep. (Plumrow, Tidebloom, Glowvine.)
- **What was gathered goes down.** The berries were counted from the ones still in the world. Keep a running total. (Glowvine, [`endless.test.ts`](games/glowvine/src/sim/endless.test.ts).)
- **A number grown large is cut when it is read back.** `simulateVisits` reads the save back every session; run it far past where you expect a child to stop. (Sparkscale, [`save.test.ts`](games/sparkscale/src/model/save.test.ts).)
- **Coming back costs something.** A memory game charged for doors seen yesterday. Ask what the child has forgotten, and show it again. (Peekaburrow, [`game.test.ts`](games/peekaburrow/src/core/game.test.ts).)

### What a child wins

- **A win is on screen, and not yet in the save.** A second of confetti came first; the menu, a closed page or time running out in it lost the win. Use `win(keep, show)`: it stores, then shows. (Flip Canyon, Wobblejam, Tidebloom, Hopcrown, Deepswarm.)
- **A right answer, and nothing for it.** The gift was given when the answer's card closed, and time ran out under the card. Use `askFor`: it gives on the answer. (Fernpatience, Hopcrown, Plumrow, Wobblejam.)
- **The basket never comes.** The rounds toward it were counted for one visit only, or spent when the basket was shown. Use `keepRests`, with a `rests` tally in the save. (Latticelark, Plumrow, Hopcrown, Fernpatience.)
- **Something new opens and nobody says so.** The card had room for two, or time ran out first. Keep a list in the save of what has not been shown, and strike off only what a card drew. (Fernpatience, Wobblejam, Latticelark.)
- **The same prize twice.** Undo gave the board back and left the pearl. Whatever puts play back puts back what it brought. (Tidebloom, [`desk.test.ts`](games/tidebloom/src/game/desk.test.ts).)

### What a hand does

- **One key held plays the game.** A held key repeats, and each repeat was a move. `Shell` drops them; in keys of your own, return early on `event.repeat` for all but steering. (Tidebloom, Sparkscale, Latticelark.)
- **A held key, or a thumb still tapping, presses the card that just came up.** The results were never seen, or a problem opened that nobody chose. `Shell` refuses it on every screen and sheet it shows, with `Settle`; feed a `Settle` for any screen of your own. (Wobblejam, Dragonjar, Flip Canyon, Foldfox, Peekaburrow.)
- **The second tap of a double tap lands on the next screen.** It asked to spend, or made a move in the next puzzle. `Settle` turns it away for 450 ms, and the title is a screen too. A locked thing opens a card before it asks to spend. (Fernpatience, Latticelark, Plumrow.)
- **One swipe, two lanes.** Each few pixels fired again, and a slow swipe did so even after the first fix. One stroke is one move. (Foldfox, [`input.test.ts`](games/foldfox/src/game/input.test.ts): slow and long, at 60 and 120 samples a second.)
- **One click goes on buying.** The card was drawn again, and the button that held the timer never heard the finger lift. Hear the lift on the window. (Sparkscale, [`hold.test.ts`](games/sparkscale/src/game/hold.test.ts).)
- **A press a moment early is lost.** Remember one with `Grace`, and let the newest press win over the one that waits. (Dragonjar, Foldfox.)
- **Escape, then Space, throws the round away.** The menu opened with Restart in focus. Keep going comes first, and has the focus. (Dragonjar.)
- **The keyboard cannot reach something a finger can.** Play a whole session without the mouse. (Sparkscale.)

### What is fair

- **Not thinking wins.** Holding gas finished every level; blind tapping flew further than a careful child; scattered drops scored like planned ones. Write the mindless player first, and hold it below the learner. (Flip Canyon; Glowvine, [`fair.test.ts`](games/glowvine/src/fair.test.ts); Dragonjar, [`curve.test.ts`](games/dragonjar/tools/curve.test.ts).)
- **Nor do Enter alone, one swipe along every row, or a trick of the keys.** The tests that did play a mindless child played one that taps, and it was the weakest of them. `playChildren` in [`children`](parts/README.md#children) plays the tapper, the key-holder, the sweeper and, with a clock, each thing held down, against a careless and a careful child. `thinkingPays(table, { by, measure })` fails unless thinking beats the best of them. Do it for each stage, for an opponent as far eased as it goes, and play the tapper through the career. (Tictoad, Pixelpond, Flipfinch, Eightowl.)
- **The hint plays the game for a child who waits.** The hand came after a few still seconds, every move, and showed the best one; or the button did, with no end to it. Show a move that does not lose and is not the best (`guide`, or `teach` where there is no search), so many in a game, and unasked only to a child who has been losing (`Hints`, in [`search`](parts/README.md#search)). `hintDoesNotPlay(table, { below, measure })` holds whoever takes every hint below the child who thinks. (Tictoad, Pixelpond, Flipfinch.)
- **There is a place with no way out.** A minute of random taps passed; stopping gently at an edge stuck for good. Try to leave from every resting place. (Flip Canyon, [`deadends.test.ts`](games/flip-canyon/src/deadends.test.ts).)
- **A card does nothing, or not what it says.** Measure the number each card changes, in play. (Deepswarm, [`deck.test.ts`](../dynawalla/games/horde/src/game/deck.test.ts).)
- **"Tower saved!", and a fifth of it was missing.** Give back exactly what was there when it was lost. (Wobblejam, [`fair.test.ts`](games/wobblejam/src/sim/fair.test.ts).)
- **One rival is a wall.** Every opponent eases for a child who keeps losing to it, a step at a time, and a win takes back one step, not all. (Plumrow, [`ease.test.ts`](games/plumrow/src/core/ease.test.ts); Hopcrown.)
- **With nothing to lose, there is nothing to choose.** Soon everything could be bought. Keep something scarce, and measure how often the best purchase can be paid for, late in the career. (Sparkscale, [`players.test.ts`](games/sparkscale/src/model/players.test.ts).)

### What is said and shown

- **"Well placed", of a wrong number.** Praise only what the game has checked. (Latticelark, [`praise.test.ts`](games/latticelark/src/core/praise.test.ts).)
- **"So close!", at 7 against 104.** Put each line in a list with the condition that makes it true, and test the condition. (Wobblejam, [`lines.test.ts`](games/wobblejam/src/game/lines.test.ts).)
- **"Perfect!" for everything.** Say it for what the child did, and stay quiet for the rest. (Flip Canyon.)
- **A line names a minute, or hurries.** Read every text in a test. (Latticelark, [`song.test.ts`](games/latticelark/src/core/song.test.ts); Deepswarm, Sparkscale.)
- **The life bar never moved.** Its number was right and its picture had no width. Look at each meter at two values. (Deepswarm, [`harm.test.ts`](../dynawalla/games/horde/src/game/harm.test.ts).)
- **The child is not told the rule, the forced move, or why it ended.** Show a changed rule before the first move and in every mode; light up a forced move; give each ending its own picture and words. (Plumrow; Hopcrown, [`endings.test.ts`](games/hopcrown/src/core/endings.test.ts).)
- **Two marks differ only in colour, or a hazard fades into the ground.** Give each a shape, and test the contrast of the colours that are really drawn. (Plumrow; Foldfox, [`biomes.test.ts`](games/foldfox/src/biomes.test.ts).)
- **The lesson fails a child who tries the wrong way first, or points at a wrong answer.** Let a wrong move only wobble, and check what the hand shows against the solution. (Foldfox, [`lesson.test.ts`](games/foldfox/src/sim/lesson.test.ts); Latticelark, [`reason.test.ts`](games/latticelark/src/core/reason.test.ts).)
- **With reduced motion the child's piece leaves the screen.** Calm the camera, but clamp it last. (Flip Canyon, `deadends.test.ts`.)
- **The menus are photographs.** The loop returned early on every list. Let something breathe on each. (Hopcrown, Latticelark, Peekaburrow.)

### What is new, and what is heard

- **Play leads to the same place for ever.** The career tool chose from the menu; a child tapped Play. Make Play a tour, and simulate only Play. (Wobblejam, [`tour.test.ts`](games/wobblejam/src/tour.test.ts).)
- **The career is kinder than the game.** It assumed a win rate, let the child improve, never loaded its save, or counted a number going up. Use `simulateVisits`, as the starter does: it opens the game again and loads the stored save for every session. Play real rounds in it, and list counts in `notNews`. (Fernpatience, Plumrow, Sparkscale.)
- **The game is silent while the child thinks.** Fast random taps hid it. Give it a score and say `"music": true`: the check's `sound` rule then allows a fifth of play to be silent, and not nine tenths. Measure too at a move every eight seconds. (Latticelark: 87% silent at that pace.)
- **Every drop makes the same sound.** Give it a pitch that means something, and vary it a little (`Vary`). (Dragonjar.)

### Below the game

- **One error in a frame, and the picture stood still for good.** The kit's `loop` now logs it and runs the next frame ([`guest.ts`](kit/src/guest.ts)), and the check fails on the logged error. What that frame should have drawn is still missing: play a large board and then a small one. (Latticelark.)

## What to test, what the check covers, what only a person can judge

**Your unit tests.** Fast, no browser. Every game needs these:

- `saveFaults(SAVE, full)` is empty and `twoVisits(full, ...)` gives back
  `full`, with every field set. Three games had a load test that set a coat and
  never looked at it again.
- Play tapped before a slow load answers begins on the child's own save
  (`startRound`, `whenLoaded`).
- Time up 0, 0.1, 0.4 and 0.8 s after a win, and under an answer's card: it is
  kept.
- Every level or deal can be won, or says that it cannot.
- `playChildren` at every stage, with `thinkingPays`, `hintDoesNotPlay` if there
  is a hint, and `firstIsKind` at the first; `childTable` in the README.
- `careerFaults` is empty, for a career run with `simulateVisits`.
- A dozen of each frequent line, and none that names an amount.
- `game.json` sells exactly what the wardrobe does.

Never lower a number to make a test pass. One career test allowed a longer wait
than the bar does; another was lowered for a while, and went back up when the
game had been given more to find.

**The acceptance check** (`npm run accept`) covers the host's rules, size, frame
rate and the controls. Know where it stops ([`check/README.md`](check/README.md)):

| Rule | What it does not see |
|---|---|
| `viewports` | any screen but the title: your `tools/layout.ts` walks the rest |
| `held` | a key held anywhere but on the title |
| `reload` | what random play did not earn or choose |
| `time-up` | the moment after a win: it runs the time out 4 s into play |
| `monkey`, `soak` | more than a minute |
| `sound` | whether it is good; most silences, without `"music": true` |

**A person.** Whether the score is beautiful, on a phone and for ten minutes.
Whether the toy feels right under a thumb. Whether a child who cannot read
understands. Simulated children say nothing about these. Use the listening
room, and `npm run dev -- --play --host 0.0.0.0` on a real phone.

## Handing it over

1. **The README** keeps its tables true: how often each simulated child wins,
   what is new at sessions 1, 5, 10, 20, 50 and 100, and what is kept. Run the
   tools again after the last change. More than one README did not match its
   game.
2. **The registry** has the score's line ([`SCORES.md`](parts/music/SCORES.md)).
3. **The grades**: all fifteen lines, each with its evidence, given by you and
   marked as yours. What nobody tried is written as not tried. Line 8 is not an
   A until someone has listened.
4. **What is left**: one line each. What a child meets, the file, the fix, and
   the line of the bar it holds back.
5. **A second reader**, who built none of it. Give them the bar and the code,
   not your conclusions. Then mend what they find, with a test for each.
