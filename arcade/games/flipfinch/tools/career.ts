#!/usr/bin/env node
// A child's hundred sessions, with no points and no problems: what is new, and
// when. Each session loads the save the last one stored (arcade/parts/career).
//
//     node tools/career.ts            JSON, as the acceptance check reads it
//     node tools/career.ts --table    the table for the README
//     node tools/career.ts --child=careless --sessions=30 --table
//     node tools/career.ts --many     eight careers of each child, fifty visits, and what falls short

import { careerFaults, printCareer } from "../../../parts/career/index.ts"
import type { ChildId } from "../src/core/rivals.ts"
import { live } from "../src/game/career.ts"

const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1]
if (process.argv.includes("--many")) {
  for (const child of ["mindless", "careless", "middle", "careful"] as const) {
    const all = await Promise.all(Array.from({ length: 8 }, (_, salt) => live(child, 50, salt)))
    console.log(`${child}: stops won ${all.map((c) => c.sessions.at(-1)?.totals["stop"]).join(" ")}; longest wait ${Math.max(...all.map((c) => c.longestDry))}; faults: ${all.flatMap(careerFaults).join(", ") || "none"}`)
  }
} else printCareer(await live((arg("child") ?? "middle") as ChildId, Number(arg("sessions") ?? 100)), { game: "flipfinch", session: "about six minutes, three matches" })
