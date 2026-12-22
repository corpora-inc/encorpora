#!/usr/bin/env node
// Prints what is new at each session for three simulated children: the
// README's schedule.
//
//     node tools/career.ts [sessions]

import { ITEMS } from "../src/catalog.ts"
import { career, CHILDREN } from "../src/core/career.ts"

const sessions = Number(process.argv[2] ?? 100)
for (const child of CHILDREN) {
  const { log, save } = career(child, sessions)
  console.log(`\n${child.name}: ${save.seeds} seeds, ${log.reduce((n, s) => n + s.items.length, 0)} of ${ITEMS.filter((i) => i.earn).length} things`)
  for (const s of log) {
    const parts = [...s.items, s.sprouts ? `${s.sprouts} sprout` : "", s.blooms ? `${s.blooms} bloom` : "", s.grand ? `${s.grand} grand` : "", s.golden ? `${s.golden} golden` : ""].filter(Boolean)
    if (parts.length > 0) console.log(`  ${String(s.n).padStart(3)}  ${parts.join(", ")}`)
  }
}
