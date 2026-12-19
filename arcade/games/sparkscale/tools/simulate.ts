#!/usr/bin/env node
// Three simulated players through 30 sessions of 8 minutes, hours away
// between (src/model/players.ts). Prints what each owns after sessions 1, 3,
// 10 and 30, the longest stretch with nothing affordable, when each area
// opens and when the first move comes.
//
//     node tools/simulate.ts [sessions] [--all]

import { short } from "../src/model/numbers.ts"
import { type Kind, simulate } from "../src/model/players.ts"

const args = process.argv.slice(2)
const sessions = Number(args.find((a) => /^\d+$/.test(a)) ?? 30)
const all = args.includes("--all")
const show = new Set(all ? Array.from({ length: sessions }, (_, i) => i + 1) : [1, 2, 3, 5, 10, 20, 30])

const only = args.find((a) => ["careless", "middle", "careful"].includes(a)) as Kind | undefined
for (const kind of (only ? [only] : ["careless", "middle", "careful"]) as Kind[]) {
  const t0 = performance.now()
  const report = simulate(kind, { sessions })
  console.log(`\n${kind} (${Math.round(performance.now() - t0)} ms)`)
  console.log("  sess  mtn scales  income/s  pearls   stations lv/otters            geysers  book goals bought  dry(s)")
  for (const r of report.sessions) {
    if (!show.has(r.session)) continue
    console.log(
      `  ${String(r.session).padStart(4)}  ${String(r.mountain).padStart(3)} ${short(r.scales).padStart(6)}  ${short(r.income, true).padStart(8)}  ${short(r.pearls).padStart(6)}   ${r.stations.padEnd(30)} ${r.geysers.padEnd(8)} ${String(r.book).padStart(4)} ${String(r.goalsDone).padStart(5)} ${String(r.bought).padStart(6)}  ${r.longestDry.toFixed(1).padStart(6)}`,
    )
  }
  const early = Math.max(...report.sessions.slice(0, 3).map((r) => r.longestDry))
  const late = Math.max(...report.sessions.slice(3).map((r) => r.longestDry))
  console.log(`  longest dry stretch: sessions 1-3 ${early.toFixed(1)} s, sessions 4-${sessions} ${late.toFixed(1)} s`)
  console.log(`  every session bought something: ${report.sessions.every((r) => r.bought > 0)}`)
  console.log(`  firsts: ${Object.entries(report.firsts).map(([k, v]) => `${k} s${v.session} (${v.minute} min)`).join(", ")}`)
  const moves = report.sessions.map((r) => r.mountain)
  console.log(`  mountain by session: ${moves.join(" ")}`)
  const later = report.sessions.filter((r) => r.session > 10)
  let gap = 0
  let longest = 0
  for (const r of later) {
    gap = r.news.length > 0 ? 0 : gap + 1
    longest = Math.max(longest, gap)
  }
  console.log(`  sessions 11-${sessions} with something new: ${later.filter((r) => r.news.length > 0).length} of ${later.length}; most in a row with nothing new: ${longest}`)
  for (const r of report.sessions) {
    if (!all && ![10, 15, 20, 25, 30].includes(r.session)) continue
    console.log(`  new in s${r.session}: ${r.news.length ? r.news.join(", ") : "(nothing)"}`)
  }
}
