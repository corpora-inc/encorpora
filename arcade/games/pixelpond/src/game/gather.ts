// Friends together. When enough of a kind have been met they gather, and do
// something they do nowhere else, and it answers the child's finger. Pure:
// where each one is, and how it lies. The drawing is app.ts's.

import { PICTURES } from "../core/pictures.ts"
import { type Plan, planOf } from "../core/grow.ts"
import { readWild } from "../core/wild.ts"
import { metCount, type SaveData } from "../save.ts"

export type Act = "sing" | "follow" | "shoal" | "dance" | "stack" | "flutter" | "ring" | "parade" | "bloom"
export type Gathering = {
  readonly id: string
  readonly name: string
  readonly act: Act
  /** These, by id; or so many strangers; or everyone drawn. */
  readonly needs: readonly string[] | { readonly strangers: number; /** Only those made this way come. */ readonly plan?: Plan } | "everyone"
}
export const GATHERINGS: readonly Gathering[] = [
  { id: "frogs", name: "Frog song", act: "sing", needs: ["frog", "treefrog", "toad"] },
  { id: "ducks", name: "All in a row", act: "follow", needs: ["duckling", "duck", "swan", "grebe", "mandarin"] },
  { id: "turtles", name: "Turtle tower", act: "stack", needs: ["turtle", "pondturtle", "oldturtle"] },
  { id: "crabs", name: "Sideways dance", act: "dance", needs: ["crab", "crayfish", "shrimp", "kingcrab"] },
  { id: "wings", name: "Round the light", act: "flutter", needs: ["dragonfly", "moth", "darter", "luna", "emperor"] },
  { id: "fish", name: "The shoal", act: "shoal", needs: ["minnow", "koi", "stickle", "catfish", "carp", "pike"] },
  { id: "strangers", name: "Strangers' ring", act: "ring", needs: { strangers: 34 } },
  { id: "parade", name: "Moonlight parade", act: "parade", needs: { strangers: 70 } },
  { id: "painted", name: "Painted friends", act: "ring", needs: ["ladybird", "firefly", "bee", "kingfisher", "tigerkoi", "paintedfrog", "salamander", "terrapin"] },
  { id: "tide", name: "Follow the light", act: "follow", needs: { strangers: 98 } },
  { id: "everyone", name: "The whole pond", act: "bloom", needs: "everyone" },
  { id: "chorus", name: "Strangers' chorus", act: "sing", needs: { strangers: 114 } },
  { id: "tower", name: "Tower of strangers", act: "stack", needs: { strangers: 130 } },
  { id: "masks", name: "Midnight dance", act: "dance", needs: { strangers: 145 } },
  { id: "wingbeat", name: "Wings at midnight", act: "flutter", needs: { strangers: 161, plan: "winged" } },
  { id: "longswim", name: "The long swim", act: "follow", needs: { strangers: 180, plan: "long" } },
  { id: "shells", name: "Shell parade", act: "parade", needs: { strangers: 199, plan: "shelled" } },
  { id: "bells", name: "Bells in the deep", act: "bloom", needs: { strangers: 218, plan: "belled" } },
  { id: "crawlers", name: "The crawlers' ball", act: "dance", needs: { strangers: 237, plan: "legged" } },
  { id: "earsup", name: "Ears up", act: "sing", needs: { strangers: 256, plan: "eared" } },
  { id: "banners", name: "Tails in the reeds", act: "shoal", needs: { strangers: 275, plan: "tailed" } },
  { id: "waders", name: "Long necks last", act: "stack", needs: { strangers: 294, plan: "necked" } },
]
/** The most on screen at once. */
export const TROUPE = 12
const most = (act: Act): number => (act === "stack" ? 5 : act === "dance" ? 8 : TROUPE)

const strangers = (s: SaveData) => s.wilds + s.twos
/** How near: what there is of what is needed. */
export function progress(s: SaveData, g: Gathering): readonly [have: number, need: number] {
  const { needs } = g
  if (needs === "everyone") return [metCount(s), PICTURES.length]
  if ("strangers" in needs) return [Math.min(strangers(s), needs.strangers), needs.strangers]
  return [needs.filter((id) => (s.met[id] ?? 0) > 0).length, needs.length]
}
export const gathered = (s: SaveData): readonly Gathering[] => GATHERINGS.filter((g) => {
  const [have, need] = progress(s, g)
  return have >= need
})
/** Who comes, by id. `turn`: another dozen of a large company each time. */
export function company(s: SaveData, g: Gathering, turn: number): readonly string[] {
  const { needs } = g
  if (needs !== "everyone" && !("strangers" in needs)) return needs.slice(0, most(g.act))
  if (needs !== "everyone") {
    const { plan } = needs
    const alike = plan ? s.friends.filter((id) => {
      const wild = readWild(id)
      return wild?.grown === true && planOf(wild.seed) === plan
    }) : []
    // Too few of them lately: whoever is there comes along.
    return [...alike, ...s.friends.filter((id) => !alike.includes(id))].slice(0, plan && alike.length > 2 ? Math.min(alike.length, most(g.act)) : most(g.act))
  }
  return Array.from({ length: TROUPE }, (_, i) => (PICTURES[(turn * TROUPE + i) % PICTURES.length] as { id: string }).id)
}

export type Place = { x: number; y: number; /** Radians. */ turn: number; /** 0 on the water to 1 at the top of a leap. */ hop: number; /** Faces the way it was drawn (1) or the other (-1). */ way: 1 | -1 }

/** One gathering, going on. Places are in a box `w` by `h`, `size` the width of a creature. */
export class Troupe {
  readonly places: Place[]
  readonly act: Act
  private readonly w: number
  private readonly h: number
  readonly size: number
  private t = 0
  /** Where the finger last was; it is let go of after a while. */
  private to: { x: number; y: number } | null = null
  private held = 0
  private readonly leap: number[]
  /** Which way the ring goes, the parade walks and the dance leans. */
  private spin = 1
  private swing = 0
  constructor(act: Act, n: number, w: number, h: number) {
    this.act = act
    this.w = w
    this.h = h
    const across = act === "stack" ? h / (n + 1.2) : act === "sing" ? Math.min(w / Math.min(n, w > h ? 6 : 3), h / Math.ceil(n / (w > h ? 6 : 3))) * 0.8 : Math.min(w, h) / (act === "bloom" ? 5.6 : n > 6 ? 4.6 : 3.6)
    this.size = Math.max(40, Math.min(150, across))
    this.places = Array.from({ length: n }, (_, i) => ({ x: w * (0.2 + 0.6 * ((i * 0.618) % 1)), y: h * (0.2 + 0.6 * ((i * 0.377) % 1)), turn: 0, hop: 0, way: 1 }))
    this.leap = new Array<number>(n).fill(0)
    // Everyone is where they belong from the first frame.
    for (let k = 0; k < 90; k++) this.update(1 / 30)
  }

  /** The finger: the nearest one leaps at once, and the whole troupe answers in its own way. Which one leapt. */
  touch(x: number, y: number): number {
    this.to = { x, y }
    this.held = 4
    let near = 0
    this.places.forEach((p, i) => {
      const best = this.places[near] as Place
      if (Math.hypot(p.x - x, p.y - y) < Math.hypot(best.x - x, best.y - y)) near = i
    })
    this.leap[near] = 1
    this.spin = -this.spin
    this.swing = 1
    // A ripple through all of them, one after another.
    if (this.act !== "follow" && this.act !== "shoal") for (let i = 0; i < this.leap.length; i++) if (i !== near) this.leap[i] = Math.max(this.leap[i] as number, 1 + Math.abs(i - near) * 0.35)
    return near
  }
  /** Those that left the water in this step: each is a note. */
  update(dt: number): readonly number[] {
    this.t += dt
    this.held -= dt
    if (this.held <= 0) this.to = null
    this.swing = Math.max(0, this.swing - dt * 0.4)
    const { w, h, t, size } = this
    const n = this.places.length
    const [cx, cy] = [w / 2, h / 2]
    const rx = Math.max(0, w / 2 - size * 0.62)
    const ry = Math.max(0, h / 2 - size * 0.62)
    const lead = this.to ?? { x: cx + Math.cos(t * 0.5) * rx * 0.9, y: cy + Math.sin(t * 0.83) * ry * 0.8 }
    const sung: number[] = []
    this.places.forEach((p, i) => {
      const a = (i / n) * Math.PI * 2
      let [x, y, turn] = [p.x, p.y, 0]
      let quick = 5
      switch (this.act) {
        case "sing": {
          const cols = Math.min(n, w > h ? 6 : 3)
          const rows = Math.ceil(n / cols)
          const row = Math.floor(i / cols)
          const inRow = Math.min(cols, n - row * cols)
          x = cx + ((i % cols) - (inRow - 1) / 2) * Math.min(size * 1.25, w / cols)
          y = cy + (row - (rows - 1) / 2) * Math.min(size * 1.3, h / rows)
          // One after another, round and round.
          if (Math.floor(t * 1.6) % (n + 2) === i && Math.floor((t - dt) * 1.6) !== Math.floor(t * 1.6)) this.leap[i] = 1
          break
        }
        case "follow": {
          const ahead = i === 0 ? lead : (this.places[i - 1] as Place)
          const [dx, dy] = [ahead.x - p.x, ahead.y - p.y]
          const far = Math.hypot(dx, dy)
          const keep = i === 0 ? 0 : size * 0.94
          const go = far > keep ? (far - keep) / far : 0
          x = p.x + dx * go
          y = p.y + dy * go
          turn = Math.sin(t * 6 + i) * 0.07
          quick = i === 0 ? 2.4 : 9
          break
        }
        case "shoal": {
          const r = 0.42 + 0.3 * Math.sin(i * 2.4)
          x = lead.x + Math.cos(t * 0.9 + a) * size * 1.5 * r * 2
          y = lead.y + Math.sin(t * 1.3 + a * 2) * size * 0.9
          quick = 2 + (i % 3) * 0.5
          break
        }
        case "dance": {
          // Two steps one way, two back, and the back row the other way.
          const beat = t * 2
          const step = Math.abs(((beat / 4) % 1) * 2 - 1) * 2 - 1
          x = cx + (i - (n - 1) / 2) * Math.min(size * 1.1, (rx * 2) / Math.max(1, n - 1)) + step * size * 0.3 * (i % 2 ? -1 : 1) * this.spin
          y = cy + (i % 2 ? 0.45 : -0.45) * size - Math.abs(Math.sin(beat * Math.PI)) * size * 0.08
          turn = Math.sin(beat * Math.PI) * 0.12
          break
        }
        case "stack": {
          // The largest was named last, and stands lowest. The tower sways, more after a touch, and never falls.
          const up = n - 1 - i
          const sway = Math.sin(t * 1.7) * (0.05 + this.swing * 0.2)
          x = cx + sway * up * size * 0.7
          y = cy + (n / 2 - 0.5 - up) * size * 0.78
          turn = sway * up * 0.5
          quick = 9
          break
        }
        case "flutter": {
          const at = this.to ?? { x: cx, y: cy }
          const r = 0.55 + 0.45 * Math.sin(t * 0.7 + i * 1.9)
          x = at.x + Math.cos(t * (1 + i * 0.07) + a) * rx * r
          y = at.y + Math.sin(t * (1.2 + i * 0.05) + a) * ry * r
          turn = Math.sin(t * 9 + i) * 0.16
          quick = 3
          break
        }
        case "ring":
          x = cx + Math.cos(a + this.spun) * rx * (0.94 - 0.35 * this.swing)
          y = cy + Math.sin(a + this.spun) * ry * (0.94 - 0.35 * this.swing)
          break
        case "parade": {
          // Two lines that pass each other.
          const back = i % 2 === 1
          const span = rx * 2
          const along = (((i / n) * span + this.walked * (back ? -1 : 1)) % span + span) % span
          x = cx - rx + along
          y = cy + (back ? -0.55 : 0.55) * Math.min(size * 1.1, ry) - Math.abs(Math.sin(t * 4 + i)) * size * 0.07
          // At the end of the line they come in again at the other: no swimming back through the rest.
          quick = Math.abs(x - p.x) > span / 2 ? 1e6 : 9
          break
        }
        case "bloom": {
          // A flower of friends that opens and shuts.
          const open = 0.6 + 0.4 * (0.5 + 0.5 * Math.sin(t * 0.7)) * (1 - this.swing * 0.6)
          const ring = i % 3
          x = cx + Math.cos(a + this.spun * (ring - 1.5)) * rx * open * (0.4 + ring * 0.3)
          y = cy + Math.sin(a + this.spun * (ring - 1.5)) * ry * open * (0.4 + ring * 0.3)
          break
        }
      }
      x = Math.max(size / 2, Math.min(Math.max(size / 2, w - size / 2), x))
      y = Math.max(size / 2, Math.min(Math.max(size / 2, h - size / 2), y))
      const k = Math.min(1, dt * quick)
      const moved = (x - p.x) * k
      if (Math.abs(moved) > size * 0.004) p.way = moved > 0 ? 1 : -1
      p.x += moved
      p.y += (y - p.y) * k
      p.turn += (turn - p.turn) * Math.min(1, dt * 12)
      // Over 1 it is waiting for its turn; at 1 it leaves the water.
      const before = this.leap[i] as number
      const after = Math.max(0, before - dt * (before > 1 ? 1.4 : 2.2))
      if (before > 0 && before >= 1 && after < 1) sung.push(i)
      this.leap[i] = after
      p.hop = after < 1 ? Math.sin(after * Math.PI) : 0
    })
    this.spun += dt * 0.4 * this.spin
    this.walked += dt * size * 0.5 * this.spin
    return sung
  }
  private spun = 0
  private walked = 0
}
