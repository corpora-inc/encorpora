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
| `size` | Every file the frame fetched up to half a second after its first frame, gzipped, against the initial budget (1.5 MB unless `game.json` raises it); everything in `dist/`, gzipped, against the total (8 MB). |
| `network` | In every session: any request from the frame outside its own directory, any request its policy blocked, any `RTCPeerConnection`. |
| `first-frame` | From the page starting to load until the frame shows more than one colour: 5 s at most. |
| `pause` | Play started, then paused: two screenshots a second apart must match, and no audio context may run and no media play. |
| `time-up` | 4 s of play and a 3 s grace: the game must end its round (`round.end`), begin no round after `time-up`, and draw and sound nothing more. |
| `sound-off` | Play with sound off for 4 s: no audio context running, no media playing. |
| `reduced-motion` | Play with reduced motion: drawn, startable, no errors. |
| `viewports` | At each of the five sizes with its safe-area insets: no scrolling, no text off screen, no control outside the safe area. A screenshot of each. |
| `inputs` | In fresh sessions: a tap, a click, then Space or Enter must each start play (`round.begin` within 2.5 s). Tap and click land in the middle of the screen. Inputs `game.json` excuses are skipped. |
| `frame-rate` | Play with the CPU slowed four times (Chrome's own throttling): 30 frames a second or more over 3 s. |
| `safe-area` | `env(safe-area-inset-*)` (or `constant(...)`) in the game's source or its build. |

In any session, an uncaught error or a logged error from the game fails the
rule being tried.

A game with a `build` script in its `package.json` is built with it. A bare
directory (the fixtures) is built with this package's Vite.

## The check's own tests

`npm test` runs the check on [`games/hello`](../games/hello) and on
[`fixtures/fine`](fixtures/fine): both pass every rule. Then on each other
fixture, which is the same small game with one rule broken
([`fixtures/fixture.ts`](fixtures/fixture.ts)): each must fail its rule, with
its own reason. About two and a half minutes.

## Commands

    npm test
    npm run typecheck
    npm run lint
    npm run build       dist/: JavaScript for a Node without type stripping
