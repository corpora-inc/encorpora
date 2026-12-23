#!/usr/bin/env node
// What a middling child who taps only Play finds new, session by session
// (arcade/games/README.md, "The simulated career"). Prints the report the
// check reads, and nothing else.
//
//     npm run --silent career
//     node tools/career.ts --table [careless|eager|thinking] [seed]     the README's table

import { toReport } from "../../../parts/career/index.ts"
import type { Child } from "../src/core/players.ts"
import { KINDS } from "../src/core/kinds.ts"
import { botOf } from "../src/core/bots.ts"
import { ITEMS, itemKey } from "../src/wardrobe.ts"
import { onlyPlay } from "./career-sim.ts"

const table = process.argv[2] === "--table"
const child = ((table ? process.argv[3] : null) ?? "eager") as Child
const { visits, tapped, save } = await onlyPlay(child, Number((table ? process.argv[4] : null) ?? 1), 100)
const named = (what: string): string => {
  const [kind, id = ""] = what.split(" ")
  if (kind === "rival") return `${botOf(id)?.name}, a rival`
  if (kind === "pond") return `${KINDS.find((k) => k.id === id)?.name}, a pond with its own rule`
  return `${ITEMS.find((i) => itemKey(i) === id)?.name}, a look`
}
const report = toReport({ ...visits, sessions: visits.sessions.map((s) => ({ ...s, new: s.new.map(named) })) }, { game: "hopcrown", session: "two games, tapping only Play" })
if (!table) console.log(JSON.stringify(report, null, 2))
else {
  const short = (list: readonly string[]) => list.map((x) => x.split(",")[0]).join(", ")
  for (const mark of report.marks) console.log(`| ${mark.session} | ${mark.total} | ${short(mark.since)} |`)
  console.log(`${child}: ${tapped.length} games, ${save.wins} won, longest gap ${report.longestGap.sessions} after session ${report.longestGap.after}`)
}
