# ui/check

The interface conformance check. One command against any running product and a list of its screens. It fails on the
faults a person finds on a phone: a composer that leaves the bottom edge, a field under the keyboard, a sheet that stops
short, a dialog turned sideways, a page that jumps.

    node ui/check/bin/check.ts <screens.json> --url http://127.0.0.1:4310

The rules are in the check, not in the product. A product lists its screens and gets every rule, at sixteen sizes.

    ui-check: pass. 3 screens, 48 screen-sizes, 13 rules, 140 s of judging.

Exit 0 when every rule holds, 1 when one fails, 2 when the command is wrong. Each fault is one line: the rule, the
element, what is wrong, when, and at which sizes.

## The rules

`node ui/check/bin/check.ts --rules` prints them. They are data, in `src/rules.ts`.

| Rule | Fails when |
|---|---|
| `loads` | The screen never shows what its entry says is ready, or a step cannot be done. |
| `bar-bottom` | A bottom bar or composer is off the bottom edge of the visual viewport, is not held there (neither fixed nor sticky), or is lost: as loaded, with every region scrolled each way by script and by finger, when the window's height disagrees with the visual viewport's, and with a keyboard up. Only a window under 384 px high with no keyboard up, which is most often one enlarged to 400%, may let its bars go. |
| `bar-still` | A bottom bar stands over a page that itself scrolls, or moves in any frame while the screen scrolls. A phone's browser hides and shows its own bars as the *document* scrolls, and a fixed or sticky bar goes with them; it does not when a region above the bar scrolls. No browser here has such bars, so the document's scrolling is what fails; on an Android device the lane also looks at every frame of a finger's drag (Chrome, 2026-12-25: a sticky bar hopped 56 px as the address bar came back). A bar let go in a low window is not held, and not judged. |
| `scroll-edge` | A screen's main scrolling region (marked `fit-scroll`, or half of what is seen or more) stops short of its pane's edges, which are the screen's, or those of what stands beside it; or the bar under it is narrower than it. The scrollbar then stands inside the pane with a dead margin past it (found on an iPad on its side). Overlays are not asked. |
| `keyboard` | With a keyboard up, a focused field or its form's submit button is not wholly in view, is covered at its middle or a corner, loses the focus or goes away. Every field of the screen is tried. The button is asked for where it and the field fit together in what the keyboard leaves (beside a composer's field, under a short form), and wherever it cannot be scrolled to from the field (held at the bottom, or in a box that does not scroll); a field with `inputmode="none"` brings up no keyboard and is not tried. |
| `overlay-covers` | An open dialog or sheet is not wholly in the visual viewport, or the page shows through anywhere between the top and the keyboard or the bottom of the screen (25 points are asked). |
| `overlay-scroll` | The page, or any region behind an open modal overlay, scrolls: even if it springs back. |
| `overlay-focus` | Focus does not move into a modal overlay, Tab or Shift-Tab leaves it anywhere on the way round, Escape does not close it, or closing does not return focus to the control that opened it. |
| `turned` | A dialog or sheet is rotated, turned upside down, mirrored, skewed or tipped out of the screen's plane by a transform, its own or an ancestor's. |
| `layout-shift` | Content moves on load or on a change of state by more than 0.005 (the browser's own layout-shift score, input-driven shifts counted too), until the page has been still for 300 ms. An overlay is opened with what the page asks its server for held back half a second, so a row that comes with an answer comes after the overlay is up, as on a slow connection, and what it moves is found every run. Not held: what a service worker answers, and a socket. |
| `touch-target` | On a touch size, a control answers a finger over less than 44 by 44 px, overlaps another that moves with it, or stays covered wherever the page is scrolled. Padding drawn by a pseudo-element counts, and a control cut by a bar where it stands is judged where a person would scroll it. A link or mark laid out as text in a line of words (`display: inline`) is not judged for size. |
| `field-text` | The text of a field a person types in is under 16 px, at rest or with the focus (a phone zooms the page on focus below that). |
| `names` | A button, link, field, image or dialog has no accessible name. |
| `clipping` | The page scrolls sideways, something runs off a side edge, or text is cut off inside its box. Words clipped to nothing for a screen reader (a `clip-path: inset()` whose sides meet, `clip: rect(0 0 0 0)`) are not cut, nor is a `Row`'s passage that stops at two lines (`brief`). A box drawn turned or scaled (a game's screen, a quarter turn on an upright phone) is measured where it is drawn. |
| `talk-still` | In a talk (`data-ui="talk"` holding `data-ui="turn"`s, the words said marked `turn-said`, `aria-busy` while the answer comes), what a person has just said moves by more than 1 px while its answer comes, or is drawn out of sight by it. Looked at in every frame of a state's steps, from when the new turn has been drawn up to its place. |
| `one-overlay` | A sheet is open over another sheet, or over a talk that covers the page. A dialog that asks one question may stand over a sheet. |
| `edge-accent` | A box with words in it has a colour down one side: a border of 2 px or more on that side alone or thicker there, a hard inset shadow, or a strip drawn before or after it. A line of 1 px, a whole frame, a table's cells and a row of buttons are not judged. |
| `row-target` | A row of a list is one thing to press (it holds one control, and that is its name), and the words beside the name do nothing. A row whose one button stands after its words (Remove) and a link in a sentence are not judged. |
| `type-scale` | Text of a size that is none of the product's steps, for a product that lists them (`types`). The steps grow with the reader's letters. A drawing, a formula, a raised or lowered figure are not judged. |
| `on-a-line` | A button or field drawn as a box rests on a dividing line above or below it, or stands under 4 px from it. A line is a border with none at its sides, or a hard inset shadow, wider than the control. Found on an iPad, on a class's settings. |

The sizes: 320, 360, 390, 412, 768, 820, 1024 and 1280 wide, each upright and on its side. All but 1280x800 are judged
as touch screens with a keyboard. 390, 820 and 1024 wide, both ways, have a home indicator (`env(safe-area-inset-bottom)`
of 34 px on a phone upright, 21 px on its side, 20 px on a tablet); the others have none. A bar reaches the bottom edge
at all of them, and pads its own controls above the inset: a shell that pads itself holds the bar off the edge.

`384x632` and `384x688` are the page of a Galaxy S26 Ultra in Chrome, as its browser gave it (address bar shown and gone).
A screen is judged at them where its `sizes` name them.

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

`node ui/check/bin/device.ts --rules` prints what is judged: `loads`, `bar-bottom`, `bar-still`, `scroll-edge`, `keyboard`,
`overlay-covers`, `touch-target`, `field-text`, `clipping` and `on-a-line` as above, and `safe-area`, which only a device has. Each screen is judged
with the screens its list names for the size the device is nearest to: as loaded, in each state, and with each overlay
open, each from a fresh load. Where the rig can turn the device (an iPad), it is judged upright and sideways.

What it shows that the browser suite cannot:

- **The keyboard as the device makes room for it.** Safari on an iPad draws the whole layout up over its keys and
  counts every box from what is seen; with the keys up the page can be drawn back down though nothing in it scrolls.
  Each field is touched (Android) or focused as a person's touch would (an iPad), the lane waits for the keys (an iPad
  took three to six seconds), and asks where the bar, the field, its button and the open sheet stand: then again with
  the page drawn down as far as it goes, and up, and on Android after a real finger has drawn it each way. A shell as
  high as the layout passes the first on an iPad and fails the second. (Where a page scrolls of itself, or a finger
  scrolled the region the field is in or moved what is seen over the page, a field that moves with the page is not
  asked to have stayed: one held in place is, and so are the bars and the sheet. On Android a finger is not drawn
  down where nothing is scrolled: Chrome would take it for a pull to refresh and load the page again, and the lane
  says so.)
- **The keyboard's real height.** 403 px upright and 498 px sideways on a 13-inch iPad, of 1230 and 886; 336 px for
  Gboard on a Pixel 7, of 806.
- **The part of the screen the device keeps for itself.** `safe-area`: a control of a bottom bar under the home
  indicator. The browser suite gives some sizes the inset, but only as a number.
- **A real finger** (Android): the address bar moves under it, and a tap that the device takes for its own never
  reaches the field.
- **The device's own fonts and text size**, for `touch-target`, `field-text` and `clipping`.

A measurement that could not be made is a finding, whatever rules were asked for: a field no keyboard came up for, a
keyboard that would not go, a device that did not turn. One field's keyboard does not answer for another's.

`--prove` is the lane's own test on the device. It serves the page that passes and fifteen faults put into it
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
  `"modal": false` for a panel that leaves the page in use; `sizes` for one that exists only at some sizes (a sheet
  a phone opens for what a wider screen shows on the page).
- `bars`: selectors of bottom bars the check cannot find by their marks.
- `sizes`: a screen that exists only at some sizes names them.
- `excuse`: `{ "rule", "selector", "why" }`. Only `keyboard`, `touch-target`, `field-text`, `names`, `clipping`, `on-a-line`,
  `edge-accent`, `row-target` and `type-scale` can be excused, and every excuse is printed with the result. The other rules hold everywhere.
- `types`: `[13, 15, 17, 19, 22, 28, 40]`. The product's type sizes, in px at a browser's usual size; `type-scale` holds every text to them.
- A step is `{ "click" }`, `{ "fill", "text" }`, `{ "press" }`, `{ "wait" }`, `{ "gone" }` or `{ "pause" }`.
- `init`: a script file run in each page before the product's own, for a signed-in person or a canned answer.
- `local`: text to put in the product's own local storage before it loads.
- Each state is entered from the screen as it loads. Each overlay is opened on a fresh load too.

A finding quotes what is on the screen, and `--shots` keeps pictures of it: point the check at made-up people.

## In a product's CI: what fails a run

The check is there to fail the pull request that breaks a screen, and to fail nothing else. Two lists in a product's
list of screens say what waits; both are printed with every run.

- `known`: `{ "screen", "rule", "match", "sizes", "when", "most", "why" }`. A fault the check found that nobody has
  mended yet. `match` is words of the finding as the report prints it, four letters or more; a list of them must all be
  there, so an entry names the element and what is wrong with it (`["div._day_", "answers a finger over"]`) and no
  other fault of that element. `screen` and `sizes` narrow it to where it was found: the same fault at another size is
  a new one. `when` is words of the state it was found in (`opening "menu"`), and `most` the largest its first figure
  may be (a bar 77 px below the edge: `"most": 90`), so the same fault found elsewhere, or grown, is a new one. A known
  fault is printed as `known` with its `why` and fails no run. A fault that is on no list fails the run: so the list is
  what a product works down, and a new fault never hides in it. When nothing is found for an entry the run says
  `mended?`: take the entry off.
- `advisory`: `{ "rule", "why" }`. A rule that was measured to come and go on this product. What it finds is printed as
  `advisory` and fails no run.
- `loads` can be neither: a screen that did not load was not judged, and that always fails the run.

Measure before a rule is trusted to fail a run:

    node ui/check/bin/check.ts <screens.json> --url <url> --repeat 10

runs the list ten times and says, for each rule, how many findings were in every run and how many came and went, and
names each one that came and went with the runs it was in. Only findings that would fail a run are counted (a known
fault and an advisory rule's finding fail none). It exits 0 when nothing came and went. A finding that comes and goes
is mended at its cause (in the product, or in the rule here with a page in `fixtures/faults.ts`), or its rule is
listed as advisory with what was measured. It is never left to fail a run now and then. Measure on the runner that
will run it: a laptop is steadier than a shared runner.

`verdict(report)` gives the same sorting to a product's own script: `blocking`, `known`, `advisory`, `mended`. A script
fails on `blocking.length > 0`. `steadiness(reports)` and `renderSteadiness` are what `--repeat` prints.

Parts from the shared library mark themselves and need no selectors: `data-ui="bar"` (what stands on the bottom edge),
`"sheet"`, `"dialog"`, `"scrim"`. A hand-built screen names its parts in the list.

## From a product's own checks

A product whose browser checks answer its API themselves calls the check as a function, with its own browser:

    import { check, render } from "<encorpora>/ui/check/src/index.ts";
    const report = await check(product, { url, dir: ".", browser, prepare: async (context) => { /* routes, a seeded person */ } });
    console.log(render(report));

With `browser` given, this package's own Playwright is never loaded. A product that typechecks its scripts and has no
install of this package beside it takes its types from `src/screens.ts` (`import type`: no browser library behind them)
and loads the check as the script runs, `await import(new URL("<encorpora>/ui/check/src/index.ts", import.meta.url).href)`:
`amp/scripts/verify-house-ui.ts` is the example. (A `paths` entry for `playwright` in the product's `tsconfig.json` also
satisfies the typecheck, but `tsx` reads it too and then loads the wrong file.) `src/` keeps to the ES2022 library so
that a product's own typecheck can read it.

## Other options

    --serve <dir>        serve a built directory and judge that
    --only rule,rule     only these rules
    --sizes 360x740,...  only these sizes
    --screens a,b        only these screens
    --jobs 4             screens judged at once
    --shots <dir>        a screenshot of each screen and size that failed
    --json <file>        the findings as data
    --repeat <n>         run the list n times and say what came and went (above)

## What it does not judge yet

An outside read of this check (2026-12-23) found these. Each is a rule or a model to add, with its fault:

- `100vh` on a phone whose bars move: headless Chromium has no such bars.
- A control below the fold in a box that no finger can scroll: nothing says it cannot be reached.
- A bar the page does not mark and the list does not name: `bar-bottom` judges only what it is shown.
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
rule. `SOUND` in the same file is the other side: pages that differ from the one that passes and are sound all the
same, each once a false finding on a product's real screen. No rule may fail on them.
