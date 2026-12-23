#!/usr/bin/env node
// What is new, and when, for a child who plays a visit a day: `npm run --silent career`.
//
//     node tools/career.ts          the report, as JSON
//     node tools/career.ts --table  win rates of three children, for the README

import { careerReport } from "../../../kit/src/career.ts"
import { CHILDREN, type Child, career } from "./career-sim.ts"

if (process.argv.includes("--table")) {
  for (const child of CHILDREN) for (const mood of ["gentle", "kind"] as const) {
    const c = career(child, { mood, sessions: 60 })
    const block = (a: number, b: number) => `${Math.round((100 * c.won.slice(a, b).filter(Boolean).length) / (b - a))}%`
    console.log(`${child.name.padEnd(9)} ${mood === "kind" ? "tricky" : "gentle"}: first 10 deals ${block(0, 10)}, first 40 ${block(0, 40)}, 40 to 80 ${block(40, 80)}, 80 to 120 ${block(80, 120)}`)
  }
} else {
  // A find turned to gold is an old one in a better coat: not counted as new.
  const c = career(CHILDREN[1] as Child)
  console.log(JSON.stringify(careerReport({ game: "fernpatience", session: "ten minutes, two deals", sessions: 100, news: c.news.filter((n) => !n.what.startsWith("gold:")) }), null, 2))
}
