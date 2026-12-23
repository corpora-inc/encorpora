#!/usr/bin/env node
// The simulated career the acceptance check reads: a hundred visits of the
// eight-year-old who only ever taps Play, every square looked for, each visit
// from the save the last one stored, with no points and no problems. `--all`
// prints all three children, and when each first met a larger board.
//
//     npm run --silent career
//     node tools/career.ts --all

import { careerTable, printCareer } from "../../../parts/career/index.ts"
import { playAlone } from "../src/core/career.ts"
import { SOLVERS, type Solver } from "../src/core/players.ts"

const about = { game: "latticelark", session: "ten minutes of Play and Next, a puzzle not finished waiting for the next visit" }
if (process.argv.includes("--all")) {
  for (const child of SOLVERS) {
    const { career, met } = await playAlone(child, 100, 1)
    console.log(`\n${child.name}: the longest with nothing new, ${career.longestDry} visits`)
    for (const [kind, at] of met) console.log(`  ${kind.padEnd(12)} visit ${String(at.session).padStart(3)}, puzzle ${String(at.puzzle).padStart(3)}, after ${Math.round(at.minutes)} minutes of play`)
    console.log(careerTable(career))
  }
} else printCareer((await playAlone(SOLVERS[1] as Solver, 100, 1)).career, about)
