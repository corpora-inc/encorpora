#!/usr/bin/env node
// A child's hundred visits, with no points and no problems (src/career.ts).
//
//     node tools/career.ts            JSON, as the acceptance check reads it
//     node tools/career.ts --table    the tables for the README

import { printCareer } from "../../../parts/career/index.ts"
import { visits } from "../src/career.ts"
import { CHILDREN } from "../src/core/players.ts"

const { career } = await visits(100, CHILDREN.middling)
printCareer(career, { game: "pixelpond", session: "about five minutes, two ponds" })
if (process.argv.includes("--table")) {
  console.log("\n| Child, 30 visits | 3 fireflies | 2 | 1 | Gentlest start | Creatures | Ponds | Pads |\n| --- | --- | --- | --- | --- | --- | --- | --- |")
  for (const [name, child] of Object.entries(CHILDREN)) {
    const { career: c, glows, ease } = await visits(30, child)
    const all = glows.reduce((a, b) => a + b, 0)
    const share = (n: number) => `${Math.round((n / all) * 100)}%`
    const t = c.sessions.at(-1)?.totals ?? {}
    console.log(`| ${name} | ${share(glows[2])} | ${share(glows[1])} | ${share(glows[0])} | ${ease} of 4 | ${t["creature"]} | ${t["pond"]} | ${t["pad"]} |`)
  }
}
