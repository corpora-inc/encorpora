# Drift

A reading game for Corpán. A line of the target language is narrated with its translation beneath it. Then words drift across the scene, and you catch the one you heard or the one missing from the line. Tap any word to see what it means. It plays the same with sound off.

## Content

Drift ships no text. A scene (`src/content/stories.ts`) is a mood and a list of slots, filled when the game opens from the learner's own corpus through the host API. So it works for every language pair, and with a one-language stack.

## In Journey

Drift declares the activity `drift:read`. Launched with a spec, it uses the spec's phrases first, reports a verdict for each phrase the spec asked for, and reports one result at the end (`src/session.ts`). The learner can swipe away at any time. Launched alone, it reports nothing.

## Develop

```bash
npm install
npm run dev          # in a browser; add ?journey=1 to simulate a Journey launch
npm test
npm run typecheck
npm run pack:all     # build, then write drift.zip
```

`src/sdk/activityContract.ts` is generated: `node corpan/packs/sdk/sync-contract.mjs`.
