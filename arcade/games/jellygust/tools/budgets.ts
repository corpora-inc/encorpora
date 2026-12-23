#!/usr/bin/env node
// Which ground each level has, how many swaps it gives and what makes its
// suns: searched for and measured, not guessed. Simulated children play each
// ground it could have with no end to the swaps, so one run of games says how
// often each would finish with any number of them. Chosen is a ground where
// swapping anything that matches finishes less than half of the games, a
// careless child most, and a child who thinks ahead clearly more than that.
//
//     node tools/budgets.ts [--part 0/4]   rows of src/core/budgets.ts, on standard output
//     node tools/budgets.ts --only 6,14    the rows of those levels
//     node tools/budgets.ts --check        how often each child wins, for the README

import { CHILDREN, type ChildName, playLevel, playOn } from "../src/core/children.ts"
import { BEYOND, EACH, LEVELS, type Level, levelOf, lookOf, makeLevel, PLACES, ROUND, UNDER } from "../src/core/levels.ts"

const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0)
const LONG = 90

/** The swaps each of so many games took, fewest first. */
const used = (level: Level, who: ChildName, games: number) => Array.from({ length: games }, (_, s) => {
  const board = playOn(level, 1000 + s, CHILDREN[who], 0, LONG)
  return board.won ? board.used : LONG
}).sort((a, b) => a - b)
const within = (list: readonly number[], swaps: number) => list.filter((n) => n <= swaps && n < LONG).length / list.length
const at = (list: readonly number[], share: number) => list[Math.min(list.length - 1, Math.floor(list.length * share))] as number

if (process.argv.includes("--check")) {
  const names = Object.keys(CHILDREN) as ChildName[]
  console.log(`| Where | Swaps given | ${names.join(" | ")} |\n| --- | --- | ${names.map(() => "---").join(" | ")} |`)
  const places = [...PLACES.map((p, i) => ({ name: p.name, from: i * EACH, many: EACH })), ...BEYOND.map((p, i) => ({ name: p.name, from: LEVELS + i * UNDER, many: UNDER }))]
  for (const { name, from, many } of places) {
    const ns = Array.from({ length: many }, (_, i) => from + i)
    const won = names.map((who) => Math.round((100 * sum(ns.map((n) => sum(Array.from({ length: 40 }, (_, s) => Number(playLevel(n, 5000 + s, CHILDREN[who]).won)))))) / (40 * many)))
    const given = ns.map((n) => levelOf(n).budget)
    console.log(`| ${name} | ${Math.min(...given)} to ${Math.max(...given)} | ${won.join(" | ")} |`)
  }
} else {
  const [part, parts] = (process.argv[process.argv.indexOf("--part") + 1]?.match(/^(\d+)\/(\d+)$/)?.slice(1) ?? ["0", "1"]).map(Number) as [number, number]
  const only = process.argv.includes("--only") ? (process.argv[process.argv.indexOf("--only") + 1] ?? "").split(",").map((x) => Number(x) - 1) : null
  const had = only ? Array.from({ length: LEVELS + ROUND }, (_, n) => lookOf(levelOf(n))) : []
  for (const n of only ?? Array.from({ length: Math.ceil((LEVELS + ROUND - part) / parts) }, (_, i) => part + i * parts)) {
    const first = n < 3
    const finishes = n < 3 ? 0.95 : n < EACH ? 0.88 : 0.78
    const most = first ? 0.6 : 0.4
    let best = { bad: Number.POSITIVE_INFINITY, row: "", look: "" }
    for (let ground = 0; ground < 60 && best.bad > 0.02; ground++) {
      const level = makeLevel(n, ground)
      // Each is its own level.
      if (had.some((look, i) => i !== n && look === lookOf(level))) continue
      const measure = (games: number) => {
        const careless = used(level, "careless", games)
        const blind = used(level, "blind", games)
        // What is enough for a careless child, unless it is enough for no thought at all.
        const swaps = Math.max(n < 4 ? 7 : 8, Math.min(at(careless, finishes), first ? LONG : at(blind, 0.44)))
        return { swaps, careless: within(careless, swaps), blind: within(blind, swaps) }
      }
      const rough = measure(40)
      const length = Math.max(0, rough.swaps - 34) * 0.05
      if (Math.max(0, rough.blind - most - 0.08) + length >= best.bad) continue
      const { swaps, careless, blind } = measure(300)
      const careful = within(used(level, "careful", 150), swaps)
      const middling = used(level, "middling", 100).map((k) => swaps - k)
      // Three suns are what three in ten middling children would leave, two what six in ten would; never more than thinking can.
      const three = Math.max(2, middling[30] as number)
      const two = Math.max(1, Math.min(three - 1, middling[60] as number))
      const bad = Math.max(0, blind - most) + Math.max(0, finishes - 0.04 - careless) + Math.max(0, Math.min(0.97, careless + 0.1) - careful) + Math.max(0, swaps - 34) * 0.05
      if (bad < best.bad) best = { bad, look: lookOf(level), row: `  [${ground}, ${swaps}, ${two}, ${three}], // ${n + 1}: ${[blind, careless, careful].map((x) => Math.round(x * 100)).join(" ")}` }
    }
    if (had.length > 0) had[n] = best.look
    console.log(`${String(n).padStart(4, "0")}${best.row}`)
  }
}
