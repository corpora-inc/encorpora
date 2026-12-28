#!/usr/bin/env node
// A child's hundred visits, tapping only Play: what is new, and when.
//
//     node tools/career.ts            the middling child, JSON, as the acceptance check reads it
//     node tools/career.ts --table    all three, for the README

import { careerTable, printCareer } from "../../../parts/career/index.ts"
import { career, type Log } from "../src/career.ts"

if (process.argv.includes("--table")) {
  for (const who of ["careless", "middling", "careful"] as const) {
    const log: Log[] = []
    const c = await career(who, 100, log)
    const mean = (from: number, to: number, of: (l: Log) => number) => {
      const some = log.filter((l) => l.session >= from && l.session <= to)
      return (some.reduce((s, l) => s + of(l), 0) / some.length).toFixed(1)
    }
    console.log(`\n${who}: the longest wait before visit 50, ${Math.max(...waits(c.sessions.slice(0, 50).map((s) => s.new.length > 0)))} visits; length ${mean(1, 3, (l) => l.long)} at first, ${mean(40, 60, (l) => l.long)} about visit 50\n\n${careerTable(c)}`)
  }
} else printCareer(await career("middling"), { game: "noodlewyrm", session: "about five minutes, three runs" })

function waits(news: readonly boolean[]): number[] {
  let n = 0
  return news.map((x) => (n = x ? 0 : n + 1))
}
