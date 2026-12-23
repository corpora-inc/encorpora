// The game as `playChildren` (arcade/parts/children) plays it: all that a hand
// can do in a third of a second, and what a child who looks would do.

import type { Play } from "../../../../parts/children/index.ts"
import { Rng } from "../../../../parts/rng/index.ts"
import { bodyOf, DT, HAND, lob, PACK, Scuffle, type Setup, SPOTS, type V } from "./sim.ts"

const EACH_S = 0.36
export const ROUND_MOVES = Math.ceil(64 / EACH_S) + 4
const STANDS = [0, 1, 2] as const
type Stand = (typeof STANDS)[number]
export type Hand = "space" | "duck" | "wait" | `${"finger" | "mouse" | "big"} ${Stand}`
/** `finger`: a tap at who stands there, that wanders as fingers do; `mouse`: a click, the mouse lying still; `big`: held down there till the ball is big. */
const HANDS: readonly Hand[] = ["space", ...STANDS.flatMap((i) => [`finger ${i}`, `mouse ${i}`, `big ${i}`] as const), "duck", "wait"]

export function handsOf(setup: Setup, seed: number): Play<Hand> {
  const s = new Scuffle(setup)
  const wander = new Rng(seed ^ 0x51f)
  let since = 9
  // Space throws where the keys were first set: at whoever was up.
  let keyed: V | null = null
  const stand = (i: Stand, off = 0): V => ({ x: SPOTS[i].x + wander.range(-off, off), y: SPOTS[i].y + 12 + wander.range(-off, off) })
  const act = (hand: Hand): void => {
    if (hand === "wait") return
    if (hand === "duck") {
      s.duck()
      return
    }
    if (hand === "space") {
      const r = s.rivals.find((o) => o.up > 0.5) ?? s.rivals[0]
      keyed ??= r ? lob(HAND, bodyOf(r), 1.2, s.wind) : { x: 40, y: 40 }
      s.pack()
      s.hurl(s.bend(keyed))
      return
    }
    const [how, at] = hand.split(" ") as ["finger" | "mouse" | "big", string]
    const i = Number(at) as Stand
    const held = s.packing
    s.pack()
    if (how === "big" && (!held || s.packed < PACK[1] - 0.05)) return
    since = 0
    s.toss(stand(i, how === "mouse" ? 0 : 4))
  }
  return {
    moves: () => (s.over === null ? HANDS : []),
    play: (hand) => {
      act(hand)
      for (let t = 0; t < EACH_S && s.over === null; t += DT) s.step()
      since += EACH_S
    },
    outcome: () => ({ wins: s.over === 1 ? 1 : s.over === 3 ? 0.5 : 0, progress: Math.min(1, s.score / s.setup.goal), rewards: s.score }),
    // An arm is back, or one is on its way: down. Else somebody is up: a throw at them, when the arm has rested. Else nothing.
    think: (rng) => {
      if (s.threatened) return s.ducking ? "wait" : "duck"
      const up = s.rivals.filter((r) => r.up > 0.5 && r.doing !== "snowy")
      if (up.length === 0 || since < 0.9 || s.pile < 1) return "wait"
      return `finger ${rng.pick(up).spot}`
    },
  }
}
