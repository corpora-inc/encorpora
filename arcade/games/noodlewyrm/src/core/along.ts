// A simulated child and the path of a new guest, with the waits as the
// game makes them: one who takes every path, half of them, or none.

import { Rng } from "../../../../parts/rng/index.ts"
import { Child, CHILDREN } from "./child.ts"
import { Guide, SHOWN } from "./guide.ts"
import { Patience } from "./patience.ts"
import { type Dir, Run, type RunSpec } from "./run.ts"

/** How often a turn that is due is pressed within one step of the wyrm. */
export const IN_TIME = { careless: 0.6, middling: 0.8, careful: 0.97 } as const
export type Along = { readonly run: Run; readonly patience: Patience; readonly guide: Guide; /** Paths taken up, and finished. */ readonly taken: number; readonly done: number; /** Times it was told "Nearly!". */ readonly nearly: number }

/** `follows`: the share of paths the child takes up. `met`: how often each guest got its wish before; after `SHOWN` times there is no path. */
export function playAlong(spec: RunSpec, o: { readonly who: keyof typeof CHILDREN; readonly follows: number; readonly before: number; readonly met: readonly number[] }): Along {
  const { who, follows } = o
  const met = [...o.met]
  const run = new Run(spec)
  const guide = new Guide()
  const patience = new Patience(o.before, met.every((n) => n === 0))
  const rng = new Rng(spec.seed * 31 + 5)
  const child = new Child({ ...CHILDREN[who], draws: 0 }, spec.seed)
  const p = IN_TIME[who]
  let [laid, taken, done, nearly] = [0, 0, 0, 0]
  let draws = false
  while (!run.over) {
    if (guide.laid !== laid) {
      laid = guide.laid
      draws = rng.next() < follows
      if (draws) taken += 1
    }
    const following = draws && guide.on
    // One look for each step's time, for as long as the wyrm waits.
    while (true) {
      const due = guide.turn(run)
      let press: Dir | null = null
      if (following) {
        if (due !== null) {
          const now = rng.next()
          // Now and then a finger lands on another pad.
          press = now < p ? due : now < p + (1 - p) * 0.15 ? (rng.int(4) as Dir) : null
        }
      } else press = child.press(run)
      if (press !== null) {
        const said = run.turn(press)
        if (due !== null && said !== "neck" && said !== "full") patience.pressed(press === due)
        else if (said === "same") patience.pressed(false)
        if (said === "kept" || said === "same") break
      }
      if (!patience.holds(due !== null && run.queue.length === 0, guide.made, run.stepSeconds)) break
    }
    const events = run.step()
    const wish = events.find((e) => e.kind === "wish")
    if (guide.drawing && events.some((e) => e.kind === "nearly")) nearly += 1
    if (wish?.kind === "wish") met[wish.knot] = (met[wish.knot] ?? 0) + 1
    if (wish && following) done += 1
    guide.follow(run, run.wish !== null && (met[run.wish] ?? 0) < SHOWN ? run.wish : null)
  }
  return { run, patience, guide, taken, done, nearly }
}
