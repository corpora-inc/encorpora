// Endless: the Hollow goes on for as long as Bobbin does. A course is made a
// stretch at a time from a seed, from a pool of patterns, each shaped by its
// own numbers (how many, how far apart, how high, which way), so no two runs
// start the same. It gets harder the further it goes: blooms further apart,
// then puffs and drifting blooms, then brambles, gates and moving brambles.
// Every next bloom is within the vine's reach of the swing before it, and
// nothing thorny sits on the line a calm swing takes (endless.test.ts flies
// each pattern with the pilot).

import { cos, sin } from "./exact.ts"
import { type Grower, MIST_Y } from "./sim.ts"
import { type Anchor, arcBerries, makeAnchor, makeThorn, type World } from "./world.ts"

/** Metres of the course: Bobbin starts here. */
export const ENDLESS_START = 0
/** How far until the course is as hard as it gets. */
export const FULL_DIFFICULTY_AT = 1200
/** Past that the rests grow rare, and here there are hardly any: only somebody who flies far finds out. */
export const WILD_AT = 3600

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

export type Pattern = "run" | "caps" | "puffs" | "drift" | "thorny" | "climb" | "zigzag" | "dip" | "glide" | "branch" | "wave" | "bounces" | "gates" | "spinners" | Way

/** Ways to swing met in the later worlds: in Endless once that world is open. */
export type Way = "breezes" | "snaps" | "rings" | "floats"

/** Every pattern, and the difficulty (0..1) from which it can be laid. */
export const PATTERNS: readonly (readonly [Pattern, number, number])[] = [
  ["run", 0, 2],
  ["caps", 0, 1],
  ["climb", 0, 1],
  ["zigzag", 0, 1.2],
  ["dip", 0, 1],
  ["glide", 0, 1],
  ["branch", 0, 1],
  ["wave", 0, 1.2],
  ["bounces", 0, 0.8],
  ["puffs", 0.08, 1.3],
  ["drift", 0.16, 1.3],
  ["thorny", 0.25, 1.4],
  ["gates", 0.4, 1],
  ["spinners", 0.5, 1],
  ["breezes", 0, 1.1],
  ["snaps", 0, 1.1],
  ["rings", 0, 1.1],
  ["floats", 0, 0.9],
]
/** Stretches that let a child breathe. */
const RESTS: ReadonlySet<Pattern> = new Set<Pattern>(["run", "caps", "dip", "bounces", "wave"])
const WAYS: ReadonlySet<Pattern> = new Set<Pattern>(["breezes", "snaps", "rings", "floats"])

export function emptyWorld(): World {
  return { anchors: [], caps: [], thorns: [], berries: [], drops: [], perches: [{ x: ENDLESS_START, y: 6, lit: true }], zones: [], hoops: [], finish: null }
}

export class EndlessGrower implements Grower {
  private readonly rand: () => number
  /** Where the last bloom is. */
  private x = ENDLESS_START + 5
  private y = 12
  private first = true
  private readonly only: Pattern | null
  private readonly ways: ReadonlySet<Pattern>
  private readonly even: number | null
  private readonly mix: readonly Pattern[] | null
  private lastPattern: Pattern | null = null
  /** Patterns laid, for tests. */
  readonly laid: Pattern[] = []
  /** Where each pattern began, for tests. */
  readonly laidAt: number[] = []

  constructor(seed: number, options: { only?: Pattern; startAt?: number; /** Ways of the later worlds that may be laid. */ ways?: readonly Way[]; /** One difficulty all the way. */ even?: number; /** Only these patterns, by turns of chance. */ mix?: readonly Pattern[] } = {}) {
    this.rand = rng(seed)
    this.only = options.only ?? null
    this.ways = new Set(options.ways ?? [])
    this.even = options.even ?? null
    this.mix = options.mix ?? null
    if (options.startAt !== undefined) this.x = options.startAt + 5
  }

  difficulty(x: number): number {
    if (this.even !== null) return this.even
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
    keep(world.zones)
    keep(world.hoops)
  }

  /** 0 until the course is as hard as its pieces get, 1 where the rests have gone. */
  private wild(): number {
    if (this.even !== null) return 0
    return Math.max(0, Math.min(1, (this.x - FULL_DIFFICULTY_AT) / (WILD_AT - FULL_DIFFICULTY_AT)))
  }

  private pick(d: number): Pattern {
    if (this.only) return this.only
    if (this.mix) return this.mix[Math.floor(this.rand() * this.mix.length)] as Pattern
    const open = PATTERNS.filter(([p, from]) => d >= from && p !== this.lastPattern && (!WAYS.has(p) || this.ways.has(p))).map(([p, from, w]) => [p, from, RESTS.has(p) ? w * (1 - 0.8 * this.wild()) : w] as const)
    const total = open.reduce((s, [, , w]) => s + w, 0)
    const r = this.rand() * total
    let acc = 0
    for (const [p, , w] of open) {
      acc += w
      if (r < acc) return p
    }
    return "run"
  }

  private lay(world: World): void {
    const d = this.difficulty(this.x)
    const pattern = this.pick(d)
    this.lastPattern = pattern
    this.laid.push(pattern)
    this.laidAt.push(this.x)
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
        for (let i = 0; i < count; i++) step(i % 2 === 0 || this.wild() > 0.5 ? "puff" : "still")
        world.caps.push({ x: this.x - 4, y: 2.4, rx: 2.3, ry: 1.3, squash: 0 })
        break
      case "drift":
        for (let i = 0; i < count; i++) {
          const round = r() < 0.5
          step(i % 2 === 0 ? "drift" : "still", i % 2 === 0 ? { ax: round ? 1.6 : 0, ay: round ? 1.4 : 1.8, period: 2.8 + r() * 0.8, phase: r() } : null)
        }
        break
      case "zigzag": {
        // High, low, high: a swing that rises, one that dips.
        const hi = 14 + r() * 1.2
        const lo = 10.5 + r() * 0.8
        const n = 4 + Math.floor(r() * 3)
        const up = r() < 0.5
        for (let i = 0; i < n; i++) {
          const nx = this.x + 7.5 + r() * 1.2
          const ny = (i % 2 === 0) === up ? hi : lo
          world.berries.push(...arcBerries(this.x + 2.5, this.y - 4, nx - 2.5, ny - 4, 1.2, 3))
          world.anchors.push(makeAnchor(nx, ny))
          this.x = nx
          this.y = ny
        }
        break
      }
      case "dip": {
        // Down low over a cap for a row of berries close to the mist, and back up.
        const n = 2 + Math.floor(r() * 2)
        for (let i = 0; i < n; i++) {
          const nx = this.x + 8 + r()
          const ny = 10 + r() * 0.8
          world.berries.push(...arcBerries(this.x + 2, 4.8, nx - 2, 4.8, -0.6, 4 + Math.floor(r() * 2)))
          world.caps.push({ x: (this.x + nx) / 2, y: 1.8, rx: 2.6, ry: 1.3, squash: 0 })
          world.anchors.push(makeAnchor(nx, ny))
          this.x = nx
          this.y = ny
        }
        step()
        break
      }
      case "glide": {
        // Up two blooms, then a long gap under an arch of berries: a sweet release carries it.
        const top = 14 + r() * 1.5
        for (const ny of [top - 1.5, top]) {
          const nx = this.x + 8
          world.anchors.push(makeAnchor(nx, ny))
          this.x = nx
          this.y = ny
        }
        const far = 10.5 + r() * (0.8 + d)
        world.berries.push(...arcBerries(this.x + 3, top - 1.5, this.x + far - 2, top - 3, 2.2, 6))
        if (d < 0.5) world.caps.push({ x: this.x + far / 2, y: 2.4, rx: 2.8, ry: 1.4, squash: 0 })
        this.x += far
        this.y = 12 + r()
        world.anchors.push(makeAnchor(this.x, this.y))
        break
      }
      case "branch": {
        // A bloom high above the line with berries round it: only a big swing reaches it.
        const nx = this.x + 8.5
        world.anchors.push(makeAnchor(nx, 12))
        world.anchors.push(makeAnchor(nx + 3, 17 + r()))
        const ring = 5 + Math.floor(r() * 3)
        for (let i = 0; i < ring; i++) {
          const a = (i / ring) * Math.PI * 2
          world.berries.push({ x: nx + 3 + cos(a) * 2.6, y: 17.5 + sin(a) * 2.6, taken: false })
        }
        this.x = nx + 9.5
        this.y = 12.5 + r() * 0.5
        world.anchors.push(makeAnchor(this.x, this.y))
        break
      }
      case "wave": {
        // Heights on a slow wave, the gaps breathing with it.
        const n = 5 + Math.floor(r() * 3)
        const amp = 1.2 + r() * 1.3
        const phase = r() * Math.PI * 2
        const base = 12.5
        for (let i = 0; i < n; i++) {
          const ny = base + sin(phase + i * 1.1) * amp
          const nx = this.x + 7.8 + cos(phase + i * 1.1) * 0.8
          world.berries.push(...arcBerries(this.x + 2.5, this.y - 4, nx - 2.5, ny - 4, 1.4, 3))
          world.anchors.push(makeAnchor(nx, ny))
          this.x = nx
          this.y = ny
        }
        break
      }
      case "bounces": {
        // Cap, bloom, cap, bloom: bounce and catch, bounce and catch.
        const n = 2 + Math.floor(r() * 2)
        for (let i = 0; i < n; i++) {
          const cx = this.x + 7.5
          world.caps.push({ x: cx, y: 2.6 + r() * 1.0, rx: 2.5, ry: 1.4, squash: 0 })
          world.berries.push(...arcBerries(cx, 7, cx, 11.5, 0, 3))
          this.x = cx + 7.5
          this.y = 11.8 + r() * 1.2
          world.anchors.push(makeAnchor(this.x, this.y))
        }
        break
      }
      case "gates": {
        // Bars from below and above each gap; the opening narrows with distance.
        const n = 2 + Math.floor(r() * 2)
        for (let i = 0; i < n; i++) {
          const prev = step()
          const mid = (prev + this.x) / 2
          world.thorns.push(makeThorn(mid, 0.5, 0.8, mid, 3 + d * 0.6 + r() * 0.4))
          world.thorns.push(makeThorn(mid, 21 - d * 0.5 + r() * 0.5, 0.8, mid, 26))
        }
        break
      }
      case "spinners": {
        // Brambles that drift under the line, each its own way.
        const n = 2 + Math.floor(r() * 2)
        for (let i = 0; i < n; i++) {
          const prev = step()
          const mid = (prev + this.x) / 2
          const side = r() < 0.5
          world.thorns.push(makeThorn(mid, 3.2, 0.9, null, null, { ax: side ? 1.8 : 0, ay: side ? 0 : 0.6, period: 2.2 + r() * 0.8, phase: r() }))
        }
        break
      }
      case "breezes": {
        // A wide gap over a column of rising air.
        const n = 1 + Math.floor(r() * 2)
        for (let i = 0; i < n; i++) {
          const far = 12 + r()
          world.zones.push({ kind: "draft", x: this.x + far / 2, y: 6, rx: 3.3, ry: 7 })
          world.berries.push(...arcBerries(this.x + far / 2 - 0.6, 5.5, this.x + far / 2 + 1, 12, 0, 5))
          this.x += far
          this.y = 12.2 + r()
          world.anchors.push(makeAnchor(this.x, this.y))
        }
        break
      }
      case "snaps": {
        // A snapdragon throws Bobbin along an arch of berries.
        const n = 1 + Math.floor(r() * 2)
        for (let i = 0; i < n; i++) {
          this.x += 8.5
          const y = 11.8 + r() * 0.8
          world.anchors.push(makeAnchor(this.x, y, "fling"))
          world.berries.push(...arcBerries(this.x + 4, y + 0.5, this.x + 11, y - 0.5, 2, 5))
          this.x += 13.6 + r() * 0.8
          this.y = 12.5
          world.anchors.push(makeAnchor(this.x, this.y))
        }
        break
      }
      case "rings": {
        const n = 2 + Math.floor(r() * 2)
        for (let i = 0; i < n; i++) {
          const far = 12 + r()
          world.hoops.push({ x: this.x + far * 0.42, y: 9.3 + r() * 1.2, r: 2, used: false })
          world.berries.push(...arcBerries(this.x + far * 0.42 + 2, 11, this.x + far - 2.5, 10.5, 0.8, 3))
          this.x += far
          this.y = 12.5 + r() * 0.7
          world.anchors.push(makeAnchor(this.x, this.y))
        }
        break
      }
      case "floats": {
        const n = 1 + Math.floor(r() * 2)
        for (let i = 0; i < n; i++) {
          const far = 15 + r() * 1.5
          world.zones.push({ kind: "moon", x: this.x + far / 2, y: 11, rx: far * 0.42, ry: 6.5 })
          world.berries.push(...arcBerries(this.x + 4, 11, this.x + far - 4, 11, 1.6, 6))
          this.x += far
          this.y = 12.5 + r()
          world.anchors.push(makeAnchor(this.x, this.y))
        }
        break
      }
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
