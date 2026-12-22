# Stargate Reader

An audiobook reader for Corpán. Words move through a 3D scene (Babylon.js) toward the reader and reach a waveform at the moment they are spoken. The word being spoken is highlighted.

## How it works

A narration has two data files: `segments.json` (the text, sentence by sentence) and `audio_manifest_<lang>.json` (audio paths and the start and end time of each word). `packs/shared/core/timeline.ts` flattens them into one timeline of words. Each frame, the reader asks the audio engine for the current time, finds the current word and places the others by their distance in time from it.

Books are not in this pack. The reader lists them from the narration catalog and downloads one ZIP per book, voice and language. How a narration is made and published: [NARRATION_SYSTEM.md](../../NARRATION_SYSTEM.md).

Files, rendering and deployment: [AGENTS.md](AGENTS.md).

## Develop

```bash
npm install
npm run dev          # in a browser, with a mock host
npm run dev:corpan   # serve to the app on a device, port 8989
npm run typecheck
npm run build
```

Local books need audio, which is not in git: `corpan/infra/hydrate-audio.sh`.
