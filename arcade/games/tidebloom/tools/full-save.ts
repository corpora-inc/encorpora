#!/usr/bin/env node
// A full save, for the acceptance check's `reload`: put in place, loaded,
// carried on for a moment and stored again, it comes back exactly as it was.
// Nothing here may change in a visit that places no piece.

import { fullSave } from "../src/full.ts"

console.log(JSON.stringify({ save: fullSave(), mayChange: [] }))
