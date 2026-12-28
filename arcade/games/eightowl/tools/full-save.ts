#!/usr/bin/env node
// A full save, for the acceptance check's `reload`. Only the round under way
// may change in a short visit: a move made in it is kept.

import { fullSave } from "../src/full.ts"

console.log(JSON.stringify({ save: fullSave(), mayChange: ["going"] }))
