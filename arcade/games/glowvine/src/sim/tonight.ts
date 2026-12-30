// Tonight's garden: a new course every night, the same all night, from the
// date. It is laid by the endless grower, given lily pads and a lantern, and
// then flown by simulated children: a night they cannot fly is laid again.
// Its three moon drops hang where those flights went, so all can be taken.

import { EndlessGrower, emptyWorld, type Pattern, type Way } from "./endless.ts"
import { steady } from "./pilot.ts"
import { Sim, TICK_HZ, touchesThorn } from "./sim.ts"
import { arcBerries, type Drop, makeAnchor, type World } from "./world.ts"

/** A garden with a rule of its own. */
export type Special = { readonly id: string; readonly name: string; readonly mix: readonly Pattern[]; /** Its lily pads may stand over caps: there is one under every gap. */ readonly overCaps?: boolean; readonly bend?: (world: World) => World }

const everyGap = (world: World, put: (from: number, to: number, y: number) => void): World => {
  for (let i = 1; i < world.anchors.length; i++) {
    const a = world.anchors[i - 1] as World["anchors"][number]
    const b = world.anchors[i] as World["anchors"][number]
    put(a.bx, b.bx, (a.by + b.by) / 2)
  }
  return world
}

/** Each comes the first time as something new, and then again in its turn. */
export const SPECIALS: readonly Special[] = [
  {
    id: "moonfall",
    name: "Moonfall night",
    // The whole garden lies in moonlight: Bobbin floats from end to end.
    mix: ["glide", "wave", "run", "climb"],
    bend: (w) => {
      w.zones.push({ kind: "moon", x: 135, y: 12, rx: 190, ry: 16 })
      return w
    },
  },
  {
    id: "berries",
    name: "Berry rain",
    mix: ["run", "wave", "zigzag", "dip", "caps"],
    bend: (w) =>
      everyGap(w, (from, to, y) => {
        w.berries.push(...arcBerries(from + 1.5, y - 2.4, to - 1.5, y - 2.4, 1.6, 5), ...arcBerries(from + 1.5, y - 5.6, to - 1.5, y - 5.6, -0.8, 5))
      }),
  },
  { id: "dragons", name: "Dragon night", mix: ["snaps", "snaps", "run", "caps"] },
  {
    id: "clocks",
    name: "Dandelion night",
    // Every bloom but the ones by the pads blows away when it is held too long.
    mix: ["wave", "run", "climb"],
    bend: (w) => ({ ...w, anchors: w.anchors.map((a, i) => (i % 5 === 0 || a.motion ? a : makeAnchor(a.bx, a.by, "puff"))) }),
  },
  { id: "breezes", name: "Windy night", mix: ["breezes", "breezes", "run", "wave"] },
  {
    id: "rings",
    name: "Night of rings",
    mix: ["rings", "rings", "zigzag", "run"],
  },
  {
    id: "dance",
    name: "Dancing blooms",
    mix: ["wave", "run", "climb"],
    bend: (w) => ({ ...w, anchors: w.anchors.map((a, i) => (i < 2 ? a : makeAnchor(a.bx, a.by, "drift", { ax: i % 2 ? 1.3 : 0, ay: i % 2 ? 1.2 : 1.6, period: 3.4, phase: (i * 0.37) % 1 }))) }),
  },
  {
    id: "drums",
    name: "Big cap night",
    overCaps: true,
    // A great mushroom under every gap: fall as often as you like, and bounce.
    mix: ["glide", "run", "wave", "zigzag"],
    bend: (w) => {
      w.caps.splice(0)
      return everyGap(w, (from, to) => {
        w.caps.push({ x: (from + to) / 2, y: 2.4, rx: 3.3, ry: 1.7, squash: 0 })
      })
    },
  },
  {
    id: "road",
    name: "Comet road",
    // A ring of light in every gap: each one flown through throws Bobbin at the next.
    mix: ["run", "wave", "climb"],
    bend: (w) =>
      everyGap(w, (from, to, y) => {
        w.hoops.push({ x: from + (to - from) * 0.45, y: y - 2.4, r: 2, used: false })
      }),
  },
  {
    id: "bounce",
    name: "Moon bounce night",
    // Caps under the whole garden, and moonlight over it: a fall is a slow, high leap.
    mix: ["glide", "run", "wave"],
    overCaps: true,
    bend: (w) => {
      w.caps.splice(0)
      w.zones.push({ kind: "moon", x: 135, y: 12, rx: 190, ry: 16 })
      return everyGap(w, (from, to) => {
        w.caps.push({ x: (from + to) / 2, y: 2.4, rx: 3, ry: 1.6, squash: 0 })
      })
    },
  },
  {
    id: "fountains",
    name: "Fountain night",
    // Warm air rises in every other gap: fly into it and be carried up.
    mix: ["run", "wave", "zigzag"],
    bend: (w) => {
      let n = 0
      return everyGap(w, (from, to) => {
        if (n++ % 2 === 1) w.zones.push({ kind: "draft", x: (from + to) / 2, y: 6, rx: 2.6, ry: 7 })
      })
    },
  },
  {
    id: "moondragons",
    name: "Dragons by moonlight",
    // Thrown by a snapdragon where everything floats: the longest flights there are.
    mix: ["snaps", "snaps", "glide"],
    bend: (w) => {
      w.zones.push({ kind: "moon", x: 135, y: 12, rx: 190, ry: 16 })
      return w
    },
  },
]
const FIRST_SPECIAL = 6
const SPECIAL_EVERY = 3

/** The special garden of a night, for a child who has flown `nights` before it: every third, from the sixth on. */
export function specialOf(nights: number): Special | null {
  if (nights < FIRST_SPECIAL || nights % SPECIAL_EVERY !== 0) return null
  return SPECIALS[((nights - FIRST_SPECIAL) / SPECIAL_EVERY) % SPECIALS.length] as Special
}

const LENGTH = 270
const LIMIT_S = 90

/** The day on this device, as `2026-12-22`. */
export function dayKey(now: Date): string {
  const two = (n: number) => String(n).padStart(2, "0")
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`
}

function seedOf(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}

function lay(seed: number, ways: readonly Way[], even: number, special: Special | null): World | null {
  const grown = emptyWorld()
  new EndlessGrower(seed, special ? { ways, even, mix: special.mix } : { ways, even }).grow(grown, LENGTH + 40)
  const last = grown.anchors.findLast((a) => a.x <= LENGTH && a.kind === "still")
  if (!last) return null
  const end = last.x + 12
  const within = <T extends { x: number }>(list: T[], to: number) => list.filter((o) => o.x < to)
  const plain: World = {
    anchors: grown.anchors.filter((a) => a.x <= last.x),
    caps: within(grown.caps, end - 5),
    thorns: within(grown.thorns, last.x),
    berries: within(grown.berries, end - 1),
    drops: [],
    perches: [{ x: 0, y: 6, lit: true }],
    zones: within(grown.zones, last.x),
    hoops: within(grown.hoops, last.x),
    finish: { x: end, y: last.y - 2 },
  }
  const world = special?.bend ? special.bend(plain) : plain
  for (const want of [LENGTH / 3, (LENGTH * 2) / 3]) {
    const spot = world.anchors
      .map((a) => a.x + 4)
      .filter((x) => Math.abs(x - want) < 32 && padFits(world, x, special?.overCaps === true))
      .sort((a, b) => Math.abs(a - want) - Math.abs(b - want))[0]
    if (spot === undefined) return null
    world.perches.push({ x: spot, y: 7, lit: false })
  }
  return world
}

/** A pad here is clear of everything, and one press from it catches a bloom ahead. */
function padFits(world: World, x: number, overCaps: boolean): boolean {
  if (world.thorns.some((t) => touchesThorn(t, x, 7.7, 3) || Math.abs(t.bx - x) < 2.5)) return false
  if ((!overCaps && world.caps.some((c) => Math.abs(c.x - x) < c.rx + 1.6)) || world.zones.some((z) => z.kind === "draft" && Math.abs(z.x - x) < z.rx + 1)) return false
  const sim = new Sim(structuredClone(world), { respawn: true })
  sim.placeAt(x, 7)
  for (let i = 0; i < 12; i++) sim.step(true)
  return sim.mode === "swing" && (sim.anchor?.x ?? 0) > x + 1
}

type Point = { readonly x: number; readonly y: number }

function flight(world: World, seed: number): { falls: number; path: Point[] } | null {
  const sim = new Sim(structuredClone(world), { respawn: true })
  const press = steady(seed)
  const path: Point[] = []
  for (let i = 0; i < LIMIT_S * TICK_HZ; i++) {
    sim.step(press(sim))
    if (sim.mode === "air" && sim.vx > 0) path.push({ x: sim.x, y: sim.y })
    if (sim.mode === "done") return { falls: sim.falls, path }
  }
  return null
}

/** Three drops where flights went: the highest reach of the first third, the lowest dip of the second, the highest of the last. */
function drops(paths: readonly Point[]): Drop[] | null {
  const out: Drop[] = []
  for (let i = 0; i < 3; i++) {
    const from = 14 + ((LENGTH - 24) / 3) * i
    const here = paths.filter((p) => p.x > from + 6 && p.x < from + (LENGTH - 24) / 3 - 6 && p.y > 3 && p.y < 21)
    const best = here.sort((a, b) => (i === 1 ? a.y - b.y : b.y - a.y))[0]
    if (!best) return null
    out.push({ x: best.x, y: best.y, index: i, taken: false })
  }
  return out
}

/** The garden of a day. Ask for a fresh one each time it is flown: a run changes it. */
export function tonight(day: string, ways: readonly Way[] = [], special: Special | null = null): World {
  // Some nights are gentle and some bolder.
  for (let k = 0; k < 60; k++) {
    const seed = seedOf(`${day}:${k}`)
    const world = lay(seed, ways, 0.12 + (seed % 5) * 0.08, special)
    if (!world) continue
    const flights = [1, 2, 3].map((n) => flight(world, n))
    if (flights.some((f) => f === null || f.falls > 2)) continue
    const three = drops(flights.flatMap((f) => f?.path ?? []))
    if (!three) continue
    world.drops.push(...three)
    return world
  }
  throw new Error(`no garden could be laid for ${day}`)
}
