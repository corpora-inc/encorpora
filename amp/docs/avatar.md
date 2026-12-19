# Avatars and the studio

A learner's avatar is drawn from what they wear: one item per slot, from the shared catalog (`src/rewards/catalog.ts`, see [rewards](rewards.md#items)). The art is code: no models, textures or fonts are downloaded.

## Layers

| Layer | Where | What it knows |
|---|---|---|
| Catalog | `src/rewards/catalog.ts` | ids, slots, prices, and a style-free art description: a shape family, colours, a trim, a glow level 0–3 |
| Outfit | `src/rewards/outfit.ts` | an equipped set → what to draw; defaults for the body slots; try-on |
| Look | `src/avatar/looks/<id>/` | how every shape, colour, trim and glow is drawn: the character, an item alone, the stages, the lighting, quality tiers, and a flat 2D half |
| Engine | `src/avatar/engine.ts` | one WebGL renderer for the page, views, the frame loop, the tier probe, item thumbnails |
| Web | `src/web/features/avatar/` | `AvatarFigure` (any size; `flat` draws without WebGL, for practice's badge), `ItemThumb`, the studio |

The catalog never names a look, and a look never names a price. Art palettes live under `src/avatar/`, outside `src/web/` and its colour-token rule: they are pictures, not interface roles.

## Swapping the look

`src/avatar/look.ts` is the interface: `AvatarLook` (three.js) and `FlatLook` (canvas 2D). `src/avatar/registry.ts` lists the looks and names `currentLook`. A new look is a folder implementing both halves for every shape, trim and glow level in the catalog, and one line in the registry. Nothing else changes: the catalog, outfits, the engine, the studio and the tests read the interface. The contact sheet (`npx tsx scripts/avatar-sheet.ts`) draws every item and six outfits through the current look; review it before a swap.

Look B, Lantern Night (`looks/lantern/`), is the current look: faceted, jewel-coloured children at blue hour, lit by lanterns. Rarity shows as light: rare items glow, epic items pulse and trail sparkles, legendary items carry moving light.

## Rendering

- **One renderer.** Every avatar on a page is a view with its own scene and camera. The engine draws each view into the one WebGL canvas in turn and copies it to the view's own 2D canvas. A badge and the studio cost one context.
- **Only what is seen.** A view draws while it is on screen (IntersectionObserver) and the tab is visible. Badges and still views draw only when something changes.
- **Reduced motion.** No idle motion, no hop: the avatar stands still, and a new item shows the happy face for a moment.
- **Tiers.** A ten-frame probe (GPU-synced) picks high, medium or low: pixel ratio, particle counts, lit materials, point lights, antialiasing. Three seconds of frames over 45 ms step down a tier.
- **Never blank.** The flat drawing paints first. Without WebGL, or when the context is lost, it stays.
- **Bundle.** `three`, the engine and the look's 3D half are their own chunks, loaded on first use. The app's entry carries the studio's route and nothing more.
- `window.__ampAvatar()` reports the tier, the probe and frame times.

## The studio

`/learners/<learner>/studio/<slot>`: one address per slot, so refresh, back and forward work. Rewards off for the learner: not found, as the arcade.

- The avatar on its stage, turned by drag or the arrow keys. Any item can be tried on, free, at any time; "Undo try-on" puts their own look back.
- Wearing and buying happen while the market is open. The server decides each: the session, the price in seconds, the bank, what is owned. An item shows one step that will work: "Wear it", "Buy for 900 points" (in the learner's display unit), or how much more it takes, with a meter. Never a button that would be refused. Buying and wearing are two steps: a purchase that went through stays bought if putting it on fails, and a press while either is on its way does nothing.
- Time in the studio spends the bank at `burn.studio` ([rewards.md](rewards.md), "The meter"). The time left shows at the end of the app's bar, as on the hub and the arcade, beside the way back to practice ("Earn more"; [rewards.md](rewards.md), "The market's bar"). When time runs out, "Time's up" returns to practice, its place kept.
- What is worn is the rewards state's `equipped`, in the one query cache: every avatar on every screen shows the change.

## Checks

- `tests/avatar-catalog.test.ts`: catalog validation, the free starters, outfit rules, the studio's slots.
- `npm run test:avatar-ui`: the studio in a real browser, software WebGL, at 320, 390, 768 and 1280 px, light and dark: the avatar draws, try on → buy → wear → refresh → back and forward → time's up → practice, with no overflow, no small targets and no layout shift.
- `npx tsx scripts/avatar-sheet.ts`: contact sheets and frame timing (`--perf`, `--soft` for software GL) in `artifacts/avatar/`.
