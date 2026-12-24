# ui/parts

The house interface: one style, a theme for each product, and the parts every product shares. A part is made once, with
a demo page that passes every rule of [`../check`](../check/README.md). A product takes the part; it does not build its own.

    import "<encorpora>/ui/parts/src/styles/index.css";      // first: what each part must do
    import "<encorpora>/ui/parts/src/themes/command.css";    // then the product's look, and its own classes
    import { AppShell, Composer, Sheet, watchViewport } from "<encorpora>/ui/parts/src/index.ts";

    watchViewport();   // once, in the browser, before the first screen is drawn

The parts are compiled from source by the product's own build. They need React 19 and nothing else. A product in this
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
| `watchViewport()` | On the root: `--ui-view` (px that can be seen), `--ui-view-top`, `--ui-keyboard` (px a keyboard covers), `data-ui-keys` (a keyboard is up; `"low"` when under 560 px are left), `data-ui-low` (a layout under 24rem that no keyboard made: a window at 400%). Measured from the visual viewport and a part fixed to the glass, never from `innerHeight`, which on a phone disagrees with what is seen while the browser's bars move. |
| `AppShell` | A screen that fills the glass. The document never scrolls; one region does. `top` keeps its height, `foot` stands on the bottom edge or on the keyboard, `beside` holds a sheet. No pull drags the page. In a window at 400% nothing is held and the page is a page again. A product with a shell of its own puts the marks on its elements (`data-ui="shell"`, `"fit"`, `"fit-col"`, `"fit-scroll"`, `"bar"`) and calls `useFit()` in each screen that fits. |
| `Composer` | A field and its one button. The field grows to its limit and then scrolls inside itself; its text is 16 px or more; the keyboard's own key sends; Shift-Return breaks a line; nothing is sent while a word is composed; an empty field sends nothing; a double tap sends once and does not stop what it began; Return never stops what is under way, only the button does; the button never takes the focus from the field. The field is as high as its hint: a hint that fits one line at 320 px keeps the bar from changing height. Props: `label`, `placeholder`, `value`, `onChange`, `onSend`, `onStop?`, `waiting?`, `rows?`, `button(stops)`, `name?`, `stopName?`, `first?`, `className?`, `buttonClass?`. Variable `--ui-composer-most`. |
| `Sheet` | What opens over or beside the work. `narrow`: a sheet from the bottom whose lower edge is the top of the keyboard or the bottom of the screen, never higher than what is seen; head and `lead` stay, only the body scrolls, so an answer moves nothing; where a keyboard leaves little, it takes all that is left. Closed by its button, Escape, or drawing its head down. `modal`: the page behind is inert and does not scroll, a touch outside closes, Tab goes round inside, the focus goes back where it was. One modal sheet at a time. Props: `title`, `onClose`, `narrow?`, `modal?`, `lead?`, `children`, `className?`, `classes? {head, lead, body, grab, close, scrim}`, `close?`, `closeLabel?`, `bodyKey?`, `id?`, `ref?`. Variables on the sheet: `--ui-sheet-high`, `--ui-sheet-grab`; on the shell or the root, because the scrim is the sheet's sibling: `--ui-sheet-z`, `--ui-sheet-scrim`. A wide sheet is placed by the product: `top: calc(var(--ui-view-top, 0px) + …); bottom: var(--ui-keyboard, 0px)` keeps a side panel within what is seen. |

Each part marks itself with `data-ui`, and its styles hang on that mark, so no class of a product can collide with it
and the check finds every part without being told. Colour, type, borders and spacing are the product's, by its own
classes: `demo/demo.css` is one example, made of the tokens.

Still to come, each with its demo page and its rules: Dialog, Toast and inline error, Button, TextField, Stepper.

## Why the page does not ask for `interactive-widget=resizes-content`

That setting makes an Android keyboard shorten the layout itself. An iPhone ignores it, so there would be two ways to
stand on a keyboard. So the page is left as the browser makes it, the keyboard shortens what is seen, and
`watchViewport` follows the visual viewport on both. Where a layout is shortened all the same (an app's web view that
resizes), a low layout on a touch screen with the focus in a field is taken for a keyboard.

## Checks

    npm ci && npx playwright install --only-shell chromium     # once, here and in ../check
    npm run lint && npm run typecheck && npm test

`npm test` builds the demo pages (`demo/shell.html`, `composer.html`, `sheet.html`; `?theme=command` for Command's
look) and runs two suites against them in headless Chromium:

- `test/conform.test.ts`: every page in `demo/screens.json` against every rule of `../check`, at every size.
- `test/parts.test.ts`: what the parts do beyond the rules. After a drag, a drag past each end, a pull begun on the
  foot, the address bar coming and going, and the window disagreeing with what is seen, the foot's lower edge is the
  lower edge of what is seen and the document has not moved. The composer's growth, its keys, the double tap, the focus
  kept. The sheet on the keyboard with no gap, still when an answer comes, closed three ways, the focus kept in and
  given back.

## Known, and not settled

- A phone on its side is under 24rem high, so it is read as a window at 400%: the foot is let go until a keyboard comes
  up, and the layout changes when it does. `demo/screens.json` judges those two sizes without their states for that
  reason. Telling the two apart would hold the foot there too. An app's web view that shortens the layout but leaves
  more than 24rem is not taken for a keyboard.
- Enlarged with two fingers, nothing is fitted to the glass: the shell falls back to the layout's height.
- The Tab round of a modal sheet is found by a list of selectors, not by the browser's own order: a positive `tabindex`
  or a radio group is not followed exactly. Two modal sheets at once are not supported. Both go when Dialog brings a
  focus scope the sheet can share.
- A long answer in a sheet has no stop for the Tab key of its own: a keyboard scrolls it only from a control inside it.
- The tokens are `--ui-*` on the root. One game in `arcade/` uses `--ui-ink` for itself; it is renamed when the arcade
  takes the parts.

## What only a device can prove

- A real Samsung keyboard with its suggestion bar, and Gboard: that the browser reports their height as these checks
  assume, and that nothing jumps or moves twice while they open.
- Safari on an iPhone and an iPad, with and without the bar above the keys; an iPad's floating and split keyboards.
- Safe areas: a notch, a home indicator, a phone on its side.
- An installed app's web view, on both systems.
- Dictation, a word being composed, and what a screen reader says of the field and its button.
