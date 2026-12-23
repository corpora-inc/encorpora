#!/usr/bin/env node
// How many swaps each level gives: measured, not guessed. A careless child
// plays each one with no end to the swaps; the level then gives what was
// enough for most of those games, and less of them as the gardens go on.
//
//     node tools/budgets.ts             src/core/budgets.ts, on standard output
//     node tools/budgets.ts --check     how often each child wins, for the README

import { CHILDREN, type ChildName, playLevel } from "../src/core/children.ts"
import { EACH, LEVELS, levelOf, PLACES, ROUND } from "../src/core/levels.ts"

const GAMES = 120
const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0)

if (process.argv.includes("--check")) {
  const names = Object.keys(CHILDREN) as ChildName[]
  console.log(`| Garden | Swaps given | ${names.join(" | ")} |\n| --- | --- | ${names.map(() => "---").join(" | ")} |`)
  for (const [p, name] of [...PLACES.map((x) => x.name), "Past the last"].entries()) {
    const ns = Array.from({ length: p === PLACES.length ? ROUND : EACH }, (_, i) => p * EACH + i)
    const won = names.map((who) => Math.round((100 * sum(ns.map((n) => sum(Array.from({ length: 40 }, (_, s) => Number(playLevel(n, 5000 + s, CHILDREN[who]).won)))))) / (40 * ns.length)))
    const given = ns.map((n) => levelOf(n).budget)
    console.log(`| ${name} | ${Math.min(...given)} to ${Math.max(...given)} | ${won.join(" | ")} |`)
  }
} else {
  const share = (n: number) => (n < 4 ? 0.92 : n < EACH ? 0.84 : n < LEVELS ? 0.78 - (0.08 * n) / LEVELS : 0.7)
  const list = Array.from({ length: LEVELS + ROUND }, (_, n) => {
    const used = Array.from({ length: GAMES }, (__, s) => playLevel(n, 1000 + s, CHILDREN.careless, 0, 300).used).sort((a, b) => a - b)
    return Math.max(6, used[Math.floor(used.length * share(n))] as number)
  })
  console.log(`// Made by tools/budgets.ts: do not edit.\nexport const BUDGETS: readonly number[] = [${list.join(", ")}]`)
}
