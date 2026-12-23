#!/usr/bin/env node
// What is new, and when, for a child who plays one deal a visit and only ever
// taps Play: `npm run --silent career`.
//
//     node tools/career.ts          the report, as JSON
//     node tools/career.ts --table  the same as a table, and win rates of three children, for the README

import { printCareer } from "../../../parts/career/index.ts"
import { CHILDREN, type Child, career, onlyPlay } from "./career-sim.ts"

printCareer(await onlyPlay(CHILDREN[1] as Child), { game: "fernpatience", session: "five minutes, one deal, always by Play" })
if (process.argv.includes("--table")) {
  for (const child of CHILDREN) for (const mood of ["gentle", "kind"] as const) {
    const c = career(child, { mood, sessions: 60 })
    const block = (a: number, b: number) => `${Math.round((100 * c.won.slice(a, b).filter(Boolean).length) / (b - a))}%`
    console.log(`${child.name.padEnd(9)} ${mood === "kind" ? "tricky" : "gentle"}: first 10 deals ${block(0, 10)}, first 40 ${block(0, 40)}, 40 to 80 ${block(40, 80)}, 80 to 120 ${block(80, 120)}`)
  }
}
