// Tonight's garden: a new course every night, the same all night, from the
// date. It is laid by the endless grower, given lily pads and a lantern, and
// then flown by simulated children: a night they cannot fly is laid again.
// Its three moon drops hang where those flights went, so all can be taken.

import { EndlessGrower, emptyWorld, type Way } from "./endless.ts"
import { steady } from "./pilot.ts"
import { Sim, TICK_HZ, touchesThorn } from "./sim.ts"
import type { Drop, World } from "./world.ts"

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

function lay(seed: number, ways: readonly Way[], even: number): World | null {
  const grown = emptyWorld()
  new EndlessGrower(seed, { ways, even }).grow(grown, LENGTH + 40)
  const last = grown.anchors.findLast((a) => a.x <= LENGTH && a.kind === "still")
  if (!last) return null
  const end = last.x + 12
  const within = <T extends { x: number }>(list: T[], to: number) => list.filter((o) => o.x < to)
  const world: World = {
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
  for (const want of [LENGTH / 3, (LENGTH * 2) / 3]) {
    const spot = world.anchors
      .map((a) => a.x + 4)
      .filter((x) => Math.abs(x - want) < 32 && padFits(world, x))
      .sort((a, b) => Math.abs(a - want) - Math.abs(b - want))[0]
    if (spot === undefined) return null
    world.perches.push({ x: spot, y: 7, lit: false })
  }
  return world
}

/** A pad here is clear of everything, and one press from it catches a bloom ahead. */
function padFits(world: World, x: number): boolean {
  if (world.thorns.some((t) => touchesThorn(t, x, 7.7, 3) || Math.abs(t.bx - x) < 2.5)) return false
  if (world.caps.some((c) => Math.abs(c.x - x) < c.rx + 1.6) || world.zones.some((z) => Math.abs(z.x - x) < z.rx + 1)) return false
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
export function tonight(day: string, ways: readonly Way[] = []): World {
  // Some nights are gentle and some bolder.
  for (let k = 0; k < 60; k++) {
    const seed = seedOf(`${day}:${k}`)
    const world = lay(seed, ways, 0.12 + (seed % 5) * 0.08)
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
