# ui/parts

The house interface: one style, a theme for each product, and the parts every product shares. A part is made once, with
a demo page that passes every rule of [`../check`](../check/README.md). A product takes the part; it does not build its own.

    import "<encorpora>/ui/parts/src/styles/index.css";      // first: what each part must do
    import "<encorpora>/ui/parts/src/themes/command.css";    // then the product's look, and its own classes
    import { AppShell, Button, Composer, Conversation, Dialog, Sheet, Skeleton, Stepper, TextField, Toast, Turn, watchViewport } from "<encorpora>/ui/parts/src/index.ts";

    watchViewport();   // once, in the browser, before the first screen is drawn

The parts are compiled from source by the product's own build. They need React 19; `Dialog` and `Toast` are built on
Radix (`@radix-ui/react-dialog` and `@radix-ui/react-toast`, at the versions in `package.json`), which a product that
uses them installs. A product in this
repository imports them by path, and its build must give them its own React: `resolve.dedupe: ["react", "react-dom"]`
in Vite, and `"paths": { "react": ["./node_modules/@types/react"] }` in `tsconfig.json`. A product in another
repository copies `src/` at the commit it pins and checks that the copy is unedited.

## The style and its themes

`src/styles/tokens.css` is the house style as variables: the type scale, spacing, radius, motion, the focus ring and the
touch size (44 px at the least). It is the same in every product.

A theme sets the look on top: colour and type. `src/themes/amp.css` is AMP's present look and `src/themes/command.css`
is Corpora Command's. Inside a product each value follows the product's own variable, so its dark theme carries through
and nothing is restyled; alone, as on a demo page, it is the product's light look. Set `data-ui-theme="amp"` or
`"command"` on the root.

## The parts

| Part | Gives |
|---|---|
| `watchViewport()` | On the root: `--ui-view` (px that can be seen) and `--ui-view-top`, both only while a keyboard is up or the browser has drawn the page up (write `var(--ui-view, 100dvh)`), `--ui-keyboard` (px a keyboard covers), `--ui-scrollbar` (px a scrollbar takes), `data-ui-keys` (a keyboard is up; `"low"` when under 560 px are left), `data-ui-low` (a layout under 24rem that no keyboard made: a window at 400%), `data-ui-side` (a phone on its side: as low, and it holds as it does upright). Measured from the visual viewport and a part fixed to the glass, never from `innerHeight`, which on a phone disagrees with what is seen while the browser's bars move. |
| `AppShell` | A screen that fills the glass. The document never scrolls; one region does. `top` keeps its height, `foot` stands on the bottom edge or on the keyboard, `beside` holds a sheet. No pull drags the page. The region, the bar under it and a head above it are as wide as the pane, so the scrollbar stands at its edge and the margins scroll; the column is made inside them by `--ui-measure`, `--ui-gutter-left` and `--ui-gutter-right`, set on the screen. In a window at 400% nothing is held and the page is a page again. A product with a shell of its own puts the marks on its elements (`data-ui="shell"`, `"fit"`, `"fit-col"`, `"fit-scroll"`, `"bar"`) and calls `useFit()` in each screen that fits. |
| `Composer` | A field and its one button. The field grows to its limit and then scrolls inside itself; its text is 16 px or more; the keyboard's own key sends; Shift-Return breaks a line; nothing is sent while a word is composed; an empty field sends nothing; a double tap sends once and does not stop what it began; Return never stops what is under way, only the button does; the button never takes the focus from the field. The field is as high as its hint: a hint that fits one line at 320 px keeps the bar from changing height. Props: `label`, `placeholder`, `value`, `onChange`, `onSend`, `onStop?`, `waiting?`, `rows?`, `button(stops)`, `name?`, `stopName?`, `first?`, `className?`, `buttonClass?`. Variable `--ui-composer-most` (five lines and 1.5rem; set it to whole lines and the field's own padding; never more than 35% of what is seen). |
| `Sheet` | What opens over or beside the work. `narrow`: a sheet from the bottom whose lower edge is the top of the keyboard or the bottom of the screen, never higher than what is seen; head and `lead` stay, only the body scrolls, so an answer moves nothing; where a keyboard leaves little, it takes all that is left. Closed by its button, Escape, or drawing its head down. `modal`: the page behind is inert and does not scroll, a touch outside closes, Tab goes round inside, the focus goes back where it was. One modal sheet at a time. Props: `title`, `onClose`, `narrow?`, `modal?`, `lead?`, `children`, `className?`, `classes? {head, lead, body, grab, close, scrim}`, `close?`, `closeLabel?`, `bodyKey?`, `id?`, `ref?`. Variables on the sheet: `--ui-sheet-high`, `--ui-sheet-grab`; on the shell or the root, because the scrim is the sheet's sibling: `--ui-sheet-z`, `--ui-sheet-scrim`. A wide sheet is placed by the product: `top: calc(var(--ui-view-top, 0px) + …); bottom: var(--ui-keyboard, 0px)` keeps a side panel within what is seen. |

Each part marks itself with `data-ui`, and its styles hang on that mark, so no class of a product can collide with it
and the check finds every part without being told. Colour, type, borders and spacing are the product's, by its own
classes: `demo/demo.css` is one example, made of the tokens.

| `Button` | A button that says what it is: `main` (the screen's one main action), `plain`, or `quiet`. 44 px for a finger, 48 for the main one. `busy`: it keeps its width, its place and the focus, and a second press does nothing. `off`: it cannot be pressed now, and still keeps the focus (it is `aria-disabled`, never `disabled`, which drops a keyboard's place on the page; a caller's own `disabled` is taken as `off`), and its press is not handed up to what it is in. `type="button"` unless it says otherwise. Words that do not fit go to a second line. |
| `TextField`, `FieldError` | A label, a field, and one line under it kept for the hint or for what is wrong. The line is there before anything is wrong, so an error moves nothing. The error is tied to the field (`aria-invalid`, `aria-describedby`) and read when it comes. Text of 16 px or more, so no phone enlarges the page. `onEnter`: the keyboard's own key does what the form's button does. `first`: where the focus goes when a dialog or sheet opens. `FieldError` is the line alone, for a form's own layout. |
| `Stepper` | Less, the number, more. The number is the keyboard's one stop: arrows step, Page Up and Page Down take four steps, Home and End go to the limits. The values are `min`, `min + step` and so on, and `max`: a value off that grid steps onto it, and a step of 0.1 gives 0.3. The buttons are 44 px, do not move as the number changes, and do not take the focus when pressed. At a limit a button stays where it is and reads as off. |
| `Dialog` | A question that must be answered before the work goes on, on Radix's dialog. `close={null}` leaves out the closing button where the dialog's own buttons are its ways out; `held` keeps a touch outside it from closing it; `scrimRef` and `marks` are for a product that paints one scrim of its own and reads its own `data-` attributes. It stands in the middle of what can be seen, never larger than it, and in what a keyboard leaves; its head and `foot` stay and its body scrolls; where even that does not fit it scrolls whole. Placed by no transform, so it cannot be drawn turned against its screen; `container` opens it inside a screen that is itself turned; until that screen is there it is not shown at all, never upright on the page. A dialog opened from a dialog lies over all of the first. The focus goes to `[data-focus]` or the dialog, never to its closing button, stays inside, and goes back to what had it. Closed by its button, Escape and a touch outside. Opened from a modal sheet, Escape closes the dialog and leaves the sheet. |
| `Toast` | A message over the work that moves nothing, on Radix's toast. `alert` stays until dismissed and is read at once; `status` goes after 5 s. It is drawn in the page's body, over a dialog or a modal sheet, and can be dismissed there. It stands above the screen's bottom bar (`--ui-bar-high`, which `AppShell` keeps on the root) and on the keyboard, and while it is shown the scrolling region has that much more room at its end, so nothing stays under it. Another message is another life: its own 5 s, read out again; a failure that replaces a passing message stays. Escape pressed in a dialog or sheet closes that, not only the message. |
| `Conversation` | A talk that fills the screen: a slim bar (a way out, whom or what one talks with and one detail, on one line), the talk, and a field on the bottom edge or the keyboard. `over`: a layer over the page it was opened from, which stays as it was: its scroll, its half-written words, and the focus when the talk closes. Without `over` it is a screen of its own. Nothing said moves while an answer comes: the newest `Turn` is as high as the room, so an answer is written into empty space; the talk does not follow it down, and a round button goes to the end. `aside`: what an answer rests on (`{ title, detail, children, onClose }`), beside the talk where there is width, between the talk and the field on an upright tablet, in the talk's place on a phone; without `onClose` it is there only where there is width. Escape puts the aside away, then the talk. `quick`: ready words in one row over the field, gone while a keyboard is up. A keyboard brings the end of the newest turn into sight; what is to be answered, marked `data-asks` by the product, keeps its first word on the screen. The talk scrolls over the whole width of its pane, its words kept in the middle by its padding. Without `composer` nothing can be said now, and `empty` says why. Variables: `--ui-measure`, `--ui-aside-wide`, `--ui-talk-bar`, `--ui-talk-side`. |
| `Turn` | One thing said (`said`) and what came back (`children`), by `state`: `waiting` (a skeleton), `coming`, `done`, `stopped`, `failed` (why, and a button to ask again, in the answer's place). `foot`: what is said once under an answer, such as that a model wrote it. |
| `scroll.css` | One scroll bar for everything that scrolls: thin, of the theme's ink. `--ui-scrollbar-ink` is its colour. Nothing to call: it comes with the styles, at no weight, so a rule of the product's own still holds. |
| `Skeleton` | Grey lines in the place of words on their way. One look for every wait, still where motion is reduced, silent to a screen reader. |
| `List`, `Row` | Rows to look down or choose from. A row holds a title that is never cut, one quiet `detail` under it (`brief`: two lines of a passage), one short `value` at the end, a `sign` in front. All of it is the target: a link (`href`, or a router's own with `as={Link}`), a button (`onClick`), or something to read. What leads somewhere has a chevron. `chosen` is a wash. `busy` and `off` keep its place and the focus. It holds one control; a row that needs two is not a `Row`. |
| `Switch`, `Choice` | On or off at once, the whole row the switch. One of two to five short words, side by side, with a radio's keys and one stop for Tab. More, or longer, are rows with `chosen`. |
| `Notice`, `Empty` | What must be known to go on, on a ground of its own: `plain`, `warning`, `wrong`, with a `sign` and an `action`. A place with nothing in it: one line, and the next step as a button. |
| `Icon` | One drawing of the one set (Lucide), handed in: `<Icon of={Check} />`. Three sizes, one weight, the colour of its words, silent to a screen reader. |

## Type

Seven steps, and nothing between them: `--ui-text-small` 13, `-label` 15, `-body` 17, `-read` 19 (what is read at length), `-title` 22,
`-display` 28, `-hero` 40, at a browser's usual size. A theme may point a step at the product's own variable. A problem or a lesson a child
reads takes `-read` or larger.

## Why the page does not ask for `interactive-widget=resizes-content`

That setting makes an Android keyboard shorten the layout itself. An iPhone ignores it, so there would be two ways to
stand on a keyboard. So the page is left as the browser makes it, the keyboard shortens what is seen, and
`watchViewport` follows the visual viewport on both. Where a layout is shortened all the same (an app's web view that
resizes), a low layout on a touch screen with the focus in a field is taken for a keyboard.

## Checks

    npm ci && npx playwright install --only-shell chromium     # once, here and in ../check
    npm run lint && npm run typecheck && npm test

`npm test` builds the demo pages (`demo/shell.html`, `composer.html`, `sheet.html`, `controls.html`, `rows.html`, `dialog.html`,
`conversation.html`; `?theme=command` for Command's look) and runs five suites against them in headless Chromium:

- `test/conform.test.ts`: every page in `demo/screens.json` against every rule of `../check`, at every size.
- `test/parts.test.ts`: what the parts do beyond the rules. After a drag, a drag past each end, a pull begun on the
  foot, the address bar coming and going, and the window disagreeing with what is seen, the foot's lower edge is the
  lower edge of what is seen and the document has not moved. The composer's growth, its keys, the double tap, the focus
  kept. The sheet on the keyboard with no gap, still when an answer comes, closed three ways, the focus kept in and
  given back.
- `test/controls.test.ts`: the button under way and off; the error line that moves nothing; the keyboard's own key
  doing the form's action; the stepper's keys, limits and still buttons; the message above the bar, on the keyboard,
  staying or going by its kind; the dialog's focus in, round and back, its place in what a keyboard leaves at three
  sizes, its three ways to close; and a dialog over a modal sheet, where Escape closes one at a time.
- `test/conversation.test.ts`: a talk closed leaves its page as it was, at three sizes; a second question keeps its place
  while a long answer comes; the source's place at three sizes, with nothing said moved; Escape closes one thing at a
  time; stopped and failed answers; the talk's share of a phone's screen, and the ready words giving way to a keyboard.

## Known, and not settled

- The conversation has been judged in headless Chromium only. It has not been on a device yet.

- A phone on its side is under 24rem high, so it is read as a window at 400%: the foot is let go until a keyboard comes
  up, and the layout changes when it does. `demo/screens.json` judges those two sizes without their states for that
  reason. Telling the two apart would hold the foot there too. An app's web view that shortens the layout but leaves
  more than 24rem is not taken for a keyboard.
- Enlarged with two fingers, nothing is measured: what was fitted stays as it was until the page is its own size again,
  also when a keyboard goes or the screen is turned meanwhile. A page that opens enlarged is fitted to nothing until then.
- A keyboard that shortens the layout itself (an app's web view) is known by the layout having been 120 px higher at
  this width. A screen first seen at a width with that keyboard already up (turned with it open) is read as a low
  window; a window on a touch screen made 120 px lower by hand, with the focus in a field, is read as a keyboard.
- The sheet's entrance is any animation on the sheet itself; when its animations have ended, or a finger takes it, no
  later animation on that element runs. A return by transition is not proved by the tests: they run with reduced motion.
- Not held by a test: a narrow sheet that is not typed in scrolling whole on a low screen with a keyboard up.
- A sheet closed while a keyboard hides the control that opened it (a head that gives way on a low screen) gives the
  focus to nothing: it is not given again when the control comes back.
- The Tab round of a modal sheet is found by a list of selectors, not by the browser's own order: a positive `tabindex`
  or a radio group is not followed exactly. Two modal sheets at once are not supported. A dialog over a modal sheet is
  (`src/layers.ts`).
- The dialog gives the focus back a moment after it has gone (Radix does it on the next turn). A key pressed in that
  moment goes to nothing. A touch outside the dialog in the first 20 ms after it opens does not close it.
- A message is one at a time: a second replaces the first. A queue is not built.
- The room a message is given under it is one more part at the end of the scrolling region. In a region that centres
  what it holds, what is in sight moves by half the message's height while it is shown.
- The line under a field is one line. An error of two lines moves what is under it by a line; `FieldError` alone keeps
  no line.
- A dialog in a `container` stands in the middle of the container: a keyboard is not allowed for there, and a container
  inside a part a modal sheet has made inert is inert too. A long text in a dialog with no control in it has no stop for
  the Tab key of its own.
- A sheet under an open dialog that is closed first: the dialog then has nothing to give the focus back to.
- The stepper's number is as wide as its widest limit as `format` writes it. A `format` whose middle values are wider
  (words) moves the buttons. Left and right arrows are less and more in every direction of writing.
- In Safari a button touched or clicked does not take the focus, so a dialog it opens has nothing to give the focus
  back to. A keyboard's focus is given back.
- A long answer in a sheet has no stop for the Tab key of its own: a keyboard scrolls it only from a control inside it.
- The tokens are `--ui-*` on the root. One game in `arcade/` uses `--ui-ink` for itself; it is renamed when the arcade
  takes the parts.

## Seen on a real iPad (iPad Pro 13-inch, iPadOS 27.2, Safari, 2026-12-23)

The parts as the first product built them, driven over USB: the page opened with `xcrun devicectl device process launch
--payload-url`, measured through Web Inspector, the keyboard brought up by a focus made as a user's.

- Upright, docked keyboard with its bar of suggestions: the field, its button and the line under them stand whole on the
  keyboard. The sheet's lower edge is the keyboard's top, its field and button whole.
- Turned on its side with the keyboard open: the shell fits the 387 px left, the field is on the keyboard.
- Keyboard gone, both ways up: the field is back on the bottom edge, no gap.
- The keyboard's Return key shows the send arrow.

What it taught, and the browser stand-in could not: Safari counts a part's box from the top of what is seen, not of the
layout, and upright it draws the layout up over the keys (`offsetTop` 403) where Chrome covers its lower end. So the
layout's height is the fixed part's height, never its lower edge, and a keyboard can be up with nothing covered.
`viewport.ts` and the parts' tests hold both.

## Signed off on a device

    npm run device                          # an iPad or iPhone on a cable
    npm run device -- --device android      # an Android phone or tablet on a cable, or an emulator of one

The demo pages, judged by the device lane of `ui/check` (its README, "On a device"): each field focused or touched as a
person does it, the device's own keyboard up, the page drawn down and up under it, both ways up. A part is signed off
here once, so a product that takes it does not find its faults again on a phone.

| Device | Parts | Result |
|---|---|---|
| iPad Pro 13-inch (M5), iPadOS 27.2, Safari, 2026-12-23. Upright 1032 by 1230, keyboard 403 px; sideways 1376 by 886, keyboard 498 px. | shell, composer, sheet (from the bottom upright, a side panel sideways), the controls (button, field and its error line, stepper, message), dialog, in both looks | pass: 17 screens, the keyboard up 22 times. `--prove`: proved, both ways up. |
| Pixel 7 emulator, Android 16, Chrome, Gboard 336 px, 2026-12-23. Upright 411 by 806. | shell, composer, sheet from the bottom, the controls, dialog, in both looks | pass: 9 screens, the keyboard up 12 times, a finger's drag each way under the keys. `--prove`: proved; one fault is not asked of Chrome. |

An emulator's Chrome and keyboard are the real ones; its glass is not. No Android phone has been on the cable yet, and
no iPhone.

A part that is added or changed is run here before it merges, and its line above is brought up to date.

## What only a device can prove

- A real Samsung keyboard with its suggestion bar, and Gboard: that the browser reports their height as these checks
  assume, and that nothing jumps or moves twice while they open.
- Safari on an iPhone. An iPad's floating and split keyboards: WebKit does not shorten what is seen for them, so no page
  can stand clear of them; they can be moved. A hardware keyboard.
- A drag and a fling by a finger on an iPad.
- Safe areas: a notch, a home indicator, a phone on its side.
- An installed app's web view, on both systems.
- Dictation, a word being composed, and what a screen reader says of the field and its button.
