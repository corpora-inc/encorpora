#!/usr/bin/env node
// A child's career, simulated, for a child who only ever taps Play: a hundred
// sessions through the real model, rivals, career and tour, with no points
// and no problems, and what each one brought that was new. The acceptance
// check's `career` rule reads it; `--table` prints the README's table.
//
//     node tools/career.ts [--table]

import { type CareerReport, careerReport } from "../../../kit/src/career.ts"
import { emptySave } from "../src/save.ts"
import { career, PROFILES } from "./players.ts"

/** Rounds played out in full; the rest are drawn (players.ts). */
const REAL = 120
/** Rounds in a session: about ten minutes. */
export const ROUNDS = 4

export function report(sessions = 100, seed = 7, real = REAL): CareerReport {
  const rounds = career(PROFILES.middle, sessions * ROUNDS, seed, emptySave(), real)
  return careerReport({
    game: "wobblejam",
    session: "ten minutes, about four rounds",
    sessions,
    news: rounds.flatMap((r) => r.news.map((what) => ({ session: Math.ceil(r.round / ROUNDS), what }))),
  })
}

if (import.meta.main) {
  const r = report()
  if (!process.argv.includes("--table")) console.log(JSON.stringify(r, null, 2))
  else {
    console.log("| Session | Things met or won so far | New since the row above |\n|---|---|---|")
    for (const m of r.marks) console.log(`| ${m.session} | ${m.total} | ${m.since.length > 14 ? `${m.since.slice(0, 14).join(", ")} and ${m.since.length - 14} more` : m.since.join(", ")} |`)
    console.log(`\nThe longest wait for something new: ${r.longestGap.sessions} sessions, after session ${r.longestGap.after}.`)
  }
}
