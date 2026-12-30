# Arcade acceptance check

One command against a game's directory. It builds the game, mounts it in the
[development host](../devhost/README.md) in headless Chromium, tries every
rule, and prints what failed and why.

    node arcade/check/bin/check.ts <game dir> [--only rule,rule]

From a game's directory: `npm run accept`. On GitHub a pull request runs a short smoke of each game it touches (`--only manifest,size,network,first-frame,pause`), and the full check runs on main after the merge: run `npm run accept` yourself before you push. GitHub runs the full check of every game each night, and of the games you name on any pushed branch: `gh workflow run arcade-acceptance.yml --ref <branch> -f games="<id> <id>"`. Exits 1 when any rule fails. A
rule this machine could judge only in part is shown as `part`, never `pass`,
with what was not judged and why (in GitHub Actions, also as a notice).
Screenshots at each viewport and a short play capture (`play.webm`) go to
`<game dir>/.check/`, which git ignores.

Once per machine: `npm install` here, then `npx playwright install --only-shell chromium`.

| Rule | How it is tried |
|---|---|
| `manifest` | `game.json` parses and validates; its id is the directory's name; its media exist. |
| `size` | Two sums, gzipped. **Initial**: every file of `dist/` the frame fetched up to half a second after its first frame, against 1.5 MB unless `game.json` raises it. **Total**: every file in `dist/`, fetched or not, against 8 MB. A game built as one bundle loads all of `dist/` before its first frame, so its two sums are equal, and the output says so. The card's `media` (image and clip) count in neither: they live beside `game.json`, not in `dist/`, and the host shows them in its catalog before the game is opened, never inside the game's frame. |
| `network` | In every session: any request from the frame outside its own directory, any request its policy blocked, any `RTCPeerConnection`. |
| `first-frame` | From the page starting to load until the frame shows more than one colour: 5 s at most. |
| `pause` | Play started, then paused: five screenshots over three seconds must match, and no audio context may run and no media play. A last trace of the frame that a slow machine brings late (at most a thousandth of it, between the first two and never after) is let be, and said; the pictures are kept as `paused-*.png`, and a failure says where it moved. |
| `time-up` | 4 s of play and a 3 s grace: the game must end its round (`round.end`), begin no round after `time-up`, and draw and sound nothing more. |
| `sound-off` | Play with sound off for 4 s: no audio context running, no media playing. |
| `reduced-motion` | Play with reduced motion: drawn, startable, no errors. |
| `viewports` | At each of the five sizes with its safe-area insets: no scrolling, no text off screen, no control outside the safe area. A screenshot of each. |
| `inputs` | In fresh sessions: a tap, a click, then Space or Enter must each start play (`round.begin` within 2.5 s). Tap and click land in the middle of the screen. Inputs `game.json` excuses are skipped. |
| `frame-rate` | Play with the CPU slowed four times (Chrome's own throttling), timed over 3 s with a round open throughout (a round that ends while frames are timed, or none open at the end, fails). Two measures, [below](#what-the-frame-rate-rule-measures-and-what-it-does-not): **script cost**, at most 8.3 baseline loops of script a frame, judged on every machine; and the **whole-frame rate**, drawing included, 30 frames a second or more, judged where the machine draws fast enough to judge it. A game that declares `"stress": true` in `game.json` is timed a second time under its heaviest representative load (`settings.stress`, after a 5 s warm-up), and must meet both there too. The rule fails if the game's frame felt the slowdown less than 3×, so a slowdown that misses the frame cannot pass a game. |
| `safe-area` | `env(safe-area-inset-*)` (or `constant(...)`) in the game's source or its build. |
| `idle-life` | The title, untouched, motion allowed: three seconds after it is drawn, something on it moves within 3 s. About 5 s. With reduced motion it may stay still, and is not asked. |
| `monkey` | 60 s of the play probe's seeded random input at 390×844, the host pausing, resuming, turning the screen, and switching sound and motion as it goes ([what it does](#playing-a-game-without-a-screen)). No error, no frame of one flat colour, nothing scrolled that should not (the page, or a box whose overflow is hidden). Afterwards, within 30 s of taps, a round begins, or an open round's picture answers: no dead end. About 65 s, shared with the next three. |
| `sound` | The same run, heard: something sounds in at least a tenth of play, or in four fifths of it for a game whose `game.json` says it has a score (`"music": true`); not one sample clips, and the loudness is between -40 and -12 LUFS, or -23 and -17 for a game with a score, so that no game is louder than the next. What was heard goes to `.check/sound.json`, for [comparing games](#do-two-games-sound-alike). |
| `targets` | Every enabled control seen in that run, and in 15 s more at 320×568, answers a finger over 44 px or more each way. Measured by asking the page what is under each point, so padding counts and a covered part does not. A control is a button, link, input, anything with such a role, or an element that listens for a press. Part of one scrolled out of a list is not judged. `game.json` may excuse one in `smallTargets`, with a reason. Buttons drawn on a canvas cannot be measured, and the detail says so. About 17 s. |
| `offers` | Every problem asked for in `monkey`'s run, and in `pilot`'s, came of a press (finger, click, Enter or Space, in the 6 s before; the last button pressed counts) on a button whose name says "solve a problem" and which wears the mark ([`parts/offer`](../parts/README.md#offer)), 18 px high or more and in sight. The development host watches the presses, in every session and every layout walk, and logs an error in the game's name when one does not ([how](../devhost/README.md#offers)); so any other rule, and the walk, fail on it too. A reason in `game.json` never asked for in the two runs was not judged: the rule is `part` then. An offer drawn on a canvas has no name and always fails: put a real button over it. Not judged: whether what is drawn over the button's place hides the mark, or whether the free way on is the larger one. |
| `soak` | The same run's memory after a forced garbage collection, at 20 s and at the end: the heap grows by at most 8 MB, the page's nodes by 1,500, audio nodes by 300, running intervals by 10. |
| `reload` | A save is put in place, the game started again, and made to store: by itself, or by a round begun and time running out. Then the same with a host that takes 1.5 s to answer the load, and taps on the middle of the screen all the while. The save is the game's **full save** when it prints one ([how](../games/README.md#a-full-save)): then a field may only grow, gain or be one the game says may change. Otherwise it is the one random play left, and a field is lost when it goes back to a new child's value or is gone. Random play chooses little, so the detail says how many fields differed from a new child's, and the rule is `part`, never `pass`, without a full save. About 30 s; nothing for a game that keeps no save. |
| `held` | On the title at 1280×800, Space and then Enter: pressed once, and in a fresh session held for 5 s, repeating as a keyboard does. Held, it may begin rounds, ask for things and go through screens no oftener than one press does (once is always fine). A key held during play is not judged: many games are played so. About 30 s. |
| `double-tap` | At 390×844, each control on the title (8 at most) and on the screens one tap behind it (10 at most, one from each screen in turn) is tapped once in one fresh session and twice, 120 ms apart, in another. The second tap may begin, ask for or go past nothing that one tap does not. The same button pressed twice (or drawn again in its place on the same screen, under whatever words) and a first move in play are meant and pass; so a "Next" that brings another "Next" is not caught. The game's `Math.random` is the same in every session. A finding is said only when three sessions of each agree. A double tap the machine made too slowly (over 300 ms between the lifts) is not judged, and neither is a screen that changes by itself: the rule is `part` then, with how many. Two to four minutes, more on a slow machine or with something found. |
| `pilot` | A game that declares `"pilot": true` plays itself for two and a half of its declared rounds (`roundSeconds`), 90 s at least and 360 s at most. As many rounds as fit must end with a score, two at most, one of them above 0, with a round open for at least 40% of the time and none of the troubles `monkey` looks for. `sound` and `soak` are then judged on this run, which reaches deeper than random taps. Nothing for a game that does not declare it. |
| `career` | A game with a `career` script in its `package.json` is asked for its [simulated career](../games/README.md#the-simulated-career): ten sessions in a row with nothing new before session 50 fail. |

**The newer rules report before they fail.** `idle-life`, `monkey`, `sound`,
`targets`, `soak`, `reload`, `held`, `double-tap`, `pilot` and `career` came after most of the games. They fail a
game whose `game.json` says `"bar": true`. For any other, a rule that finds
something is shown as `part` with every problem listed (in GitHub Actions, also
as a notice), and the check still exits 0. A new game says `"bar": true` from its
first day; making these rules fail every game is a later change.

In any session, an uncaught error or a logged error from the game fails the
rule being tried.

Screenshots never race the game. Before a screenshot it needs as a still (is
anything drawn yet; each viewport's picture) the check holds the game with a
host pause, and lets it go after; no screenshot is taken while the CPU is
slowed or stress is on. `pause` and `time-up` take theirs as the game is,
since stillness is what they test. A screenshot that still does not come
within 15 s fails the rule that needed it, saying so, and the check goes on
to the other rules: each rule's part runs on its own, and a part that stops
fails only its own rules.

A game with a `build` script in its `package.json` is built with it. A bare
directory (the fixtures) is built with this package's Vite.

## Playing a game without a screen

The check says what is broken. To judge the rest of [the bar](../QUALITY.md),
someone has to play. The play probe plays a game headless and brings back what
there was to see and hear:

    node arcade/check/bin/play.ts <game dir> [flags]

It builds the game, copies the build aside (a later build cannot change what is
being played) and mounts it as the check does. It exits 0 when it could play,
whatever it found: read what it prints.

| Flag | Does |
|---|---|
| `--mode monkey` | Seeded random input, the default: taps (often on a button), long presses, double taps, drags, flicks, keys. Every nine seconds the host interrupts: a pause, sound off, the screen turned on its side, reduced motion. Problems and spends are answered by the seed too. |
| `--mode idle` | No input. |
| `--mode pilot` | The game plays itself, if its `game.json` says it can ([`pilot`](../kit/README.md#the-interface)). |
| `--script <file.json>` | Your steps, below. |
| `--seconds 90` | How long. A script ends after its last step, and at 600 s at most unless you say more. |
| `--viewport 390x844` | Any size. Under 1000 px wide it is touched; over that it is clicked. |
| `--seed 1` | The same seed makes the same choices. Where a choice is "one of the buttons on screen", the game decides which those are, so two runs match as far as the game does. |
| `--every 2` | Seconds between stills. |
| `--sound off` | The child turned sound off; nothing is recorded. |
| `--reduced-motion` | The child asked for less motion. |
| `--set remaining=30` | Any dial of the [development host](../devhost/README.md#from-a-script), as often as needed. |
| `--list-controls` | Also print the controls on screen at the end, as JSON, alone on stdout. With no mode it looks at the title for three seconds. |
| `--out <dir>` | Default `<game dir>/.check/play/<mode>-<seed>/`. Emptied first. |

What it leaves there:

| File | Holds |
|---|---|
| `summary.json` | Rounds and scores, errors, the longest play went with nothing moving, memory at the start, middle and end, the smallest control and every one under 44 px, when the page scrolled or was one flat colour, and script steps that failed. |
| `t0012.0.png` | The screen at 12.0 s. A scripted `screenshot` is `<name>.png`. |
| `messages.jsonl` | Every message between the game and its host, `t` in seconds: `round.begin`, `round.end`, `problem.ask`, `wallet.spend`, `save.store`, events, errors. |
| `console.jsonl` | The game's warnings, errors and uncaught errors. |
| `acts.jsonl` | Every input made, with when. |
| `controls.json` | The controls on screen at the end. |
| `sound.wav`, `sound.json` | What the game sounded like, on the run's own timeline: the second in the file is the second in a still's name. [Below](#what-the-sound-figures-mean). |

### Playing by hand

Look, act, look again. Start with the title:

    node arcade/check/bin/play.ts arcade/games/<game> --list-controls

Then write steps, run them, read the stills, and add the next steps to the same
file. Each run starts from a fresh child with no save.

```json
[
  "tapText Play",
  "wait 2",
  "screenshot first-round",
  "drag 0.2 0.7 0.8 0.7 0.5",
  "key ArrowLeft 0.4",
  { "at": 20, "do": "screenshot at-twenty" },
  "set {\"next\": \"declined\"}",
  "controls end-of-round"
]
```

| Step | Does |
|---|---|
| `tap 0.5 0.8` | Taps there: fractions of the width and height. `double-tap` is the same, twice. |
| `press 0.5 0.8 1.5` | Holds for 1.5 seconds. |
| `drag 0.2 0.5 0.8 0.5 0.4` | From, to, seconds. |
| `key ArrowLeft 0.5` | Playwright's key names (`Space`, `Enter`, `a`), held for so many seconds. |
| `wait 2` | |
| `tapText Play again` | Taps the control whose words or `aria-label` match: the same words, then the start, then any part. It waits three seconds for it, and looks in the host's own dialogs too. With no such control it taps any text that matches. When nothing does, the summary says what was on screen. |
| `waitText Play again` | Waits for it, without tapping. |
| `screenshot <name>` | |
| `controls <name>` | Writes `<name>.controls.json`: each control's words, box, hit box, whether it is greyed or covered, and where to press. |
| `pause`, `resume`, `time-up` | The host's own. |
| `resize 320x568` | |
| `set {"next": "declined"}` | Any of the host's dials. `next` is how the next problem comes out (`correct` until you say; `ask` shows a sample problem), `confirm` how a spend is answered. |
| `seedSave {"rounds": 40}` | Puts a save in place and starts the game again with it: a later session, an old save, a broken one. |
| `reload` | The child comes back: the save it kept is loaded. |

A step that could not be done is written in the summary's notes, and the run
goes on. A game that draws its buttons on a canvas has no controls the page can
name: use the stills and `tap`.

### What the sound figures mean

Everything the game connects to its audio context's destination is recorded,
before the speaker. Music from an `<audio>` element is not; no game here uses
one.

- `lufs`: how loud, by the broadcast standard (ITU-R BS.1770: weighted as the
  ear hears, quiet gaps left out). -23 is broadcast speech; -14 is a loud song.
- `peakDb`, `clippedSamples`: the highest sample, and how many were at or over
  full scale. A speaker turns those into a crackle.
- `silentShare`: the share of play (a round open, sound on, not paused) in
  which nothing sounded, by tenths of a second.
- `lostSeconds`: sound missed while the game held the main thread.
- `fingerprint`: the soundscape in 54 numbers: how the energy lies across the
  hearing range, how much it moves, how bright and how noisy it is, onsets a
  second, tempo, and which of the twelve pitches it uses.

### Do two games sound alike?

    npm run sounds                                                  from arcade/check: every game checked on this machine
    node arcade/check/bin/sound-compare.ts <sound.json> <sound.json> ...

prints how far apart each pair is (0 is the same), what each part of the
fingerprint says of the nearest, and fails on a pair nearer than the threshold.

The threshold is **0.3**. It came from recordings of the first games: the same
game recorded twice came out 0.07 and 0.09 from itself (Flip Canyon,
Fernpatience), and the two different games nearest each other 0.41 (Dragonjar
and Peekaburrow); the farthest pair was 1.44. A game whose sound is a little of
this and a little of that moves with what was played: Glowvine's two recordings,
one mostly menus, were 0.43 apart. So a pair under 0.3 is one soundscape, and a
pair over it is not proof of two: listen to the nearest ones.

## What the frame-rate rule measures, and what it does not

The check runs headless Chromium. There, WebGL is drawn in software
(SwiftShader) on the CPU, and Chrome's throttling slows only the renderer's
main thread: the GPU process, the compositor and WebGL's software rasterizer
run at full speed. A frame's time is the game's script plus the machine's
drawing, and the drawing depends on the machine far more than the script
does: a cloud runner with four cores and no GPU may draw a screen of blended
layers at 15 frames a second that a laptop draws at 60. So the rule has two
measures.

**Script cost, judged everywhere.** Over the timed window, the main thread's
script, style and layout time (Chrome's `ScriptDuration`,
`RecalcStyleDuration` and `LayoutDuration`) per frame, divided by the time one
baseline loop takes in the game's frame on the same slowed CPU
([`src/baseline.ts`](src/baseline.ts): 115,000 rounds of a fixed integer
loop, timed 25 at a time, best of three). A slower machine slows both, so the
ratio means the same on any machine. The bar: a frame at 30 fps is 33.3 ms;
one baseline loop is 1.0 ms on the reference machine (an Apple M-series Mac),
so 4.0 ms on a CPU four times slower; 33.3 / 4.0 = **8.3 loops a frame**. On
the reference, `games/hello` measures 0.2, DEEPSWARM 0.1 in play and 0.3
under stress, and a light canvas game of the Flip Canyon kind 0.1;
`fixtures/frame-rate` burns 12 loops a frame and fails.

**The whole-frame rate, judged where the machine can.** Frames a second over
the timed window, drawing included: at least 30. Before the frames are timed,
in the same sandboxed frame under the same slowdown and with the game held,
the rule draws a fixed calibration scene for 2 s: a canvas over the whole
frame at its device pixels, 16 blended full-frame quads each animation frame
through a glow shader. If the scene holds 50 frames a second, the machine can
judge a game's drawing and the 30 fps bar is a hard gate. If not, the rule
says `whole frame not judged: this machine draws too slowly`, with the
scene's rate and the rates it measured, shows the rule as `part` (a GitHub
notice in CI), never as a pass, and still judges the script cost. On the
reference the scene holds 60. The detail line always says which mode ran,
the scene's rate, and both measures for each sample.

So a game heavy in script fails everywhere. A game heavy only in drawing
fails where the machine can judge it and is reported elsewhere: run
`npm run accept` on a real machine (one with a GPU) and put the frame-rate
line in the pull request. Neither measure is the cost of the pixels on a
phone's GPU: a game that fills the screen with heavy shaders can pass here
and still drop frames on a weak phone. Look at it on one
(`npm run dev -- --play --host 0.0.0.0` in the game's directory,
[the development host](../devhost/README.md#the-players-page)).

The game's frame is sandboxed. If Chromium gives it a process of its own, the
rule slows that process on its own CDP session as well as the page's; Playwright
refuses such a session for a frame that shares the page's process, and then the
page's throttle is the game's. Either way the rule measures the slowdown inside
the frame with a fixed loop and reports it (`CPU 4.0× slower in the game`).
The slowed loop holds the game's thread for about a second, so it runs after
the frames are timed, never before.

A game's first seconds are usually its lightest. A game that grows heavier as
it goes (more creatures, more particles) declares `"stress": true` in
`game.json` and, when `arcade.settings.stress` is true, starts in its heaviest
representative state at once: the population, effects and loadout of its late
game, with nothing (death, a level-up panel) that stops the load while frames
are timed. The check sets it through the session's `checkOnly` option, which
production hosts never set, and nothing a stress session does counts
([`../kit`](../kit/README.md#the-interface)). The rule times both, and prints
each sample's main-thread work per frame, so a stress mode no heavier than
play is plain to see.

## The check's own tests

`npm test` runs the check on [`games/hello`](../games/hello) and on
[`fixtures/fine`](fixtures/fine): both pass every rule. Then on each other
fixture, which is the same small game with one rule broken
([`fixtures/fixture.ts`](fixtures/fixture.ts)): each must fail its rule, with
its own reason. `fixtures/frame-rate-stress` is light in play and too heavy
under stress, so the stress sample must fail it on its own.
`fixtures/frame-rate-idle` ends its round a second in, so it is out of play
while timed and must fail. `frame-rate` burns twelve baseline loops of script
a frame, so it fails the script cost on any machine, with the calibration
stubbed fast or slow. `frame-rate-draw` is light in script and draws 120
blended layers a frame: with the calibration stubbed fast (`runCheck`'s
`calibration` option) it must fail the whole-frame rate, and with it stubbed
slow it must come back `part`, not judged, with its rate shown. About fifteen
minutes. The fixtures of the newer rules say `"bar": true`; `fixtures/unbarred`
does not, and must be reported and not failed.

## Commands

    npm test
    npm run sounds      every game's .check/sound.json against every other's; fails on a pair too alike
    npm run typecheck
    npm run lint
    npm run build       dist/: JavaScript for a Node without type stripping
