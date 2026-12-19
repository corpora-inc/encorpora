// Endless: the Hollow goes on for as long as Bobbin does. A course is made a
// stretch at a time from a seed, harder the further it goes: blooms further
// apart, then puffs and drifting blooms, then brambles under the low lines.
// Every next bloom is within the vine's reach of the swing before it, and
// nothing thorny sits on the line a calm swing takes (endless.test.ts flies
// each pattern with the pilot).

import { type Grower, MIST_Y } from "./sim.ts"
import { type Anchor, arcBerries, makeAnchor, makeThorn, type World } from "./world.ts"

/** Metres of the course: Bobbin starts here. */
export const ENDLESS_START = 0
/** How far until the course is as hard as it gets. */
export const FULL_DIFFICULTY_AT = 1200

export function rng(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export type Pattern = "run" | "caps" | "puffs" | "drift" | "thorny" | "climb"

export function emptyWorld(): World {
  return { anchors: [], caps: [], thorns: [], berries: [], drops: [], perches: [{ x: ENDLESS_START, y: 6, lit: true }], finish: null }
}

export class EndlessGrower implements Grower {
  private readonly rand: () => number
  /** Where the last bloom is. */
  private x = ENDLESS_START + 5
  private y = 12
  private first = true
  private readonly only: Pattern | null
  /** Patterns laid, for tests. */
  readonly laid: Pattern[] = []

  constructor(seed: number, options: { only?: Pattern; startAt?: number } = {}) {
    this.rand = rng(seed)
    this.only = options.only ?? null
    if (options.startAt !== undefined) this.x = options.startAt + 5
  }

  difficulty(x: number): number {
    return Math.max(0, Math.min(1, (x - ENDLESS_START) / FULL_DIFFICULTY_AT))
  }

  grow(world: World, upTo: number): void {
    if (this.first) {
      this.first = false
      world.anchors.push(makeAnchor(this.x, this.y))
    }
    while (this.x < upTo) this.lay(world)
  }

  prune(world: World, behind: number): void {
    const keep = <T extends { x: number }>(list: T[]) => {
      let n = 0
      while (n < list.length && (list[n] as T).x < behind) n++
      if (n > 0) list.splice(0, n)
    }
    keep(world.anchors as Anchor[])
    keep(world.caps)
    keep(world.thorns)
    keep(world.berries)
    keep(world.drops)
  }

  private pick(d: number): Pattern {
    if (this.only) return this.only
    const r = this.rand()
    const weights: [Pattern, number][] = [
      ["run", 3],
      ["caps", 1.2],
      ["climb", 1],
      ["puffs", d > 0.1 ? 1.4 : 0],
      ["drift", d > 0.2 ? 1.4 : 0],
      ["thorny", d > 0.3 ? 1.6 : 0],
    ]
    const total = weights.reduce((s, [, w]) => s + w, 0)
    let acc = 0
    for (const [p, w] of weights) {
      acc += w / total
      if (r < acc) return p
    }
    return "run"
  }

  private lay(world: World): void {
    const d = this.difficulty(this.x)
    const pattern = this.pick(d)
    this.laid.push(pattern)
    const r = this.rand
    const gap = () => 7.5 + r() * (1.2 + d * 1.6)
    const height = (y: number) => Math.max(10.5, Math.min(15, y + (r() - 0.5) * (2 + d * 2)))
    const count = 3 + Math.floor(r() * 2)
    const step = (kind: Anchor["kind"] = "still", motion: Anchor["motion"] = null) => {
      const nx = this.x + gap()
      const ny = height(this.y)
      // Berries on the flight between this bloom and the next.
      const fx = this.x + 2.5
      const tx = nx - 2.5
      if (r() < 0.75) world.berries.push(...arcBerries(fx, this.y - 4, tx, ny - 4, 1.4, 3 + Math.floor(r() * 3)))
      world.anchors.push(makeAnchor(nx, ny, kind, motion))
      const prev = this.x
      this.x = nx
      this.y = ny
      return prev
    }
    switch (pattern) {
      case "run":
        for (let i = 0; i < count; i++) step()
        break
      case "caps": {
        // A bounce in place of a bloom: a cap under a long gap.
        const cx = this.x + 7.5
        world.caps.push({ x: cx, y: 2.6 + r() * 1.2, rx: 2.5, ry: 1.4, squash: 0 })
        world.berries.push(...arcBerries(cx, 7, cx, 12, 0, 4))
        this.x = cx + 7.5
        this.y = height(12.5)
        world.anchors.push(makeAnchor(this.x, this.y))
        step()
        break
      }
      case "climb": {
        for (let i = 0; i < count; i++) {
          const nx = this.x + 7
          const ny = Math.min(16, this.y + 1.3)
          world.anchors.push(makeAnchor(nx, i === count - 1 ? 12 : ny))
          world.berries.push(...arcBerries(this.x + 2, this.y - 3, nx - 2, ny - 3, 1, 3))
          this.x = nx
          this.y = i === count - 1 ? 12 : ny
        }
        break
      }
      case "puffs":
        for (let i = 0; i < count; i++) step(i % 2 === 0 ? "puff" : "still")
        world.caps.push({ x: this.x - 4, y: 2.4, rx: 2.3, ry: 1.3, squash: 0 })
        break
      case "drift":
        for (let i = 0; i < count; i++) {
          const round = r() < 0.5
          step(i % 2 === 0 ? "drift" : "still", i % 2 === 0 ? { ax: round ? 1.6 : 0, ay: round ? 1.4 : 1.8, period: 2.8 + r() * 0.8, phase: r() } : null)
        }
        break
      case "thorny":
        for (let i = 0; i < count; i++) {
          const prev = step()
          const mid = (prev + this.x) / 2
          // Under the low line: only a swing that dips too far meets it.
          world.thorns.push(makeThorn(mid, MIST_Y + 3.6 + r() * 0.6, 0.9 + r() * 0.2))
          if (d > 0.6 && r() < 0.4) world.thorns.push(makeThorn(mid, this.y + 5, 0.9))
        }
        break
    }
  }
}
