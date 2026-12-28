#!/usr/bin/env node
// Which ground each level has, how many swaps it gives and what makes its
// suns: searched for and measured, not guessed. Simulated children play each
// ground it could have with no end to the swaps, so one run of games says how
// often each would finish with any number of them. The swaps are enough for a
// younger child as often as `least.ts` says, and for most careless ones; the
// ground is one where that is not enough for a hand with no thought in it. Suns
// are what tell care from luck: three for as few swaps as such a hand seldom has.
//
//     node tools/budgets.ts [--part 0/4]   rows of src/core/budgets.ts, on standard output
//     node tools/budgets.ts --only 6,14    the rows of those levels
//     node tools/budgets.ts --check        how often each child wins, for the README

import { MEASURED } from "../src/core/budgets.ts"
import { CHILDREN, type ChildName, playHand, playLevel, playOn } from "../src/core/children.ts"
import { BEYOND, EACH, LEVELS, type Level, levelOf, lookOf, makeLevel, PLACES, ROUND, UNDER } from "../src/core/levels.ts"
import { LEAST, LEAST_BEYOND } from "../src/core/least.ts"

const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0)
const LONG = 90
/** Where the search's own deals were lucky or unlucky: swaps set from four hundred others. */
const SET: Readonly<Record<number, number>> = { 86: 31, 116: 15, 275: 37 }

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
  const had = Array.from({ length: LEVELS + ROUND }, (_, n) => lookOf(levelOf(n)))
  for (const n of only ?? Array.from({ length: Math.ceil((LEVELS + ROUND - part) / parts) }, (_, i) => part + i * parts)) {
    const least = (LEAST[n] ?? LEAST_BEYOND) / 100
    const finishes = n < 3 ? 0.95 : n < EACH ? 0.88 : 0.72
    // How often no thought at all may make three suns. In the first garden the lowest corner, where every match shakes most down, a little oftener.
    const lucky = n < 3 ? 0.34 : n < EACH ? 0.3 : n < EACH * 3 ? 0.24 : 0.2
    const now = MEASURED[n]?.[0] ?? 0
    let best = { bad: Number.POSITIVE_INFINITY, row: "", look: "" }
    // The ground it has is tried first, and kept if it will do.
    for (const ground of [now, ...Array.from({ length: 40 }, (_, i) => i).filter((g) => g !== now)]) {
      if (best.bad <= 0.005) break
      const level = makeLevel(n, ground)
      // Each is its own level.
      if (had.some((look, i) => i !== n && look === lookOf(level))) continue
      const look = (games: number) => {
        const [young, careless, blind] = [used(level, "young", games), used(level, "careless", games), used(level, "blind", games)]
        // Enough for a younger child; and for a careless one, unless that is enough for no thought at all.
        const swaps = SET[n + 1] ?? Math.max(n < 4 ? 7 : 8, at(young, least + 0.01), Math.min(at(careless, finishes), at(blind, n < 3 ? 0.68 : 0.43)))
        return { swaps, young: within(young, swaps), careless: within(careless, swaps), blind: within(blind, swaps), list: blind }
      }
      // A younger child finishes a little oftener than chance does: where that child must finish often, chance will too, and the suns are what tell them apart.
      const most = Math.max(n < 3 ? 0.75 : 0.51, least + 0.02)
      const length = (swaps: number) => Math.max(0, swaps - 36) * 0.03
      const rough = look(60)
      if (Math.max(0, rough.blind - most - 0.07) + length(rough.swaps) >= best.bad) continue
      const { swaps, young, careless, blind, list } = look(240)
      const careful = within(used(level, "careful", 60), swaps)
      const hands = [list, ...["first", "corner"].map((hand) => Array.from({ length: 150 }, (_, s) => {
        const board = playHand(level, 1000 + s, hand, LONG)
        return board.won ? board.used : LONG
      }))]
      // Three suns: as many swaps as may be, while no hand without thought has them often. Two: half way from there to the last swap.
      let line = 0
      while (line < swaps - 1 && hands.every((h, i) => within(h, line + 1) <= lucky + (i === 2 && n < EACH ? 0.06 : 0))) line += 1
      const three = swaps - line
      const bad = Math.max(0, blind - most) + Math.max(0, blind + 0.2 - careful) + length(swaps)
      if (bad < best.bad) best = { bad, look: lookOf(level), row: `  [${ground}, ${swaps}, ${Math.floor(three / 2)}, ${three}], // ${n + 1}: ${[blind, young, careless, careful].map((x) => Math.round(x * 100)).join(" ")}` }
    }
    had[n] = best.look
    console.log(`${String(n).padStart(4, "0")}${best.row}`)
  }
}
