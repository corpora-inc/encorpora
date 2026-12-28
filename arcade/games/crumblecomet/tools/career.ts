#!/usr/bin/env node
// A child's hundred visits, with no points and no problems (src/career.ts).
//
//     node tools/career.ts            JSON, as the acceptance check reads it
//     node tools/career.ts --table    the tables for the README

import { printCareer } from "../../../parts/career/index.ts"
import { visits } from "../src/career.ts"
import { CHILDREN, STILL, Sweeper } from "../src/core/players.ts"

const { career } = await visits(100, CHILDREN.middling)
printCareer(career, { game: "crumblecomet", session: "about five minutes, three or four walls" })
if (process.argv.includes("--table")) {
  console.log("\n| Child, 30 visits | 3 buns | 2 | 1 | Oven cold | Seconds a wall, middle | Gentlest | Walls | Pictures | Looks |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |")
  for (const [name, who] of [...Object.entries(CHILDREN), ["a hat left still", () => STILL], ["a hat swept to and fro", () => new Sweeper()]] as const) {
    const { career: c, buns, seconds, ease } = await visits(30, who)
    const all = Math.max(1, buns.reduce((a, b) => a + b, 0))
    const share = (n: number) => `${Math.round((n / all) * 100)}%`
    const t = c.sessions.at(-1)?.totals ?? {}
    console.log(`| ${name} | ${share(buns[3])} | ${share(buns[2])} | ${share(buns[1])} | ${share(buns[0])} | ${Math.round([...seconds].sort((a, b) => a - b)[seconds.length >> 1] ?? 0)} | ${ease} of 4 | ${t["wall"]} | ${t["picture"]} | ${t["look"]} |`)
  }
}
