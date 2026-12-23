// What a crash, an opening gate, a shut one and a finish look like: each a
// way of flying out and a set of colours, a dozen pairs of them, and none
// again until the others have been.

import { P, type ParticleKind, type Particles } from "./particles.ts"

export type Show = { readonly way: number; readonly set: number }
/** Every pair of `ways` and `sets`. */
export const pairs = (ways: number, sets: number): readonly Show[] => Array.from({ length: ways * sets }, (_, i) => ({ way: i % ways, set: Math.floor(i / ways) }))

export const CRASHES = pairs(4, 3)
export const OPENS = pairs(4, 3)
/** A shut gate moves: how the bar goes, and what comes off it. */
export const SHUTS = pairs(4, 3)
export const FINISHES = pairs(4, 3)

const STARS = ["#ffd23f", "#fff1a8", "#ffffff"]
const PARTY: readonly (readonly string[])[] = [
  ["#ff5a7a", "#ffd23f", "#5cf2d0", "#7fa8ff", "#ff9a3c", "#ffffff"],
  ["#ffd23f", "#fff1a8", "#ff9a3c", "#ffffff"],
  ["#5cf2d0", "#7fa8ff", "#c08aff", "#ffffff"],
]
/** What flies off in a crash: soft puffs, bright stars, bits of road. */
const BITS: readonly { readonly kind: ParticleKind; readonly size: number; readonly colors: readonly string[] }[] = [
  { kind: P.puff, size: 0.35, colors: ["#ffffff"] },
  { kind: P.star, size: 0.34, colors: STARS },
  { kind: P.confetti, size: 0.26, colors: ["#b7bccb", "#ffd23f", "#7a8196"] },
]

const spread = (i: number, n: number) => (i + Math.random() * 0.6) / n

export function crashShow(particles: Particles, show: Show, x: number, y: number): void {
  const bits = BITS[show.set] as (typeof BITS)[number]
  const n = 16
  for (let i = 0; i < n; i++) {
    const u = spread(i, n)
    // All round, a fountain, a ring along the ground, a spiral.
    const [angle, speed] = [
      [u * Math.PI * 2, 1.5 + Math.random() * 3],
      [Math.PI * (0.25 + 0.5 * u), 5 + Math.random() * 3],
      [u < 0.5 ? 0.1 : Math.PI - 0.1, 2 + 9 * Math.abs(u - 0.5) + Math.random()],
      [u * Math.PI * 4, 1 + u * 5],
    ][show.way] as [number, number]
    particles.spawn(bits.kind, x, y + 0.3, Math.cos(angle) * speed, Math.sin(angle) * speed, 0.6 + Math.random() * 0.4, bits.size, bits.colors[i % bits.colors.length] as string)
  }
  if (show.set > 0) for (let i = 0; i < 5; i++) particles.spawn(P.puff, x, y + 0.2, (Math.random() - 0.5) * 3, Math.random() * 2, 0.5, 0.3, "#ffffff")
}

export function openShow(particles: Particles, show: Show, x: number, y: number): void {
  const colors = PARTY[show.set] as readonly string[]
  const n = 22
  for (let i = 0; i < n; i++) {
    const u = spread(i, n)
    // Off the lamp all round, up along the bar, two wings, a shower.
    const [dx, dy, vx, vy] = [
      [0, 4, Math.cos(u * 6.283) * 5, Math.sin(u * 6.283) * 5 + 2],
      [0, 1 + 3 * u, (Math.random() - 0.5) * 2, 6 + 3 * u],
      [0, 3.4, (i % 2 === 0 ? 1 : -1) * (2 + 6 * u), 3 + 4 * u],
      [(u - 0.5) * 6, 5.4, (Math.random() - 0.5) * 2, 1],
    ][show.way] as [number, number, number, number]
    particles.spawn(i % 3 === 0 ? P.star : P.confetti, x + dx, y + dy, vx, vy, 1 + Math.random() * 0.6, 0.28, colors[i % colors.length] as string)
  }
}

/** A shut gate: a puff off the bar's tip. The bar itself moves by `barAngle`. */
export function shutShow(particles: Particles, show: Show, x: number, y: number): void {
  const [kind, color] = [[P.puff, "#ffffff"], [P.star, "#ffd23f"], [P.puff, "#ffd9a8"]][show.set] as [ParticleKind, string]
  for (let i = 0; i < 7; i++) particles.spawn(kind, x - 1.3 + Math.random() * 0.5, y + 1.1, -1 - Math.random() * 3, (Math.random() - 0.3) * 4, 0.5, 0.26, color)
}

/** How far the bar of a shut gate is from level, in radians, `age` seconds after it turned a buggy back: a spring, a shiver, a nod, a slow wag. */
export function barAngle(show: Show, age: number): number {
  if (age > 1.4) return 0
  const [size, rate, fade] = [[0.5, 18, 3.5], [0.16, 46, 3], [0.36, 9, 2.6], [0.24, 13, 1.8]][show.way] as [number, number, number]
  return Math.sin(age * rate) * size * Math.exp(-age * fade)
}

/** At the flag: `x`, `y` the middle of the arch's foot. Everything goes up and stays about the arch. */
export function finishShow(particles: Particles, show: Show, x: number, y: number, calm: boolean): void {
  const colors = PARTY[show.set] as readonly string[]
  // Calm, the particles are thinned again as they are thrown: about half of these are seen.
  const n = calm ? 48 : 72
  for (let i = 0; i < n; i++) {
    const side = i % 2 === 0 ? -1 : 1
    const u = spread(i, n)
    // Fans from both posts, crossed cannons from the ground, a shower off the banner, a ring round the arch.
    const [dx, dy, vx, vy] = [
      [side * 1.9, 4.4, side * (0.5 + Math.random() * 3), 4 + Math.random() * 6],
      [side * 2.6, 0.4, -side * (2 + Math.random() * 3), 8 + Math.random() * 7],
      [(u - 0.5) * 4.4, 4.9, (Math.random() - 0.5) * 3, 2 + Math.random() * 4],
      [Math.cos(u * 6.283) * 1.2, 2.6 + Math.sin(u * 6.283) * 1.2, Math.cos(u * 6.283) * 6, 2 + Math.sin(u * 6.283) * 6],
    ][show.way] as [number, number, number, number]
    particles.spawn(i % 5 === 0 ? P.star : P.confetti, x + dx, y + dy, vx, vy, 1.6 + Math.random() * 1.2, 0.28, colors[i % colors.length] as string)
  }
}
