#!/usr/bin/env node
// What a middling child who only ever taps Play finds new, visit by visit
// (arcade/games/README.md, "The simulated career"). Prints the report the
// check reads, and nothing else.
//
//     npm run --silent career
//     node tools/career.ts --table [style] [sessions] [minutes]   the README's table, for one kind of child

import { careerTable, printCareer } from "../../../parts/career/index.ts"
import type { Style } from "../src/sim/pilot.ts"
import { career } from "./career-sim.ts"

const MINUTES = 5
if (process.argv[2] === "--table") {
  const style = (process.argv[3] ?? "middling") as Style
  const played = await career(style, 1, Number(process.argv[4] ?? 100), Number(process.argv[5] ?? MINUTES))
  console.log(careerTable(played.career))
  console.log(`${style}: ${played.runs} runs, ${played.dragons} dragons; goes in each jar: ${Object.entries(played.visits).map(([jar, n]) => `${jar} ${n}`).join(", ")}; ${new Set(played.told).size} pieces of news told, ${played.told.length - new Set(played.told).size} twice`)
  for (const s of played.career.sessions.slice(0, 60)) if (s.new.length > 0) console.log(`${s.n}: ${s.new.join("; ")}`)
} else {
  const played = await career("middling", 1, 100, MINUTES)
  printCareer(played.career, { game: "dragonjar", session: `${MINUTES} minutes of tapping Play: about a run and a half` })
}
