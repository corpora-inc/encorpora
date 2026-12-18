/**
 * The effects budget. A pulse that kills forty creatures in one frame used to
 * start forty sprays at once, and the frame's quads quadrupled: on a weak GPU
 * (a school Chromebook, or software drawing) that frame stuttered. Now a frame
 * may start only so many particles, and only so many may live, both from the
 * quality tier the governor holds. When many creatures die in one frame the
 * budget goes on one bloom per cluster of deaths — fewer, larger, brighter —
 * so a pack kill is still the big moment it was.
 *
 * Pure: no DOM, no renderer. `game.ts` spends it.
 */

import type { Tier } from "../core/tiers.ts"

export type FxBudget = {
  /** Particles a frame may start. */
  readonly perFrame: number
  /** Particles that may be alive at once. */
  readonly live: number
  /** Of `perFrame`, what hit sparks and trails may not touch: it is the deaths'. */
  readonly reserve: number
}

/** Particles a frame may start at a particle scale of 1. */
const PER_FRAME = 150

export function fxBudget(tier: Pick<Tier, "particleScale" | "maxParticles">): FxBudget {
  const perFrame = Math.round(PER_FRAME * tier.particleScale)
  return { perFrame, live: tier.maxParticles, reserve: Math.round(perFrame * 0.5) }
}

/** One ordinary creature's death this frame. */
export type Death = {
  readonly x: number
  readonly y: number
  readonly r: number
  readonly g: number
  readonly b: number
  readonly radius: number
}

/** The deaths of one patch of water this frame, drawn as one bloom. */
export type Bloom = {
  readonly x: number
  readonly y: number
  readonly r: number
  readonly g: number
  readonly b: number
  readonly count: number
  /** The largest creature's radius. */
  readonly radius: number
}

/** World units: deaths nearer than about this share one bloom. */
export const CLUSTER_CELL = 150

/**
 * Deaths gathered by patch of water: one bloom per occupied cell, at the
 * deaths' centre, in their mean colour. Order follows first appearance.
 */
export function clusterDeaths(deaths: readonly Death[], cell = CLUSTER_CELL): Bloom[] {
  const cells = new Map<string, { x: number; y: number; r: number; g: number; b: number; n: number; radius: number }>()
  for (const d of deaths) {
    const key = `${Math.floor(d.x / cell)}:${Math.floor(d.y / cell)}`
    const c = cells.get(key)
    if (c) {
      c.x += d.x; c.y += d.y; c.r += d.r; c.g += d.g; c.b += d.b; c.n++
      c.radius = Math.max(c.radius, d.radius)
    } else {
      cells.set(key, { x: d.x, y: d.y, r: d.r, g: d.g, b: d.b, n: 1, radius: d.radius })
    }
  }
  return [...cells.values()].map((c) => ({
    x: c.x / c.n, y: c.y / c.n, r: c.r / c.n, g: c.g / c.n, b: c.b / c.n, count: c.n, radius: c.radius,
  }))
}

/**
 * The particles each bloom gets from what the frame has left: shares weighted
 * by the square root of its deaths (a pack of 16 is a bigger moment than one,
 * not sixteen times the spray), every bloom at least `floor` while the budget
 * lasts, and never more in all than `left`.
 */
export function shareBudget(blooms: readonly Bloom[], left: number, floor = 4): number[] {
  if (blooms.length === 0 || left <= 0) return blooms.map(() => 0)
  const weights = blooms.map((b) => Math.sqrt(b.count))
  const total = weights.reduce((a, w) => a + w, 0)
  const shares = weights.map((w) => Math.max(floor, Math.floor((left * w) / total)))
  // The floors may overspend a small budget: take back from the largest first.
  let over = shares.reduce((a, s) => a + s, 0) - left
  const byShare = shares.map((s, i) => [s, i] as const).sort((a, b) => b[0] - a[0])
  for (let k = 0; over > 0; k = (k + 1) % byShare.length) {
    const i = byShare[k]?.[1] ?? 0
    if ((shares[i] ?? 0) > 0) {
      shares[i] = (shares[i] ?? 0) - 1
      over--
    }
  }
  return shares
}

/** How a bloom of `count` deaths grows: size and speed of its particles, the flash ring's reach. */
export function bloomScale(count: number): { readonly size: number; readonly speed: number; readonly ring: number } {
  const s = Math.sqrt(count)
  return { size: Math.min(2.6, 1 + 0.3 * s), speed: Math.min(2.2, 1 + 0.2 * s), ring: 70 + 34 * s }
}
