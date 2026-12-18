# Arcade acceptance check

One command against a game's directory. It builds the game, mounts it in the
[development host](../devhost/README.md) in headless Chromium, tries every
rule, and prints what failed and why.

    node arcade/check/bin/check.ts <game dir> [--only rule,rule]

From a game's directory: `npm run accept`. Exits 1 when any rule fails.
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
| `frame-rate` | Play with the CPU slowed four times (Chrome's own throttling): 30 frames a second or more over 3 s, with a round open throughout (a round that ends while frames are timed, or none open at the end, fails). A game that declares `"stress": true` in `game.json` is timed a second time under its heaviest representative load (`settings.stress`, after a 5 s warm-up), and must hold the same rate there. Each sample prints the main thread's work per frame, and the report how much heavier stress was than play. After the frames, the rule times a fixed loop in the game's frame (best of three, before and after slowing) and fails if the game felt less than 3× slower, so a slowdown that misses the frame cannot pass a game. |
| `safe-area` | `env(safe-area-inset-*)` (or `constant(...)`) in the game's source or its build. |

In any session, an uncaught error or a logged error from the game fails the
rule being tried.

A game with a `build` script in its `package.json` is built with it. A bare
directory (the fixtures) is built with this package's Vite.

## What the frame-rate rule measures, and what it does not

The check runs headless Chromium. There, WebGL is drawn in software
(SwiftShader) on the CPU, and Chrome's throttling slows only the renderer's
main thread: the GPU process, the compositor and WebGL's software rasterizer
run at full speed. So the rule measures a game's JavaScript, its simulation
and the calls it makes to draw, on a slow phone's main thread. It does not
measure the cost of the pixels on a phone's GPU: a game that fills the screen
with heavy shaders can pass here and still drop frames on a weak phone. Look
at it on one (`npm run dev -- --play --host 0.0.0.0` in the game's
directory, [the development host](../devhost/README.md#the-players-page)).

The game's frame is sandboxed. If Chromium gives it a process of its own, the
rule slows that process on its own CDP session as well as the page's; Playwright
refuses such a session for a frame that shares the page's process, and then the
page's throttle is the game's. Either way the rule measures the slowdown inside
the frame with a fixed loop and reports it (`CPU 4.0× slower in the game`).
The loop holds the game's thread for about a second, so it runs after the
frames are timed, never before.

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
while timed and must fail. `frame-rate` burns a fixed 12 ms of work a frame,
so it must measure under 30 frames a second. About three minutes.

## Commands

    npm test
    npm run typecheck
    npm run lint
    npm run build       dist/: JavaScript for a Node without type stripping
