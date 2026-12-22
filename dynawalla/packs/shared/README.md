# `dynawalla/packs/shared/`

Libraries that games share, in source form.

| Library | What it is |
|---|---|
| [`curriculum/`](curriculum/README.md) | Skills, exact and seeded question generators, misconception rules, and the `CG-*` gates. The host draws and judges questions with it (`dynawalla-app/src/packs/curriculum.ts`) |
| `game-host/` | The adapter an arcade game mounts against: questions without waiting, answers reported once |
| `game-chrome/` | Safe areas, instructions and the audio hold |
| `game-audio/`, `game-soundscape/` | Synthesized sound with a loudness ceiling; the evolving musical bed |
| [`game-pacing/`](game-pacing/README.md) | One intensity number that drives difficulty, speed and density |

The layout follows Corpán's `corpan/packs/shared/`, which is the same idea one
product over: per-library `package.json` for identity and version, a `CHANGELOG`
that names the consumers to rebuild, and **source** consumption rather than a
published artifact.

## How a pack consumes it

By relative import, with no build step:

```ts
import { createGameHost } from "../../../packs/shared/game-host/index.ts"
```

Because it is vendored at build time, **changing a shared library does not change
an installed pack.** The consumer has to be rebuilt and republished, which is why
`curriculum/CHANGELOG.md` names the consumers.

## What a library here may and may not do

For `curriculum/`, asserted by `curriculum/src/boundary.test.ts`, which fails the build rather than
documenting an intention:

- **No import escapes the library.** Not into the app, not into `engine/`, not
  into a sibling.
- **No bare specifiers.** A pack must not have to resolve anything on our behalf,
  and a shared library must not silently claim a slot in a pack's `node_modules`.
- **No `node:` builtin on the runtime surface.** A pack runs in a WebView. The
  validator under `src/validate/` and the `*.test.ts` files are tooling, run under
  Node, and are never reached from a pack's import graph — the boundary test draws
  that line explicitly because it is invisible at runtime.
- **No DOM, no host globals.** Renderers are *declarations* here; drawing belongs
  to the pack. A library that touched the DOM would have started deciding what a
  pack looks like.
