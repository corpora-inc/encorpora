#!/usr/bin/env node
// Chooses the holes of the gardens: for each place, seeds are tried until one
// makes a hole that can be proved, that a careless child gets round, where
// aiming pays, par is fair and what the garden is about lies in the way. Writes src/core/holes.json.
//
//     node tools/grow.ts              all of them, a few minutes
//     node tools/grow.ts mend         again those that share their banks with another, or are no longer proved, fair or short enough
//     node tools/grow.ts mend 1/4 f   the second of every four of those, into the file f: four can run at once
//     node tools/grow.ts 144 360 f    only those from 144 up to 360, into the file f (then `logs`: only those with a log)

import { readFileSync, writeFileSync } from "node:fs"
import { hashSeed } from "../../../parts/rng/index.ts"
import { GARDENS, GROWN_HOLES, NINE, parIsFair, planFor, ROUND, roundOf, whole } from "../src/core/gardens.ts"
import { makeHole } from "../src/core/maker.ts"
import { carefully, CHILDREN, FLINGER, metBy, nudgeAfter, parFrom, playHole, PRESSER, prove, proveQuickly, type Proof, replays } from "../src/core/mind.ts"
import { type Hole, withLog } from "../src/core/sim.ts"

const FILE = new URL("../src/core/holes.json", import.meta.url)
const mean = (hole: Hole, who: keyof typeof CHILDREN | typeof FLINGER, times: number) => {
  let sum = 0
  for (let s = 0; s < times; s++) sum += playHole(hole, who === FLINGER ? FLINGER : CHILDREN[who], s * 977 + 5, { most: 24 }).strokes.length
  return sum / times
}
const rows: [number, number[][], number, number][] = []
/** Its lanes and its banks; not where the cup is in the last of them, which is never twice the same. */
const banks = (hole: Hole) => JSON.stringify([hole.cells, hole.walls])
const seen = new Set<string>()
const [from = "0", to = String(GROWN_HOLES), out, only] = process.argv.slice(2)
// `mend`: only those whose banks another has already, or whose proof no longer holds.
const kept = from === "mend" ? (JSON.parse(readFileSync(FILE, "utf8")) as typeof rows) : []
/** The first log a child is given to lay, in each way to play: it has to be worth it. */
const showsLog = (n: number) => n % NINE === 0 && GARDENS[n / NINE]?.first !== undefined && GARDENS[n / NINE]?.log === true
/** Strokes a hole, for a careless child, with which a round is still over in two minutes, at 6.1 s each. */
const longest = (n: number) => 116 / 6.1 / roundOf(n).holes
/** Space and Space again does it: past the first two rounds that must not be enough. */
const pressed = (n: number, hole: Hole) => n >= 6 && playHole(hole, PRESSER, 31, { most: nudgeAfter(hole) }).holed
/** A little closer than the wild is held to: the gardens are chosen from many. */
const fair = (n: number, took: readonly number[], par: number) => parIsFair(took, par) && took.filter((n) => n <= par).length / took.length <= (n < 8 * NINE ? 0.86 : 0.9)
type Pick = { k: number; par: number; seed: number; hole: Hole; proof: Proof; careless: number; fling: number; log: number }
function drain<T>(on: Generator<void, T>): T {
  for (;;) {
    const next = on.next()
    if (next.done) return next.value
  }
}
/** Where a log saves a stroke, and the strokes with it. */
function saves(hole: Hole, proof: Proof): { proof: Proof; log: number } | null {
  if (proof.length < 2) return null
  for (const log of hole.logs.keys()) {
    const better = prove(withLog(hole, log), { wide: 3, turns: 64, powers: 7, most: proof.length - 1 })
    // And it is the log that does it.
    if (better && !replays(hole, better)) return { proof: better, log }
  }
  return null
}
const fewest = (hole: Hole, quick: Proof) => prove(hole, { wide: hole.logs.length > 0 ? 3 : 5, turns: 64, powers: 7, most: quick.length - 1 }) ?? quick
const twice = kept.flatMap(([seed, proof, log, par], n) => {
  const hole = makeHole(seed, planFor(n, seed))
  const key = banks(hole)
  const holds = replays(withLog(hole, log), proof.map(([angle = 0, power = 0, tick = 0]) => ({ angle, power, tick })))
  const opens = n % NINE === 0 || n === ROUND
  if (seen.has(key) || !holds || (showsLog(n) && log < 0) || (log >= 0 && replays(hole, proof.map(([angle = 0, power = 0, tick = 0]) => ({ angle, power, tick })))) || !whole(hole, planFor(n, seed)) || pressed(n, hole) || mean(hole, "careless", 40) > longest(n) || (n >= 6 && !opens && !fair(n, drain(carefully(hole, 60)), par))) return [n]
  seen.add(key)
  return []
})
if (from === "mend") console.log(`to mend: ${twice.map((n) => n + 1).join(" ")}`)
/** After each, so that a run cut short is not lost. */
const write = () => writeFileSync(out ?? FILE, `[\n${(from === "mend" ? kept : rows).map((r) => JSON.stringify(r)).join(",\n")}\n]\n`)
const [turn = 0, turns = 1] = from === "mend" && to.includes("/") ? to.split("/").map(Number) : []
for (const n of from === "mend" ? twice.filter((_, i) => i % turns === turn) : Array.from({ length: Number(to) - Number(from) }, (_, k) => Number(from) + k).filter((n) => only !== "logs" || GARDENS[Math.floor(n / NINE)]?.log)) {
  let least = Number.POSITIVE_INFINITY
  let pick: Pick | null = null
  let tried = 0
  let good = 0
  for (let k = 0; k < 3000 && good < 3; k++) {
    const seed = hashSeed(`puttpond ${n} ${k}`)
    const plan = planFor(n, seed)
    const hole = makeHole(seed, plan)
    if (!whole(hole, plan)) continue
    // No two of the same shape in the gardens.
    if (seen.has(banks(hole))) continue
    const quick = proveQuickly(hole, 6)
    if (!quick) continue
    // What the garden is about is met by most who play it, and by all on the hole where it is new.
    const own = GARDENS[Math.floor(n / NINE)]?.has
    const opens = (n % NINE === 0 && n < 16 * NINE) || n === ROUND
    if (own && plan.things.length > 0 && (metBy(hole, own, 12) < 0.4 || metBy(hole, own, 80) < (opens ? 0.97 : n < 16 * NINE ? 0.6 : 0.45))) continue
    const took = drain(carefully(hole, 60))
    const par = parFrom(took)
    // A new thing may begin with a gift.
    if (n >= 6 && !opens && !fair(n, took, par)) continue
    const careless = mean(hole, "careless", 40)
    if (careless > longest(n) || pressed(n, hole)) continue
    // The first round of all is an easy one.
    if (n < 3 && careless > 3.2) continue
    const fling = mean(hole, FLINGER, 24)
    if (careless > nudgeAfter(hole) - 0.6 || fling < careless * (hole.stops.length > 0 ? 1.4 : 1.7)) continue
    // Care must pay.
    const careful = mean(hole, "careful", 20)
    if (careful > careless * 0.92 || careful > quick.length + 1.6 + hole.stops.length * 0.4) continue
    // A log that saves nothing would be a toy: looked for in the first sixteen that are good in all else.
    if (plan.log && tried++ < 16) {
      const saved = saves(hole, fewest(hole, quick))
      if (!saved && showsLog(n)) {
        tried = 0
        continue
      }
      if (!saved) {
        pick ??= { k, seed, hole, par, proof: quick, careless, fling, log: -1 }
        continue
      }
      pick = { k, seed, hole, par, careless, fling, ...saved }
      break
    }
    good += 1
    // Harder as the garden goes on, and as the gardens do.
    const want = 2.2 + (n % NINE) * 0.2 + Math.min(20, Math.floor(n / NINE)) * 0.1 + hole.stops.length
    const miss = Math.abs(careless - want)
    if (miss < least) {
      least = miss
      pick = { k, seed, hole, par, proof: quick, careless, fling, log: -1 }
    }
  }
  if (!pick) throw new Error(`nothing for hole ${n + 1}`)
  const { hole } = pick
  seen.add(banks(hole))
  const { log } = pick
  const proof = log >= 0 ? pick.proof : fewest(hole, pick.proof)
  rows.push([pick.seed, proof.map((s) => [s.angle, s.power, s.tick]), log, pick.par])
  if (from === "mend") kept[n] = rows.at(-1) as (typeof rows)[number]
  write()
  console.log(`${n + 1}\t${GARDENS[Math.floor(n / NINE)]?.id}\ttried ${pick.k}\tpar ${pick.par}\tbest ${proof.length}${log >= 0 ? " with the log" : ""}\tcareless ${pick.careless.toFixed(1)}\tfling ${pick.fling.toFixed(1)}`)
}
