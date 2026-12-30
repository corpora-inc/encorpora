// The game's side of the kit, apart from the screens: the save and its store,
// rounds, the problems a run may offer, missions and rank, and the wardrobe's
// shop. No DOM here; seam.test.ts drives it against a fake Arcade in every
// configuration an adult can choose.
//
// Rules this keeps:
//   * The game is whole with points or problems off. Every piece of the
//     wardrobe is earned by play; points only open one sooner.
//   * A purchase is never lost. Where the host has a record of what was
//     bought, that record is what the child owns. Where it has none, the save
//     is stored after a spend until kept, and no spend is offered meanwhile.
//     No spend is offered where saves are not kept.
//   * Nothing is stored before the load resolves; the revision never goes down.
//   * Problems only at pauses: after a crash (carry on) and after a run (a
//     gift). One not answered goes quietly; an `unavailable` answer changes
//     nothing; nothing is reported after time-up.

import type { Arcade, Json, ProblemOutcome } from "../../../../kit/src/index.ts"
import { bankMission, checkLive, endRun, MAX_RANK, type Mission, multiplierOf, newMission, PER_RANK, type Reach, shownAfterRun, tire } from "../missions.ts"
import { emptySave, fitSave, joinSaves, learn, learnedMoves, MAX_HEADS, readSave, type SaveData } from "../save.ts"
import type { Move } from "../sim/physics.ts"
import type { Form } from "../sim/track.ts"
import type { World } from "../sim/world.ts"
import { ANIMALS, type AnimalId, type Earn, earned, formsAt, keyOf, landsAt, nextSurprise, type Prize, prizeOf, prizesAt, SHELF_BIT, PALS, type PalId, PAPERS, type PaperId, type Piece, type Progress, type Shelf, SHELVES, surpriseIsDue, TRAILS, type TrailId } from "../wardrobe.ts"

export type Offer = "revive" | "chest"

/** Runs between offers of a gift. */
export const GIFT_EVERY = 3

/** Tries again for an ordinary change the host did not keep. */
const KEEP_TRIES = 4

/** Waits between tries to keep a change, growing to the last. */
const KEEP_WAITS_MS = [500, 1000, 2000, 4000, 8000, 15000]

export type ShopItem = {
  readonly id: string
  readonly name: string
  /** Earned or bought. */
  readonly have: boolean
  readonly chosen: boolean
  /** What play earns it by; null for what every child starts with. */
  readonly earn: Earn | null
  /** The host's price, only where a spend could be offered now. */
  readonly price: number | null
  /** What a tap does. null: nothing yet (play earns it; the price shows when there is one). */
  readonly action: "choose" | "buy" | null
}

export type OfferAnswer = {
  readonly kind: Offer
  readonly outcome: ProblemOutcome
  /** Seconds the host added to the play clock; 0 for none. The host owns the amount. */
  readonly seconds: number
  /** A gift opened: a paper-plane start for the next run. */
  readonly gift: boolean
}

export type RunResult = {
  readonly score: number
  readonly distance: number
  readonly stars: number
  /** Further than any run before it (not the very first). The rank's multiplier has no part in it. */
  readonly furthest: boolean
  readonly completed: readonly Mission[]
  /** The three missions as they stood in the run, each in its place, with what the run did for it. */
  readonly missions: readonly { readonly mission: Mission; readonly value: number; readonly fresh: boolean }[]
  /** Lands this run was the first to reach. */
  readonly newLands: number
  /** The new rank, when it rose. */
  readonly rankUp: number | null
  /** Every prize no card has drawn yet: this run's, and any from a run that had no ending. */
  readonly prizes: readonly Prize[]
}

export type RunStart = {
  readonly seed: number
  readonly headStart: boolean
  readonly learned: Move[]
  readonly multiplier: number
  readonly ease: number
  readonly forms: Form[]
  /** Sheets folded before. */
  readonly folded: number
  readonly lands: number[]
  readonly startLand: number
}

export type Look = { readonly animal: AnimalId; readonly paper: PaperId; readonly trail: TrailId; readonly pal: PalId }

export type SeamOptions = {
  /** How the store waits between tries. A timer by default; tests pass their own. */
  readonly wait?: (ms: number) => Promise<void>
  /** Seeds for runs. Random by default; tests pass their own. */
  readonly seed?: () => number
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** Tiles in the one row of a run's card, the rank's among them, and on the narrowest phones; and prizes on the end card, which has little else. */
export const CARD_ROOM = 4
export const NARROW_ROOM = 3
export const END_ROOM = 5

export class Seam {
  save: SaveData = emptySave()
  /** This visit, for the end card. */
  readonly visit = { runs: 0, stars: 0, far: 0, missions: 0, folds: 0, furthest: false }

  private readonly arcade: Arcade
  private readonly wait: (ms: number) => Promise<void>
  private readonly seed: () => number

  // The store.
  private revision = 0
  private loaded = false
  /** The child's own save has been read here once: from then on two saves are two devices. */
  private met = false
  /** The last save this visit and the host both had. */
  private base: SaveData = emptySave()
  /** What the child had is known: only then can anything be called new, or best. */
  private known = false
  /** The host took too long: play began without the save. */
  private waited = false
  private readonly loading: Promise<void>
  private markLoaded: () => void = () => {}
  private dirty = false
  private draining: Promise<void> | null = null
  private readonly unkept = new Set<string>()

  // Rounds and runs.
  private roundOpen = false
  private runCompleted: Mission[] = []
  private revived = false
  /** The furthest run before this one, metres, and what of this one is kept already. */
  private before = 0
  /** Tiles a run's card has room for on this screen. */
  room = CARD_ROOM
  /** Prizes that waited for a card when this run began. */
  private waiting: ReadonlySet<string> = new Set()
  /** Lands known before this run, one bit each. */
  private knew = 0
  private banked = { stars: 0, pals: 0, metres: 0, folds: 0 }

  /** What is worn while a run goes on: a prize opened in it is put on after. */
  private worn: Omit<Look, "pal"> | null = null

  // Offers.
  /** Runs since the last gift: the first run of a visit ends with one. */
  private sinceGift = GIFT_EVERY - 1
  private asking = false
  /** The gift on the results card, not yet taken. The card renders from it. */
  pending: Offer | null = null

  // The shop.
  private buying = false

  constructor(arcade: Arcade, options: SeamOptions = {}) {
    this.arcade = arcade
    this.wait = options.wait ?? sleep
    this.seed = options.seed ?? (() => Math.floor(Math.random() * 2 ** 31) + 1)
    this.loading = new Promise<void>((resolve) => {
      this.markLoaded = resolve
    })
  }

  // ─── The save ──────────────────────────────────────────────────────────────

  /** Load the save once. Resolves whether it changed what we hold. Stores wait for this. */
  async load(): Promise<boolean> {
    let changed = false
    try {
      if (!this.arcade.saves.available) {
        this.known = true
        return false
      }
      const loaded = await this.arcade.saves.load()
      if (!loaded.ok) console.error(`[foldfox] the save could not be loaded (${loaded.code})`)
      else if (loaded.save) {
        this.meet(readSave(loaded.save.data))
        this.revision = Math.max(this.revision, loaded.save.revision)
        // A run left without an ending may have finished a mission: it counts now.
        this.settleMissions()
        changed = true
      } else this.known = true
    } catch (error) {
      console.error("[foldfox] the save could not be loaded", error)
    } finally {
      this.loaded = true
      this.markLoaded()
    }
    return changed
  }

  /** A save from the host: the child's own, or another device's. What this visit did since the last one both had is laid over it. */
  private meet(theirs: SaveData): void {
    // Missions finished here count here, before the other's take their places.
    this.settleMissions()
    this.runCompleted = []
    if (this.roundOpen && !this.met) {
      this.before = theirs.far
      this.waiting = new Set([...this.waiting, ...theirs.tell])
      this.knew = theirs.seen
    }
    // `b` is not stored. A mission taken from the other device has of this run what our last kept save had: `b`, less what was added since.
    const [mine, base] = [this.save.missions, this.base.missions]
    this.save = joinSaves(this.base, this.save, theirs)
    for (const m of this.save.missions) {
      if (m.b !== undefined) continue
      const like = (list: readonly Mission[]) => list.find((o) => o.k === m.k && o.t === m.t)
      const [ours, kept] = [like(mine), like(base)]
      if (ours?.b !== undefined && kept && m.p >= kept.p) m.b = Math.max(0, ours.b - (ours.p - kept.p))
    }
    this.save.rank = Math.max(this.save.rank, Math.min(MAX_RANK, Math.floor(this.save.done / PER_RANK)))
    this.base = structuredClone(theirs)
    this.met = true
    this.known = true
  }

  /** Store what we hold, after the load. Changes made meanwhile are stored after. */
  store(): Promise<void> {
    if (!this.arcade.saves.available) return Promise.resolve()
    this.dirty = true
    if (!this.draining) {
      this.draining = this.drain().finally(() => {
        this.draining = null
      })
    }
    return this.draining
  }

  /** Resolves when nothing is waiting to be stored. */
  async settled(): Promise<void> {
    while (this.draining) await this.draining
  }

  private async drain(): Promise<void> {
    await this.loading
    let tries = 0
    while (this.dirty) {
      this.dirty = false
      const kept = await this.storeOnce()
      if (kept) {
        for (const sku of [...this.unkept]) if (kept.own.includes(sku)) this.unkept.delete(sku)
        tries = 0
        continue
      }
      // A purchase is tried until kept; anything else a few times, and then with the next change.
      if (this.unkept.size === 0 && tries >= KEEP_TRIES) return
      this.dirty = true
      await this.wait(KEEP_WAITS_MS[Math.min(tries, KEEP_WAITS_MS.length - 1)] as number)
      tries += 1
    }
  }

  /** One store, merging a newer save from another device. The data kept, or null. */
  private async storeOnce(): Promise<SaveData | null> {
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        const data = fitSave(this.save)
        const result = await this.arcade.saves.store(data as unknown as Json, this.revision)
        if (result.ok) {
          this.revision = Math.max(this.revision, result.revision)
          // The host had nothing newer: what we hold is all there is.
          this.base = structuredClone(data)
          this.met = true
          this.known = true
          return data
        }
        if (result.code !== "stale") {
          console.error(`[foldfox] the save was not kept (${result.code})`)
          return null
        }
        // Another device saved first: keep the better of each and store over it.
        this.meet(readSave(result.save.data))
        this.revision = Math.max(this.revision, result.save.revision)
      }
      console.error("[foldfox] the save was not kept (stale three times)")
      return null
    } catch (error) {
      console.error("[foldfox] the save was not kept", error)
      return null
    }
  }

  /** Play on without waiting longer. The save still merges when it comes, and nothing is stored before it. */
  giveUp(): void {
    this.waited = true
  }

  /** Whether the run under way is already further than any before it. */
  goesFurthest(world: World): boolean {
    return this.known && this.save.runs > 0 && this.before > 0 && Math.floor(world.distance) > this.before
  }

  /** The save has come back, or there is none to come. */
  get ready(): boolean {
    return this.loaded || this.waited
  }

  // ─── Rounds and runs: one run is one round ─────────────────────────────────

  get multiplier(): number {
    return multiplierOf(this.save.rank)
  }

  get roundIsOpen(): boolean {
    return this.roundOpen
  }

  /** A run starts: its round opens, and a waiting gift becomes a paper-plane start. */
  startRun(): RunStart | null {
    if (this.arcade.over) return null
    this.dropOffer()
    if (!this.roundOpen) {
      this.arcade.round.begin()
      this.roundOpen = true
    }
    this.runCompleted = []
    this.revived = false
    this.keepEarned()
    this.waiting = new Set(this.save.tell)
    this.before = this.save.far
    this.knew = this.save.seen
    const { animal, paper, trail } = this.look()
    this.worn = { animal, paper, trail }
    this.banked = { stars: 0, pals: 0, metres: 0, folds: 0 }
    for (const m of this.save.missions) delete m.b
    const lands = landsAt(this.save.total)
    this.save.from = this.nextLand()
    const headStart = this.save.heads > 0
    if (headStart) {
      this.save.heads -= 1
      void this.store()
    }
    return { seed: this.seed(), headStart, learned: learnedMoves(this.save), multiplier: this.multiplier, ease: this.save.ease, forms: formsAt(this.save.folds), folded: this.save.folds, lands, startLand: this.save.from }
  }

  /**
   * The land the next run begins in: each the child has reached, in turn, so
   * nobody runs the first one over and over. One just opened comes next.
   */
  nextLand(): number {
    const lands = landsAt(this.save.total)
    const known = lands.filter((l) => (this.save.seen & (1 << l)) !== 0)
    const fresh = lands.find((l) => l > 4 && (this.save.seen & (1 << l)) === 0)
    if (fresh !== undefined) return fresh
    return known[(known.indexOf(this.save.from) + 1) % known.length] ?? 0
  }

  /** Keep what the run has gathered so far: a run left without an ending loses nothing. */
  bank(world: World): void {
    const s = this.save
    const c = world.counts
    const metres = Math.floor(world.distance)
    s.stars += c.stars - this.banked.stars
    s.pals += c.pals - this.banked.pals
    s.total += metres - this.banked.metres
    s.folds += c.folds - this.banked.folds
    s.far = Math.max(s.far, metres)
    s.best = Math.max(s.best, world.score)
    s.seen |= c.seen
    for (const m of s.missions) bankMission(m, c, world.distance)
    this.banked = { stars: c.stars, pals: c.pals, metres, folds: c.folds }
    this.keepEarned()
  }

  /** Pal pieces found ever, with this run's. */
  palsWith(world: World): number {
    return this.save.pals + world.counts.pals - this.banked.pals
  }

  /** Bank the open run and store it. */
  keep(world: World): void {
    if (!this.roundOpen) return
    this.bank(world)
    void this.store()
  }

  /**
   * Prizes play has opened are kept by name, whatever the terms become, and
   * wait to be shown. Until the child's own save is known nothing is a prize.
   */
  private keepEarned(): void {
    if (!this.known) return
    const s = this.save
    const owned = this.owned()
    for (const key of prizesAt(this.progress())) {
      if (s.got.includes(key)) continue
      s.got.push(key)
      const prize = prizeOf(key)
      if (prize?.kind === "piece" && prize.piece.sku && owned.has(prize.piece.sku)) continue
      s.tell.push(key)
      if (prize?.kind === "piece") s.fresh.push(key)
    }
  }

  /**
   * A paper of its own kind, when some runs in a row have brought nothing new:
   * no prize, no land, no shape. However short they were.
   */
  private surprise(world: World, land: boolean): void {
    if (!this.known) return
    const s = this.save
    const shape = s.folds > 0 && s.folds === world.counts.folds
    // What waits for a card is news too: this run's shows it.
    if (s.tell.length > 0 || land || shape) {
      s.quiet = s.still = 0
      return
    }
    // A run nobody made a move in is nobody's.
    if (!world.moved) return
    s.quiet += 1
    s.still += Math.round(world.time)
    const next = nextSurprise((p) => this.has(p))
    if (!next || !surpriseIsDue(next, s.quiet, s.still)) return
    s.quiet = s.still = 0
    s.got.push(keyOf(next))
    s.tell.push(keyOf(next))
    s.fresh.push(keyOf(next))
  }

  /**
   * Prizes no card has drawn yet, this run's own first and then the oldest: as
   * many as a card has room for. The rest wait for the next.
   */
  prizes(room: number): Prize[] {
    const { tell } = this.save
    const own = tell.filter((k) => !this.waiting.has(k))
    return [...own, ...tell.filter((k) => this.waiting.has(k))].map(prizeOf).filter((p): p is Prize => p !== null).slice(0, room)
  }

  /** A card has drawn these. */
  told(prizes: readonly Prize[]): void {
    if (prizes.length === 0) return
    const drawn = new Set(prizes.map((p) => p.key))
    this.save.tell = this.save.tell.filter((k) => !drawn.has(k))
    void this.store()
  }

  /** The child has looked at these pieces on their shelf. */
  lookedAt(pieces: readonly Piece[]): void {
    const seen = new Set(pieces.map(keyOf))
    if (!this.save.fresh.some((k) => seen.has(k))) return
    this.save.fresh = this.save.fresh.filter((k) => !seen.has(k))
    void this.store()
  }

  isFresh(piece: Piece): boolean {
    return this.save.fresh.includes(keyOf(piece))
  }

  private reach(): Reach {
    return { typ: this.save.typ, done: this.save.done, forms: formsAt(this.save.folds).length }
  }

  /** Every finished mission counts and gives way to a new one. How many there were. */
  private settleMissions(tired: readonly Mission[] = []): number {
    const s = this.save
    const n = s.missions.filter((m) => m.d).length
    s.done += n
    for (const [i, m] of s.missions.entries()) {
      if (m.d || tired.includes(m)) s.missions[i] = newMission(s.ms++, this.reach(), s.missions.filter((_, j) => j !== i), m.k)
    }
    s.rank = Math.max(s.rank, Math.min(MAX_RANK, Math.floor(s.done / PER_RANK)))
    return n
  }

  /** Change a mission the child does not care for. Free, as often as they like. */
  swapMission(i: number): boolean {
    const s = this.save
    const m = s.missions[i]
    if (!m || m.d || this.arcade.over) return false
    s.missions[i] = newMission(s.ms++, this.reach(), s.missions.filter((_, j) => j !== i), m.k)
    void this.store()
    return true
  }

  /** A move taught by play: never taught again. */
  learned(move: Move): void {
    if (learn(this.save, move)) void this.store()
  }

  /** Missions the run has finished so far, newly. */
  liveMissions(world: World): Mission[] {
    const out = checkLive(this.save.missions, world.counts, world.distance)
    this.runCompleted.push(...out)
    return out
  }

  progress(): Progress {
    return { runs: this.save.runs, rank: this.save.rank, stars: this.save.stars, total: this.save.total, folds: this.save.folds, pals: this.save.pals }
  }

  /** The run is over: keep its records, finish its missions, end its round with its score. */
  finishRun(world: World, ending: "crash" | "time-up"): RunResult {
    const s = this.save
    const score = world.score
    const distance = Math.floor(world.distance)
    const furthest = this.goesFurthest(world)
    let newLands = 0
    if (this.known) for (let bits = world.counts.seen & ~this.knew; bits > 0; bits &= bits - 1) newLands++
    this.bank(world)
    s.runs += 1
    s.planes += world.counts.planes
    s.biome = Math.max(s.biome, world.counts.gates)
    // The child's own measure: what a run is like for them lately, and how much help the next one gives.
    if (ending === "crash" || distance > s.typ) {
      s.typ = Math.round(s.typ + (Math.max(50, distance) - s.typ) * 0.25)
      s.ease = Math.max(0, Math.min(1, s.ease + (distance < 260 ? 0.15 : distance > 900 ? -0.3 : distance > 500 ? -0.12 : 0)))
    }
    const completed = [...this.runCompleted, ...endRun(s.missions, world.counts, world.distance)]
    this.runCompleted = []
    const missions = s.missions.map((m) => ({ mission: { ...m }, value: shownAfterRun(m, world.counts, world.distance), fresh: completed.includes(m) }))
    const rankBefore = s.rank
    this.settleMissions(s.missions.filter((m) => tire(m)))
    this.keepEarned()
    this.surprise(world, newLands > 0)
    this.worn = null
    this.visit.runs += 1
    this.visit.stars += world.counts.stars
    this.visit.far = Math.max(this.visit.far, distance)
    this.visit.missions += completed.length
    this.visit.folds += world.counts.folds
    this.visit.furthest ||= furthest
    void this.store()
    if (!this.arcade.over || ending === "time-up") {
      this.arcade.report("run-ended", {
        distance: Math.min(1_000_000, distance),
        stars: Math.min(1_000_000, world.counts.stars),
        biome: Math.min(1000, world.counts.biome),
        ending,
        revived: this.revived ? 1 : 0,
      })
    }
    this.endRound(score)
    this.sinceGift += 1
    const rankUp = this.known && s.rank > rankBefore ? s.rank : null
    return { score, distance, stars: world.counts.stars, furthest, newLands, completed, missions, rankUp, prizes: this.prizes(this.room - (rankUp === null ? 0 : 1)) }
  }

  endRound(score: number): void {
    if (!this.roundOpen) return
    this.arcade.round.end(score)
    this.roundOpen = false
  }

  // ─── Problems: only at pauses ──────────────────────────────────────────────

  /** After a crash: whether to offer carrying on. Once a run, never in the grace. */
  canRevive(): boolean {
    return !this.revived && this.arcade.problems.available && !this.arcade.over && !this.arcade.clock.grace
  }

  /** Ask for carrying on. The host shows its problem over the paused game. */
  async askRevive(): Promise<OfferAnswer> {
    const answer = await this.ask("revive")
    // Only an answered problem uses the run's one chance.
    if (answer.outcome === "correct" || answer.outcome === "incorrect") this.revived = true
    return answer
  }

  /** After a run: the gift for its results card, if one is due. */
  offerAfterRun(): Offer | null {
    this.pending = null
    if (!this.arcade.problems.available || this.arcade.over || this.arcade.clock.grace) return null
    if (this.sinceGift < GIFT_EVERY || this.save.heads >= MAX_HEADS) return null
    this.sinceGift = 0
    this.pending = "chest"
    return "chest"
  }

  /** The child left the card without the gift: drop it, report nothing. */
  dropOffer(): void {
    this.pending = null
  }

  /** Open the pending gift. null when there is none to take. */
  async takeGift(): Promise<OfferAnswer | null> {
    if (this.pending !== "chest" || this.asking || this.arcade.over) return null
    this.pending = null
    const answer = await this.ask("chest")
    if (answer.outcome === "unavailable" || answer.outcome === "declined") {
      // Nothing happened: the gift stays on the card while a problem can still be shown.
      if (!this.arcade.over && this.arcade.problems.available) this.pending = "chest"
      return answer
    }
    if (answer.gift) {
      this.save.heads = Math.min(MAX_HEADS, this.save.heads + 1)
      void this.store()
    }
    return answer
  }

  private async ask(kind: Offer): Promise<OfferAnswer> {
    if (this.asking) return { kind, outcome: "unavailable", seconds: 0, gift: false }
    this.asking = true
    let outcome: ProblemOutcome = "unavailable"
    let seconds = 0
    try {
      const result = await this.arcade.problems.ask(kind)
      outcome = result.outcome
      seconds = Math.max(0, result.secondsAdded)
    } catch (error) {
      console.error(`[foldfox] the problem (${kind}) could not be asked`, error)
    } finally {
      this.asking = false
    }
    if (outcome !== "unavailable" && !this.arcade.over) this.arcade.report("offer", { reason: kind, outcome })
    return { kind, outcome, seconds, gift: kind === "chest" && outcome === "correct" }
  }

  // ─── The wardrobe ──────────────────────────────────────────────────────────

  /**
   * The skus this child owns. Every ownership read goes through here: the
   * host's record when it can say (it records every spend, on any device),
   * else the game's own save.
   */
  owned(): ReadonlySet<string> {
    const wallet = this.arcade.wallet
    return new Set(wallet.ownedKnown ? wallet.owned : this.save.own)
  }

  has(piece: Piece): boolean {
    return earned(piece.earn, this.progress()) || this.save.got.includes(keyOf(piece)) || (piece.sku !== null && this.owned().has(piece.sku))
  }

  /** Whether a spend can be offered now. */
  private canSpend(): boolean {
    return this.arcade.wallet.balance !== null && this.arcade.saves.available && this.loaded && !this.arcade.over && !this.buying && this.unkept.size === 0
  }

  /**
   * What the runner wears. A shelf the child has chosen from keeps the choice;
   * on the others the newest piece is worn, so whoever only taps Run still sees
   * what they won. In a run only a pal changes: it flies in as it is finished.
   */
  look(): Look {
    const l = this.save.look
    const pick = <T extends Piece>(shelf: Shelf, list: readonly T[], id: string): T => {
      const p = list.find((x) => x.id === id)
      if ((this.save.chose & SHELF_BIT[shelf]) !== 0) return p && this.has(p) ? p : (list[0] as T)
      for (let i = this.save.got.length - 1; i >= 0; i--) {
        const newest = list.find((x) => keyOf(x) === this.save.got[i])
        // What no card has shown yet is not worn yet; a pal has flown in already.
        if (newest && (shelf === "pals" || !this.save.tell.includes(keyOf(newest)))) return newest
      }
      return list[0] as T
    }
    const pal = pick("pals", PALS, l.l).id
    if (this.worn) return { ...this.worn, pal }
    // A new animal comes in its own colours, until a newer paper does.
    const { got, chose } = this.save
    const at = (shelf: Shelf) => got.findLastIndex((k) => k.startsWith(`${shelf}:`) && prizeOf(k) !== null)
    if ((chose & (SHELF_BIT.animals | SHELF_BIT.papers)) === 0 && at("animals") > at("papers")) return { animal: pick("animals", ANIMALS, l.a).id, paper: "own", trail: pick("trails", TRAILS, l.t).id, pal }
    return { animal: pick("animals", ANIMALS, l.a).id, paper: pick("papers", PAPERS, l.p).id, trail: pick("trails", TRAILS, l.t).id, pal }
  }

  shop(shelf: Shelf): ShopItem[] {
    const look = this.look()
    const chosen = shelf === "animals" ? look.animal : shelf === "papers" ? look.paper : shelf === "trails" ? look.trail : look.pal
    const balance = this.arcade.wallet.balance
    return SHELVES[shelf].map((p) => {
      const have = this.has(p)
      const price = !have && p.sku !== null && this.canSpend() ? this.arcade.wallet.price(p.sku) : null
      const action = have ? "choose" : price !== null && balance !== null && balance >= price ? "buy" : null
      return { id: p.id, name: p.name, have, chosen: p.id === chosen, earn: p.earn, price, action }
    })
  }

  /** Choose a piece the child has. Whether it changed anything. */
  choose(shelf: Shelf, id: string): boolean {
    if (this.arcade.over) return false
    const p = SHELVES[shelf].find((x) => x.id === id)
    if (!p || !this.has(p)) return false
    if (shelf === "animals") this.save.look.a = id as AnimalId
    else if (shelf === "papers") this.save.look.p = id as PaperId
    else if (shelf === "trails") this.save.look.t = id as TrailId
    else this.save.look.l = id as PalId
    this.save.chose |= SHELF_BIT[shelf]
    void this.store()
    return true
  }

  /**
   * Open a piece sooner than play earns it. null when no spend could be
   * offered (busy, over, unaffordable, not for sale here); else the host's
   * answer. A bought piece is chosen, and stored until kept.
   */
  async buy(shelf: Shelf, id: string): Promise<"bought" | "declined" | "insufficient" | "unavailable" | null> {
    const p = SHELVES[shelf].find((x) => x.id === id)
    if (!p?.sku || this.shop(shelf).find((x) => x.id === id)?.action !== "buy") return null
    const sku = p.sku
    this.buying = true
    try {
      const result = await this.arcade.wallet.spend(sku)
      if (!result.ok) return result.code
      // The host has recorded the spend: keep it, whatever happens next.
      if (!this.save.own.includes(sku)) this.save.own.push(sku)
      if (!this.arcade.wallet.ownedKnown) this.unkept.add(sku)
      this.buying = false
      this.choose(shelf, id)
      void this.store()
      return "bought"
    } catch (error) {
      console.error(`[foldfox] the spend on ${sku} failed`, error)
      return "unavailable"
    } finally {
      this.buying = false
    }
  }
}
