# Avatars and the studio

A learner's avatar is drawn from what they wear: one item per slot, from the shared catalog (`src/rewards/catalog.ts`, see [rewards](rewards.md)). The art is code: no models, textures or fonts are downloaded.

## Layers

| Layer | Where | What it knows |
|---|---|---|
| Catalog | `src/rewards/catalog.ts` | ids, slots, prices, and a style-free art description: a shape family, colours, a trim, a glow level 0–3 |
| Outfit | `src/rewards/outfit.ts` | an equipped set → what to draw; defaults for the body slots; try-on |
| Look | `src/avatar/looks/<id>/` | how every shape, colour, trim and glow is drawn: the character, an item alone, the stages, the lighting, quality tiers, and a flat 2D half |
| Motion | `src/avatar/motion/` | the reaction library, the chooser, idle moods and moments, the performer (FK, IK, gaze, blinks, springs), light accents. Look-independent |
| Engine | `src/avatar/engine.ts` | one WebGL renderer for the page, views, the frame loop, the tier probe, item thumbnails, each view's camera and item arrivals |
| Web | `src/web/features/avatar/` | `AvatarFigure` (any size; `flat` draws without WebGL, for practice's badge), `ItemThumb`, the studio |

The catalog never names a look, and a look never names a price. Art palettes live under `src/avatar/`, outside `src/web/` and its colour-token rule: they are pictures, not interface roles.

## Swapping the look

`src/avatar/look.ts` is the interface: `AvatarLook` (three.js) and `FlatLook` (canvas 2D). A look's character hands the motion system a `Puppet`: named bones, limb lengths, the anchors a hand reaches or an eye looks at, a face it can set, the parts that swing on springs, and each slot's parts. `src/avatar/registry.ts` lists the looks and names `currentLook`. A new look is a folder implementing both halves for every shape, trim and glow level in the catalog, and one line in the registry. Nothing else changes: the catalog, outfits, the engine, the studio and the tests read the interface. The contact sheet (`npx tsx scripts/avatar-sheet.ts`) draws every item and six outfits through the current look; review it before a swap.

Look B, Lantern Night (`looks/lantern/`), is the current look: faceted, jewel-coloured children at blue hour, lit by lanterns. Rarity shows as light: rare items glow, epic items pulse and trail sparkles, legendary items carry moving light.

Look C, Bloom (`looks/bloom/`), is built and waiting behind the seam: soft, rounded children with large glossy eyes, brows and mouths that act, under a warm key, a cool rim and a soft fill. Materials by stuff (`materials.ts`): skin with a warm subsurface term, cloth with sheen, hair with a shine band, gloss with a clear coat on the high tier. Forms are smooth, welded and lathed in code (`forms.ts`); the body and face (`body.ts`), hair (`hair.ts`: thirteen shapes, coils, afro, puffs, locs, braids and a headscarf among them), wearables (`wear.ts`), companions and auras (`extras.ts`), places (`stage.ts`) and the flat half (`flat.ts`: the first paint, and every item's tile, drawn to read at 80 px; the registry's `thumbs: "flat"` keeps the studio from swapping them for 3D renders). Hands are mittens with a thumb. The builds span six to fourteen: the tall one reads older (longer legs, a smaller head), the small one younger; skin under clothes is not drawn. Each foot and the body cast a soft contact shadow. Its tiers differ in facets, lights and materials: high has four lights, physical materials and an environment; medium the key and one rim on standard materials; low reads no lights at all, its shading baked once into a matcap, with about 12,000 triangles for the child and the stage and no antialiasing, for a school laptop drawing in software. `#avatar-look=bloom` in a page's address draws it anywhere.

## Rendering

- **One renderer.** Every avatar on a page is a view with its own scene and camera. The engine draws each view into the one WebGL canvas in turn and copies it to the view's own 2D canvas. A badge and the studio cost one context.
- **Only what is seen.** A view draws while it is on screen (IntersectionObserver) and the tab is visible. Badges and still views draw only when something changes.
- **Reduced motion.** No idle motion, no hop, no camera move: the avatar stands still, a change cross-fades, and a new item shows a happy face for a moment.
- **Tiers.** A ten-frame probe (GPU-synced) picks high, medium or low: pixel ratio, particle counts, lit materials, lights, antialiasing. A second of frames over 45 ms steps down a tier; a tier never steps back up, so the picture never flickers between two.
- **One picture.** Where the 3D view is on its way, the box waits in the market's night and the view fades in; an item's tile does the same. The flat drawing never paints first and gives way a moment later: that read as a screen that starts unstyled. It is the picture of a figure that asks for it (practice's badge) and the stand-in where WebGL can't run, its code doesn't load, or the context is lost.
- **Bundle.** `three`, the engine and the look's 3D half are their own chunks, loaded on first use. The app's entry carries the studio's route and nothing more.
- `window.__ampAvatar()` reports the tier, the probe and frame times.

## Motion

The avatar is a performer, not a loop (`src/avatar/motion/`).

- **Reactions are composed.** A reaction is a gesture (about 85, in `library.ts`: each slot has its own, from admiring new shoes to tipping a hat, plus taps, spins and idle moments), a flourish (a bob, a hop, a spin, a jump, a show), an expression (17), light accents (a puff, a ring of light, a burst, confetti, rising sparkles, hearts, a flash, a spotlight), a camera shot and sound cues. Side, size and timing vary with a seed. They multiply into thousands of distinct reactions.
- **Chosen, never canned** (`chooser.ts`). Never the gesture just played and none of the last six; a slot's own gestures weigh most; shapes narrow them (glasses get pushed up, a backpack's straps get tugged); a companion must be worn to be greeted. Energy runs from a common try-on (0) to a legendary purchase (5): a purchase is a step bigger than a try-on, and a legendary purchase gets the show, a flash, a spotlight and confetti. A seed replays a choice exactly.
- **Alive between reactions** (`idle.ts`). Breathing, weight shifts, moods that drift every 12 to 28 seconds, blinks (some double), and unprompted moments at irregular gaps: a stretch, a glance at what was just put on, a foot tap, a yawn late in a long visit.
- **The body** (`performer.ts`). Each frame: rest pose, idle under the reaction, forward kinematics for spine, head and arms, two-bone IK so the feet stay planted under the hips and hands reach the places a gesture names (a big head leans into its hand), the eyes on the pointer, a gesture's target, the viewer or a wander, the head following part way, and springs for hair, hats and companions.
- **Touch.** Drag turns with inertia; a hard spin gets a dizzy or delighted answer; a tap on the head, body or feet gets its own; a mouse hovering draws the eyes.
- **Staging** (`engine.ts`). The camera eases to what changed (the head for hair and hats, back for a place) and returns; big moments orbit, a purchase pushes in. Every shot but a close-up keeps the whole head in, the face at the top. A tall stage (a tablet's or desktop's) shows the whole child and frames feet to face for shoes and trousers. A wide one frames spans that fill its height: the whole child for bottoms, shoes and places; head and shoulders for hair, hats, faces and glasses; the child and the companion together for a friend; and at rest, on a short stage (a phone's pinned one, under 360 px), head to knees with the face large, on a larger one the whole child. The span includes how high the hair and hat rise. The lens backs off rather than come within reach of the body or a companion. Hats, accessories, companions and auras leave before the new one arrives; each slot arrives its own way (a hat drops in, shoes land with a squash, a companion flies in, an aura grows); a new place opens like an iris.
- **Sound.** Reactions name cues (`SoundCue`: pop, whoosh, pat, fanfare...) at their moments; `AvatarFigure`'s `onSound` hears them. The studio plays them, synthesised and quiet (`features/avatar/sound.ts`), only while AMP's Sound setting is on (the one practice's answers follow): a motif per slot as an item arrives, a soft pop on a try-on, a sparkle for a rare item, a fanfare for a purchase, and a reaction's claps, hops and landings. The press that tries an item on opens the sound, as browsers require.
- **Development page.** `/dev/avatar` on the development server: every look side by side in one outfit, any reaction by id or seed, as a try-on, wearing or a purchase, at any rarity, slot by slot, with reduced motion. "Look in the app" keeps a look on this device, so the studio and the market draw it too. Not in a build: a production build has neither the page nor the stored choice.

## The studio

`/learners/<learner>/studio/<slot>`: one address per slot, so refresh, back and forward work. Rewards off for the learner: not found, as the arcade.

- The stage never leaves the screen, so every reaction is seen. On a phone the stage, the chosen item's row (its name, then its one step at the row's end) and one sideways row of kinds are pinned under the app's bar; only the shelf scrolls beneath, two full rows of it on a 390x844 phone. A group's colours are a rail down the stage's left edge. From 700 px wide (tablets, desktops, a short wide window) the stage holds one side at the full height and the kinds and the shelf the other, the shelf scrolling on its own. Nothing above the stage is needed: the area may be any height, zero included.
- The avatar on its stage, turned by drag or the arrow keys. Any item can be tried on, free, at any time; "Undo try-on" puts their own look back.
- Wearing and buying happen while the market is open. The server decides each: the session, the price in seconds, the bank, what is owned. An item shows one step that will work: "Wear it", "Buy for 900 points" (in the learner's display unit), or how much more it takes, with a meter. Never a button that would be refused. Buying and wearing are two steps: a purchase that went through stays bought if putting it on fails, and a press while either is on its way does nothing.
- Time in the studio spends the bank at `burn.studio` ([rewards.md](rewards.md), "The meter"). The time left shows at the end of the app's bar, as on the hub and the arcade, beside the way back to practice ("Earn more"; [rewards.md](rewards.md), "The market's bar"). When time runs out, "Time's up" returns to practice, its place kept.
- What is worn is the rewards state's `equipped`, in the one query cache: every avatar on every screen shows the change.

## Checks

- `tests/avatar-catalog.test.ts`: catalog validation, the free starters, outfit rules, the studio's slots.
- `tests/avatar-looks.test.ts`: every look draws every catalog item, worn and alone, with its parts found for the arrival; Bloom's tiers are lighter by triangle count.
- `tests/avatar-motion.test.ts`: the chooser (no repeats, seeds, slot, shape and rarity weighting, needs, reduced motion, variety over a hundred try-ons) and the rig on every look (every gesture finite, visible, distinct, feet planted, back to rest; every hand reaches its place on every build; puppets for every build and hair).
- `npm run test:avatar-ui`: the studio in a real browser, software WebGL, at 320, 390, 768 and 1280 px, light and dark: the avatar draws, try on → buy → wear → refresh → back and forward → time's up → practice; the whole stage stays on screen after the last item on a shelf is tried, with two full rows of the shelf under it on a tall phone; no overflow, no small targets and no layout shift.
- `npx tsx scripts/avatar-sheet.ts`: contact sheets and frame timing (`--perf`, `--soft` for software GL) in `artifacts/avatar/`. `--modes reactions` films every gesture as a strip of frames on a manual clock (`--hash "mode=reactions&only=shoes.jog&w=300&h=260"` films chosen ones at a stage's shape); `idle`, `camera` (each slot's change) and `sizes` likewise; `faces` holds expressions (`faces=calm,wow`); `live` films try-ons on the real clock at a stage's size (`mode=live&w=358&h=278&try=hair-bun-black,shoes-boots-brown`); `thumbs` shows every tile at 80 px (`with3d` beside the render); `flatvs3d` the flat child beside the 3D one. `look=bloom` draws a sheet in another look. `#avatar-tier=low` in a page's address forces a tier.
