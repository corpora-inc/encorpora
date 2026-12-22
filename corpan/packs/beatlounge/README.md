# beatlounge

A beat sequencer for Corpán. Build loops, change them by typing what you want to the on-device language model, and play phrases from the corpus as instruments.

## Architecture

One JSON document is the source of truth. Every change (a gesture, a model tool call, a placed phrase) is a typed `Command` that `reduce(doc, cmd)` applies through the `CommandBus`. There is no other write path.

- `src/model/`: the document, the commands and tick timing. No audio, no DOM.
- `src/contracts/`: the interfaces between the engine and the interface modules.
- `src/engine/`: scheduler and audio graph.
- `src/modules/`: the instrument and editing surfaces.
- `src/sdk/`: the Corpán host API.

How state is held: [docs/STATE.md](docs/STATE.md). `docs/` also has the corpora (chords, melodies, modes, kits) and design notes. Some notes describe work that was planned, not built; the code decides.

## Develop

```bash
npm install
npm run test:run
npm run typecheck
npm run dev          # in a browser, with a mock host
npm run dev:corpan   # serve to the app on a device, port 8993
```
