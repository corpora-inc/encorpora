// The rules. Doors on a hillside, a picture behind each; open two (or three)
// alike in one turn and they move in together. Pure and deterministic from a
// seed; the picture and the time belong to the view.
//
// What is counted is a *slip*: opening a wrong door when a door you, or your
// friend, had already opened held the one you wanted; or opening the very same
// doors together that were seen not to match, after the first time. Looking somewhere new is never a
// slip, so luck does not decide the daisies. A glimpse (the good morning at
// the start, Nod's yawn, a gust) does not count as having looked.

import { choose, type Near, type Pic, type SetId } from "./pictures.ts"
import { Rng } from "../../../../parts/rng/index.ts"

export type Twists = {
  /** After every so many turns, doors trade places: two of them, or three in a ring. */
  readonly swap?: { readonly every: number; readonly size: 2 | 3 }
  /** After every so many turns, a gust blows two doors open for a moment. */
  readonly gust?: number
  /** The first room of a turn goes dark after a moment. */
  readonly night?: boolean
  /** One of each pair stands in the light behind: only a shadow shows. Never with threes, nor with sets told apart by their marks. */
  readonly shadow?: boolean
}

export type Setup = {
  readonly cells: number
  readonly group: 2 | 3
  readonly set: SetId
  readonly near: Near
  readonly twists: Twists
  /** Seconds of good morning at the start: every door open. */
  readonly hello: number
  readonly seed: number
  /** Lanterns to begin with: each slip puts one out. `null`: slips only cost daisies. */
  readonly lanterns: number | null
  /** Played in turns with a friend. */
  readonly versus: boolean
  /** By moonlight daisies ask for more: fewer slips are let by. */
  readonly strict?: boolean
  /** Dealt smaller for a child finding hills long (`gentler`): more slips are let by for two daisies. */
  readonly eased?: true
  /** The picture this hill is named for, by its place in the set: always one of those dealt. */
  readonly star?: number
}

/** What the hill does after a turn. */
export type Stir = { readonly kind: "swap"; readonly cards: readonly number[] } | { readonly kind: "gust"; readonly cards: readonly number[]; /** The wind holds these open until someone knocks. */ readonly stay?: boolean }

export type Turned = {
  readonly card: number
  readonly pic: Pic
  readonly by: 0 | 1
  /** more: the turn goes on. match: these move in together. miss: they close again. */
  readonly kind: "more" | "match" | "miss"
  /** Every door of this turn, in the order opened. */
  readonly cards: readonly number[]
  readonly slip: boolean
  /**
   * A miss alone that opened only doors met before, whose match is behind one
   * not met yet: so a new door is the way on. `same`: these very doors were
   * opened together before; `met`: each was, but not together.
   */
  readonly again: "same" | "met" | null
  readonly stirs: readonly Stir[]
  readonly over: Over | null
  /** Whose turn it is now. */
  readonly turn: 0 | 1
}

export type Over = "done" | "dark"

export type GameData = {
  at: number[]
  done: number[]
  seen: number[]
  turns: number
  slips: number
  streak: number
  bestStreak: number
  lanterns: number | null
  scores: [number, number]
  turn: 0 | 1
  relit: boolean
  naps: number
  dry: number
  helped: number
  rng: number
  /** Times Nod was woken. */
  woken?: number
  /** Every door was shown again, on coming back. */
  looked?: boolean
  winds?: number
  /** The mark of a hill dealt gently, beside the one in its `Ref`: a page from before that mark drops the other, and stores this as it came. */
  gentle?: number
  /** Whose hill it is, where the pictures are of things: the same to its end, whatever is asked for since. */
  host?: number
  parted?: number[]
  told?: number
  /** Which card the child last saw at each cell, where a trade of places was not yet shown. */
  shown?: number[]
}

/** A kept game, if it is whole: every door somewhere, each in play or home. Whether it fits its hill, `restore` says. */
export function readGame(v: unknown): GameData | null {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return null
  const d = v as Record<string, unknown>
  const at = d["at"]
  const n = Array.isArray(at) ? at.length : 0
  const whole = (x: unknown, max: number): x is number[] => Array.isArray(x) && x.length === n && x.every((i) => Number.isInteger(i) && i >= 0 && i <= max)
  if (n === 0 || !whole(at, n - 1) || !whole(d["done"], 2) || !whole(d["seen"], 1)) return null
  const { shown, ...game } = d
  return { ...game, ...(whole(shown, n - 1) && new Set(shown).size === n ? { shown } : {}) } as GameData
}

/** Matches Nod sleeps through before he can be woken again. */
export const NAP = 4
/** So many misses back, the same doors are the same doors; before that, anyone may have forgotten. */
export const PARTED = 40
/** Times on a hill the same doors may be opened together again before it costs a petal: the first is only told. */
export const GRACE = 1
/** Doors opened together, as one number, in whatever order. */
const together = (cards: readonly number[]) => [...cards].sort((a, b) => a - b).reduce((n, c) => n * 64 + c + 1, 0)
const apart = (key: number): number[] => (key <= 0 ? [] : [...apart(Math.floor((key - 1) / 64)), (key - 1) % 64])

export class Game {
  readonly setup: Setup
  /** The picture of each card (two or three cards share one). */
  readonly pics: readonly Pic[]
  readonly mateOf: readonly number[]
  /** Where each card is, and which card is where. */
  readonly at: number[]
  readonly cardAt: number[]
  /** 0: in play. 1: moved in by you. 2: by your friend. */
  readonly done: number[]
  readonly seen: boolean[]
  open: number[] = []
  turns = 0
  slips = 0
  streak = 0
  bestStreak = 0
  lanterns: number | null
  scores: [number, number] = [0, 0]
  turn: 0 | 1 = 0
  relit = false
  /** Matches until Nod can be woken: 0 is awake enough. */
  naps = 0
  /** Times Nod was woken on this hill. */
  woken = 0
  /** Come back to on another day, when every door is shown again: fair, and not from memory alone. */
  looked = false
  /** Turns since the last match. */
  dry = 0
  /** How much the wind helps: up with each kind gust, down with each match. More, and it comes sooner, then holds the doors open. */
  helped = 0
  /** Doors the wind is holding open. */
  held: number[] = []
  over: Over | null = null
  /** Whether this turn has opened a door not looked behind before. */
  private fresh = false
  /** The doors of the last misses, each a turn's together, the latest last. */
  private parted: number[] = []
  /** Times the same doors were opened together again. */
  told = 0
  /** Kind gusts so far: the wind has shown a whole pair. */
  winds = 0
  private readonly rng: Rng

  constructor(setup: Setup) {
    if (setup.cells % setup.group !== 0) throw new Error(`${setup.cells} doors do not part into ${setup.group}s`)
    this.setup = setup
    this.rng = new Rng(setup.seed)
    const kinds = setup.cells / setup.group
    const pics = choose(setup.set, kinds, setup.near, this.rng, setup.twists.shadow === true)
    if (setup.star !== undefined && !pics.some((p) => p.i === setup.star)) pics[0] = { ...(pics[0] as Pic), i: setup.star }
    this.pics = Array.from({ length: setup.cells }, (_, c) => pics[Math.floor(c / setup.group)] as Pic)
    this.mateOf = Array.from({ length: setup.cells }, (_, c) => Math.floor(c / setup.group))
    this.cardAt = this.rng.shuffle(Array.from({ length: setup.cells }, (_, c) => c))
    this.at = new Array<number>(setup.cells).fill(0)
    this.cardAt.forEach((card, cell) => {
      this.at[card] = cell
    })
    this.done = new Array<number>(setup.cells).fill(0)
    this.seen = new Array<boolean>(setup.cells).fill(false)
    this.lanterns = setup.lanterns
  }

  get groups(): number {
    return this.setup.cells / this.setup.group
  }
  /** Pairs (or threes) moved in. */
  get found(): number {
    let n = 0
    for (const d of this.done) if (d > 0) n += 1
    return n / this.setup.group
  }
  get left(): number {
    return this.groups - this.found
  }

  canOpen(card: number): boolean {
    return this.over === null && card >= 0 && card < this.done.length && this.done[card] === 0 && !this.open.includes(card)
  }

  /** Cards still in play and closed. */
  closed(): number[] {
    const out: number[] = []
    for (let c = 0; c < this.done.length; c++) if (this.done[c] === 0 && !this.open.includes(c)) out.push(c)
    return out
  }

  openDoor(card: number): Turned | null {
    if (!this.canOpen(card)) return null
    const by = this.turn
    const pic = this.pics[card] as Pic
    const first = this.open[0]
    const wanted = first === undefined ? null : (this.mateOf[first] as number)
    // Could it have been known? Judged before this door counts as seen.
    const known = wanted !== null && this.closed().some((c) => this.mateOf[c] === wanted && this.seen[c] === true)
    // Or was there nothing to learn: every door of the turn one already looked behind?
    if (first === undefined) this.fresh = this.seen[card] !== true
    else if (this.seen[card] !== true) this.fresh = true
    this.open.push(card)
    this.seen[card] = true
    const cards = [...this.open]
    if (wanted === null || (this.mateOf[card] === wanted && cards.length < this.setup.group)) {
      return { card, pic, by, kind: "more", cards, slip: false, again: null, stirs: [], over: null, turn: this.turn }
    }
    this.open = []
    this.turns += 1
    if (this.mateOf[card] === wanted) {
      for (const c of cards) this.done[c] = by + 1
      this.scores[by] += 1
      this.streak += 1
      this.dry = 0
      if (by === 0 && this.helped > 0) this.helped -= 1
      this.held = []
      this.bestStreak = Math.max(this.bestStreak, by === 0 ? this.streak : 0)
      if (this.naps > 0) this.naps -= 1
      if (this.left === 0) this.over = "done"
      return { card, pic, by, kind: "match", cards, slip: false, again: null, stirs: this.stir(cards), over: this.over, turn: this.turn }
    }
    this.streak = 0
    this.dry += 1
    // The same doors together again teach nothing, and the wind comes all the same: so that is a slip too.
    // Not on a walk or with a friend, where no wind blows a pair open and nothing comes of it.
    const key = together(cards)
    const same = this.parted.includes(key)
    this.parted = [...this.parted.filter((k) => k !== key), key].slice(-PARTED)
    const again = by === 1 || this.setup.versus || this.fresh || known ? null : same ? "same" : "met"
    if (again === "same") this.told += 1
    const slip = by === 0 && (known || (again === "same" && this.told > GRACE && this.lanterns === null))
    if (slip) {
      this.slips += 1
      if (this.lanterns !== null) {
        this.lanterns -= 1
        if (this.lanterns <= 0) this.over = "dark"
      }
    }
    if (this.setup.versus) this.turn = by === 0 ? 1 : 0
    return { card, pic, by, kind: "miss", cards, slip, again, stirs: this.stir(cards), over: this.over, turn: this.turn }
  }

  /** The hill's own doings, due after some turns. Never the doors just opened. */
  private stir(just: readonly number[]): Stir[] {
    if (this.over) return []
    const out: Stir[] = []
    const { swap, gust } = this.setup.twists
    const free = () => this.closed().filter((c) => !just.includes(c))
    if (swap && this.turns % swap.every === 0) {
      // Doors already looked behind, if there are any: a swap no one could notice is no fun.
      const list = this.rng.shuffle(free()).sort((a, b) => Number(this.seen[b]) - Number(this.seen[a]))
      if (list.length > swap.size) {
        const ring = list.slice(0, swap.size)
        const cells = ring.map((c) => this.at[c] as number)
        ring.forEach((c, i) => {
          const cell = cells[(i + 1) % cells.length] as number
          this.at[c] = cell
          this.cardAt[cell] = c
        })
        // Other faces behind those doors now.
        this.parted = this.parted.filter((k) => !apart(k).some((c) => ring.includes(c)))
        out.push({ kind: "swap", cards: ring })
      }
    }
    // A long while with no match, played for daisies only: the wind is kind, and shows a whole group.
    if (!this.setup.versus && this.lanterns === null && this.held.length === 0 && this.dry >= Math.max(2, Math.min(7, 4 + Math.ceil(this.left / 3)) - this.helped * 3)) {
      const kind = this.mateOf[this.rng.pick(free().length > 0 ? free() : this.closed())]
      const cards = this.closed().filter((c) => this.mateOf[c] === kind)
      this.dry = 0
      this.helped += 1
      this.winds += 1
      const stay = this.helped >= 3
      if (stay) this.held = cards
      out.push(stay ? { kind: "gust", cards, stay } : { kind: "gust", cards })
    } else if (gust && this.turns % gust === 0) {
      const list = this.rng.shuffle(free())
      if (list.length > 3) out.push({ kind: "gust", cards: list.slice(0, 2) })
    }
    return out
  }

  get canWake(): boolean {
    return this.over === null && this.naps === 0 && !this.setup.versus && this.closed().length > 0
  }

  /** Nod yawns and four doors blow open: always a whole pair among them, the open door's mate first. */
  wake(): number[] {
    if (!this.canWake) return []
    const closed = this.rng.shuffle(this.closed())
    const first = this.open[0]
    const kind = first !== undefined ? (this.mateOf[first] as number) : (this.mateOf[closed[0] as number] as number)
    const show = closed.filter((c) => this.mateOf[c] === kind)
    for (const c of closed) {
      if (show.length >= Math.min(closed.length, 4)) break
      if (!show.includes(c)) show.push(c)
    }
    this.naps = NAP
    this.woken += 1
    return this.rng.shuffle(show)
  }

  /** Lanterns out, and then lit again: the walk goes on. */
  relight(lanterns: number): void {
    if (this.over !== "dark") return
    this.over = null
    this.relit = true
    this.lanterns = lanterns
  }

  toData(): GameData {
    return {
      at: [...this.at],
      done: [...this.done],
      seen: this.seen.map(Number),
      turns: this.turns,
      slips: this.slips,
      streak: this.streak,
      bestStreak: this.bestStreak,
      lanterns: this.lanterns,
      scores: [...this.scores],
      turn: this.turn,
      relit: this.relit,
      naps: this.naps,
      dry: this.dry,
      helped: this.helped,
      rng: this.rng.state,
      woken: this.woken,
      looked: this.looked,
      winds: this.winds,
      parted: [...this.parted],
      told: this.told,
    }
  }

  /** Another day, or another game since: what was seen then is not held against anyone now. */
  forget(): void {
    this.seen.fill(false)
    this.parted = []
    this.told = 0
  }

  /** Put a kept game back. False, and nothing changed, if it does not fit this hill. */
  restore(data: unknown): boolean {
    if (typeof data !== "object" || data === null) return false
    const d = data as Record<string, unknown>
    const n = this.setup.cells
    const list = (v: unknown, max: number): number[] | null => (Array.isArray(v) && v.length === n && v.every((x) => Number.isInteger(x) && x >= 0 && x <= max) ? (v as number[]) : null)
    const at = list(d["at"], n - 1)
    const done = list(d["done"], 2)
    const seen = list(d["seen"], 1)
    if (!at || !done || !seen || new Set(at).size !== n) return false
    for (let c = 0; c < n; c += this.setup.group) for (let k = 1; k < this.setup.group; k++) if (done[c] !== done[c + k]) return false
    if (done.every((x) => x > 0)) return false
    const int = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0)
    if (this.setup.lanterns !== null && int(d["lanterns"]) < 1) return false
    at.forEach((cell, card) => {
      this.at[card] = cell
      this.cardAt[cell] = card
      this.done[card] = done[card] as number
      this.seen[card] = seen[card] === 1
    })
    this.turns = int(d["turns"])
    this.slips = int(d["slips"])
    this.streak = int(d["streak"])
    this.bestStreak = int(d["bestStreak"])
    this.lanterns = this.setup.lanterns === null ? null : Math.min(9, int(d["lanterns"]))
    const mine = done.filter((x) => x === 1).length / this.setup.group
    this.scores = [mine, this.found - mine]
    this.turn = this.setup.versus && d["turn"] === 1 ? 1 : 0
    this.relit = d["relit"] === true
    this.naps = Math.min(NAP, int(d["naps"]))
    this.dry = int(d["dry"])
    this.helped = Math.min(3, int(d["helped"]))
    this.held = []
    this.woken = int(d["woken"])
    this.looked = d["looked"] === true
    this.winds = int(d["winds"])
    const parted = d["parted"]
    this.parted = Array.isArray(parted) ? parted.filter((k): k is number => Number.isInteger(k) && k > 0).slice(-PARTED) : []
    this.told = int(d["told"])
    this.rng.state = int(d["rng"]) >>> 0
    this.open = []
    this.over = null
    return true
  }
}
