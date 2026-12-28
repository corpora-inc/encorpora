// Simulated children, for the tests, the career and the game's own pilot.

import { Rng } from "../../../../parts/rng/index.ts"
import { CELLS } from "./gardens.ts"
import { pathFor } from "./guide.ts"
import { type Dir, Run, type RunSpec } from "./run.ts"

export type Care = {
  /** How often it looks at all, at a slow step. */
  readonly looks: number
  /** How long it takes to see and press, in seconds. */
  readonly slow: number
  /** How often it sees that a way is blocked. */
  readonly sees: number
  /** Presses with no reason. */
  readonly fidgets: number
  /** Finds the way round, and does not shut itself in. */
  readonly plans: boolean
  /** How often, when it could, it begins to draw what is wished for. */
  readonly draws: number
  /** How often a stroke of it goes wrong. */
  readonly errs: number
}
export const CHILDREN = {
  careless: { looks: 0.4, slow: 0.42, sees: 0.55, fidgets: 0.12, plans: false, draws: 0.02, errs: 0.2 },
  middling: { looks: 0.68, slow: 0.3, sees: 0.86, fidgets: 0.03, plans: false, draws: 0.03, errs: 0.08 },
  careful: { looks: 0.92, slow: 0.2, sees: 0.99, fidgets: 0, plans: true, draws: 0.05, errs: 0 },
} satisfies Record<string, Care>

export class Child {
  private readonly care: Care
  private readonly rng: Rng
  private script: Dir[] = []
  constructor(care: Care, seed: number) {
    this.care = care
    this.rng = new Rng(seed)
  }
  /** Before each step: the way it presses, or nothing. */
  press(run: Run): Dir | null {
    if (run.dizzy > 0) {
      this.script = []
      return null
    }
    const { care, rng } = this
    if (this.script.length > 0) {
      const d = this.script.shift() as Dir
      if (rng.next() >= care.errs && !run.blocked(d)) return d
      this.script = []
    }
    if (rng.next() < care.fidgets) return rng.int(4) as Dir
    if (rng.next() > care.looks * Math.min(1, run.stepSeconds / care.slow)) return null
    if (run.wish !== null && rng.next() < care.draws) {
      // It does not know whether the wyrm is long enough: the game must.
      const path = pathFor(run, run.wish)
      if (path) {
        this.script = path.dirs.slice(path.lead)
        return null
      }
    }
    const ways = [run.dir, ((run.dir + 1) % 4) as Dir, ((run.dir + 3) % 4) as Dir].filter((d) => !run.blocked(d) || rng.next() > care.sees)
    if (ways.length === 0) return null
    const way = care.plans ? this.route(run) : null
    if (way !== null) return way
    const near = (d: Dir) => {
      const to = run.lands(run.head, d)
      return to === null ? 99 : Math.min(...run.bites.map((b) => run.far(to, b.cell)), 50)
    }
    return ways.reduce((a, b) => (near(b) < near(a) ? b : a))
  }
  /** The first step of the shortest way to a dumpling; else to the most room. */
  private route(run: Run): Dir | null {
    let best: Dir | null = null
    let score = -1e9
    const { slips } = run
    for (const d of [0, 1, 2, 3] as const) {
      if (d === (run.dir + 2) % 4 || run.blocked(d)) continue
      const from = run.lands(run.head, d) as number
      const far = new Map([[from, 0]])
      const list = [from]
      let bite = 60
      for (const c of list) {
        const n = far.get(c) as number
        if (bite === 60 && run.bites.some((b) => b.cell === c)) bite = n
        for (const e of [0, 1, 2, 3] as const) {
          const to = run.lands(c, e)
          if (to === null || far.has(to) || run.isStone(to) || (!slips && run.body.includes(to))) continue
          far.set(to, n + 1)
          list.push(to)
        }
      }
      const s = (far.size < Math.min(run.length, CELLS / 2) ? -500 : 0) - bite
      if (s > score) {
        score = s
        best = d
      }
    }
    return best
  }
}
/** The presses that draw a shape, one before each step. */
export function drawing(draw: string, from: Dir, mirrored: boolean): Dir[] {
  let d: number = from
  return [...draw].map((t) => {
    d = (d + (t === "S" ? 0 : (t === "A") !== mirrored ? 1 : 3)) % 4
    return d as Dir
  })
}

/** A whole run by a child; `null` never presses anything. */
export function playRun(spec: RunSpec, child: Child | null): Run {
  const run = new Run(spec)
  while (!run.over) {
    const d = child?.press(run) ?? null
    if (d !== null) run.turn(d)
    run.step()
  }
  return run
}
