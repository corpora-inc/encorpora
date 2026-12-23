#!/usr/bin/env node
// A child's hundred sessions, with no points and no problems: what is new, and
// when (arcade/parts/career).
//
//     node tools/career.ts               JSON, as the acceptance check reads it
//     node tools/career.ts --table       the table for the README
//     node tools/career.ts --children    thirty visits of three children, for the README

import { printCareer } from "../../../parts/career/index.ts"
import { CHILDREN, type ChildName } from "../src/core/toad.ts"
import { visits } from "../src/sim/visits.ts"

if (process.argv.includes("--children")) {
  console.log("| Child | Visit | Won, lost, shared so far | Ponds | Fireflies | Pebbles | Looks | Longest wait |\n| --- | --- | --- | --- | --- | --- | --- | --- |")
  for (const name of Object.keys(CHILDREN) as ChildName[]) {
    const { career, record } = await visits(name, 30)
    for (const n of [1, 3, 5, 10, 20, 30]) {
      const t = career.sessions[n - 1]?.totals ?? {}
      const so = [0, 1, 2].map((k) => record.slice(0, n).reduce((sum, r) => sum + (r[k] as number), 0))
      console.log(`| ${[name, n, so.join(", "), t["pond"], t["firefly"], t["pebble"], t["look"], n === 30 ? career.longestDry : ""].join(" | ")} |`)
    }
  }
} else printCareer((await visits("middling", 100)).career, { game: "tictoad", session: "about five minutes, five games" })
