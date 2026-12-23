#!/usr/bin/env node
// A full save, for the acceptance check's `reload` (../../README.md, "A full
// save"). Only the hill in progress may change in any way: it is played on.

import { fullSave } from "../src/full.ts"

console.log(JSON.stringify({ save: fullSave(), mayChange: ["kept"] }))
