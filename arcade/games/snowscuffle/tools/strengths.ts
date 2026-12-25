#!/usr/bin/env node
// How often each simulated child wins, yard by yard, fresh and with its wins
// in; and what not thinking is worth. For the README and `core/fair.test.ts`.

import { strengths } from "../src/core/strengths.ts"

const n = Number(process.argv[2] ?? 200)
for (const row of strengths(n)) console.log(`| ${row.join(" | ")} |`)
