#!/usr/bin/env node
// A full save, for the acceptance check's `reload` (arcade/games/README.md).
// A short visit may go on with the game under way, begin another and lose it:
// the games in progress, the pond played last and the way there may change.

import { fullSave } from "../src/full.ts"

console.log(JSON.stringify({ save: fullSave(), mayChange: ["resume", "parked", "ended", "last", "trail", "ease", "since", "up.lost", "unshown"] }))
