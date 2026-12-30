# Corpan City

A data-driven, 2.5D paper-cutout language-learning RPG, shipped as a Corpán
pack with its own server.

> **The spine:** the *shared space is abstract; what each player sees and
> pursues is data.* A **Room** is the authoritative collision / position /
> socket space everyone in it shares. A **Scene** is a per-player, data-driven
> *skin* of that room (a place + era + art style). A **Quest** is a per-player,
> *orthogonal* goal that reprograms how the AI NPCs (on-device Qwen3) teach.
> Two people stand in the same Room and collide in the same geometry — but one
> walks **Antigua 1770** building café Spanish toward Guadalajara while the other
> walks **Tokyo 2050** building business French toward Paris. Skinning is
> per-player; the socket space is shared.

`docs/` holds the design notes. Many were written before the code, and some describe things that were not built. The contracts and the code decide.

## Layout

```
corpan-city/
├── contracts/        # @corpan-city/contracts — Zod schemas + types (the spine)
│   └── src/
├── src/              # Babylon client (pack UI, IIFE bundle)
├── server/           # co-located TS backend (Colyseus presence server)
├── content/          # data-driven scenes / quests / paths / topologies
├── docs/             # design notes
├── qa/               # browser checks
├── manifest.json     # Corpán pack manifest
└── vite.config.ts    # IIFE build → dist/app.js
```

## Contracts

`@corpan-city/contracts` is the single source of truth for every boundary
(client ↔ server). It exports both **Zod schemas** (runtime validation
at boundaries) and **inferred TypeScript types** (compile-time). Import via the
path alias:

```ts
import { RoomTopology, Scene, Quest, parseScene } from "@corpan-city/contracts"
```

## Scripts

- `npm run typecheck` — `tsc --noEmit`
- `npm run test:run` — vitest (contract conformance)
- `npm run build` — production IIFE bundle → `dist/`
- `npm run dev` — vite dev server
- `npm run server` — the presence server, on port 2567 (`npm run server:install` first)
- `npm run check-translations` — every locale has every string

Without a server URL the game is single-player. Deploying the server: [server/DEPLOY.md](server/DEPLOY.md).
