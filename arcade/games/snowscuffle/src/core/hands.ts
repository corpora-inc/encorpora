// The game as `playChildren` (arcade/parts/children) plays it: all that a hand
// can do in a third of a second, what a child who looks would do, and the
// cheapest tricks there are for hands that do not.

import type { Mind, Play } from "../../../../parts/children/index.ts"
import { Rng } from "../../../../parts/rng/index.ts"
import { standAim } from "./kids.ts"
import { armed, DT, GIVE, PACK, Scuffle, type Setup, SPOTS, there, type V } from "./sim.ts"

const EACH_S = 0.36
export const ROUND_MOVES = Math.ceil(64 / EACH_S) + 4
const STANDS = [0, 1, 2] as const
type Stand = (typeof STANDS)[number]
export type Hand = "space" | "duck" | "wait" | `${"finger" | "mouse" | "big"} ${Stand}`
/** `finger`: a tap at who stands there, that wanders as fingers do; `mouse`: a click, the mouse lying still; `big`: held down there till the ball is big. Most moments a hand does nothing: about a press a second, the pace that suits one that does not look. */
const HANDS: readonly Hand[] = ["space", ...STANDS.flatMap((i) => [`finger ${i}`, `mouse ${i}`, `big ${i}`] as const), "duck", ...Array.from({ length: 16 }, () => "wait" as const)]

/** `arm`: one is back over there, as anybody can see. */
export type Hands = Play<Hand> & { readonly arm: () => boolean }
export function handsOf(setup: Setup, seed: number): Hands {
  const s = new Scuffle(setup)
  const wander = new Rng(seed ^ 0x51f)
  let since = 9
  // Space throws where the keys were first set: at whoever was there.
  let keyed: number | null = null
  const stand = (i: Stand, off = 0): V => ({ x: SPOTS[i].x + wander.range(-off, off), y: SPOTS[i].y + 12 + wander.range(-off, off) })
  const act = (hand: Hand): void => {
    if (hand === "wait") return
    if (hand === "duck") {
      s.duck()
      return
    }
    if (hand === "space") {
      keyed ??= (s.rivals.find((o) => o.up > 0.5) ?? s.rivals[0])?.spot ?? 0
      s.pack()
      s.hurl(s.bend(standAim(keyed, s.wind), GIVE.keys))
      return
    }
    const [how, at] = hand.split(" ") as ["finger" | "mouse" | "big", string]
    const held = s.packing
    s.pack()
    if (how === "big" && (!held || s.packed < PACK[1] - 0.05)) return
    since = 0
    s.toss(stand(Number(at) as Stand, how === "mouse" ? 0 : 4))
  }
  return {
    arm: () => s.rivals.some(armed),
    moves: () => (s.over === null ? HANDS : []),
    play: (hand) => {
      act(hand)
      for (let t = 0; t < EACH_S && s.over === null; t += DT) s.step()
      since += EACH_S
    },
    outcome: () => ({ wins: s.over === 1 ? 1 : s.over === 3 ? 0.5 : 0, progress: Math.min(1, s.score / s.setup.goal), rewards: s.score }),
    // One is on its way: down. Else somebody is there: a throw at them, when the arm has rested. Else nothing.
    think: (rng) => {
      if (s.ducking && s.threatened) return "wait"
      if (s.balls.some((b) => !b.mine)) return "duck"
      const up = s.rivals.filter((r) => r.up > 0.5 && there(r))
      return up.length === 0 || since < 0.9 || s.pile < 1 ? "wait" : `finger ${rng.pick(up).spot}`
    },
  }
}

/** Round and round the three stands, a tap every so many moments; `duck`: down at each third, or whenever an arm goes back. */
const round = (every: number, duck: "never" | "third" | "arms") => (): Mind<Hand> => {
  let step = 0
  let n = 0
  return (play) => {
    if (duck === "arms" && (play as Hands).arm()) return "duck"
    if (step++ % every !== 0) return "wait"
    n += 1
    return duck === "third" && n % 3 === 0 ? "duck" : `finger ${(n % 3) as Stand}`
  }
}
const oneBig = (): Mind<Hand> => {
  let n = 0
  return () => `big ${(Math.floor(n++ / 5) % 3) as Stand}`
}
/** From as fast as it goes to an easy pace: 0.36, 1.1, 1.4 and 2.2 seconds. */
export const TRICKS: Readonly<Record<string, () => Mind<Hand>>> = {
  ...Object.fromEntries([1, 3, 4, 6].map((every) => [`in turn, ${(every * EACH_S).toFixed(1)} s`, round(every, "never")])),
  "in turn and duck, 1.1 s": round(3, "third"),
  "in turn and duck, 2.2 s": round(6, "third"),
  "in turn, down at an arm, 1.1 s": round(3, "arms"),
  "in turn, down at an arm, 1.4 s": round(4, "arms"),
  "in turn, down at an arm, 2.2 s": round(6, "arms"),
  "big ones in turn": oneBig,
  "big at the middle, down at an arm": () => (play) => ((play as Hands).arm() ? "duck" : "big 1"),
  "a mouse left lying": () => () => "mouse 1",
}
