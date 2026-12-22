// The birds on the other side: how each one plays, and three simulated
// children to measure them by. A manner is a lopsided taste; how well it is
// carried out is the dial (arcade/parts/search). None of them looks at
// anything a child cannot see, and each errs as its manner would.

import { choose, rival, Search, type Skill, skillAt } from "../../../../parts/search/index.ts"
import { Match, type Opponent, type Result, type Side } from "../../../../parts/turns/index.ts"
import { stream } from "../../../../parts/rng/index.ts"
import { emptyLeft, type GardenId, rulesOf, type State, type Taste, UNIT, WISE } from "./board.ts"

export type RivalId = "pud" | "crumb" | "wicket" | "rosehip" | "bossun" | "tansy" | "quill" | "soot"
export type Rival = {
  readonly id: RivalId
  readonly name: string
  readonly kind: string
  /** What a child will see it do. */
  readonly manner: string
  readonly taste: Taste
  readonly dial: number
  /** How often it just hops somewhere, where that is its manner and not the dial's. */
  readonly slip?: number
  /** From this many empty perches it counts to the end; 0 never. */
  readonly counts: number
  readonly pace: readonly [number, number]
}
/** As far as any of them looks: a phone thinks this through while the last bird is still turning. */
const BEST = { depth: 5, nodes: 2_400 }

export const RIVALS: readonly Rival[] = [
  { id: "pud", name: "Pud", kind: "duckling", manner: "splashes down where nobody is", taste: { birds: -8, room: 0, safe: -20, beside: 0 }, dial: 0, slip: 0.3, counts: 0, pace: [0.5, 0.5] },
  { id: "crumb", name: "Crumb", kind: "sparrow", manner: "grabs as many as it can", taste: { birds: 10, room: 0, safe: 0, beside: 0 }, dial: 0.22, counts: 0, pace: [0.35, 0.4] },
  { id: "wicket", name: "Wicket", kind: "wagtail", manner: "runs for the corners, by any road", taste: { birds: 7, room: 0, safe: 70, beside: 0 }, dial: 0.3, counts: 0, pace: [0.4, 0.4] },
  { id: "rosehip", name: "Rosehip", kind: "robin", manner: "likes plenty of places to go", taste: { birds: 3, room: 10, safe: 20, beside: 0 }, dial: 0.44, counts: 0, pace: [0.5, 0.5] },
  { id: "bossun", name: "Bossun", kind: "magpie", manner: "keeps what cannot be taken", taste: { birds: 3, room: 3, safe: 110, beside: 25 }, dial: 0.64, counts: 5, pace: [0.5, 0.6] },
  { id: "tansy", name: "Tansy", kind: "hen", manner: "takes few, and waits", taste: { birds: -2, room: 10, safe: 70, beside: 25 }, dial: 0.58, counts: 6, pace: [0.7, 0.6] },
  { id: "quill", name: "Quill", kind: "heron", manner: "stands still and looks far", taste: WISE, dial: 0.84, counts: 8, pace: [0.9, 0.7] },
  { id: "soot", name: "Soot", kind: "raven", manner: "remembers every garden", taste: WISE, dial: 1, counts: 9, pace: [0.8, 0.6] },
]
export const rivalOf = (id: RivalId): Rival => RIVALS.find((r) => r.id === id) as Rival

/** The bird, sitting down to a match in this garden. */
export function opponent(id: RivalId, garden: GardenId): Opponent<State, number> {
  const r = rivalOf(id)
  const rules = rulesOf(garden, r.taste)
  const dialled = skillAt(r.dial, BEST, UNIT)
  const skill = r.slip === undefined ? dialled : { ...dialled, slip: r.slip }
  const usual = rival(rules, { skill, unit: UNIT, pace: r.pace })
  // Near the end a careful bird counts on its fingers: further, not better behaved.
  const late = rival(rules, { skill: { ...skill, depth: 12, nodes: BEST.nodes * 2, slip: 0 }, unit: UNIT, pace: r.pace })
  return { ...usual, mind: (s, about) => {
    // Pud cannot be easier than it is: a wandering mind would play it better.
    const ease = r.dial === 0 ? 0 : about.ease
    return (emptyLeft(s) <= r.counts - ease ? late : usual).mind(s, { ...about, ease })
  } }
}
/** What the hint looks through: more than any of them, and it makes no mistake. */
export const HINT = { depth: 14, nodes: 12_000 } as const

// ─── Children, simulated ─────────────────────────────────────────────────────

export type ChildId = "mindless" | "careless" | "middle" | "careful"
type Child = { readonly taste: Taste; readonly skill: Skill }
export const CHILDREN: Readonly<Record<ChildId, Child>> = {
  // Taps whatever is lit.
  mindless: { taste: { birds: 0, room: 0, safe: 0, beside: 0 }, skill: { depth: 1, nodes: 60, blur: 0, slip: 1 } },
  // Six, chattering: likes to see many turn, and one time in four just taps.
  careless: { taste: { birds: 10, room: 0, safe: 12, beside: 0 }, skill: { depth: 1, nodes: 60, blur: 14, slip: 0.25 } },
  // Ten: knows a corner is good, looks at the reply.
  middle: { taste: { birds: 6, room: 2, safe: 60, beside: 8 }, skill: { depth: 2, nodes: 400, blur: 9, slip: 0.05 } },
  // Thirteen, and means it.
  careful: { taste: { birds: 2, room: 8, safe: 90, beside: 28 }, skill: { depth: 3, nodes: 700, blur: 4, slip: 0 } },
}
/** The move this child makes; `n` keeps one turn's chance from the next's. */
export function childMove(who: ChildId, garden: GardenId, s: State, seed: number, n: number): number {
  const { taste, skill } = CHILDREN[who]
  const search = new Search(rulesOf(garden, taste), s, { depth: skill.depth, nodes: skill.nodes, margin: skill.blur * 3 }).finish()
  return choose(search.scores, skill, stream(seed, `child ${n}`))
}
/** A match played out, by the game's own rules and clock. */
export function playOut(of: { readonly rival: RivalId; readonly garden: GardenId; readonly seed: number; readonly side: Side; readonly ease: number; readonly child: ChildId }): Match<State, number> {
  const match = new Match(rulesOf(of.garden), opponent(of.rival, of.garden), of)
  while (match.over === null) {
    if (match.mine) match.play(childMove(of.child, of.garden, match.state, of.seed, match.moves.length))
    else match.tick(10, 60_000)
  }
  return match
}
export const wonBy = (over: Result | null, side: Side): "won" | "lost" | "draw" => (over === side ? "won" : over === "draw" ? "draw" : "lost")
