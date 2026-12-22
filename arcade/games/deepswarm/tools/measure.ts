// Plays the real game with three simulated children, in every water at two
// depths, and writes what happened to src/measured.json. `npm run measure`.
// `-- 6` measures the seventh water alone and keeps the rest.
// The career (src/career.ts) is worked out from these numbers.

import { readFileSync, writeFileSync } from "node:fs"
import { availableParallelism } from "node:os"
import { fileURLToPath } from "node:url"
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads"

import { CHILDREN } from "../../../../dynawalla/games/horde/src/game/pilot.ts"
import { type Dived, dive } from "../../../../dynawalla/games/horde/src/game/simulate.ts"
import { WATERS } from "../../../../dynawalla/games/horde/src/game/waters.ts"

const DEPTHS = [1, 4]
const EACH = 4
type Child = keyof typeof CHILDREN
type Job = { child: Child; water: number; depth: number; seed: number }

if (!isMainThread) {
  for (const job of workerData as Job[]) {
    const cleared = WATERS.map((_, i) => (i === job.water ? job.depth - 1 : 5))
    // What a child has by then: the light earned about when that water opens.
    const slain = [0, 700, 1500, 3000, 5000, 8000, 14_000][job.water] as number
    const start = slain === 0 && job.depth === 1 ? null : (["halo", "halo", "pulse", "swarm", "spore", "lance", "comet"] as const)[job.water] ?? null
    const wide = job.seed % 2 === 0
    parentPort?.postMessage([job, dive({ child: job.child, seed: job.seed, water: job.water, deep: { cleared }, slain: Math.max(slain, 7000 * (job.depth > 1 ? 1 : 0)), start, cap: 300, w: wide ? 1280 : 390, h: wide ? 756 : 800 })])
  }
} else {
  const only = process.argv[2] === undefined ? null : Number(process.argv[2])
  const waters = WATERS.map((_, i) => i).filter((i) => only === null || i === only)
  const jobs: Job[] = (Object.keys(CHILDREN) as Child[]).flatMap((child) =>
    waters.flatMap((water) => DEPTHS.flatMap((depth) => Array.from({ length: EACH }, (_, i) => ({ child, water, depth, seed: i + 1 })))))
  const got: [Job, Dived][] = []
  const lanes = Math.min(4, availableParallelism())
  await Promise.all(Array.from({ length: lanes }, (_, k) => new Promise<void>((done, fail) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: jobs.filter((_, i) => i % lanes === k) })
    w.on("message", (m: [Job, Dived]) => got.push(m))
    w.on("error", fail)
    w.on("exit", () => done())
  })))
  const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length
  const round = (n: number) => Math.round(n * 100) / 100
  const fresh = (Object.keys(CHILDREN) as Child[]).flatMap((child) => waters.flatMap((water) => DEPTHS.map((depth) => {
    const r = got.filter(([j]) => j.child === child && j.water === water && j.depth === depth).map(([, d]) => d)
    const kinds = [...new Set(r.flatMap((d) => Object.keys(d.lit)))].sort()
    return {
      child, water, depth, dives: r.length,
      cleared: round(mean(r.map((d) => (d.cleared ? 1 : 0)))), seconds: Math.round(mean(r.map((d) => d.seconds))),
      wished: round(mean(r.map((d) => (d.wished ? 1 : 0)))), level: round(mean(r.map((d) => d.level))),
      lit: Object.fromEntries(kinds.map((k) => [k, round(mean(r.map((d) => d.lit[k] ?? 0)))])),
    }
  })))
  const file = new URL("../src/measured.json", import.meta.url)
  const kept = only === null ? [] : (JSON.parse(readFileSync(file, "utf8")) as typeof fresh).filter((c) => c.water !== only)
  const order = Object.keys(CHILDREN)
  const cells = [...kept, ...fresh].sort((a, b) => order.indexOf(a.child) - order.indexOf(b.child) || a.water - b.water || a.depth - b.depth)
  writeFileSync(file, `${JSON.stringify(cells, null, 1)}\n`)
  for (const c of fresh) console.log(c.child.padEnd(9), (WATERS[c.water]?.name ?? "").padEnd(15), "depth", c.depth, "cleared", c.cleared, "seconds", c.seconds, "wish", c.wished, "level", c.level)
}
