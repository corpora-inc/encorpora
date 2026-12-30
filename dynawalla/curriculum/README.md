# `dynawalla/curriculum` — the dev workspace

**The library moved.** It is
[`../packs/shared/curriculum`](../packs/shared/curriculum/README.md), where packs
import it from. Packs are the product; the host app ships no curriculum, so the
mathematics cannot live in a directory only the host can reach.

What is left here is the workspace that *runs* it: devDependencies, the
`tsconfig`, the `dw-curriculum` CLI and the commands. Nothing here ships.

```
npm ci
npm test                    # unit + property + boundary tests
npm run tsc                 # typecheck
npm run check               # dw-curriculum check — incremental, 200 seeds per level
npm run check:full          # the full sweep, 1000 seeds per level
npm run snapshots:update    # rewrite the CG-16 output hashes
```

CI's `dynawalla-curriculum` job installs and runs from here, on Linux and macOS, when
this directory, the library or `engine/` changes. `src/index.ts` only re-exports the
library.
