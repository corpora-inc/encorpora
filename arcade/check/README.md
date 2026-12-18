# Arcade acceptance check

One command against a game's directory. It builds the game, mounts it in the
[development host](../devhost/README.md) in headless Chromium, tries every
rule, and prints what failed and why.

    node arcade/check/bin/check.ts <game dir> [--only rule,rule]

From a game's directory: `npm run accept`. Exits 1 when any rule fails. A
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
| `pause` | Play started, then paused: two screenshots a second apart must match, and no audio context may run and no media play. |
| `time-up` | 4 s of play and a 3 s grace: the game must end its round (`round.end`), begin no round after `time-up`, and draw and sound nothing more. |
| `sound-off` | Play with sound off for 4 s: no audio context running, no media playing. |
| `reduced-motion` | Play with reduced motion: drawn, startable, no errors. |
| `viewports` | At each of the five sizes with its safe-area insets: no scrolling, no text off screen, no control outside the safe area. A screenshot of each. |
| `inputs` | In fresh sessions: a tap, a click, then Space or Enter must each start play (`round.begin` within 2.5 s). Tap and click land in the middle of the screen. Inputs `game.json` excuses are skipped. |
| `frame-rate` | Play with the CPU slowed four times (Chrome's own throttling), timed over 3 s with a round open throughout (a round that ends while frames are timed, or none open at the end, fails). Two measures, [below](#what-the-frame-rate-rule-measures-and-what-it-does-not): **script cost**, at most 8.3 baseline loops of script a frame, judged on every machine; and the **whole-frame rate**, drawing included, 30 frames a second or more, judged where the machine draws fast enough to judge it. A game that declares `"stress": true` in `game.json` is timed a second time under its heaviest representative load (`settings.stress`, after a 5 s warm-up), and must meet both there too. The rule fails if the game's frame felt the slowdown less than 3×, so a slowdown that misses the frame cannot pass a game. |
| `safe-area` | `env(safe-area-inset-*)` (or `constant(...)`) in the game's source or its build. |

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
slow it must come back `part`, not judged, with its rate shown. About four
minutes.

## Commands

    npm test
    npm run typecheck
    npm run lint
    npm run build       dist/: JavaScript for a Node without type stripping
