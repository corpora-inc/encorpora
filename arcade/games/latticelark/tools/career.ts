#!/usr/bin/env node
// The simulated career the acceptance check reads: a hundred sessions of the
// nine-year-old, through the game's own save and rules, with no points and no
// problems, and what each one brought. `--all` prints all three children in a
// form for a person.
//
//     npm run --silent career
//     node tools/career.ts --all

import { careerReport, longestGap } from "../../../kit/src/career.ts"
import { career, CHILDREN } from "../src/core/career.ts"

const report = (name: string) => {
  const child = CHILDREN.find((c) => c.name === name)
  if (!child) throw new Error(`no child called ${name}`)
  const { log } = career(child, 100)
  return careerReport({ game: "latticelark", session: "one sitting: about three small puzzles, two middling or one large, and often one of today's", sessions: 100, news: log.flatMap((s) => s.news.map((what) => ({ session: s.n, what }))) })
}

if (process.argv.includes("--all")) {
  for (const { name } of CHILDREN) {
    const r = report(name)
    console.log(`\n${name}: longest with nothing new, ${longestGap(r.news, 50).sessions} sessions to the 50th, ${r.longestGap.sessions} to the 100th`)
    console.log(`  new by session ${r.marks.map((m) => `${m.session}: ${m.total}`).join(", ")}`)
    for (const [n, what] of Object.entries(r.news)) console.log(`  ${n.padStart(3)}  ${what.join(", ")}`)
  }
} else console.log(JSON.stringify(report("nine"), null, 2))
