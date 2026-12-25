// A wall as the shared simulated children play it (arcade/parts/children): with
// the keys, a tenth of a second at a time. For the tests and the README's table.

import type { Mind, Play } from "../../../../parts/children/index.ts"
import type { Rng } from "../../../../parts/rng/index.ts"
import { CHILDREN, Follower } from "./players.ts"
import { HZ, Round, type RoundSpec } from "./round.ts"

/** What a thumb does: rest, lean on an arrow, or tap. */
export type Press = "rest" | "left" | "right" | "tap"
const PRESSES: readonly Press[] = ["rest", "left", "right", "tap"]
/** The hat's pace on a held arrow, units a second (`KEY_PACE` in the app, once it is up to speed). */
const PACE = 150
const TICK = 4
/** Presses in a second. */
export const perSecond = HZ / TICK
/** A hand with no thought in it keeps to one thing for a fifth of a second. */
export const HOLD = Math.round(perSecond * 0.2)
/** Longer than the careful child takes over any wall. */
export const MOST = perSecond * 240

export function asPlay(spec: RoundSpec, seed: number): Play<Press> {
  const round = new Round(spec)
  const blocks = Math.max(1, round.left)
  // The careful child's eye, late and a little off; the hand is the keys.
  const eye = new Follower(CHILDREN.careful, seed)
  let to = round.cloud
  let tap = false
  const seen = Object.create(round, { steer: { value: (x: number) => { to = x } }, throw: { value: () => { tap = true } } }) as Round
  return {
    moves: () => (round.over ? [] : PRESSES),
    play: (press) => {
      if (press === "tap") round.throw()
      for (let i = 0; i < TICK && !round.over; i++) {
        round.nudge(press === "left" ? -PACE / HZ : press === "right" ? PACE / HZ : 0)
        round.step()
      }
      round.told.length = 0
    },
    think: () => {
      tap = false
      eye.update(seen, TICK / HZ)
      if (tap) return "tap"
      const off = to - round.cloud
      return Math.abs(off) < 2.6 ? "rest" : off < 0 ? "left" : "right"
    },
    outcome: () => ({ wins: round.over === "clear" ? 1 : 0, progress: 1 - round.left / blocks, rewards: round.over === "clear" ? round.buns : 0 }),
  }
}
/** The cheapest trick there is: one side to the other and back, tapping. */
export const TO_AND_FRO: (rng: Rng) => Mind<Press> = () => {
  let n = 0
  return () => {
    n += 1
    return n % 30 === 0 ? "tap" : Math.floor(n / 17) % 2 === 0 ? "left" : "right"
  }
}
