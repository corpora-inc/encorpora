// The strangers, grown: a body plan, a size and a seed make a creature nobody
// has drawn. A plan says how it is put together (long, winged, shelled, many
// legs, a tail, a bell, a neck, ears) and where its marks and eyes belong; the
// seed makes it this one. Each is held to the same proof as the drawn ones.
// The same seed is the same creature for ever: saves hold it.

import { Rng } from "../../../../parts/rng/index.ts"
import { type Clues, cluesOf, type Kind, type Line, linesOf, solve, totalOf, type Veil, veilKey } from "./logic.ts"
import type { Picture } from "./pictures.ts"

export type GrownSize = 5 | 8 | 10
export const PLANS = ["long", "winged", "shelled", "legged", "tailed", "belled", "necked", "eared"] as const
export type Plan = (typeof PLANS)[number]

const NAMES = ["Moss", "Dusk", "Reed", "Silver", "Ripple", "Fern", "Star", "Mist", "Pebble", "Velvet", "Button", "Lantern", "Willow", "Copper", "Clover", "Thimble", "Bramble", "Puddle", "Whisper", "Marble"] as const
const KINDS: Readonly<Record<Plan, readonly [string, string, string, string]>> = {
  long: ["fin", "darter", "glider", "gulper"],
  winged: ["wing", "flit", "duster", "sail"],
  shelled: ["shell", "dome", "back", "plodder"],
  legged: ["claw", "toes", "sidler", "strider"],
  tailed: ["tail", "newtling", "wriggler", "paddler"],
  belled: ["bell", "drifter", "bobber", "tassel"],
  necked: ["neck", "dipper", "bill", "wader"],
  eared: ["ears", "whisker", "snout", "blinker"],
}
/** Body and marks. Eleven, so every plan comes in all of them, and the next stranger is never the color of the last. */
const COLORS: readonly (readonly [string, string])[] = [["#7fd3c2", "#fff0b8"], ["#f2a1b9", "#8a4f86"], ["#8fcf72", "#f6f3a8"], ["#9fb4f2", "#f7d774"], ["#ef8a68", "#ffe3c9"], ["#72b8e8", "#e9f7ff"], ["#f0c04e", "#b8553c"], ["#b99be8", "#f3d9ff"], ["#d9e2ec", "#6f86b8"], ["#e36f7f", "#ffd6b0"], ["#5fa89a", "#e8b04c"]]
const COLORS_TWO: readonly (readonly [string, string])[] = [["#3f7fd0", "#ffd15c"], ["#fff1e2", "#e8653f"], ["#4f9a63", "#f7b6cf"], ["#5b4a80", "#8fe0c8"], ["#ffc93c", "#5a4155"], ["#f0a0b8", "#45608f"], ["#8bd0e8", "#a8503f"]]

/** 40 seeds go through every plan with every fifth name before one comes back; four words for each make 160. */
export const planOf = (seed: number): Plan => PLANS[seed % PLANS.length] as Plan
const nameOf = (seed: number, plan: Plan): string => `${NAMES[(seed * 3 + Math.floor((seed - 1) / 40)) % NAMES.length]} ${KINDS[plan][Math.floor((seed - 1) / 40) % 4]}`

type Drawn = { on: boolean[]; second: boolean[]; eyes: number[] }

/** One creature of a plan. x runs from the tail (-1) to the nose (1), or from the middle out; y from the top (-1) to the bottom (1). */
function draw(plan: Plan, n: number, rng: Rng): Drawn {
  const on = new Array<boolean>(n * n).fill(false)
  const second = new Array<boolean>(n * n).fill(false)
  const put = (x: number, y: number, mark = false) => {
    const [i, j] = [Math.round(x), Math.round(y)]
    if (i < 0 || j < 0 || i >= n || j >= n) return
    on[j * n + i] = true
    second[j * n + i] = mark
  }
  const cut = (x: number, y: number) => {
    if (x >= 0 && y >= 0 && x < n && y < n) on[y * n + x] = false
  }
  const c = (n - 1) / 2
  const each = (f: (x: number, y: number) => boolean, mark: (x: number, y: number) => boolean = () => false) => {
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (f(x, y)) put(x, y, mark(x, y))
  }
  /** The same on both sides of the middle. */
  const both = (dx: number, y: number, mark = false) => {
    put(c - dx, y, mark)
    put(c + dx, y, mark)
  }
  const half = n % 2 ? 0 : 0.5
  const dots = rng.int(3)
  let eyes: number[] = []
  const eye = (x: number, y: number) => {
    put(x, y)
    eyes.push(Math.round(y) * n + Math.round(x))
  }
  switch (plan) {
    case "long": {
      const mid = Math.floor(n * (0.4 + rng.next() * 0.25))
      const fat = n * (0.2 + rng.next() * 0.14)
      const tail = Math.max(1, Math.round(n * 0.25))
      const bands = 2 + rng.int(2)
      each((x, y) => x >= tail - 1 && Math.abs(y - mid) <= fat * Math.sqrt(Math.max(0, 1 - ((x - (n + tail) / 2) / ((n - tail) / 2 + 0.6)) ** 2)) + 0.2, (x, y) => (dots === 0 ? x % bands === 0 : dots === 1 ? y > mid : (x + y) % 3 === 0))
      const fork = 1 + rng.int(Math.max(1, Math.round(n * 0.3)))
      for (let k = 0; k <= fork; k++) {
        put(0, mid - k)
        put(0, mid + k)
        if (k < fork) for (let x = 1; x < tail && k < fork - x + 1; x++) for (const y of [mid - k, mid + k]) put(x, y)
      }
      const at = Math.round(n * (0.4 + rng.next() * 0.25))
      for (let k = 0; k < Math.round(n / 4); k++) put(at - k, mid - Math.round(fat) - 1, true)
      if (rng.chance(0.6)) for (let k = 0; k < Math.round(n / 5); k++) put(at - k, mid + Math.round(fat) + 1, true)
      if (rng.chance(0.4)) cut(n - 1, mid)
      const front = Array.from({ length: n }, (_, x) => n - 1 - x).find((x) => on[Math.max(0, mid - 1) * n + x]) ?? n - 1
      eye(Math.max(tail, front - (n > 5 ? 1 : 0)), Math.max(0, mid - 1))
      break
    }
    case "winged": {
      const spread = [1, 2].map(() => 0.55 + rng.next() * 0.45)
      const waist = Math.round(n * (0.45 + rng.next() * 0.15))
      const notch = rng.int(3)
      for (let y = 0; y < n; y++) {
        both(half, y)
        const upper = y < waist
        const t = upper ? y / Math.max(1, waist - 1) : (y - waist) / Math.max(1, n - 1 - waist)
        const wide = (upper ? spread[0] : spread[1]) as number
        const reach = Math.round(c * wide * (upper ? 1 - Math.abs(t - 0.45) * (0.7 + notch * 0.3) : 1 - t * (0.9 + notch * 0.2)))
        for (let k = 1; k <= reach; k++) both(half + k, y, dots === 0 ? k === reach : dots === 1 ? k % 2 === 1 : (k + y) % 2 === 0)
      }
      if (rng.chance(0.6)) for (let k = 2; k <= c; k++) for (const x of [Math.round(c - half - k), Math.round(c + half + k)]) cut(x, waist)
      if (half) {
        eye(c - half, 0)
        eye(c + half, 0)
      } else eye(c, 0)
      break
    }
    case "shelled": {
      const floor = n - 1 - Math.max(1, Math.round(n * (0.1 + rng.next() * 0.12)))
      const top = rng.int(Math.max(1, Math.round(n * 0.25)))
      const wide = n - 1 - Math.round(n * 0.16)
      const mid = (wide - 1) / 2
      each((x, y) => y >= top && y <= floor - 1 && x < wide && Math.abs(x - mid) <= (mid + 0.4) * Math.sqrt(Math.max(0, 1 - ((floor - y) / (floor - top + 0.7)) ** 2)), (x, y) => (dots === 0 ? (x + y) % 2 === 0 : dots === 1 ? x % 3 !== 1 : y % 2 === 0))
      for (let x = 0; x < n - 1; x++) put(x, floor)
      const legs = [rng.int(2), Math.floor(wide * 0.5) + rng.int(2), wide - 1]
      for (const x of n > 5 ? legs : [legs[0] as number, legs[2] as number]) for (let y = floor + 1; y < n; y++) {
        put(x, y)
        if (n > 8) put(x + 1, y)
      }
      const up = floor - rng.int(Math.max(1, Math.round(n * 0.4)))
      for (let y = up; y <= floor; y++) put(n - 1, y)
      if (n > 5) for (let y = up; y <= up + 1; y++) put(n - 2, y)
      eye(n - 1, up)
      break
    }
    case "legged": {
      const r = n * (0.24 + rng.next() * 0.1)
      const mid = c + (rng.next() - 0.5) * n * 0.16
      each((x, y) => Math.hypot(x - c, (y - mid) * (0.9 + dots * 0.12)) <= r + 0.3, (x, y) => (dots === 0 ? Math.abs(x - c) < 1 && y > mid : dots === 1 ? (y + Math.round(Math.abs(x - c))) % 2 === 0 : y > mid))
      const pairs = n > 8 ? 3 : 2
      const lift = rng.chance(0.5)
      for (let k = 0; k < pairs; k++) {
        const y = Math.round(mid - r * 0.8 + (k * r * 2) / Math.max(1, pairs - 1))
        const reach = c - rng.int(2) * (n > 5 ? 1 : 0)
        for (let x = half; x <= reach; x++) both(x, y)
        // The knee turns up or down at its end.
        const way = k === 0 ? -1 : k === pairs - 1 ? 1 : lift ? -1 : 1
        for (let j = 1; j <= (k === 0 ? 1 + rng.int(Math.max(1, Math.round(n * 0.25))) : 1); j++) both(reach, y + way * j, k === 0 && j > 1)
      }
      const high = Math.max(0, Math.round(mid - r))
      const out = n > 5 ? half + 1 : 1
      eye(c - out, high)
      eye(c + out, high)
      put(c - half, high)
      put(c + half, high)
      break
    }
    case "tailed": {
      const x0 = Math.round(n * 0.4) - rng.int(2)
      const thick = n > 5 ? 2 + (n > 8 ? rng.int(2) : 0) : 1
      const long = Math.round(n * (0.6 + rng.next() * 0.12))
      for (let y = 0; y < long; y++) for (let k = 0; k < thick; k++) put(x0 + k, y, dots === 0 ? y % 2 === 1 : dots === 1 ? k === 0 : y % 3 === 1)
      // The head is wider than the neck.
      const brow = n > 5 ? 1 : 1
      for (let k = -brow; k < thick + brow; k++) for (let y = 0; y < (n > 8 ? 2 : 1); y++) put(x0 + k, y)
      for (const [y, reach] of [[Math.round(n * 0.32), 1 + rng.int(Math.max(1, Math.round(n * 0.25)))], [long - 1, 1 + rng.int(Math.max(1, Math.round(n * 0.25)))]] as const) {
        for (let k = 1; k <= reach; k++) for (const x of [x0 - k, x0 + thick - 1 + k]) put(x, y)
        if (n <= 5) continue
        put(x0 - reach, y + 1)
        put(x0 + thick - 1 + reach, y - 1)
      }
      const way = rng.chance(0.75) ? 1 : -1
      let x = x0 + (way > 0 ? thick - 1 : 0)
      for (let y = long; y < n; y++) {
        put(x, y)
        if (n > 5) put(x - way, y)
        const step = y === n - 1 ? Math.round(n * (0.2 + rng.next() * 0.2)) : 1
        for (let k = 1; k <= step; k++) put(x + way * k, y)
        x += way * step
      }
      eye(x0 - brow, 0)
      eye(x0 + thick - 1 + brow, 0)
      break
    }
    case "belled": {
      const deep = Math.round(n * (0.42 + rng.next() * 0.14))
      const wide = c * (0.8 + rng.next() * 0.2) + 0.45
      for (let y = 0; y < deep; y++) for (let x = half; x <= wide * Math.sqrt(1 - ((deep - 1 - y) / deep) ** 2) + 0.01; x++) both(x, y, dots === 0 ? y === deep - 1 : dots === 1 ? Math.round(x) % 2 === 1 : y === 0)
      const gap = 1 + rng.int(2)
      for (let x = half; x <= wide - 0.4; x += gap + (rng.chance(0.5) ? 1 : 0) || 1) {
        const long = 1 + rng.int(n - deep)
        for (let y = deep; y < Math.min(n, deep + long); y++) both(x, y, dots === 2)
      }
      for (let y = deep; y < n; y++) both(half, y, dots === 2)
      const [ex, ey] = [n > 5 ? half + 1 : 1, Math.max(0, deep - (n > 5 ? 2 : 1))]
      eye(c - ex, ey)
      eye(c + ex, ey)
      break
    }
    case "necked": {
      const back = Math.round(n * (0.45 + rng.next() * 0.12))
      const neck = Math.round(n * 0.66)
      const head = rng.int(Math.max(1, Math.round(n * 0.2)))
      each((x, y) => y >= back && y < n - 1 && x <= neck + 1 && Math.hypot((x - neck / 2) / (neck / 2 + 1.1), (y - back) / (n - back)) <= 1, (x, y) => (dots === 0 ? y === back + 1 : dots === 1 ? x < neck / 2 : (x + y) % 2 === 0))
      for (let y = head; y <= back; y++) {
        put(neck, y)
        if (n > 8 || (n > 5 && rng.chance(0.5))) put(neck - 1, y)
      }
      const bill = 1 + rng.int(Math.max(1, Math.round(n * 0.25)))
      for (let k = 1; k <= bill; k++) put(neck + k, head + (n > 5 ? 1 : 0), true)
      if (n > 5) for (const [x, y] of [[neck + 1, head], [neck - 1, head], [neck - 1, head + 1]] as const) put(x, y)
      if (rng.chance(0.5)) put(neck - 1, head, true)
      // A tail that lifts, and feet.
      for (let k = 1; k <= Math.round(n * 0.15) + 1; k++) put(0, back - k + 1, true)
      const foot = Math.round(neck * (0.3 + rng.next() * 0.4))
      put(foot, n - 1)
      put(foot + 1 + rng.int(2), n - 1)
      if (n > 5) put(foot + 3, n - 1)
      eye(neck, head)
      break
    }
    case "eared": {
      const long = Math.round(n * (0.16 + rng.next() * 0.24)) || 1
      const wide = c * (0.72 + rng.next() * 0.28)
      const feet = n - 1
      for (let y = long; y < feet; y++) {
        const t = (y - long) / Math.max(1, feet - 1 - long)
        const reach = wide * (0.72 + 0.28 * Math.sin(Math.PI * Math.min(1, t * (0.9 + dots * 0.2))))
        for (let x = half; x <= reach + 0.2; x++) both(x, y, dots === 0 ? t > 0.4 && x < reach - 1 : dots === 1 ? y % 3 === 2 : t > 0.6)
      }
      const ear = Math.max(half + (n > 5 ? 1 : 0), Math.round(wide) - half - rng.int(2))
      for (let y = 0; y < long; y++) both(ear, y, y === 0)
      if (n > 8) for (let y = 1; y < long; y++) both(ear - 1, y)
      const stance = half + rng.int(Math.max(1, Math.floor(c)))
      both(Math.max(1, stance), feet)
      if (n > 5) both(Math.max(1, stance) + 1, feet)
      const out = n > 5 ? half + 1 : 1
      const brow = Math.min(n - 2, long + (n > 5 ? 1 : 0))
      eye(c - out, brow)
      eye(c + out, brow)
      break
    }
  }
  eyes = [...new Set(eyes)]
  return { on, second, eyes }
}

/** All of it hangs together by its sides: nothing floats free. */
export function together(n: number, on: readonly boolean[]): boolean {
  const start = on.indexOf(true)
  const seen = new Set([start])
  const queue = [start]
  for (let i = queue.pop(); i !== undefined; i = queue.pop())
    for (const k of [i - n, i + n, ...(i % n > 0 ? [i - 1] : []), ...(i % n < n - 1 ? [i + 1] : [])])
      if (on[k] && !seen.has(k)) {
        seen.add(k)
        queue.push(k)
      }
  return start >= 0 && seen.size === on.filter(Boolean).length
}
/** It fills its pond: hardly a line without a pad. */
const fills = (n: number, on: readonly boolean[]): boolean => {
  const bare = (at: (k: number, i: number) => number) => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (__, k) => on[at(k, i)]).includes(true)).filter((any) => !any).length
  return bare((k, i) => i * n + k) + bare((k, i) => k * n + i) <= (n > 8 ? 2 : 1)
}
/** The seed's own touch: squares at its edge come and go, on both sides alike where it has two. */
function nudge(n: number, { on, second, eyes }: Drawn, alike: boolean, times: number, rng: Rng): void {
  for (let k = 0; k < times; k++) {
    const i = rng.int(n * n)
    const pair = alike ? [i, i - (i % n) + n - 1 - (i % n)] : [i]
    const near = [i - n, i + n, ...(i % n > 0 ? [i - 1] : []), ...(i % n < n - 1 ? [i + 1] : [])].filter((x) => on[x]).length
    if (near === 0 || near === 4 || pair.some((x) => eyes.includes(x))) continue
    const now = !on[i]
    const mark = rng.chance(0.3)
    for (const x of pair) {
      on[x] = now
      second[x] = now && mark
    }
  }
}

/** The fewest squares that sink under a thumb that swipes the lines with the largest numbers first and looks no closer. */
export function sinksBlind(n: number, kinds: readonly Kind[]): number {
  const clues = cluesOf(n, kinds)
  const sum = (l: Line) => totalOf((l.axis === "row" ? clues.rows : clues.cols)[l.at] ?? [])
  const cell = (l: Line, k: number) => (l.axis === "row" ? l.at * n + k : k * n + l.at)
  const lines = linesOf(n)
  const run = (axis: Line["axis"] | "any", back: boolean) => {
    const known = new Array<boolean>(n * n).fill(false)
    const settle = (l: Line) => {
      for (let k = 0; k < n; k++) if (kinds[cell(l, k)] && !known[cell(l, k)]) return
      for (let k = 0; k < n; k++) known[cell(l, k)] = true
    }
    let sunk = 0
    for (const l of lines) settle(l)
    for (const l of lines.filter((x) => axis === "any" || x.axis === axis).sort((a, b) => sum(b) - sum(a))) for (let k = 0; k < n; k++) {
      const i = cell(l, back ? n - 1 - k : k)
      if (known[i]) continue
      if (!kinds[i]) sunk += 1
      known[i] = true
      settle({ axis: "row", at: Math.floor(i / n) })
      settle({ axis: "col", at: i % n })
    }
    return sunk
  }
  return Math.min(...(["row", "col", "any"] as const).flatMap((axis) => [run(axis, false), run(axis, true)]))
}

/** Numbers put to sleep or into rings, as many as the proof can spare, up to `most`. */
function veil(clues: Clues, veils: readonly Veil[], most: number, rng: Rng): ReadonlyMap<string, Veil> {
  const out = new Map<string, Veil>()
  const lines = linesOf(clues.n).filter((l) => {
    const clue = (l.axis === "row" ? clues.rows : clues.cols)[l.at] ?? []
    // An empty line has nothing to hide, and a full one says as much in a ring as out of it.
    return clue.length > 0 && totalOf(clue) < clues.n
  })
  for (const line of rng.shuffle(lines)) {
    if (out.size >= most) break
    const as = veils[out.size % veils.length] as Veil
    if (as === "ring" && ((line.axis === "row" ? clues.rows : clues.cols)[line.at] ?? []).length < 2) continue
    out.set(veilKey(line), as)
    if (!solve({ ...clues, veils: out }).solved) out.delete(veilKey(line))
  }
  return out
}

export type Growth = {
  /** Two kinds of pad. */
  readonly two?: boolean
  readonly veils?: readonly Veil[]
  /** 0 to 4: how many times over the board it takes, at the least, beyond the first few. */
  readonly deep?: number
}
/** Runs in a line, on average, at the most: each is a stroke. */
const MOST = 3
const strokes = (clues: Clues["rows"]): number => clues.reduce((sum, c) => sum + c.length, 0)
/** Plans with two sides that match. */
const ALIKE: ReadonlySet<Plan> = new Set<Plan>(["winged", "legged", "belled", "eared"])
/** Asked for in vain so many times, it takes the deepest it has seen. */
const TRIES = 45
export function grow(id: string, seed: number, n: GrownSize, { two = false, veils = [], deep = 0 }: Growth = {}): Picture {
  const rng = new Rng((Math.imul(seed, 0x9e3779b1) ^ (n * 7919) ^ (two ? 0x5bd1e995 : 0) ^ (veils.length * 104_729)) >>> 0)
  const plan = planOf(seed)
  const flip = rng.chance(0.5) && plan !== "winged" && plan !== "legged"
  const need = n === 5 ? 2 : 3 + deep
  let best: { readonly picture: Picture; readonly worth: number } | null = null
  for (let tries = 1; tries <= TRIES || best === null; tries++) {
    const drawn = draw(plan, n, rng)
    nudge(n, drawn, ALIKE.has(plan), rng.int(4) + Math.floor(tries / 6), rng)
    const { on, second, eyes } = drawn
    const from = (i: number) => (flip ? i - (i % n) + n - 1 - (i % n) : i)
    const share = on.filter(Boolean).length / on.length
    if (share < 0.3 || share > 0.8 || !together(n, on) || !fills(n, on)) continue
    const rows = Array.from({ length: n }, (_, y) => Array.from({ length: n }, (__, x) => {
      const i = from(y * n + x)
      return !on[i] ? "." : eyes.includes(i) ? "e" : second[i] ? "o" : "#"
    }).join(""))
    const kinds = rows.flatMap((r) => [...r].map((k): Kind => (k === "." ? 0 : two && k === "o" ? 2 : 1)))
    const marked = rows.join("").replace(/[^o]/g, "").length / (share * n * n)
    if (two && (marked < 0.2 || marked > 0.6)) continue
    const open = cluesOf(n, kinds)
    // Checkers: rows of ones, and a stroke for every square.
    if (Math.min(strokes(open.rows), strokes(open.cols)) > n * MOST) continue
    if (!solve(open).solved) continue
    const hidden = veils.length > 0 ? veil(open, veils, n === 5 ? 2 : n === 8 ? 4 : 6, rng) : null
    if (hidden && (hidden.size < 2 || veils.some((v) => ![...hidden.values()].includes(v)))) continue
    const { rounds } = solve(hidden ? { ...open, veils: hidden } : open)
    // Deep enough first; and a thumb that only follows the large numbers should sink a few.
    const fair = n === 10 ? 4 : 3.5
    const most = Math.min(rounds, need) * 2 + fair
    if (best && most <= best.worth) continue
    const sinks = two ? fair : sinksBlind(n, kinds)
    // One a thumb gets through with a single slip is taken only when nothing better will come.
    if (sinks < 2 && tries < TRIES * 4) continue
    const worth = most - fair + Math.min(fair, sinks)
    if (best && worth <= best.worth) continue
    const colors = two ? COLORS_TWO : COLORS
    best = { worth, picture: { id, name: nameOf(seed + (two ? 77 : 0), plan), colors: colors[(seed * (two ? 3 : 5)) % colors.length] as readonly [string, string], rows, ...(two ? { two: true as const } : {}), ...(hidden ? { veils: hidden } : {}) } }
    if (worth >= need * 2 + (n === 10 ? 4 : 3)) break
  }
  return best.picture
}
