// A simulated child and the path of a new guest, with the waits as the
// game makes them: one who takes every path, half of them, or none.

import { Rng } from "../../../../parts/rng/index.ts"
import { Child, CHILDREN } from "./child.ts"
import { Guide, SHOWN } from "./guide.ts"
import { Patience } from "./patience.ts"
import { type Dir, Run, type RunSpec } from "./run.ts"

/** How often a turn that is due is pressed within one step of the wyrm. */
export const IN_TIME = { careless: 0.6, middling: 0.8, careful: 0.97 } as const
/** The clock, in seconds. */
const TICK = 0.05
export type Along = { readonly run: Run; readonly patience: Patience; readonly guide: Guide; /** How long the run was, waits and all, in seconds. */ readonly time: number; /** Paths taken up, and finished. */ readonly taken: number; readonly done: number; /** Times it was told "Nearly!". */ readonly nearly: number; /** Each wish granted, and the way the body lay then. */ readonly wishes: readonly { readonly knot: number; readonly moves: readonly Dir[]; readonly part: number }[] }
export type Follower = {
  readonly who: keyof typeof CHILDREN
  /** The share of paths the child takes up. */
  readonly follows: number
  /** What the save knows: `unused`, `takes` in tenths, `knots`. */
  readonly unused: number
  readonly takes: number
  readonly met: readonly number[]
  /** Seconds from seeing what to press to pressing it, at a path: the usual time, and each press is quicker or slower, as a hand is. Going for dumplings it aims ahead, as a child does. Left out: by chance, step by step (`IN_TIME`). */
  readonly slow?: number
  /** How often such a press lands on another pad, of 1. */
  readonly wrong?: number
  /** No child at all: any pad, this often in a step. */
  readonly aimless?: number
}
/** How much one press differs from the next: two in three are within a third of the usual time. */
const SPREAD = 0.33

export function playAlong(spec: RunSpec, o: Follower): Along {
  const { who, follows, slow, wrong = 0 } = o
  const met = [...o.met]
  const run = new Run(spec)
  const guide = new Guide()
  const patience = new Patience(o.unused, met.every((n) => n === 0), o.takes / 10)
  const rng = new Rng(spec.seed * 31 + 5)
  const child = new Child({ ...CHILDREN[who], draws: 0 }, spec.seed)
  /** The same child with a shape it knows: it draws that now and then with no path, if it cares for guests at all. */
  const knows = new Child(CHILDREN[who], spec.seed + 1)
  const p = IN_TIME[who]
  let [laid, taken, done, nearly, time] = [0, 0, 0, 0, 0]
  const wishes: { knot: number; moves: Dir[]; part: number }[] = []
  let draws = false
  /** What a slow child has seen and not pressed yet. */
  let hand: { readonly way: Dir; left: number } | null = null
  const press = (way: Dir) => {
    const due = run.queue.length === 0 ? guide.turn(run) : null
    if (patience.forgives(way, due)) return false
    const said = run.turn(way)
    if (said === "kept" || (said === "same" && due !== null)) patience.pressed(way, due, guide.path !== null)
    guide.eager = patience.trying
    return said === "kept" || said === "same"
  }
  const aim = (way: Dir) => {
    const often = Math.sqrt(-2 * Math.log(1 - rng.next())) * Math.cos(rng.next() * 6.283)
    return { way: rng.next() < wrong ? (((way + 1 + rng.int(3)) % 4) as Dir) : way, left: (slow ?? 0) * Math.exp(often * SPREAD) }
  }
  /** One tick for a slow child. */
  const tick = () => {
    if (slow === undefined || !hand) return
    hand.left -= TICK
    if (hand.left > 0) return
    const { way } = hand
    hand = null
    const due = run.queue.length === 0 ? guide.turn(run) : null
    // It shook its head, and the pad is still lit: the hand goes there again.
    if (!press(way) && due !== null) hand = aim(due)
  }
  const chase = () => o.aimless !== undefined ? (rng.next() < o.aimless ? (rng.int(4) as Dir) : null) : (follows > 0 && run.wish !== null && (met[run.wish] ?? 0) >= SHOWN ? knows : child).press(run)
  while (!run.over) {
    if (guide.laid !== laid) {
      laid = guide.laid
      draws = rng.next() < follows
      if (draws) taken += 1
    }
    const following = draws && guide.on
    const due = () => (run.queue.length === 0 && !run.ending ? guide.turn(run) : null)
    if (slow !== undefined) {
      if (following && !hand) {
        const way = guide.turn(run)
        if (way !== null) hand = aim(way)
      } else if (!following && !hand) {
        const way = chase()
        if (way !== null) press(way)
      }
      for (let t = 0; t < run.stepSeconds; t += TICK) {
        patience.passes(TICK)
        tick()
      }
      while (patience.holds(due(), guide.made, TICK)) {
        run.spend(patience.owed(TICK))
        tick()
      }
    } else {
      patience.passes(run.stepSeconds)
      // One look for each step's time, for as long as the wyrm waits.
      while (true) {
        let way: Dir | null = null
        const next = guide.turn(run)
        if (!following) way = chase()
        else if (next !== null) {
          const now = rng.next()
          // Now and then a finger lands on another pad.
          way = now < p ? next : now < p + (1 - p) * 0.15 ? (rng.int(4) as Dir) : null
        }
        if (way !== null && press(way)) break
        if (!patience.holds(due(), guide.made, run.stepSeconds)) break
        run.spend(patience.owed(run.stepSeconds))
      }
    }
    run.drawing = guide.close
    time += run.stepSeconds
    const events = run.step()
    const wish = events.find((e) => e.kind === "wish")
    if (guide.drawing && events.some((e) => e.kind === "nearly")) nearly += 1
    if (wish?.kind === "wish") {
      met[wish.knot] = (met[wish.knot] ?? 0) + 1
      wishes.push({ knot: wish.knot, moves: [...run.moves], part: wish.part ?? 1 })
    }
    if (wish && following) done += 1
    guide.follow(run, run.wish !== null && (met[run.wish] ?? 0) < SHOWN ? run.wish : null)
  }
  return { run, patience, guide, time: time + patience.seconds, taken, done, nearly, wishes }
}
