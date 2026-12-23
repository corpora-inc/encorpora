#!/usr/bin/env node
// What a middling child finds new, session by session (arcade/games/README.md,
// "The simulated career"). Prints the report the check reads, and nothing else.
//
//     npm run --silent career
//     node tools/career.ts --table [style] [sessions] [minutes]   the README's table, for one kind of child

import { careerReport } from "../../../kit/src/career.ts"
import type { Style } from "../src/sim/pilot.ts"
import { career } from "./career-sim.ts"

const table = process.argv[2] === "--table"
const style = ((table ? process.argv[3] : null) ?? "middling") as Style
const sessions = Number((table ? process.argv[4] : null) ?? 100)
const minutes = Number((table ? process.argv[5] : null) ?? 10)
const result = await career(style, 1, sessions, minutes)
const report = careerReport({ game: "dragonjar", session: `${minutes} minutes: today's jar, then about two runs more`, sessions, news: result.news })
if (!table) console.log(JSON.stringify(report, null, 2))
else {
  for (const mark of report.marks) console.log(`| ${mark.session} | ${mark.total} | ${mark.since.slice(0, 6).join("; ")}${mark.since.length > 6 ? `; and ${mark.since.length - 6} more` : ""} |`)
  console.log(`${style}: ${result.runs} runs, ${result.stars} stars, ${result.dragons} dragons, longest gap ${report.longestGap.sessions} after session ${report.longestGap.after}; save ${result.bytes} bytes`)
}
