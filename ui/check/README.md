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

What it cannot judge: a real keyboard on a real device. It is a model of the ways they make room. The device lane
below asks a device. A fault found on a device that this check passes is a missing rule or a missing model: add it here,
with a fault in `fixtures/faults.ts` that fails it, and every product gets it.

## On a device

The same list of screens, asked of a real browser on a device joined by a cable. Nothing is stood in for: the keyboard
is the device's own.

    node ui/check/bin/device.ts <screens.json> --serve <built directory>      # or --url http://<this machine>:<port>
    node ui/check/bin/device.ts --prove

    ui-check-device: pass. 9 screens on iPad Pro 13-inch (M5), Safari; its keyboard came up 10 times, 403 to 499 px.

`node ui/check/bin/device.ts --rules` prints what is judged: `loads`, `bar-bottom`, `keyboard`, `overlay-covers`,
`touch-target`, `field-text` and `clipping` as above, and `safe-area`, which only a device has. Each screen is judged
with the screens its list names for the size the device is nearest to: as loaded, in each state, and with each overlay
open, each from a fresh load. Where the rig can turn the device (an iPad), it is judged upright and sideways.

What it shows that the browser suite cannot:

- **The keyboard as the device makes room for it.** Safari on an iPad draws the whole layout up over its keys and
  counts every box from what is seen; with the keys up the page can be drawn back down though nothing in it scrolls.
  Each field is touched (Android) or focused as a person's touch would (an iPad), the lane waits for the keys (an iPad
  took three to six seconds), and asks where the bar, the field, its button and the open sheet stand: then again with
  the page drawn down as far as it goes, and up, and on Android after a real finger has drawn it each way. A shell as
  high as the layout passes the first on an iPad and fails the second. (Where a page scrolls of itself, or a finger
  scrolled the region the field is in, the field is not asked to have stayed: the bars and the sheet are.)
- **The keyboard's real height.** 403 px upright and 498 px sideways on a 13-inch iPad, of 1230 and 886; 336 px for
  Gboard on a Pixel 7, of 806.
- **The part of the screen the device keeps for itself.** `safe-area`: a control of a bottom bar under the home
  indicator. A browser on a desk keeps nothing.
- **A real finger** (Android): the address bar moves under it, and a tap that the device takes for its own never
  reaches the field.
- **The device's own fonts and text size**, for `touch-target`, `field-text` and `clipping`.

A measurement that could not be made is a finding, whatever rules were asked for: a field no keyboard came up for, a
keyboard that would not go, a device that did not turn. One field's keyboard does not answer for another's.

`--prove` is the lane's own test on the device. It serves the page that passes and ten faults put into it
(`DEVICE_FAULTS` in `fixtures/faults.ts`): each way up, the page must pass, and each fault must fail its own rules and
no others. A fault the device's browser does not show (Chrome on Android draws a page up over its keys and lets no
finger draw it back, so a shell as high as the layout shows no fault there) is named as not asked. Run it once on a
new device or a new version of its browser before trusting a pass.

**An iPad or iPhone** (`--device ipad`, the default). Safari, through Web Inspector: the device paired with this Mac,
unlocked, Web Inspector on (Settings, Apps, Safari, Advanced), on the same network as this machine. Needs Xcode's
`devicectl` and `pymobiledevice3` (`pipx install pymobiledevice3`; `--python` names another Python that has it).
`--serve` and `--prove` serve at one address of this machine, the first that is not its own loopback (`--host` names
another), on port 4801 (`--port`), for as long as the run lasts: anything on that network can read the built directory
meanwhile. Only one inspector can be joined to a device at a time: where a device is shared, `--lock <dir>` makes that
directory while the lane runs and refuses to start if it is there. The rig cannot touch the glass, so there is no
finger's drag.

**An Android phone or tablet, or an emulator of one** (`--device android`). Chrome, through `adb` and Chrome's own
remote debugging: USB debugging on, Chrome opened once (past its first-run screen), and the on-screen keyboard shown
(an emulator hides it while it has a hardware keyboard: `adb shell settings put secure show_ime_with_hard_keyboard 1`).
The page is carried to the device through the cable (`adb reverse`), so nothing is served to a network. A field is
touched by a real tap: a focus made by the page brings no keyboard up there. The rig cannot turn the device: turn it
by hand and run once for each way up.

What the lane does not do:

- `init`: a device's browser cannot be given a script before its page loads. A list that names one is refused.
- `overlay-scroll`, `overlay-focus`, `layout-shift`, `names` and `turned`: the browser suite judges them, and a device
  adds nothing to them.
- A page whose own rules forbid `eval` cannot take the probe.
- On Android the place of a tap is found by a first tap in the middle of the screen, which the page is kept from
  hearing. A page that listens on its window before everything else hears it all the same; one in a frame is not
  reached.
- A page whose root element is moved by a transform moves the corner the probe measures from.
- A fling by a finger on an iPad; an iPad's floating and split keyboards; Safari on an iPhone has not been run.
- A bar is known by its tag, classes and marks. One whose classes change while it is judged reads as gone; two alike
  are one.
- A bar a screen hides while a keyboard is up is not asked for until the keyboard has gone.
- A field that opens the device's own picker (a date) brings no keyboard: excuse it from `keyboard` in the list, or it
  is a finding.
- A step that leads to another document leaves the probe behind: what follows fails as `loads`.
- The tab that is judged is the one in front. When the lane's tab is behind another, Safari is asked to open the
  address again, in a new tab: old tabs of the lane are left for a person to close.
- The lock is let go when the run ends or is stopped. A run killed outright leaves it: remove it by hand.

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

`src/device.test.ts` runs the device lane's judge against a browser here that stands in for the device, a keyboard
stood in when a field is focused. What only a device shows is proved on one: `node bin/device.ts --prove`.

`fixtures/fine.html` is a page that passes every rule at every size. `fixtures/faults.ts` breaks it one way at a time and
names the rules that must then fail: those and no others. Every rule has a fault. A rule that no fault can fail is not a
rule.
