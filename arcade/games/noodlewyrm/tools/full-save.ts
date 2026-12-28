#!/usr/bin/env node
// A full save, for the acceptance check's `reload`. What a card has shown leaves
// `news`; the garden last played and the pace move with every run.

import { fullSave } from "../src/full.ts"

console.log(JSON.stringify({ save: fullSave(), mayChange: ["news", "last", "pace", "rests", "unused", "takes", "vain"] }))
