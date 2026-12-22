# Lingo Hero

A rhythm game for Corpán. A phrase you know sits at the top; its translation falls word by word, and you catch the words in order.

```bash
npm install
npm run dev              # in a browser
npm run typecheck
npm run test:journey     # the Journey activity contract
npm run build
```

To run it inside the app on the same computer, start `npm run dev:integrated` here and `npm run tauri dev` in `corpan-app`, then install `/packs/lingo-hero/manifest.json` in [developer mode](../README.md#developer-mode).

For a phone or tablet, run `npm run dev:corpan` and install the URL it prints.
