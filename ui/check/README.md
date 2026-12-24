# ui/check

The interface conformance check. One command against any running product and a list of its screens. It fails on the
faults a person finds on a phone: a composer that leaves the bottom edge, a field under the keyboard, a sheet that stops
short, a dialog turned sideways, a page that jumps.

    node ui/check/bin/check.ts <screens.json> --url http://127.0.0.1:4310

The rules are in the check, not in the product. A product lists its screens and gets every rule, at sixteen sizes.

    ui-check: pass. 3 screens, 48 screen-sizes, 12 rules, 140 s of judging.

Exit 0 when every rule holds, 1 when one fails, 2 when the command is wrong. Each fault is one line: the rule, the
element, what is wrong, when, and at which sizes.

## The rules

`node ui/check/bin/check.ts --rules` prints them. They are data, in `src/rules.ts`.

| Rule | Fails when |
|---|---|
| `loads` | The screen never shows what its entry says is ready, or a step cannot be done. |
| `bar-bottom` | A bottom bar or composer is off the bottom edge of the visual viewport, is not held there (neither fixed nor sticky), or is lost: as loaded, with every region scrolled each way by script and by finger, when the window's height disagrees with the visual viewport's, and with a keyboard up. Only a window under 384 px high with no keyboard up, which is most often one enlarged to 400%, may let its bars go. |
| `keyboard` | With a keyboard up, a focused field or its form's submit button is not wholly in view, is covered at its middle or a corner, loses the focus or goes away. Every field of the screen is tried. |
| `overlay-covers` | An open dialog or sheet is not wholly in the visual viewport, or the page shows through anywhere between the top and the keyboard or the bottom of the screen (25 points are asked). |
| `overlay-scroll` | The page, or any region behind an open modal overlay, scrolls: even if it springs back. |
| `overlay-focus` | Focus does not move into a modal overlay, Tab or Shift-Tab leaves it anywhere on the way round, Escape does not close it, or closing does not return focus to the control that opened it. |
| `turned` | A dialog or sheet is rotated, turned upside down, mirrored, skewed or tipped out of the screen's plane by a transform, its own or an ancestor's. |
| `layout-shift` | Content moves on load or on a change of state by more than 0.005 (the browser's own layout-shift score, input-driven shifts counted too), until the page has been still for 300 ms. |
| `touch-target` | On a touch size, a control answers a finger over less than 44 by 44 px, overlaps another that moves with it, or stays covered wherever the page is scrolled. Padding drawn by a pseudo-element counts, and a control cut by a bar where it stands is judged where a person would scroll it. A link or mark laid out as text in a line of words (`display: inline`) is not judged for size. |
| `field-text` | The text of a field a person types in is under 16 px, at rest or with the focus (a phone zooms the page on focus below that). |
| `names` | A button, link, field, image or dialog has no accessible name. |
| `clipping` | The page scrolls sideways, something runs off a side edge, or text is cut off inside its box. |

The sizes: 320, 360, 390, 412, 768, 820, 1024 and 1280 wide, each upright and on its side. All but 1280x800 are judged
as touch screens with a keyboard.

## The keyboard

Headless Chromium has no on-screen keyboard. The check makes room for one the two ways browsers do:

- **the viewport shrinks**: the window is made shorter by the keyboard's height (Android Chrome with
  `interactive-widget=resizes-content`, and most webviews);
- **the keyboard covers the page**: only the visual viewport shrinks, and the page may be dragged under it (iOS Safari,
  and Android Chrome by default).

A screen must hold under both. The check also makes the window say it is 56 px taller than the visual viewport, as a
phone browser does while its own bars move: a page that takes that difference for a keyboard lifts its composer off
the bottom edge.

A finger's drag is sent as touches. Before the first screen the check drags a page of its own, and uses what moves it in
this browser (touches, then the browser's scroll gesture, then the wheel): a finger that moves nothing would pass every
page that must not move. If nothing moves it, the check fails.

What it cannot judge: a real keyboard on a real device. It is a model of the ways they make room. A fault found on a
device that this check passes is a missing rule or a missing model: add it here, with a fault in `fixtures/faults.ts`
that fails it, and every product gets it.

## The list of screens

    {
      "product": "Notes",
      "screens": [
        {
          "name": "notes",
          "path": "/notes",
          "ready": "#note",
          "states": [{ "name": "a note added", "steps": [{ "fill": "#note", "text": "Buy milk" }, { "click": "form button" }] }],
          "overlays": [{ "name": "Rename", "open": [{ "click": "#rename" }] }]
        }
      ]
    }

- `path`, `ready`: where the screen is, and a selector that is visible when it can be judged. `before`: steps to reach it.
- `states`: steps that change the screen. Nothing may move when they are done, unless the state says what moves
  (`"moves": "the answer is written under the question"`). Every still rule is judged again in the state.
- `overlays`: steps that open a dialog or sheet. The last click is the control focus must return to. `root` and `scrim`
  name its parts when the check cannot find them; `close` gives steps when Escape is not how it closes;
  `"modal": false` for a panel that leaves the page in use.
- `bars`: selectors of bottom bars the check cannot find by their marks.
- `sizes`: a screen that exists only at some sizes names them.
- `excuse`: `{ "rule", "selector", "why" }`. Only `keyboard`, `touch-target`, `field-text`, `names` and `clipping` can be
  excused, and every excuse is printed with the result. The other rules hold everywhere.
- A step is `{ "click" }`, `{ "fill", "text" }`, `{ "press" }`, `{ "wait" }`, `{ "gone" }` or `{ "pause" }`.
- `init`: a script file run in each page before the product's own, for a signed-in person or a canned answer.
- `local`: text to put in the product's own local storage before it loads.
- Each state is entered from the screen as it loads. Each overlay is opened on a fresh load too.

A finding quotes what is on the screen, and `--shots` keeps pictures of it: point the check at made-up people.

Parts from the shared library mark themselves and need no selectors: `data-ui="bar"` (what stands on the bottom edge),
`"sheet"`, `"dialog"`, `"scrim"`. A hand-built screen names its parts in the list.

## From a product's own checks

A product whose browser checks answer its API themselves calls the check as a function, with its own browser:

    import { check, render } from "<encorpora>/ui/check/src/index.ts";
    const report = await check(product, { url, dir: ".", browser, prepare: async (context) => { /* routes, a seeded person */ } });
    console.log(render(report));

With `browser` given, this package's own Playwright is never loaded. A product that typechecks its scripts maps the name
to its own copy, so both sides mean the same types: `"paths": { "playwright": ["./node_modules/playwright"] }` in its
`tsconfig.json`.

## Other options

    --serve <dir>        serve a built directory and judge that
    --only rule,rule     only these rules
    --sizes 360x740,...  only these sizes
    --screens a,b        only these screens
    --jobs 4             screens judged at once
    --shots <dir>        a screenshot of each screen and size that failed
    --json <file>        the findings as data

## What it does not judge yet

An outside read of this check (2026-12-23) found these. Each is a rule or a model to add, with its fault:

- `100vh` on a phone whose bars move: headless Chromium has no such bars.
- A scrim that is drawn short while something invisible catches the touches; a scrim with `pointer-events: none`.
- A control only partly under a held bar at the very end of its scrolling.
- Text cut by a second clipping box outside the nearest, or by the top edge.
- More than three scrolling regions, or two scrolled one at a time; scrolling sideways.
- Frames: names and fields inside an embedded page.
- `screen.orientation` under the keyboard that shrinks the viewport: here the emulated screen turns with it.
- Safari and Firefox: every rule is judged in Chromium.

## Its own tests

    npm ci && npx playwright install --only-shell chromium     # once
    npm run lint && npm run typecheck && npm test

`fixtures/fine.html` is a page that passes every rule at every size. `fixtures/faults.ts` breaks it one way at a time and
names the rules that must then fail: those and no others. Every rule has a fault. A rule that no fault can fail is not a
rule.
