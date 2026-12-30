// The nine who play on the other side of the trellis. Each has a strength
// (what it notices, how far it looks, how many positions it may weigh) and a
// manner (what it likes). `tools/ladder.ts` plays them against each other and
// against simulated children, and writes `measured.json`; the tests hold the
// ladder to its order.

import { colOf, DROP, kindOf, moveOf, other, POP, type Position } from "./board.ts"
import { Rng } from "./rng.ts"
import { PROVEN, Search } from "./search.ts"

export type AnimalId = "nodkin" | "pipwick" | "mumble" | "bristlenub" | "thumpkin" | "hazelnip" | "brockle" | "russetail" | "hoolow"

export type Mind = {
  /** Chances of noticing a row it could finish now, and one it should stop. */
  readonly win: number
  readonly stop: number
  /** The same for slanting rows, as a share of the above. */
  readonly slant: number
  /** Chance of noticing three straight up a column: anybody sees a tower. Easing touches it less than the rest, so what gets past a sleepy animal still has to be thought of. */
  readonly tower: number
  /** Chance of noticing that a drop hands over the place above it. */
  readonly care: number
  readonly depth: number
  readonly nodes: number
  /** How loosely it picks among good moves. */
  readonly loose: number
  readonly farsight: boolean
}

export type Manner = "sleepy" | "copycat" | "digger" | "guard" | "racer" | "hoarder" | "patient" | "trickster" | "sage"

export type Animal = {
  readonly id: AnimalId
  readonly name: string
  readonly kind: string
  /** One line for its card. */
  readonly about: string
  readonly manner: Manner
  readonly mind: Mind
}

export const ANIMALS: readonly Animal[] = [
  {
    id: "nodkin",
    name: "Nodkin",
    kind: "dormouse",
    about: "Half asleep. Forgets to look.",
    manner: "sleepy",
    mind: { win: 0.6, stop: 0.22, slant: 0.5, tower: 0.5, care: 0.1, depth: 0, nodes: 0, loose: 26, farsight: false },
  },
  {
    id: "pipwick",
    name: "Pipwick",
    kind: "wren",
    about: "Lands next to wherever you just played.",
    manner: "copycat",
    mind: { win: 0.85, stop: 0.55, slant: 0.7, tower: 0.7, care: 0.3, depth: 0, nodes: 0, loose: 12, farsight: false },
  },
  {
    id: "mumble",
    name: "Mumble",
    kind: "mole",
    about: "Digs low. Can't make out slanting rows.",
    manner: "digger",
    mind: { win: 1, stop: 0.92, slant: 0.2, tower: 0.95, care: 0.6, depth: 1, nodes: 400, loose: 9, farsight: false },
  },
  {
    id: "bristlenub",
    name: "Bristlenub",
    kind: "hedgehog",
    about: "Guards everything. Slow to pounce.",
    manner: "guard",
    mind: { win: 0.96, stop: 0.99, slant: 0.92, tower: 0.99, care: 0.9, depth: 1, nodes: 800, loose: 7, farsight: false },
  },
  {
    id: "thumpkin",
    name: "Thumpkin",
    kind: "rabbit",
    about: "Quick on its feet, always attacking.",
    manner: "racer",
    mind: { win: 1, stop: 1, slant: 0.97, tower: 1, care: 1, depth: 2, nodes: 2_000, loose: 4, farsight: false },
  },
  {
    id: "hazelnip",
    name: "Hazeltuft",
    kind: "squirrel",
    about: "Saves the middle for later.",
    manner: "hoarder",
    mind: { win: 1, stop: 1, slant: 1, tower: 1, care: 1, depth: 4, nodes: 6_000, loose: 2.5, farsight: false },
  },
  {
    id: "brockle",
    name: "Brockle",
    kind: "badger",
    about: "In no hurry. Counts the empty places.",
    manner: "patient",
    mind: { win: 1, stop: 1, slant: 1, tower: 1, care: 1, depth: 6, nodes: 24_000, loose: 1.5, farsight: true },
  },
  {
    id: "russetail",
    name: "Russetail",
    kind: "fox",
    about: "Sets two traps at once.",
    manner: "trickster",
    mind: { win: 1, stop: 1, slant: 1, tower: 1, care: 1, depth: 9, nodes: 90_000, loose: 1, farsight: true },
  },
  {
    id: "hoolow",
    name: "Hoolow",
    kind: "owl",
    about: "Has seen this orchard for a hundred autumns.",
    manner: "sage",
    mind: { win: 1, stop: 1, slant: 1, tower: 1, care: 1, depth: 40, nodes: 420_000, loose: 0.4, farsight: true },
  },
]

export const animalOf = (id: string): Animal | null => ANIMALS.find((a) => a.id === id) ?? null

/** A number that is usually small and sometimes not. */
const wobble = (rng: Rng) => rng.next() + rng.next() + rng.next() - 1.5

/** Moves that finish a row for the side to move, right now. */
export function winningMoves(p: Position): number[] {
  const me = p.turn
  const out = p.winsNow(me).map((c) => moveOf(c, DROP))
  if (p.rules.pop) {
    for (const move of p.legal()) {
      if (kindOf(move) !== POP) continue
      p.make(move)
      if (p.full[me] > 0) out.push(move)
      p.unmake(move)
    }
  }
  return out
}

const UP = 1
const SLANT = 4

/** Losses in a row after which an animal is as easy as it gets. */
export const EASIEST = 8
/** More than any count of losses: for one game, when nothing has gone well for a while, one of the first four can hardly keep its eyes open. */
export const DROWSY = 200

/**
 * A mind after so many losses in a row to it. The first four, who miss things
 * anyway, miss a little more after each of the first three. The deeper ones
 * are themselves for two games; then they look less far, and begin to miss
 * things, a little more each time. Towers too, a little: how much was set so
 * that a child who keeps losing wins as often as before towers were made plain
 * to see (ease.test.ts), while dropping in one column over and over does not.
 */
export function eased(mind: Mind, losses: number): Mind {
  if (mind.depth <= 1) {
    const steps = losses >= DROWSY ? 4 : Math.min(3, losses)
    return { ...mind, win: mind.win * (1 - steps * 0.2), stop: mind.stop * (1 - steps * 0.22), slant: mind.slant * (1 - steps * 0.22), tower: mind.tower * (1 - Math.min(3, steps) * 0.13) }
  }
  const k = Math.max(0, Math.min(EASIEST, losses) - 2) / (EASIEST - 2)
  if (k === 0) return mind
  return {
    ...mind,
    win: mind.win * (1 - 0.3 * k),
    stop: mind.stop * (1 - 0.5 * k),
    slant: mind.slant * (1 - 0.35 * k),
    tower: mind.tower * (1 - 0.55 * k),
    care: mind.care * (1 - 0.65 * k),
    depth: Math.max(1, Math.round(Math.min(mind.depth, 9) * (1 - k))),
    nodes: Math.max(400, Math.round(Math.min(mind.nodes, 90_000) * (1 - k) ** 2)),
    loose: mind.loose + 12 * k,
    farsight: mind.farsight && k < 0.5,
  }
}

/** What an animal likes, on top of what is good: small numbers, in the evaluation's own units. */
function liking(manner: Manner, p: Position, move: number): number {
  const c = colOf(move)
  const r = p.height[c] as number
  const last = p.moves.at(-1)
  const own = p.moves.at(-2)
  switch (manner) {
    case "sleepy":
      return own !== undefined && colOf(own) === c ? 9 : 0
    case "copycat":
      return last !== undefined ? 6 - 3 * Math.abs(Math.abs(colOf(last) - c) - 1) : 0
    case "digger":
      return -2.5 * r
    case "racer": {
      const cell = p.landing(c)
      return kindOf(move) === DROP && cell >= 0 ? reach(p, cell) : 0
    }
    case "hoarder":
      return p.moves.length < 8 && Math.abs(c - (p.w - 1) / 2) < 1 ? 1 : 0
    default:
      return 0
  }
}

/** How much a fruit here would build of one's own. */
function reach(p: Position, cell: number): number {
  const before = p.value
  const me = p.turn
  p.make(moveOf(Math.floor(cell / p.h), DROP))
  const after = p.value
  p.unmake(moveOf(Math.floor(cell / p.h), DROP))
  return (me === 0 ? after - before : before - after) * 0.15
}

/**
 * One turn of an animal's thought. `step(quota)` weighs up to that many
 * positions and says whether it has made up its mind; then `move` is its move.
 *
 * `ease` (games lost to it in a row) makes any animal a little sleepier for a
 * child who keeps losing to it: see `eased`.
 */
export class Thinker {
  move = -1
  private search: Search | null = null
  private readonly p: Position
  private readonly manner: Manner
  private readonly mind: Mind
  private readonly rng: Rng
  private readonly started: number

  constructor(position: Position, animal: Animal, seed: number, ease = 0) {
    this.p = position.clone()
    this.manner = animal.manner
    this.mind = eased(animal.mind, ease)
    this.rng = new Rng((seed ^ Math.imul(position.moves.length + 1, 0x9e3779b1)) >>> 0)
    this.started = position.moves.length
    this.begin()
  }

  get done(): boolean {
    return this.move >= 0
  }

  /** The column its eyes are on. */
  get looking(): number {
    if (this.move >= 0) return colOf(this.move)
    return this.search ? colOf(this.search.considering) : Math.floor(this.p.w / 2)
  }

  private begin(): void {
    const { p, rng, mind } = this
    let list = p.legal()
    if (list.length === 0) throw new Error("plumrow: asked to think with no move to make")
    const notices = (chance: number, slantOnly: boolean) => rng.next() < chance * (slantOnly ? mind.slant : 1)

    const wins = winningMoves(p)
    if (wins.length > 0) {
      const slantOnly = wins.every((m) => kindOf(m) === DROP && p.threatDirs(p.turn, p.landing(colOf(m))) === SLANT)
      if (notices(mind.win, slantOnly)) {
        this.move = rng.pick(wins)
        return
      }
      const rest = list.filter((m) => !wins.includes(m))
      if (rest.length > 0) list = rest
    }

    const foe = other(p.turn)
    const danger = p.winsNow(foe)
    let blind = false
    if (danger.length > 0) {
      const slantOnly = danger.every((c) => p.threatDirs(foe, p.landing(c)) === SLANT)
      const tower = danger.some((c) => (p.threatDirs(foe, p.landing(c)) & UP) !== 0)
      if (notices(tower ? Math.max(mind.tower, mind.stop) : mind.stop, slantOnly)) {
        // With pulling there may be a better answer than a block: let the search say.
        const blocks = danger.map((c) => moveOf(c, DROP))
        if (!p.rules.pop || mind.depth < 2) list = blocks
      } else blind = true
    }
    if (!blind) {
      const safe = list.filter((m) => {
        if (kindOf(m) !== DROP) return true
        const cell = p.landing(colOf(m))
        const above = cell + 1
        if (above % p.h === 0) return true
        return (p.threats[foe][above] as number) === 0 || rng.next() >= mind.care
      })
      if (safe.length > 0) list = safe
    }
    // The wild fruit is kept for a good moment: an unready animal seldom thinks of it.
    if (mind.depth < 2 && rng.next() < 0.85) {
      const plain = list.filter((m) => kindOf(m) !== 2)
      if (plain.length > 0) list = plain
    }

    if (list.length === 1) {
      this.move = list[0] as number
      return
    }
    if (mind.depth === 0 || blind) {
      this.settle(list.map((move) => ({ move, score: this.glance(move) })))
      return
    }
    this.search = new Search(p, { depth: mind.depth, nodes: mind.nodes, margin: Math.ceil(mind.loose * 3 + 6), farsight: mind.farsight, only: list })
  }

  /** What a move looks like at first sight. */
  private glance(move: number): number {
    const me = this.p.turn
    this.p.make(move)
    const v = this.p.value
    this.p.unmake(move)
    return (me === 0 ? v : -v) * 0.5
  }

  step(quota: number): boolean {
    if (this.move >= 0) return true
    const s = this.search
    if (!s) return true
    if (!s.step(quota)) return false
    this.settle(s.scores)
    return true
  }

  /** Make up its mind with what it has seen so far. */
  decide(): void {
    if (this.move < 0 && this.search) this.settle(this.search.scores)
  }

  finish(): number {
    while (!this.step(1 << 20)) {
      // Carrying on.
    }
    return this.move
  }

  private settle(scores: readonly { move: number; score: number }[]): void {
    const { rng, p, mind, manner } = this
    // The strongest vary their openings a little, and nothing else.
    const loose = mind.loose + (this.started < 4 && mind.depth > 6 ? 1.5 : 0)
    let best = -Infinity
    for (const { move, score } of scores) {
      const proven = Math.abs(score) >= PROVEN
      const v = score + (proven ? 0 : liking(manner, p, move) + wobble(rng) * loose)
      if (v > best) {
        best = v
        this.move = move
      }
    }
  }
}
