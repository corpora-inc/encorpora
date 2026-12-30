#!/usr/bin/env node
// A full save, for the acceptance check's `reload` (arcade/games/README.md, "A
// full save"). Prints it, and nothing else.

import { fullSave, MAY_CHANGE } from "../src/full.ts"

console.log(JSON.stringify({ save: fullSave(), mayChange: MAY_CHANGE }))
