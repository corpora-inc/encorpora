// Star Catch's rules, with no DOM, no canvas and no clock of its own: the
// view calls `step` with the frame's seconds. Sizes are fractions of the play
// area, so the rules do not change with the screen.

export const MISSES_ALLOWED = 3
export const BASKET_WIDTH = 0.22
export const BASKET_Y = 0.88
/** Seconds between stars at the start of a round, and at its end. */
export const SPAWN_START = 0.8
export const SPAWN_END = 0.45

export type Star = { x: number; y: number; speed: number }

export type World = {
  /** Seconds the round has run. */
  t: number
  roundSeconds: number
  basket: number
  /** Where the child is steering the basket to. */
  target: number
  stars: Star[]
  caught: number
  missed: number
  untilSpawn: number
  magnet: boolean
  wide: boolean
  /** Set when the round is over: the time ran out, or too many stars fell. */
  ending: "finished" | "missed" | null
  random: () => number
}

/** A small seeded generator, so a round can be replayed in a test. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), a | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function newWorld(options: { roundSeconds: number; magnet: boolean; wide: boolean; random: () => number }): World {
  return {
    t: 0,
    roundSeconds: options.roundSeconds,
    basket: 0.5,
    target: 0.5,
    stars: [],
    caught: 0,
    missed: 0,
    untilSpawn: 0.3,
    magnet: options.magnet,
    wide: options.wide,
    ending: null,
    random: options.random,
  }
}

export const basketWidth = (world: World) => (world.wide ? BASKET_WIDTH * 1.5 : BASKET_WIDTH)

/** Advance the round by `dt` seconds. Returns what happened, for sound. */
export function step(world: World, dt: number): { caught: number; missed: number } {
  const events = { caught: 0, missed: 0 }
  if (world.ending) return events
  world.t += dt

  // The basket eases toward where it is steered, fast enough to feel direct.
  world.basket += (world.target - world.basket) * Math.min(1, dt * 14)
  world.basket = Math.min(1, Math.max(0, world.basket))

  world.untilSpawn -= dt
  if (world.untilSpawn <= 0) {
    const progress = Math.min(1, world.t / world.roundSeconds)
    world.untilSpawn = SPAWN_START + (SPAWN_END - SPAWN_START) * progress
    world.stars.push({ x: 0.08 + world.random() * 0.84, y: -0.05, speed: 0.28 + world.random() * 0.12 + progress * 0.12 })
  }

  const half = basketWidth(world) / 2
  const kept: Star[] = []
  for (const star of world.stars) {
    star.y += star.speed * dt
    if (world.magnet) star.x += (world.basket - star.x) * Math.min(1, dt * 1.2)
    if (star.y >= BASKET_Y && star.y - star.speed * dt < BASKET_Y && Math.abs(star.x - world.basket) <= half) {
      world.caught += 1
      events.caught += 1
    } else if (star.y > 1.05) {
      world.missed += 1
      events.missed += 1
    } else {
      kept.push(star)
    }
  }
  world.stars = kept

  if (world.missed >= MISSES_ALLOWED) world.ending = "missed"
  else if (world.t >= world.roundSeconds) world.ending = "finished"
  return events
}

/** A revive: the round goes on with no misses counted and the sky cleared. */
export function revive(world: World): void {
  world.missed = 0
  world.stars = []
  world.ending = null
  world.untilSpawn = 0.6
}
