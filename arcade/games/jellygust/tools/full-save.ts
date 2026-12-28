#!/usr/bin/env node
// A full save, for the acceptance check's `reload`. Nothing in it may be lost
// or changed by a short visit: numbers only grow, and lists only gain.

import { fullSave } from "../src/full.ts"

console.log(JSON.stringify({ save: fullSave(), mayChange: [] }))
