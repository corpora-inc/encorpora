// The names of creatures nobody has drawn, and the first way they were made: a
// blob from a seed. New ones are grown (./grow.ts); these stay as they are,
// since the same seed is the same creature for ever, and saves hold it.

import { Rng } from "../../../../parts/rng/index.ts"
import { cluesOf, type Kind, solve } from "./logic.ts"
import { type Growth, grow } from "./grow.ts"
import { kindsOf, type Picture } from "./pictures.ts"

export type WildSize = 5 | 8 | 10
export const WILD_SIZES: readonly WildSize[] = [5, 8, 10]

const FIRST_WORD = ["Moss", "Dusk", "Reed", "Silver", "Ripple", "Mud", "Fern", "Star", "Mist", "Pebble", "Velvet", "Button", "Lantern", "Willow", "Copper", "Clover", "Thimble", "Bramble", "Puddle", "Whisper"] as const
const LAST_WORD = ["fin", "hopper", "paddler", "wing", "nib", "back", "tail", "glider", "snout", "puff", "whisker", "drifter", "dipper", "crest", "toe", "blinker"] as const
const COLORS: readonly (readonly [string, string])[] = [["#7fd3c2", "#fff0b8"], ["#f2a1b9", "#ffe2ea"], ["#9fb4f2", "#e3ebff"], ["#f0b45c", "#fff0cf"], ["#b99be8", "#efe2ff"], ["#8fcf72", "#f0f7c0"], ["#ef8a68", "#ffd9c2"], ["#72b8e8", "#dff3ff"]]

/** A blob, seen from above (the same on both sides) or from the side. */
function blob(n: number, rng: Rng): boolean[] {
  const above = rng.chance(0.75)
  const dense = 0.5 + rng.next() * 0.16
  let on = Array.from({ length: n * n }, (_, i) => {
    const x = (i % n) - (n - 1) / 2
    const y = Math.floor(i / n) - (n - 1) / 2
    return rng.chance(dense + 0.34 - 0.62 * (Math.hypot(x, y) / (n * 0.62)) ** 2)
  })
  const mirror = () => {
    if (above) on = on.map((_, i) => on[i - (i % n) + Math.min(i % n, n - 1 - (i % n))] as boolean)
  }
  mirror()
  // Lone squares go, holes with land all round them fill: it looks like something alive.
  for (let turn = 0; turn < (n > 5 ? 2 : 1); turn++) {
    on = on.map((was, i) => {
      const x = i % n
      const near = [i - n, i + n, ...(x > 0 ? [i - 1] : []), ...(x < n - 1 ? [i + 1] : [])].filter((k) => on[k] === true).length
      return was ? near > 0 : near === 4
    })
  }
  mirror()
  return on
}

/** One piece, touching by sides or corners, that reaches every edge. */
function whole(n: number, on: readonly boolean[]): boolean {
  const start = on.indexOf(true)
  if (start < 0) return false
  const seen = new Set([start])
  const queue = [start]
  for (let i = queue.pop(); i !== undefined; i = queue.pop()) {
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const x = (i % n) + dx
        const y = Math.floor(i / n) + dy
        const k = y * n + x
        if (x < 0 || y < 0 || x >= n || y >= n || on[k] !== true || seen.has(k)) continue
        seen.add(k)
        queue.push(k)
      }
  }
  const edge = (at: (k: number) => number) => Array.from({ length: n }, (_, k) => on[at(k)]).includes(true)
  return seen.size === on.filter(Boolean).length && edge((k) => k) && edge((k) => (n - 1) * n + k) && edge((k) => k * n) && edge((k) => k * n + n - 1)
}

/** How its pond is played: every number told; two kinds of pad; some numbers asleep; some in a ring, that say how many and not how they lie; or both of those. */
export type WildKind = "plain" | "two" | "asleep" | "ring" | "both"
const LETTER: Readonly<Record<WildKind, string>> = { plain: "v", two: "u", asleep: "s", ring: "r", both: "q" }
const KIND: Readonly<Record<string, WildKind>> = { w: "plain", t: "two", v: "plain", u: "two", s: "asleep", r: "ring", q: "both" }
const GROWTH: Readonly<Record<WildKind, Growth>> = { plain: {}, two: { two: true }, asleep: { veils: ["asleep"] }, ring: { veils: ["ring"] }, both: { veils: ["ring", "asleep"] } }
/** The deepest a pond is made. */
export const DEEPEST = 3
/** `deep`: 0 to `DEEPEST`, how much more it takes to work out. */
export const wildId = (seed: number, n: WildSize, kind: WildKind = "plain", deep = 0): string => `${LETTER[kind]}${seed}x${n}${deep > 0 && n > 5 && kind !== "two" ? `d${deep}` : ""}`
export type Wild = { readonly seed: number; readonly n: WildSize; readonly kind: WildKind; readonly two: boolean; readonly deep: number; /** From a body plan, and not a blob of the first sort. */ readonly grown: boolean }
export const readWild = (id: string): Wild | null => {
  const m = /^([wtvusrq])(\d{1,6})x(5|8|10)(?:d([1-3]))?$/.exec(id)
  if (!m) return null
  const letter = m[1] as string
  const kind = KIND[letter] as WildKind
  return { seed: Number(m[2]), n: Number(m[3]) as WildSize, kind, two: kind === "two", deep: Number(m[4] ?? 0), grown: letter !== "w" && letter !== "t" }
}
export const wildFor = (id: string, w: Wild): Picture => (w.grown ? grow(id, w.seed, w.n, { ...GROWTH[w.kind], deep: w.deep }) : (w.two ? wildTwo : wild)(w.seed, w.n))
/** A stranger in two colors: a body, and on it a mask, bands, a saddle or socks. Held to the prover with both colors told apart. */
export function wildTwo(seed: number, n: WildSize): Picture {
  const rng = new Rng((Math.imul(seed, 0x85ebca6b) ^ (n * 104_729)) >>> 0)
  for (;;) {
    const on = blob(n, rng)
    const share = on.filter(Boolean).length / on.length
    if (share < 0.42 || share > 0.8 || !whole(n, on)) continue
    const worn = rng.int(4)
    const [a, b] = [1 + rng.int(n - 2), 2 + rng.int(2)]
    const marked = (x: number, y: number) => {
      const out = Math.abs(x - (n - 1) / 2)
      return worn === 0 ? y <= a && y > a - b : worn === 1 ? (y + a) % (b + 1) === 0 : worn === 2 ? out < b && y > n * 0.3 : y >= n - b || out > n / 2 - b
    }
    const body = dress(seed, n, on, rng)
    const rows = body.rows.map((r, y) => [...r].map((c, x) => (c === "." || c === "e" ? c : marked(x, y) ? "o" : "#")).join(""))
    const second = rows.join("").replace(/[^o]/g, "").length / (n * n * share)
    if (second < 0.22 || second > 0.6) continue
    const picture: Picture = { ...body, id: `t${seed}x${n}`, rows, two: true }
    if (solve(cluesOf(n, kindsOf(picture))).solved) return picture
  }
}

/** `deep`: it takes more than a look or two along each line. The later ones are. */
export function wild(seed: number, n: WildSize): Picture {
  const rng = new Rng((Math.imul(seed, 0x9e3779b1) ^ (n * 7919)) >>> 0)
  const deep = seed % 3 !== 1 && seed > 6
  for (let tries = 1; ; tries++) {
    const on = blob(n, rng)
    const share = on.filter(Boolean).length / on.length
    if (share < 0.42 || share > 0.8 || !whole(n, on)) continue
    const { solved, rounds } = solve(cluesOf(n, on.map((x): Kind => (x ? 1 : 0))))
    if (!solved || (tries < 400 && (deep ? rounds < 4 : rounds > 4))) continue
    return dress(seed, n, on, rng)
  }
}

function dress(seed: number, n: WildSize, on: readonly boolean[], rng: Rng): Picture {
  const at = (x: number, y: number) => on[y * n + x] === true
  // Two eyes level with each other, as high as they fit; else one, near the front.
  let eyes: number[] = []
  for (let y = 0; y < n && eyes.length === 0; y++) for (let x = Math.floor(n / 2) - 1; x >= 0; x--) if (at(x, y) && at(n - 1 - x, y) && n - 1 - 2 * x >= 2) {
    eyes = [y * n + x, y * n + n - 1 - x]
    break
  }
  if (eyes.length === 0) eyes = [on.indexOf(true)]
  const belly = 0.5 + rng.next() * 0.3
  const rows = Array.from({ length: n }, (_, y) =>
    Array.from({ length: n }, (_, x) => {
      const i = y * n + x
      if (!at(x, y)) return "."
      if (eyes.includes(i)) return "e"
      const inside = at(x - 1, y) && at(x + 1, y) && x > 0 && x < n - 1
      return inside && y >= n * belly - 1 && y < n * belly + 1.5 ? "o" : "#"
    }).join(""),
  )
  return { id: `w${seed}x${n}`, name: `${rng.pick(FIRST_WORD)} ${rng.pick(LAST_WORD)}`, colors: rng.pick(COLORS), rows }
}
