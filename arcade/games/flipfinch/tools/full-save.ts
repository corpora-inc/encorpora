#!/usr/bin/env node
// A full save, for the acceptance check's `reload`. Only the matches in
// progress move in a visit too short to end one: Play goes on with the first.

import { fullSave } from "../src/full.ts"

console.log(JSON.stringify({ save: fullSave(), mayChange: ["going"] }))
