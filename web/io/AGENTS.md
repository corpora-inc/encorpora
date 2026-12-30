# AGENTS.md - Website (web/io/)

## Rules for agents

### Describe products from their source
Always read the actual source code, README, and app manifests before describing any product. Every app and pack in this repo has real code you can inspect. Never invent features or descriptions.

### Brand Voice
The site tone is **understated and elegant**. "Pure Learning" is the tagline. Avoid marketing buzzwords, hype, or generic AI slop like "No Compromise" or "AI-Powered Learning, Built in the Open." Copy should be direct, concise, and honest.

### Product Facts (verify these against actual code before using)

- **Dynawalla**: An arcade of short maths games (the count comes from the manifests — do not restate it in copy) where the arithmetic is the mechanic, not a quiz between rounds. Android is live on Google Play; iOS is not released, so it is shown as "coming soon" and NOT linked (`data/apps.json`). Has a web presence at `/dynawalla/` plus one page per game at `/dynawalla/<slug>/`. Every name, description, skill list and age on those pages is generated from `dynawalla/games/<game>/pack.json` by `web/scripts/generate-dynawalla-games.js` (runs in `prebuild`) — **never hand-write the game list or restate it as prose**, and never state a game count in copy you author. The key art is not artwork: it is computed from the pack id by `lib/dynawalla/art.ts` + `motifs.ts`, ported from the app so the picture matches the device. The games are bundled into the app and play offline.
- **AMP Mathematics** (AMP = Adaptive Math Pathways): adaptive math practice on the web at `https://amp.corpora.inc`. Its card's title and description must equal `amp/src/brand.json` (`productName`, `description`); `amp/tests/brand.test.ts` enforces it. Never state a grade range.
- **Corpan**: Language learning app with downloadable packs. 50+ languages. iOS + Android. Has web pages at /corpan/, with a page for each pack.
- **Homeschool Offline**: A private homeschool **journal/calendar** app. Track school days, add notes and photos, manage multiple students. 100% offline, no cloud. It is NOT a curriculum or K-12 content platform. Check `/homeschool-offline/` for the actual app code.
- **Hanzipan**: A Corpan pack (not a standalone app). Mandarin character studio.
- **Juice Squeeze**: A Corpan pack (not a standalone app). Phrase-building game. A prototype (`status` in `web/data/packs.json`).
- **Yijing**: I Ching oracle app. iOS + Android.
- **PaKO A1**: Korean/English flashcard app. iOS + Android. Its source is `panko/pako/` in this repository.

### What the home page is for
The founder, 2026-12-29: encorpora.io is "a collection of wild and crazy things that Corpora has built", "en corpora" as in "on/in corpora", with "encore" in it: "crowd pleasers and cool anything can go on encorpora.io". "Experiments on our zany encorpora.io can graduate to full-blown products on corpora.inc." Each product can stand as its own brand. On the look: "I kinda liked the plain style of that site", "we grow it rather than shrink it", "link to AMP, Command, etc", "take out the folksy 'call me' at the bottom".

- The home page shows every app in `data/apps.json`, every pack the packs page lists, every Dynawalla game, the narration series, what a developer can build on, and the products at corpora.inc. Each list is read from that product's own registry, so add to the registry, not to the page.
- A new section goes in the existing style: a centered heading, a line under it, cards.
- The code is under the Business Source License 1.1. Say "public source", never "open source".
- No phone number and no consulting pitch. People who want to work with the company go to `corpora.inc/#work-with-us`.

### Logos
Each app has its own logo. Do NOT reuse the Corpan logo for other apps.
- Dynawalla: `/web/io/public/logos/dynawalla-logo.webp` (purple minaret-and-gear mark — the brand rule is white or black only, never a colour wash)
- AMP: `/web/io/public/logos/amp-logo.webp` (rendered from `amp/mobile/icons/source.svg`)
- Corpan: `/web/io/public/logos/corpan-logo.webp`
- Homeschool Offline: `/web/io/public/logos/homeschool-logo.webp` (smiley house icon)
- Yijing: `/web/io/public/logos/iching-logo.webp`
- PaKO: `/web/io/public/logos/pako-logo.webp`
- Hanzipan: `/web/io/public/logos/hanzipan-avatar.png`
- Juice Squeeze: `/web/io/public/logos/juice-squeeze-avatar.png`

### YouTube
The YouTube channel features original music videos with AI-generated cinematography. It is NOT a tutorials/demos channel. The heading is "Original Media."

### Data Files
- `web/io/data/apps.json` - App registry (standalone apps with store links)
- `web/io/data/books.json` - Book listings
- `web/io/data/dynawalla-games.json` - **Generated.** Do not edit; run `node web/scripts/generate-dynawalla-games.js`
- `web/data/packs.json` - Corpan pack registry (packs that run inside Corpan)
- `web/io/data/corpan-packs.json` - **Generated.** Its pictures are at `/assets/<id>-avatar.*`, which exist only after `node web/pages/build.js web/io/out` (so they are missing under `next dev` alone). The packs the home page shows, from `web/data/packs.json` by `node web/scripts/generate-corpan-packs.js` (same `listed` and `webListed` rule as the packs page)

### Infrastructure
- Google Ads tag `AW-17513523888` must remain in `app/(site)/layout.tsx`, the root layout for every page except `/aha/`
- **No Google Ads/gtag or any other third-party script under `/aha/`.** ¡AHA! is a children's math app whose privacy policy promises no ads or analytics, and its pages are opened from inside the app. `app/aha/layout.tsx` is a separate root layout so the tag is never rendered there and is never carried over by client-side navigation. New site pages go under `app/(site)/`.
- Static export via `next build` + `web/pages/build.js`
