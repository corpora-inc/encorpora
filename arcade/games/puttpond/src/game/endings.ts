// What the garden does when the acorn drops: a form for each thing that can be
// in a hole, more that fit any, two for a hole in one, and one for a hole the
// snail helped with. None comes again until most of the others have been.
//
// Drawn on the course, in its units. `t` runs 0 to 1 while it is shown.

import { Fresh } from "../../../../parts/rng/index.ts"
import type { Hole, Spot } from "../core/sim.ts"
import { dot, drawBloom, type G, INK, line, oval } from "./art.ts"

/** What the child did, and where: which endings are true here. */
export type Finish = { readonly hole: Hole; readonly strokes: number; readonly nudged: boolean }
/** How the snail takes it: off the ground, turned about, drawn into its shell. */
export type Pose = { readonly up: number; readonly turn: number; readonly hide: number }
export type Ending = {
  readonly id: string
  /** Only when this is so; for any hole if left out. */
  readonly when?: (f: Finish) => boolean
  /** Round the cup, under the flag; `up` is what turns upright things upright. */
  readonly under?: (g: G, t: number, hole: Hole, up: number, path: readonly Spot[]) => void
  readonly over?: (g: G, t: number, hole: Hole, up: number, path: readonly Spot[]) => void
  readonly snail?: (t: number) => Pose
  /** The flag: 1 as it stands, 0 edge on, -1 the other way round. `null`: put away. */
  readonly flag?: ((t: number) => number) | null
  /** The acorn, out of the cup again: how high, 0 to 1. */
  readonly acorn?: (t: number) => number
  /** How far a frog is into its leap; a post, swollen; the mill, turned on by so many ticks. */
  readonly frog?: (t: number, i: number) => number
  readonly post?: (t: number, i: number) => number
  readonly mill?: (t: number) => number
}

const TAU = Math.PI * 2
const PETALS = ["#ff7d9c", "#ffd257", "#fff6dc", "#8fd9b6", "#a9b8ff"] as const
const petal = (i: number): string => PETALS[i % PETALS.length] as string
const part = (t: number, from: number, to: number): number => Math.max(0, Math.min(1, (t - from) / (to - from)))
/** Out fast, and still by the end. */
const out = (t: number): number => 1 - (1 - t) ** 3
/** Up and down again, `n` times. */
const hops = (t: number, n: number): number => Math.abs(Math.sin(t * Math.PI * n))
const still: Pose = { up: 0, turn: 0, hide: 0 }

/** A flower round the cup, `n` petals, opened by `open`. */
function flower(g: G, [x, y]: Spot, n: number, far: number, open: number, color: string, turn = 0): void {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + turn
    const d = far * open
    oval(g, x + Math.cos(a) * d, y + Math.sin(a) * d, far * 0.52 * open + 0.1, far * 0.32 * open + 0.1, color, a)
    g.strokeStyle = INK
    g.lineWidth = 0.7
    g.stroke()
  }
  dot(g, x, y, 5.7, "#fff3dc")
  dot(g, x, y, 4.4, "#2a1c30")
}
const upright = (g: G, x: number, y: number, up: number, draw: () => void) => {
  g.save()
  g.translate(x, y)
  g.rotate(up)
  draw()
  g.restore()
}

export const ENDINGS: readonly Ending[] = [
  { id: "bloom", flag: null, under: (g, t, h) => flower(g, h.cup, 8, 12, out(part(t, 0, 0.45)), "#ff9db4", t * 0.5) },
  { id: "peep", snail: (t) => ({ ...still, hide: t < 0.55 ? part(t, 0, 0.12) : 1 - part(t, 0.55, 0.65), up: t > 0.65 ? hops(part(t, 0.65, 1), 1) * 5 : 0 }) },
  { id: "twirl", flag: (t) => Math.cos(out(t) * TAU * 3), under: (g, t, h) => {
    g.strokeStyle = "#fff6dc"
    g.lineCap = "round"
    for (let i = 0; i < 3; i++) {
      const a = out(t) * 9 + (i * TAU) / 3
      g.beginPath()
      g.arc(h.cup[0], h.cup[1], 9 + i * 1.5, a, a + 1.3)
      g.lineWidth = 1.5 * (1 - t)
      g.stroke()
    }
  } },
  { id: "daisies", under: (g, t, h, up) => {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU
      const grown = out(part(t, i * 0.05, 0.25 + i * 0.05))
      upright(g, h.cup[0] + Math.cos(a) * 14, h.cup[1] + Math.sin(a) * 14, up, () => {
        line(g, "#4f8f47", 1, [0, 3], [0, 3 - 5 * grown])
        for (let k = 0; k < 5; k++) dot(g, Math.cos(k * 1.257) * 1.7 * grown, -2 + Math.sin(k * 1.257) * 1.7 * grown, 1.2 * grown, petal(i))
        dot(g, 0, -2, 0.9 * grown, INK)
      })
    }
  } },
  { id: "fireflies", over: (g, t, h) => {
    for (let i = 0; i < 12; i++) {
      const s = part(t, i * 0.03, 0.7 + i * 0.025)
      const a = i * 2.4 + s * 5
      const [x, y] = [h.cup[0] + Math.cos(a) * s * 26, h.cup[1] + Math.sin(a) * s * 26]
      dot(g, x, y, 2.6, "rgba(255,226,122,0.35)")
      dot(g, x, y, 1.1, INK)
      dot(g, x, y, 0.8, "#ffe27a")
    }
  } },
  { id: "ripples", under: (g, t, h) => {
    for (let i = 0; i < 4; i++) {
      const s = part(t, i * 0.13, 0.5 + i * 0.13)
      if (s <= 0 || s >= 1) continue
      g.beginPath()
      g.arc(h.cup[0], h.cup[1], 6 + s * 24, 0, TAU)
      g.strokeStyle = petal(i)
      g.lineWidth = 2.6 * (1 - s)
      g.stroke()
    }
  } },
  { id: "tumble", snail: (t) => ({ up: Math.sin(part(t, 0.05, 0.6) * Math.PI) * 16, turn: out(part(t, 0.05, 0.6)) * TAU, hide: 0 }) },
  { id: "encore", acorn: (t) => (t < 0.45 ? Math.sin(part(t, 0.05, 0.45) * Math.PI) : Math.sin(part(t, 0.45, 0.7) * Math.PI) * 0.4) },
  { id: "butterflies", over: (g, t, h, up) => {
    for (let i = 0; i < 4; i++) {
      const s = part(t, i * 0.06, 1)
      const a = -2.6 + i * 0.75
      const d = s * (26 + i * 3)
      upright(g, h.cup[0], h.cup[1], up, () => {
        g.translate(Math.cos(a) * d + Math.sin(s * 14 + i) * 2, Math.sin(a) * d)
        const beat = 0.35 + 0.65 * Math.abs(Math.sin(t * 26 + i))
        for (const side of [-1, 1]) {
          oval(g, side * 2.1 * beat, -1, 2.3 * beat, 2.6, petal(i), side * 0.4)
          oval(g, side * 1.6 * beat, 1.7, 1.6 * beat, 1.7, petal(i + 1), side * 0.3)
        }
        line(g, INK, 1, [0, -2.6], [0, 2.6])
      })
    }
  } },
  { id: "footsteps", under: (g, t, _, __, path) => {
    // Flowers come up along the child's own last stroke.
    const n = Math.min(14, Math.floor(path.length / 3))
    for (let i = 0; i < n; i++) {
      const [x, y] = path[Math.floor(((i + 0.5) / n) * path.length)] as Spot
      const s = out(part(t, (i / n) * 0.55, (i / n) * 0.55 + 0.2))
      if (s <= 0) continue
      g.save()
      g.translate(x - 4 * s, y - 4 * s)
      drawBloom(g, 8 * s, true)
      g.restore()
    }
  } },
  { id: "leapfrog", when: ({ hole }) => hole.frogs.length > 0, frog: (t, i) => hops(part(t, i * 0.1, 0.9), 3) * 2.2 },
  { id: "flare", when: ({ hole }) => hole.stops.some((s) => s.kind === "lamp"), over: (g, t, h, up) => {
    for (const s of h.stops) if (s.kind === "lamp") upright(g, s.x, s.y, up, () => {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU + t
        const [from, to] = [9 + out(t) * 8, 11 + out(t) * 17]
        line(g, petal(i), 1.6 * (1 - t) + 0.2, [Math.cos(a) * from, -4 + Math.sin(a) * from], [Math.cos(a) * to, -4 + Math.sin(a) * to])
      }
    })
  } },
  { id: "windy", when: ({ hole }) => hole.gates.length > 0, mill: (t) => out(t) * 1400 },
  { id: "drums", when: ({ hole }) => hole.posts.length > 0, post: (t, i) => Math.max(0, Math.sin(t * 26 - i * 1.6)) * 0.35 * (1 - t) },
  { id: "waterlily", when: ({ hole }) => hole.lilies.length > 0, over: (g, t, h) => {
    for (const l of h.lilies) for (const [n, far, color] of [[8, 6.4, "#ffd0e0"], [6, 3.8, "#ff9dc0"]] as const) {
      const open = out(part(t, 0, 0.5))
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + n
        oval(g, l.x + Math.cos(a) * far * open, l.y + Math.sin(a) * far * open, 3.2 * open + 0.1, 1.8 * open + 0.1, color, a)
        g.strokeStyle = INK
        g.lineWidth = 0.5
        g.stroke()
      }
      dot(g, l.x, l.y, 2 * open, "#ffd257")
    }
  } },
]
/** Only for a hole in one stroke: nothing else in the garden looks like these. */
export const ACES: readonly Ending[] = [
  {
    id: "sunburst",
    flag: null,
    snail: (t) => ({ up: hops(t, 3) * 14, turn: out(part(t, 0, 0.7)) * TAU * 2, hide: 0 }),
    under: (g, t, h) => {
      // Light from the cup, right over the garden, and a flower as big as a bed.
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU + t * 0.8
        const far = out(part(t, 0, 0.4)) * 95
        g.beginPath()
        g.moveTo(h.cup[0], h.cup[1])
        g.lineTo(h.cup[0] + Math.cos(a - 0.09) * far, h.cup[1] + Math.sin(a - 0.09) * far)
        g.lineTo(h.cup[0] + Math.cos(a + 0.09) * far, h.cup[1] + Math.sin(a + 0.09) * far)
        g.closePath()
        g.fillStyle = i % 2 ? `rgba(255,210,87,${0.75 * (1 - t * 0.6)})` : `rgba(255,246,220,${0.75 * (1 - t * 0.6)})`
        g.fill()
      }
      flower(g, h.cup, 10, 21, out(part(t, 0.12, 0.5)), "#ffc94a", -t)
      flower(g, h.cup, 8, 12, out(part(t, 0.25, 0.6)), "#ff7d9c", t)
    },
  },
  {
    id: "fountain",
    acorn: (t) => Math.sin(part(t, 0, 0.8) * Math.PI) * 2.6,
    snail: (t) => ({ up: hops(part(t, 0.1, 1), 2) * 18, turn: 0, hide: 0 }),
    under: (g, t, h, up) => {
      // A rainbow stands over the cup, and petals go up and come down under it.
      upright(g, h.cup[0], h.cup[1], up, () => {
        const sweep = out(part(t, 0, 0.5)) * Math.PI
        ;["#ff7d5c", "#ffb13d", "#ffe27a", "#8fd98f", "#8fd8f0", "#b79bf0"].forEach((c, i) => {
          g.beginPath()
          g.arc(0, 0, 32 - i * 2.4, Math.PI, Math.PI + sweep)
          g.strokeStyle = c
          g.lineWidth = 2.5
          g.stroke()
        })
        for (let i = 0; i < 22; i++) {
          const s = part(t, (i % 11) * 0.04, 0.55 + (i % 11) * 0.04)
          if (s <= 0 || s >= 1) continue
          const side = ((i * 0.618) % 1) * 2 - 1
          oval(g, side * 22 * s, -Math.sin(s * Math.PI) * (20 + (i % 5) * 4), 1.8, 1.1, petal(i), i + s * 6)
        }
      })
    },
  },
]
/** The snail helped: it is glad of the company. */
export const TOGETHER: Ending = {
  id: "hearts",
  snail: (t) => ({ up: hops(t, 2) * 4, turn: 0, hide: 0 }),
  over: (g, t, h, up) => {
    upright(g, h.cup[0], h.cup[1], up, () => {
      for (let i = 0; i < 5; i++) {
        const s = part(t, i * 0.1, 0.55 + i * 0.1)
        if (s <= 0 || s >= 1) continue
        const [x, y] = [(i - 2) * 6 + Math.sin(s * 6 + i) * 2, -8 - s * 22]
        for (const side of [-1, 1]) dot(g, x + side * 1.3, y, 1.8, "#ff7d9c")
        g.beginPath()
        g.moveTo(x - 2.9, y + 0.8)
        g.lineTo(x, y + 4.4)
        g.lineTo(x + 2.9, y + 0.8)
        g.closePath()
        g.fillStyle = "#ff7d9c"
        g.fill()
      }
    })
  },
}

export class Endings {
  private readonly given: Fresh<Ending>
  private readonly aces: Fresh<Ending>
  constructor(random: () => number = Math.random) {
    this.given = new Fresh<Ending>(8, random)
    this.aces = new Fresh<Ending>(1, random)
  }
  /** One that is true of this hole, and none that was seen lately. */
  pick(f: Finish): Ending {
    if (f.nudged) return TOGETHER
    if (f.strokes === 1) return this.aces.from(ACES)
    return this.given.from(ENDINGS.filter((e) => e.when?.(f) ?? true))
  }
}
/** How long one is shown, in seconds, before the next hole. */
export const lasts = (f: Finish): number => (f.strokes === 1 && !f.nudged ? 2.8 : 1.9)
