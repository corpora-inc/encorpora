// The game playing itself (`settings.pilot`): a bot at the level of a middling
// child. It watches the lowest star it can still reach, looks again a few
// times a second, aims a little off, and now and then follows the wrong one.
// It only says where to steer; the game steers with it as with a finger.

import { BASKET_Y, type World } from "./world.ts"

export type Pilot = {
  /** Where to steer to now, 0 to 1. */
  steer(world: World, dt: number): number
}

/** Seconds between looks. */
const LOOK = 0.22
/** How far off the aim is, at most. */
const OFF = 0.07
/** How often it follows a star other than the most urgent one. */
const ASTRAY = 0.03

export function createPilot(random: () => number): Pilot {
  let wait = 0
  let target = 0.5
  return {
    steer(world, dt) {
      wait -= dt
      if (wait > 0) return target
      wait = LOOK * (0.7 + random() * 0.6)
      const falling = world.stars.filter((star) => star.y < BASKET_Y).sort((a, b) => (BASKET_Y - a.y) / a.speed - (BASKET_Y - b.y) / b.speed)
      const star = random() < ASTRAY ? falling.at(-1) : falling[0]
      if (star) target = Math.min(1, Math.max(0, star.x + (random() * 2 - 1) * OFF))
      return target
    },
  }
}
