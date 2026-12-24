# ui

The interface every Corpora product shares, and the check that holds each product to it.

- [`parts/`](parts/README.md): the house style as tokens, a theme for each product, and the parts: the app shell, the
  composer and the sheet so far. Each has a demo page. A product takes a part; it does not build its own.
- [`check/`](check/README.md): the conformance check. One command against a running product and a list of its screens:
  bars on the bottom edge, fields above the keyboard, overlays that cover and keep focus, nothing that jumps, turns,
  is too small to press, has no name or is cut off, at sixteen sizes.

      node ui/check/bin/check.ts <screens.json> --url <where the product runs>

A part is not added without its checks: its demo page passes every rule. A fault found on a device becomes a rule, with
a fixture that fails it, and every product gets the fix.

Still to come: the dialog, the toast and inline error, the button, the text field and the stepper.
