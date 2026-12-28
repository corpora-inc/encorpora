#!/usr/bin/env node
// A full save, for the acceptance check's `reload` rule (../../README.md, "A
// full save"). Only the game left in the middle may move on in a short visit.

import { fullSave } from "../src/full.ts"

console.log(JSON.stringify({ save: fullSave(), mayChange: ["left"] }))
