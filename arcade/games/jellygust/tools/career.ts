#!/usr/bin/env node
// A child's hundred sessions, with no points and no problems: what is new, and
// when (arcade/parts/career).
//
//     node tools/career.ts               JSON, as the acceptance check reads it
//     node tools/career.ts --table       the table for the README
//     node tools/career.ts --children    thirty visits of three children, for the README

import { printCareer } from "../../../parts/career/index.ts"
import { visits } from "../src/sim.ts"

if (process.argv.includes("--children")) {
  console.log("| Child | Visit | Finished, ran out so far | Level | Gardens | Finds | Kites | Longest wait |\n| --- | --- | --- | --- | --- | --- | --- | --- |")
  for (const who of ["careless", "middling", "careful"] as const) {
    const { career, record } = await visits(who, 30)
    for (const n of [1, 3, 5, 10, 20, 30]) {
      const t = career.sessions[n - 1]?.totals ?? {}
      const so = record.slice(0, n)
      console.log(`| ${[who, n, `${so.reduce((s, r) => s + r.won, 0)}, ${so.reduce((s, r) => s + r.lost, 0)}`, (t["level"] ?? 0) + 1, t["garden"], t["find"], t["kite"], n === 30 ? career.longestDry : ""].join(" | ")} |`)
    }
  }
} else printCareer((await visits("middling", 100)).career, { game: "jellygust", session: "about five minutes, three levels" })
