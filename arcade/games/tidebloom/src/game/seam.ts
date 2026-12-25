// The game's side of the kit, apart from the screens: the save and its store,
// rounds, offers of a problem, pearls, and the wardrobe's shop. No DOM here;
// seam.test.ts drives it against a fake Arcade in every configuration an
// adult can choose.
//
// Rules this keeps:
//   * The game is whole with points or problems off. Every item is earned by
//     play; points only buy one sooner; a clam only gives one sooner.
//   * A purchase is never lost. Where the host has a record of what was
//     bought, that record is what the child owns. Where it has none, the save
//     is stored after a spend until kept, and no spend is offered meanwhile.
//     No spend is offered where saves are not kept.
//   * Nothing is stored before the load resolves; the revision never goes down.
//   * Problems are asked only at a pause: a treasure clam on the card after a
//     win, and a wave when no piece fits. Never while a piece is in hand.
//     An offer not taken stays on offer; nothing is reported after time-up.

import type { Arcade, Json, ProblemOutcome } from "../../../../kit/src/index.ts"
import { GOAL_PEARLS } from "../core/goals.ts"
import type { LevelRef } from "../core/levels.ts"
import type { Mode } from "../core/game.ts"
import type { Treasure } from "../core/treasures.ts"
import { addFriend, ASIDE_MOST, copySave, dropFriend, emptySave, meetGoal, mergeSaves, readSave, recordDaily, recordWin, type Resume, type SaveData, turnGoals, treasuresOf, WASHED_EARLY, WASHED_MOST } from "../save.ts"
import { findItem, has, type Item, ITEMS, itemKey, nextGift, type Shelf } from "../wardrobe.ts"

export type Offer = "chest" | "revive"

/** Pools won, over however many visits, before a treasure clam comes. It stays on each card until it is answered. */
export const CHEST_EVERY = 3
/** A clam with nothing left to give gives pearls instead. */
export const CHEST_PEARLS = 5
/** Endless: a pearl for every so many points. */
export const POINTS_PER_PEARL = 400

const KEEP_WAITS_MS = [500, 1000, 2000, 4000, 8000, 15000]
/** A save the host could not take is tried this many times more; one with a purchase in it, until it is kept. */
const RETRIES = 4

export type ShopItem = {
  readonly item: Item
  readonly have: boolean
  /** The host's price, only where a spend could be offered now. */
  readonly price: number | null
  readonly action: "wear" | "buy" | null
}

export type OfferAnswer = {
  readonly kind: Offer
  readonly outcome: ProblemOutcome
  /** Time the host added, shown as time ("+1:00"). */
  readonly secondsAdded: number
  readonly gift: Item | null
  readonly pearls: number
}

export type SeamOptions = { readonly wait?: (ms: number) => Promise<void> }

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

export class Seam {
  save: SaveData = emptySave()
  /** This visit, for the end card. */
  readonly visit = { won: 0, shells: 0, friends: 0, best: 0, daily: 0 }

  private readonly arcade: Arcade
  private readonly wait: (ms: number) => Promise<void>
  private revision = 0
  /** The last save this one and the host had in common: what a merge measures this visit against. */
  private base: SaveData = emptySave()
  private loaded = false
  private readonly loading: Promise<void>
  private markLoaded: () => void = () => {}
  private dirty = false
  private draining: Promise<void> | null = null
  private readonly unkept = new Set<string>()
  private roundOpen = false
  private asking = false
  private buying = false
  /** The clam on the results card, not yet opened. */
  pending: Offer | null = null

  constructor(arcade: Arcade, options: SeamOptions = {}) {
    this.arcade = arcade
    this.wait = options.wait ?? sleep
    this.loading = new Promise<void>((resolve) => {
      this.markLoaded = resolve
    })
  }

  // ─── The save ──────────────────────────────────────────────────────────────

  async load(): Promise<boolean> {
    let changed = false
    try {
      if (!this.arcade.saves.available) return false
      const loaded = await this.arcade.saves.load()
      if (!loaded.ok) console.error(`[tidebloom] the save could not be loaded (${loaded.code})`)
      else if (loaded.save) {
        this.meet(readSave(loaded.save.data))
        this.revision = Math.max(this.revision, loaded.save.revision)
        changed = true
      }
    } catch (error) {
      console.error("[tidebloom] the save could not be loaded", error)
    } finally {
      this.loaded = true
      this.markLoaded()
    }
    return changed
  }

  /** The host's save, with what this visit has done laid over it. */
  private meet(theirs: SaveData): void {
    this.save = mergeSaves(this.save, theirs, this.base)
    this.base = copySave(theirs)
  }

  get isLoaded(): boolean {
    return this.loaded
  }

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
      if (this.unkept.size === 0 && tries >= RETRIES) return
      this.dirty = true
      await this.wait(KEEP_WAITS_MS[Math.min(tries, KEEP_WAITS_MS.length - 1)] as number)
      tries += 1
    }
  }

  private async storeOnce(): Promise<SaveData | null> {
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        const data = JSON.parse(JSON.stringify(this.save)) as SaveData
        const result = await this.arcade.saves.store(data as unknown as Json, this.revision)
        if (result.ok) {
          this.revision = Math.max(this.revision, result.revision)
          this.base = data
          return data
        }
        if (result.code !== "stale") {
          console.error(`[tidebloom] the save was not kept (${result.code})`)
          return null
        }
        this.meet(readSave(result.save.data))
        this.revision = Math.max(this.revision, result.save.revision)
      }
      console.error("[tidebloom] the save was not kept (stale three times)")
      return null
    } catch (error) {
      console.error("[tidebloom] the save was not kept", error)
      return null
    }
  }

  // ─── A puzzle in progress ──────────────────────────────────────────────────

  /** A pool in progress into the save, or out of it. */
  keep(mode: Mode, pool: Resume | null): void {
    const { save } = this
    const before = save.pools[mode]
    // Another level part way is put aside, not lost.
    if (pool?.mode === "level") {
      if (before?.mode === "level" && before.level !== pool.level) save.aside = [before, ...save.aside]
      save.aside = save.aside.filter((r) => r.level !== pool.level).slice(0, ASIDE_MOST)
    }
    save.pools[mode] = pool
    if (pool) save.last = mode
    else if (save.last === mode) save.last = null
    void this.store()
  }

  /** A level part way is let go, wherever it was kept; the others stay. */
  forget(level: number): void {
    const { save } = this
    save.aside = save.aside.filter((r) => r.level !== level)
    if (save.pools.level?.mode === "level" && save.pools.level.level === level) this.keep("level", null)
    else void this.store()
  }

  // ─── Rounds ────────────────────────────────────────────────────────────────

  beginRound(): void {
    if (this.arcade.over || this.roundOpen) return
    this.arcade.round.begin()
    this.roundOpen = true
  }

  endRound(score: number): void {
    if (!this.roundOpen) return
    this.arcade.round.end(score)
    this.roundOpen = false
  }

  get inRound(): boolean {
    return this.roundOpen
  }

  /** Friends freed join the cove at once, and pearls picked up are kept, whatever ends the puzzle. The treasures that brings to the cove. */
  bank(friends: readonly number[], pearls: number): Treasure[] {
    const had = treasuresOf(this.save).length
    for (const f of friends) addFriend(this.save, f)
    this.visit.friends += friends.length
    if (pearls > 0) this.save.pearls = Math.min(9999, this.save.pearls + pearls)
    if (friends.length > 0 || pearls > 0) void this.store()
    return treasuresOf(this.save).slice(had)
  }

  /** The tide leaves the next treasure in the cove, before its time. Null when all it may leave have come. */
  leaveTreasure(): Treasure | null {
    const had = treasuresOf(this.save).length
    if (this.save.washed >= WASHED_MOST || had - this.save.washed >= WASHED_EARLY) return null
    this.save.washed += 1
    void this.store()
    return treasuresOf(this.save)[had] ?? null
  }

  /** What a move brought, given back when the move is undone. */
  unbank(friends: readonly number[], pearls: number): void {
    for (const f of friends) dropFriend(this.save, f)
    this.visit.friends = Math.max(0, this.visit.friends - friends.length)
    this.save.pearls = Math.max(0, this.save.pearls - pearls)
    void this.store()
  }

  /** Play goes elsewhere than to the levels: its turn is taken, however long the child stays. */
  takeTurn(): void {
    this.save.since = 0
    this.save.sides += 1
    void this.store()
  }

  /** Something new, to be shown on this card or the next. */
  tell(things: readonly string[]): void {
    const fresh = things.filter((x) => !this.save.untold.includes(x))
    if (fresh.length === 0) return
    this.save.untold.push(...fresh)
    void this.store()
  }
  /** A card drew these. */
  told(things: readonly string[]): void {
    if (things.length === 0) return
    this.save.untold = this.save.untold.filter((x) => !things.includes(x))
    void this.store()
  }

  spendPearl(): boolean {
    if (this.save.pearls < 1) return false
    this.save.pearls -= 1
    void this.store()
    return true
  }

  /** A level won: keep it, report it, end its round with its shells. */
  winLevel(level: LevelRef, shells: number, moves: number): { newShells: number; pearls: number } {
    const result = recordWin(this.save, level.index, shells, moves)
    const pearls = shells
    this.save.pearls = Math.min(9999, this.save.pearls + pearls)
    this.forget(level.number)
    this.save.clam = Math.min(99, this.save.clam + 1)
    this.save.rounds += 1
    this.save.since = Math.min(99, this.save.since + 1)
    this.visit.won += 1
    this.visit.shells += result.newShells
    void this.store()
    if (!this.arcade.over) this.arcade.report("level-finished", { level: level.number, shells, moves: Math.min(999, moves) })
    this.endRound(shells)
    return { newShells: result.newShells, pearls }
  }

  /** An endless run put away for later: its points so far are the round's, and a best is a best. */
  parkRun(score: number): void {
    const s = Math.max(0, Math.floor(score))
    if (s > this.save.best) this.save.best = s
    this.visit.best = Math.max(this.visit.best, s)
    void this.store()
    this.endRound(s)
  }

  /** An endless run is over. Whether it is a new best, and the pearls it earned. */
  finishRun(score: number, carried = false): { best: boolean; pearls: number } {
    const s = Math.max(0, Math.floor(score))
    // A run put away and come back to has stored its own best already.
    const best = s > this.save.best || (carried && s > 0 && s === this.save.best)
    if (best) this.save.best = s
    this.save.runs += 1
    const pearls = Math.floor(s / POINTS_PER_PEARL)
    this.save.pearls = Math.min(9999, this.save.pearls + pearls)
    this.keep("endless", null)
    turnGoals(this.save)
    this.visit.best = Math.max(this.visit.best, s)
    void this.store()
    if (!this.arcade.over) this.arcade.report("endless-run", { points: Math.min(10_000_000, s) })
    this.endRound(s)
    return { best, pearls }
  }

  /** An endless goal met: its pearls now; a new goal comes when the run ends. False if it was met already. */
  meetGoal(slot: number): boolean {
    if (!meetGoal(this.save, slot)) return false
    this.save.pearls = Math.min(9999, this.save.pearls + GOAL_PEARLS)
    void this.store()
    return true
  }

  /** The daily pool won. */
  winDaily(day: string, shells: number, moves: number): { first: boolean; pearls: number } {
    const { first } = recordDaily(this.save, day, shells)
    const pearls = first ? 3 : 0
    this.save.pearls = Math.min(9999, this.save.pearls + pearls)
    this.keep("daily", null)
    this.save.clam = Math.min(99, this.save.clam + 1)
    this.visit.daily += 1
    void this.store()
    if (!this.arcade.over) this.arcade.report("daily", { shells, moves: Math.min(999, moves) })
    this.endRound(shells)
    return { first, pearls }
  }

  /** The visit is over: whatever it did is stored, a store that failed before among it. */
  timeUp(): void {
    this.pending = null
    void this.store()
  }

  // ─── Offers ────────────────────────────────────────────────────────────────

  get canAsk(): boolean {
    return this.arcade.problems.available && !this.arcade.over && !this.arcade.clock.grace && !this.asking
  }

  /** After a win: a treasure clam once enough pools are won, if problems can be asked. */
  offerAfterWin(): Offer | null {
    this.pending = null
    if (!this.canAsk || this.save.clam < CHEST_EVERY) return null
    this.pending = "chest"
    return "chest"
  }

  /** When no piece fits: whether a wave can be offered (once a puzzle). */
  canRevive(revived: boolean): boolean {
    return this.canAsk && !revived
  }

  dropOffer(): void {
    this.pending = null
  }

  /** Ask the host for a problem. `null` if nothing could be asked. A declined chest stays on offer. */
  async ask(kind: Offer): Promise<OfferAnswer | null> {
    if (kind === "chest" && this.pending !== "chest") return null
    if (!this.canAsk) return null
    this.asking = true
    let outcome: ProblemOutcome = "unavailable"
    let secondsAdded = 0
    try {
      const result = await this.arcade.problems.ask(kind)
      outcome = result.outcome
      secondsAdded = Math.max(0, result.secondsAdded)
    } catch (error) {
      console.error("[tidebloom] the problem could not be asked", error)
    } finally {
      this.asking = false
    }
    if (outcome !== "unavailable" && !this.arcade.over) this.arcade.report("offer", { reason: kind, outcome })
    // Answered either way, the clam is spent; declined or unavailable, it stays.
    if (kind === "chest" && (outcome === "correct" || outcome === "incorrect")) {
      this.pending = null
      this.save.clam = 0
      void this.store()
    }
    let gift: Item | null = null
    let pearls = 0
    if (outcome === "correct" && kind === "chest") {
      this.save.chests += 1
      gift = nextGift(this.save, this.owned())
      if (gift) {
        // Given, not put on: what the child wears is the child's choice (the card offers it).
        this.save.gifts.push(itemKey(gift))
      } else {
        pearls = CHEST_PEARLS
        this.save.pearls = Math.min(9999, this.save.pearls + pearls)
      }
      void this.store()
    }
    return { kind, outcome, secondsAdded, gift, pearls }
  }

  // ─── Ownership and the shop ────────────────────────────────────────────────

  owned(): ReadonlySet<string> {
    const wallet = this.arcade.wallet
    return new Set(wallet.ownedKnown ? wallet.owned : this.save.own)
  }

  private canSpend(): boolean {
    return this.arcade.wallet.balance !== null && this.arcade.saves.available && this.loaded && !this.arcade.over && !this.buying && this.unkept.size === 0
  }

  has(item: Item): boolean {
    return has(this.save, item, this.owned())
  }

  shop(shelf: Shelf): ShopItem[] {
    const balance = this.arcade.wallet.balance
    return ITEMS.filter((i) => i.shelf === shelf).map((item) => {
      const have = this.has(item)
      const price = !have && item.sku !== null && this.canSpend() ? this.arcade.wallet.price(item.sku) : null
      const action = have ? "wear" : price !== null && balance !== null && balance >= price ? "buy" : null
      return { item, have, price, action }
    })
  }

  wearing(shelf: Shelf): string {
    const id = this.save[shelf]
    const item = findItem(shelf, id)
    if (item && this.has(item)) return id
    return (ITEMS.find((i) => i.shelf === shelf && i.earn === null) as Item).id
  }

  wear(shelf: Shelf, id: string): boolean {
    if (this.arcade.over) return false
    const item = findItem(shelf, id)
    if (!item || !this.has(item)) return false
    this.save[shelf] = id
    void this.store()
    return true
  }

  async buy(shelf: Shelf, id: string): Promise<"bought" | "declined" | "insufficient" | "unavailable" | null> {
    const item = findItem(shelf, id)
    if (!item?.sku) return null
    const entry = this.shop(shelf).find((s) => s.item === item)
    if (entry?.action !== "buy") return null
    const sku = item.sku
    this.buying = true
    try {
      const result = await this.arcade.wallet.spend(sku)
      if (!result.ok) return result.code
      if (!this.save.own.includes(sku)) this.save.own.push(sku)
      if (!this.arcade.wallet.ownedKnown) this.unkept.add(sku)
      this.wear(shelf, id)
      void this.store()
      return "bought"
    } catch (error) {
      console.error(`[tidebloom] the spend on ${sku} failed`, error)
      return "unavailable"
    } finally {
      this.buying = false
    }
  }

  seen(bit: number): boolean {
    return (this.save.seen & bit) !== 0
  }

  see(bit: number): void {
    if (this.seen(bit)) return
    this.save.seen |= bit
    void this.store()
  }
}
