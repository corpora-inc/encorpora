#!/usr/bin/env node
// A child's hundred visits, with no points and no problems (src/career.ts).
//
//     node tools/career.ts            JSON, as the acceptance check reads it
//     node tools/career.ts --table    the tables for the README

import { printCareer } from "../../../parts/career/index.ts"
import { visits } from "../src/career.ts"
import { CHILDREN } from "../src/core/mind.ts"

const { career } = await visits(100, CHILDREN.middling)
printCareer(career, { game: "puttpond", session: "about four minutes, two rounds of three holes" })
if (process.argv.includes("--table")) {
  console.log("\n| Child, 30 visits | Strokes a hole | 3 blossoms | 2 | 1 | In one | Carried by the snail |\n| --- | --- | --- | --- | --- | --- | --- |")
  for (const [name, child] of Object.entries(CHILDREN)) {
    const v = await visits(30, child)
    const share = (n: number) => `${Math.round((n / v.holes) * 100)}%`
    console.log(`| ${name} | ${(v.strokes / v.holes).toFixed(1)} | ${share(v.blooms[2])} | ${share(v.blooms[1])} | ${share(v.blooms[0])} | ${share(v.aces)} | ${share(v.nudges)} |`)
  }
}
