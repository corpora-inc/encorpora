#!/usr/bin/env node
// A full save, for the acceptance check's `reload`: every field away from what
// a new child has. Only where Play was last may change in any way: it moves on
// with every round.

import { fullSave } from "../src/full.ts"

console.log(JSON.stringify({ save: fullSave(), mayChange: ["yard"] }))
