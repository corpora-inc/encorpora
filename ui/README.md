# ui

The interface every Corpora product shares, and the check that holds each product to it.

- [`parts/`](parts/README.md): the house style as tokens, a theme for each product, and the parts: the app shell, the
  composer and the sheet so far. Each has a demo page. A product takes a part; it does not build its own.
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

