# ui

The interface every Corpora product shares, and the check that holds each product to it.

- [`check/`](check/README.md): the conformance check. One command against a running product and a list of its screens:
  bars on the bottom edge, fields above the keyboard, overlays that cover and keep focus, nothing that jumps, turns,
  is too small to press, has no name or is cut off, at sixteen sizes.

      node ui/check/bin/check.ts <screens.json> --url <where the product runs>

The parts come next, each with a demo page that passes every rule of the check: the app shell, the composer and the
sheet first; then the dialog, the toast and inline error, the button, the text field and the stepper. A part is not
added without its checks.
