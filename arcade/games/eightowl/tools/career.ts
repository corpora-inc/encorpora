#!/usr/bin/env node
// A child's hundred sessions, tapping only Play: what is new, and when
// (src/career.ts). The middling child is the one the acceptance check reads.
//
//     node tools/career.ts            JSON
//     node tools/career.ts --table    the tables for the README

import { careerFaults, careerTable, printCareer } from "../../../parts/career/index.ts"
import { careerOf, type Told } from "../src/career.ts"

if (process.argv.includes("--table"))
  for (const child of ["careless", "middling", "careful"] as const) {
    const told: Told = { won: 0, played: 0, longestLosing: 0 }
    const career = await careerOf(child, 100, 1, told)
    console.log(`\n**${child}**: ${Math.round((told.won / told.played) * 100)}% of rounds won; the longest run without a win ${told.longestLosing}\n\n${careerTable(career)}`)
    for (const f of careerFaults(career)) console.log(`FAULT ${f}`)
  }
else printCareer(await careerOf("middling", 100), { game: "eightowl", session: "about five minutes, three rounds" })
