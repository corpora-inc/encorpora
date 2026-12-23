#!/usr/bin/env node
// What a middling child finds new, session by session (arcade/games/README.md,
// "The simulated career"). Prints the report the check reads, and nothing else.
//
//     npm run --silent career
//     node tools/career.ts --table [careless|eager|thinking] [seed]     the README's table

import { careerReport } from "../../../kit/src/career.ts"
import type { Child } from "../src/core/players.ts"
import { career } from "./career-sim.ts"

const table = process.argv[2] === "--table"
const child = ((table ? process.argv[3] : null) ?? "eager") as Child
const result = career(child, Number((table ? process.argv[4] : null) ?? 1), 100)
const report = careerReport({ game: "hopcrown", session: "about ten minutes: three games, a puzzle or two, most days the daily one", sessions: 100, news: result.news })
if (!table) console.log(JSON.stringify(report, null, 2))
else {
  const short = (list: readonly string[]) => list.map((x) => x.split(",")[0]).join(", ")
  for (const mark of report.marks) console.log(`| ${mark.session} | ${mark.total} | ${short(mark.since)} |`)
  console.log(`${child}: ${result.games} games, ${result.save.wins} won, longest gap ${report.longestGap.sessions} after session ${report.longestGap.after}`)
}
