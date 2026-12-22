// A child's hundred sessions, from dives measured in the real game
// (measured.json) and counted by the game's own rules and save.

import { type Dive, divers, freshDeep, lanterns, recordDive, trails } from "../../../../dynawalla/games/horde/src/game/deep.ts"
import { freshProgress, recordRun, unlocked } from "../../../../dynawalla/games/horde/src/game/progress.ts"
import { guardianOf, isOpen, KINDS, nextStage, WATERS } from "../../../../dynawalla/games/horde/src/game/waters.ts"
import { type Career, simulate } from "../../../parts/career/index.ts"
import measured from "./measured.json" with { type: "json" }

export type Child = "careless" | "middling" | "careful"
type Cell = { child: string; water: number; depth: number; cleared: number; seconds: number; wished: number; level: number; lit: Record<string, number | undefined> }
const CELLS = measured as Cell[]

/** A session: ten minutes, of which a dive takes its own length and about half a minute of cards and cards read. */
const SESSION = 600
const BETWEEN = 35

const seeded = (seed: number) => () => {
  seed = (seed * 48271) % 2147483647
  return seed / 2147483647
}

/** What a dive is like: between the two depths measured, and on past them, down to a small chance that never goes. */
export function like(child: Child, water: number, depth: number): Cell {
  const [a, b] = CELLS.filter((c) => c.child === child && c.water === water).sort((x, y) => x.depth - y.depth) as [Cell, Cell]
  const k = Math.min(3, (depth - a.depth) / (b.depth - a.depth))
  const mix = (x: number, y: number, least: number, most: number) => Math.min(most, Math.max(least, x + (y - x) * k))
  const kinds = new Set([...Object.keys(a.lit), ...Object.keys(b.lit)])
  return {
    child, water, depth,
    // Past what was measured it is always harder, whatever four dives happened to say.
    cleared: Math.max(0.04, mix(a.cleared, b.cleared, 0.04, 0.95) - 0.05 * Math.max(0, depth - b.depth)),
    seconds: mix(a.seconds, b.seconds, 25, 300), wished: mix(a.wished, b.wished, 0.08, 0.9), level: mix(a.level, b.level, 2, 40),
    lit: Object.fromEntries([...kinds].map((key) => [key, mix(a.lit[key] ?? 0, b.lit[key] ?? 0, 0, 5000)])),
  }
}

export async function career(child: Child, sessions = 100, seed = 11): Promise<Career> {
  const rng = seeded(seed)
  let progress = { ...freshProgress(), deep: freshDeep() }
  return simulate({
    sessions,
    play: () => {
      for (let left = SESSION; left > 40; ) {
        const { water, depth } = nextStage(progress.deep.cleared, progress.deep.tries)
        const c = like(child, water, depth)
        const luck = 0.6 + rng() * 0.8
        const seconds = Math.min(left, c.seconds * luck)
        const cleared = seconds > 60 && rng() < c.cleared
        const guardian = guardianOf({ water, depth })
        const own = WATERS[water]?.guardian
        const lit = Object.fromEntries(Object.entries(c.lit).map(([k, n]) => {
          const many = (n ?? 0) * (seconds / c.seconds)
          // A part of a creature is a chance of one.
          if (k === own && own !== guardian) return [k, 0]
          return [k, k === guardian ? (cleared ? Math.max(1, Math.round(many)) : 0) : Math.floor(many + rng())]
        }))
        if (cleared) lit[guardian] ??= 1
        const dive: Dive = { water, depth, seconds, cleared, wish: rng() < c.wished, lit }
        const slain = Object.values(lit).reduce((x, n) => x + n, 0)
        const run = recordRun(progress, { slain, seconds, level: c.level }).progress
        progress = { ...run, deep: recordDive(progress.deep, dive).deep }
        left -= seconds + BETWEEN
      }
    },
    had: () => {
      const d = progress.deep
      return {
        water: WATERS.filter((_, i) => isOpen(d.cleared, i)).map((w) => w.id),
        depth: d.cleared.flatMap((n, i) => Array.from({ length: n }, (_, k) => `${WATERS[i]?.id}:${k + 1}`)),
        creature: KINDS.filter((k) => (d.lit[k.key] ?? 0) > 0).map((k) => k.key),
        lantern: KINDS.flatMap((k) => Array.from({ length: Math.max(0, lanterns(k.key, d.lit[k.key] ?? 0) - 1) }, (_, n) => `${k.key}:${n + 2}`)),
        light: unlocked(progress),
        diver: divers(d).map((x) => x.id),
        trail: trails(d).map((x) => x.id),
      }
    },
  })
}
