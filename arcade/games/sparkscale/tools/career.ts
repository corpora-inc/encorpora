#!/usr/bin/env node
// A hundred visits of a middling child, through the real rules and the real
// save, and what each brought that was new. What the acceptance check's
// `career` rule reads.
//
//     npm run --silent career            JSON
//     node tools/career.ts --table       for the README

import { CAREER_MARKS, careerReport } from "../../../kit/src/career.ts"
import { simulate } from "../src/model/players.ts"

const { sessions } = simulate("middle", { sessions: 100 })
const news = sessions.flatMap((s) => s.news.map((what) => ({ session: s.session, what })))
const report = careerReport({ game: "sparkscale", session: "a visit of eight minutes, hours apart", sessions: sessions.length, news })
if (process.argv.includes("--table")) {
  console.log("| Visit | Mountain | New so far | New since the last mark | Everything on sale affordable |\n|---|---|---|---|---|")
  let from = 0
  for (const mark of CAREER_MARKS) {
    const part = sessions.slice(from, mark)
    const share = part.reduce((n, s) => n + s.allShare, 0) / part.length
    console.log(`| ${mark} | ${(sessions[mark - 1]?.mountain ?? 0) + 1} | ${news.filter((n) => n.session <= mark).length} | ${part.reduce((n, s) => n + s.news.length, 0)} | ${Math.round(share * 100)}% of the time |`)
    from = mark
  }
  console.log(`\nLongest wait for something new: ${report.longestGap.sessions} visits, after visit ${report.longestGap.after}.`)
} else console.log(JSON.stringify(report, null, 2))
