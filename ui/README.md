# ui

The interface every Corpora product shares, and the check that holds each product to it.

- [`parts/`](parts/README.md): the house style as tokens, a theme for each product, and the parts. Each has a demo page. A
  product takes a part; it does not build its own.
- [`own/`](own/README.md): the check that stops a product making its own by accident. It reads the source of every pull request,
  names the part to take, and runs in seconds.
- [`check/`](check/README.md): the conformance check. One command against a running product and a list of its screens:
  bars on the bottom edge, fields above the keyboard, overlays that cover and keep focus, nothing that jumps, turns,
  is too small to press, has no name or is cut off, at sixteen sizes.

      node ui/check/bin/check.ts <screens.json> --url <where the product runs>

  And the same list on a real device joined by a cable (an iPad's Safari, an Android phone's Chrome), with the device's
  own keyboard: what an emulated browser cannot prove, found without a person holding the device.

      node ui/check/bin/device.ts <screens.json> --serve <built directory>

Where it runs, so a fault stays mended without a person finding it again:

| Product | Its screens | Runs |
|---|---|---|
| The parts' demo pages | `ui/parts/demo/screens.json` | the `ui` job of every pull request that touches `ui/` |
| AMP and the arcade round a game | `amp/scripts/house-screens.ts` (`npm run test:house-ui` in `amp/`) | the `amp-house` job of every pull request that touches what a screen draws |
| corpora.inc | `corpora-site/tests/house-screens.json` (`npm run test:house` in `corpora-site/`) | the `corpora-site` job of every pull request that touches the site |
| Corpora Command | its own repository's `verify-house.ts` | that repository's check, which its pull requests must carry |

## The patterns

Few, and each used the same way everywhere. Look here first; if none fits, extend one or add one here, so the next product has it.

| For | Take | And not |
|---|---|---|
| A screen | `AppShell`: a slim bar, one region that scrolls over the whole width, the main action or a field standing at the bottom | a second scrolling region, a bar that sticks or floats |
| A talk with a person or a model | `Conversation`: the whole screen; what was asked stays still while the answer comes, and a source opens beside it | a chat in a card; a sheet over the talk |
| Things to look down or choose from | `List` and `Row`: all of the row is pressed; what is chosen has a wash | cards in a grid of cards; a coloured edge; a link inside a row |
| A setting | `Switch` for on and off, `Choice` for a few short words, rows for more | a browser's own select or box |
| Something to type | `TextField` with its one line for a hint or an error; `Composer` for what is sent | a message somewhere else on the page |
| Something to press | `Button`: one main action to a screen, its words name what it does | two main actions; "OK", "Submit" |
| A question before going on | `Dialog`, one at a time | a browser's own dialog; a dialog over a dialog |
| Something beside the work | `Sheet`: from the bottom on a phone, at the side on a wide screen | a sheet over a sheet |
| What just happened | `Toast`, over the page; it moves nothing | a banner that pushes the page down |
| What must be known to go on | `Notice`, where it matters | a notice about servers, models or how the thing is made |
| Nothing here yet, or it failed | `Empty`: one line, and the next step as a button | an apology; a dead end |
| Something on its way | `Skeleton`: the place of what is coming, at its size | a spinner; "Loading..."; an empty page |
| A sign | `Icon`, from the one set (Lucide), beside a word or alone in a named button | an emoji; a typed arrow or cross |
| Type | the seven steps of the scale (`parts/src/styles/tokens.css`) | a size of its own |

## Where the parts are used

A product imports the parts from `ui/parts/src`. AMP cannot: its image is built from `amp/` alone. It keeps a
copy at `amp/src/house-ui`, written by `npm run vendor` in `ui/parts` and held to the parts by their own test
(`test/vendor.test.ts`), and its screens take a part from `amp/src/web/ui/house.ts`, which brings the styles
and AMP's theme with it. In AMP today: the questions asked over a game (the public arcade's asks, the spend
of points in a child's arcade) are the house's `Dialog`. `npm run test:house-device` in `amp/` runs the rules
over the screens a visitor reaches signed out on a tablet or phone joined by a cable
(`amp/scripts/verify-house-device.ts`).

In each, a fault on no list fails the run; what was found and waits is the product's `known` list, printed every
run; a rule that was measured to come and go is `advisory` there. [`check/README.md`](check/README.md) says how.

A part is not added without its checks: its demo page passes every rule. A fault found on a device becomes a rule, with
a fixture that fails it, and every product gets the fix.

