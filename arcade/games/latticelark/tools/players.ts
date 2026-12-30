#!/usr/bin/env node
// How three simulated children fare on every strength: the README's table.
//
//     node tools/players.ts

import { KINDS, kindKey } from "../src/core/bank.ts"
import { rate, SOLVERS } from "../src/core/players.ts"

const part = (x: number) => `${Math.round(x * 100)}%`
for (const child of SOLVERS) {
  console.log(`\n${child.name}\n  kind         won   alone  help  minutes  in ten minutes   help with a gentle start`)
  for (const kind of KINDS.filter((k) => k.pattern === "plain")) {
    const r = rate(child, kind, 120)
    const g = rate(child, kind, 120, (open) => Math.round(open * 0.42))
    console.log(`  ${kindKey(kind).padEnd(12)} ${part(r.won).padEnd(5)} ${part(r.alone).padEnd(6)} ${r.hints.toFixed(1).padEnd(5)} ${r.minutes.toFixed(1).padEnd(8)} ${part(r.sitting).padEnd(16)} ${g.hints.toFixed(1)}`)
  }
}
