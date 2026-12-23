// The birds on the other side: how each one plays, and three simulated
// children to measure them by. A manner is a lopsided taste; how well it is
// carried out is the dial (arcade/parts/search). None of them looks at
// anything a child cannot see, and each errs as its manner would.

import { choose, PROVEN, rival, Search, type Skill, skillAt } from "../../../../parts/search/index.ts"
import { Match, type Opponent, type Result, type Side, type Thinker } from "../../../../parts/turns/index.ts"
import { stream } from "../../../../parts/rng/index.ts"
import { deal, emptyLeft, type GardenId, place, rulesOf, seat, type State, type Taste, turning, UNIT } from "./board.ts"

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
  { id: "pud", name: "Pud", kind: "duckling", manner: "takes as few as it can, and stays off the corners", taste: { birds: -8, room: 0, safe: -20, beside: 0 }, dial: 0, slip: 0.3, counts: 0, pace: [0.5, 0.5] },
  { id: "crumb", name: "Crumb", kind: "sparrow", manner: "grabs as many as it can", taste: { birds: 10, room: 0, safe: 0, beside: 0 }, dial: 0.22, counts: 0, pace: [0.35, 0.4] },
  { id: "wicket", name: "Wicket", kind: "wagtail", manner: "runs for the corners, by any road", taste: { birds: 2, room: 3, safe: 70, beside: 0 }, dial: 0.3, counts: 0, pace: [0.4, 0.4] },
  { id: "rosehip", name: "Rosehip", kind: "robin", manner: "likes plenty of places to go", taste: { birds: 3, room: 10, safe: 20, beside: 0 }, dial: 0.44, counts: 0, pace: [0.5, 0.5] },
  { id: "bossun", name: "Bossun", kind: "magpie", manner: "keeps what cannot be taken", taste: { birds: 7, room: 0, safe: 110, beside: 25 }, dial: 0.64, counts: 5, pace: [0.5, 0.6] },
  { id: "tansy", name: "Tansy", kind: "hen", manner: "takes few, and waits", taste: { birds: -14, room: 6, safe: 45, beside: 20 }, dial: 0.7, counts: 6, pace: [0.7, 0.6] },
  { id: "quill", name: "Quill", kind: "heron", manner: "waits for the places nobody can take back", taste: { birds: -5, room: 3, safe: 130, beside: 55 }, dial: 0.9, counts: 8, pace: [0.9, 0.7] },
  { id: "soot", name: "Soot", kind: "raven", manner: "shuts doors, until you have nowhere to land", taste: { birds: -4, room: 26, safe: 55, beside: 12 }, dial: 1, counts: 9, pace: [0.8, 0.6] },
]
export const rivalOf = (id: RivalId): Rival => RIVALS.find((r) => r.id === id) as Rival

/** The bird, sitting down to a match in this garden. */
export function opponent(id: RivalId, garden: GardenId): Opponent<State, number> {
  const r = rivalOf(id)
  // A riddle is answered to its end, whoever sets it, or the answer would not be one.
  if (garden === "riddle") return rival(rulesOf(garden), { skill: { depth: 12, nodes: 6_000, blur: 0, slip: 0 }, unit: UNIT, pace: r.pace })
  const rules = rulesOf(garden, r.taste)
  const dialled = skillAt(r.dial, BEST, UNIT)
  const skill = r.slip === undefined ? dialled : { ...dialled, slip: r.slip }
  const usual = rival(rules, { skill, unit: UNIT, pace: r.pace })
  // Near the end a careful bird counts on its fingers: further, not better behaved.
  const late = rival(rules, { skill: { ...skill, depth: 12, nodes: BEST.nodes * 2, slip: 0 }, unit: UNIT, pace: r.pace })
  const sure = rival(rules, { skill: { ...skill, slip: 0, blur: 0 }, unit: UNIT, pace: r.pace })
  return { ...usual, mind: (s, about) => {
    // Pud plays to take little. To be easier it does so more surely; a mind that wanders would play it better.
    if (r.dial === 0) return (about.ease > 1 ? sure : usual).mind(s, { ...about, ease: 0 })
    return (emptyLeft(s) <= r.counts - about.ease ? late : usual).mind(s, about)
  } }
}

// ─── A hint ──────────────────────────────────────────────────────────────────

/** To the end: a hint is given only where the match can be counted out while a child waits. */
const TO_THE_END = { depth: 20, nodes: 120_000, margin: Number.POSITIVE_INFINITY } as const
/** Among places that end alike, which is the plainer. */
const GLANCE = { depth: 4, nodes: 3_000, margin: Number.POSITIVE_INFINITY } as const
const small = (s: State) => s.board.perches.length <= 16
/** Places lit at once, at most. */
const LIT = 3
/** How many a match has: one in a small tower, where the child lands five times or so, two in a large one. */
export const hintsIn = (s: State): number => (small(s) ? 1 : 2)
/**
 * A small tower's are there from the child's first bird. A large one's wait for
 * its last ten places: from there they are counted and true. Earlier they
 * were only judged, and on some towers a careful child who asked won less
 * often than one who did not (tools/hints.ts).
 */
export const hintsOpen = (s: State): boolean => emptyLeft(s) <= (small(s) ? 12 : 10)
/** How near they are, 0 at the first bird to 1 when they open. */
export const hintsNear = (s: State): number => {
  const from = s.board.perches.length - 4
  const to = small(s) ? 12 : 10
  return from <= to ? 1 : Math.max(0, Math.min(1, (from - emptyLeft(s)) / (from - to)))
}
/** The last birds are the child's own. */
const hintsShut = (s: State): boolean => emptyLeft(s) <= (small(s) ? 5 : 4)
/** How many are left to ask for, now or later in the match. */
export const hintsLeft = (s: State, given: number): number => (hintsShut(s) ? 0 : Math.max(0, hintsIn(s) - given))
export const canHint = (s: State, given: number): boolean => hintsLeft(s, given) > 0 && hintsOpen(s) && s.moves.length > 1
/** What a position is worth to whoever knows how it ends: won, shared, lost. */
const ending = (score: number) => (score >= PROVEN ? 1 : score <= -PROVEN ? -1 : 0)
export type Hint = Thinker<number> & {
  /** The places to light, best first. None, if the count was not finished: nothing is shown that is only guessed. */
  readonly places: () => readonly number[]
}
/**
 * A hint teaches; it does not play, and it never leads the wrong way. It lights
 * the good places, up to three, and the child chooses among them. The match is
 * counted to its end: no place is lit that gives a won match away, nor one that
 * looks a bird worse than the best. Where one place alone is good, that one is
 * lit: anything else would be a trap.
 */
export function hintFor(garden: GardenId, s: State): Hint {
  const end = new Search(rulesOf(garden), s, TO_THE_END)
  const look = new Search(rulesOf(garden), s, GLANCE)
  const places = () => {
    const known = new Map(end.scores.map((x) => [x.move, ending(x.score)]))
    const top = Math.max(...known.values())
    // The search stops, too, once every place is known to end the same way.
    if (!end.solved && top !== -1) return []
    const sound = look.scores.filter((x) => known.get(x.move) === top)
    const [best] = sound
    if (!best) return []
    return sound.filter((x) => x.score >= best.score - UNIT).slice(0, LIT).map((x) => x.move)
  }
  return {
    think: (ms, clock) => end.think(ms, clock) && look.think(ms, clock),
    decide: () => places()[0] ?? (s.moves[0] as number),
    places,
  }
}

/** Every position of a match, from its start: `Match` keeps them to itself. */
export function replay(match: Match<State, number>, garden: GardenId): State[] {
  const states = [deal(garden, match.seed)]
  for (const m of match.moves) states.push(place(states.at(-1) as State, m))
  return states
}

// ─── Whether a child is choosing ─────────────────────────────────────────────

/**
 * How well these moves were chosen, by what a child can see (how many turn, and
 * whether the place is safe): 0.5 is what tapping anything lit comes to, 1 the
 * most each time. A bird eases only for a child who is trying: easing is help,
 * and tapping without looking should not need any to get far.
 */
export function care(states: readonly State[], side: Side): number {
  const end = states.at(-1)
  return end ? looking(end, side).care : 0.5
}
/** The same up to here, and over how many landings. */
function looking(end: State, side: Side): { readonly care: number; readonly landings: number } {
  let sum = 0
  let n = 0
  for (let s: State = end; s.before; s = s.before) {
    const { last: deed, before } = s
    if (!deed || deed.side !== side || before.moves.length < 2) continue
    const worth = (cell: number) => turning(before, cell).turned.length + (before.board.safe[cell] ? 3 : 0)
    const mine = worth(deed.at)
    const all = before.moves.map(worth)
    sum += all.reduce((t, w) => t + (w < mine ? 1 : w === mine ? 0.5 : 0), -0.5) / (all.length - 1)
    n += 1
  }
  return { care: n === 0 ? 0.5 : sum / n, landings: n }
}
/** Above this, over a match, a child is choosing. */
export const TRYING = 0.62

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
/** The move this child makes; `n` keeps one turn's chance from the next's. `lit`: the places a hint shows, and it chooses among them. */
export function childMove(who: ChildId, garden: GardenId, s: State, seed: number, n: number, lit: readonly number[] = s.moves): number {
  const { taste, skill } = CHILDREN[who]
  const search = new Search(rulesOf(garden, taste), s, { depth: skill.depth, nodes: skill.nodes, margin: skill.blur * 3 }).finish()
  return choose(search.scores.filter((x) => lit.includes(x.move)), skill, stream(seed, `child ${n}`))
}
/** A match played out, by the game's own rules and clock. */
export function playOut(of: { readonly rival: RivalId; readonly garden: GardenId; readonly seed: number; readonly side: Side; readonly ease: number; readonly child: ChildId; /** It asks for a hint whenever there is one, and chooses among the places it lights. */ readonly asks?: boolean }): Match<State, number> {
  const match = new Match(rulesOf(of.garden), opponent(of.rival, of.garden), of)
  while (match.over === null) {
    if (match.mine && of.asks === true && canHint(match.state, match.hints)) {
      const hint = hintFor(of.garden, match.state)
      hint.think(60_000)
      match.hints += 1
      const lit = hint.places()
      match.play(childMove(of.child, of.garden, match.state, of.seed, match.moves.length, lit.length > 0 ? lit : undefined))
    } else if (match.mine) match.play(childMove(of.child, of.garden, match.state, of.seed, match.moves.length))
    else match.tick(10, 60_000)
  }
  return match
}
/** Take-backs that are nobody's business: a finger slips. */
const FREE_BACKS = 2
/** Whether a match was played with help: a hint, or more take-backs than that. */
export const helped = (match: Pick<Match<State, number>, "undone" | "hints">): boolean => match.hints > 0 || match.undone > FREE_BACKS
/** What a match came to, in eggs: one for winning, one for no help, one for winning by a quarter of the tower. */
export function eggsOf(match: Match<State, number>): number {
  const { counts, board } = match.state
  const by = counts[match.side] - counts[match.side === 0 ? 1 : 0]
  return wonBy(match.over, match.side) !== "won" ? 0 : 1 + (helped(match) ? 0 : 1) + (by >= board.perches.length / 4 ? 1 : 0)
}
export const wonBy = (over: Result | null, side: Side): "won" | "lost" | "draw" => (over === side ? "won" : over === "draw" ? "draw" : "lost")
/** The same matches played alone and with every hint: how many of `games` were won. */
export function hintTrial(at: { readonly rival: RivalId; readonly garden: GardenId }, child: ChildId, games: number): { readonly alone: number; readonly helped: number } {
  const won = (asks: boolean) => {
    let n = 0
    for (let seed = 1; seed <= games; seed++) {
      const side = seat(at.garden, seed)
      if (wonBy(playOut({ rival: at.rival, garden: at.garden, seed, side, ease: 0, child, asks }).over, side) === "won") n += 1
    }
    return n
  }
  return { alone: won(false), helped: won(true) }
}
