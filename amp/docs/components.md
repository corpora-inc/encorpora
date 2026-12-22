# AMP web components: the gallery

Shared components live in `amp/src/web/ui/`; a feature's own live in its folder under `amp/src/web/features/`. Look there before adding one. How a finished element looks is in [screens](design/ia.md#element-finish-the-design-gallery-first).

## The gallery

`/design` (`features/design/`) draws the shared components in their states
from fixtures (`features/design/fixtures.ts`). It calls no API for them and
reads no account. Controls choose the width (Fill, 320, 390, 768, 1280) and
the theme (light, dark). The page frames the canvas (`/design?frame=canvas`)
at that width, so every media query answers to it as on a device; a 1280 px
canvas on a phone is scaled down to fit. Components that own the viewport
(practice, sheets, dialogs, toasts, the loading screen) render in frames of
their own (`/design?frame=specimen&specimen=<id>`). Each section has an
anchor, and the address keeps the width, the theme and the section, so a link
reopens exactly what was shared.

**Gate.** The route exists in production but renders only on a development
server (`import.meta.env.DEV`) or in a browser marked as staff:
`localStorage['amp.analytics.traffic'] = 'internal'`, the marker that already
excludes staff from analytics (`docs/engagement-measurement.md`). Everyone
else is redirected to `/`. It is linked from nowhere, carries
`<meta name="robots" content="noindex, nofollow">`, and nginx sends
`X-Robots-Tag: noindex, nofollow` for `/design`. It shows fixtures only, so
the gate keeps it out of sight rather than guarding data.

`features/design/catalog.tsx` lists the sections. Add a shared component's section there when you create it.
