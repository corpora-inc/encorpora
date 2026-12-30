// The game's side of the kit, apart from the screens: the save and its store,
// rounds, offers of a problem, and the wardrobe's shop. No DOM here;
// seam.test.ts drives it against a fake Arcade in every configuration an
// adult can choose.
//
// Rules this keeps:
//   * The game is whole with points or problems off. Every item is earned by
//     play; points only buy one sooner; a chest only gives one sooner.
//   * A purchase is never lost. Where the host has a record of what was
//     bought, that record is what the child owns. Where it has none, the save
//     is stored after a spend until kept, and no spend is offered meanwhile.
//     No spend is offered where saves are not kept.
//   * Nothing is stored before the load resolves; the revision never goes down.
//   * Problems are asked only at a pause in play: on the results card (a
//     chest) and after a fall in endless (a bubble back up). Never mid-swing.
//     An offer not taken goes quietly; nothing is reported after time-up.

import type { Arcade, Json, ProblemOutcome } from "../../../../kit/src/index.ts"
import type { LevelRef } from "../levels.ts"
import { bitCount, emptySave, type Flight, keepDrop, mergeSaves, type Next, nextPlay, type Place, readSave, recordFinish, type SaveData } from "../save.ts"
import { TICK_HZ } from "../sim/sim.ts"
import { findItem, fresh, has, type Item, ITEMS, itemKey, knowOld, nextGift, type Shelf } from "../wardrobe.ts"

export type Offer = "chest" | "revive"

/** Levels finished between offers of a chest. */
export const CHEST_EVERY = 3
/** Revives a run may have. */
export const REVIVES_PER_RUN = 2
/** A chest with nothing left to give gives berries instead. */
export const CHEST_BERRIES = 50

const KEEP_WAITS_MS = [500, 1000, 2000, 4000, 8000, 15000]

export type ShopItem = {
  readonly item: Item
  readonly have: boolean
  /** The host's price, only where a spend could be offered now. */
  readonly price: number | null
  /** What a tap does: wear it, buy it, or nothing yet. */
  readonly action: "wear" | "buy" | null
}

export type OfferAnswer = {
  readonly kind: Offer
  readonly outcome: ProblemOutcome
  /** The host added time; the game names no amount. */
  readonly moreTime: boolean
  /** What a chest gave. */
  readonly gift: Item | null
  readonly berries: number
}

export type SeamOptions = { readonly wait?: (ms: number) => Promise<void> }

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** A flight's score: its moon drops, one for the lantern, and one more without a fall. */
export const scoreOf = (drops: number, falls: number): number => bitCount(drops) + 1 + (falls === 0 ? 1 : 0)

export class Seam {
  save: SaveData = emptySave()
  /** This visit, for the end card. */
  readonly visit = { finished: 0, drops: 0, berries: 0, best: 0 }

  private readonly arcade: Arcade
  private readonly wait: (ms: number) => Promise<void>
  private revision = 0
  private loaded = false
  /** Shelves worn from since the game opened. */
  private readonly dressed = new Set<Shelf>()
  private readonly loading: Promise<void>
  private markLoaded: () => void = () => {}
  private dirty = false
  private draining: Promise<void> | null = null
  private readonly unkept = new Set<string>()
  private roundOpen = false
  private asking = false
  private buying = false
  /** The offer on the results card, not yet taken. */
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
      if (!loaded.ok) console.error(`[glowvine] the save could not be loaded (${loaded.code})`)
      else if (loaded.save) {
        const theirs = readSave(loaded.save.data)
        const mine = this.save
        this.save = mergeSaves(mine, theirs)
        // What Bobbin wears is what was kept, unless the child has dressed Bobbin since the game opened.
        for (const shelf of ["fur", "hat", "glow", "trail", "friend"] as const) if (!this.dressed.has(shelf)) this.save[shelf] = theirs[shelf]
        // Nothing is stored before the load, so what was gathered by then is on top of what was kept.
        this.save.berries = theirs.berries + mine.berries
        // A flight begun before the save came is the child's now.
        this.save.flight = mine.flight ?? (theirs.flight && !this.save.ended.includes(theirs.flight.seed) ? theirs.flight : null)
        const kept = loaded.save.data as { v?: unknown } | null
        if (typeof kept === "object" && kept !== null && kept.v !== 2) knowOld(this.save, this.owned())
        this.revision = Math.max(this.revision, loaded.save.revision)
        changed = true
      }
    } catch (error) {
      console.error("[glowvine] the save could not be loaded", error)
    } finally {
      this.loaded = true
      this.markLoaded()
    }
    return changed
  }

  private wish: (() => void) | null = null

  /**
   * Do this once the child's save is here: at once when it is, else as soon as
   * it comes. Of several asked for, only the last is done. A host that does
   * not answer is waited for `atMost` milliseconds, and play goes on without.
   */
  whenLoaded(run: () => void, atMost = 6000): void {
    if (this.loaded) {
      run()
      return
    }
    const first = this.wish === null
    this.wish = run
    if (!first) return
    void Promise.race([this.loading, this.wait(atMost)]).then(() => {
      const wish = this.wish
      this.wish = null
      if (!this.arcade.over) wish?.()
    })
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
      if (this.unkept.size === 0) return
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
          return data
        }
        if (result.code !== "stale") {
          console.error(`[glowvine] the save was not kept (${result.code})`)
          return null
        }
        this.save = mergeSaves(this.save, readSave(result.save.data))
        this.revision = Math.max(this.revision, result.save.revision)
      }
      console.error("[glowvine] the save was not kept (stale three times)")
      return null
    } catch (error) {
      console.error("[glowvine] the save was not kept", error)
      return null
    }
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

  /** Berries gathered in a run, kept whatever ends it. */
  bank(berries: number): void {
    if (berries <= 0) return
    this.save.berries += berries
    this.visit.berries += berries
    void this.store()
  }

  /** A moon drop taken in a level: the child's from now on. Whether it is a new one. */
  drop(level: LevelRef, index: number): boolean {
    const isNew = keepDrop(this.save, level.index, index)
    if (isNew) {
      this.visit.drops += 1
      void this.store()
    }
    return isNew
  }

  /** A moon drop taken in tonight's garden. */
  nightDrop(day: string, index: number): void {
    const night = this.save.night.day === day ? this.save.night : { day, d: 0, done: false }
    this.save.night = { ...night, d: night.d | (1 << index) }
    void this.store()
  }

  /** Where tonight's garden was left. Another night's place is of no use. */
  placeInGarden(day: string): Place | null {
    const { night } = this.save
    return night.day === day && night.at ? { level: -1, ...night.at } : null
  }

  keepGarden(day: string, at: Place): void {
    const night = this.save.night.day === day ? this.save.night : { day, d: 0, done: false }
    const { level: _none, ...place } = at
    this.save.night = { ...night, at: place }
    void this.store()
  }

  leaveGarden(): void {
    const { day, d, done } = this.save.night
    this.save.night = { day, d, done }
    void this.store()
  }

  /** What comes next on the tour, and on to the one after it. */
  goOn(day: string): Next {
    const next = nextPlay(this.save, day)
    // Going on with a flight is no turn of its own.
    if (!this.save.flight) this.save.tour += 1
    void this.store()
    return next
  }

  /** Where a level was left, to go on from. Each level keeps its own. */
  place(at: Place): void {
    this.save.at[String(at.level)] = at
    void this.store()
  }

  placeIn(level: number): Place | null {
    return this.save.at[String(level)] ?? null
  }

  /** A level finished, or begun again from its start. */
  leavePlace(level: number): void {
    if (!this.placeIn(level)) return
    delete this.save.at[String(level)]
    void this.store()
  }

  /** What has come to the child since the wardrobe was last looked in. */
  news(): Item[] {
    return fresh(this.save, this.owned())
  }

  /** These have been shown. */
  know(items: readonly Item[]): void {
    const keys = items.map(itemKey).filter((k) => !this.save.known.includes(k))
    if (keys.length === 0) return
    this.save.known.push(...keys)
    void this.store()
  }

  /** Tonight's garden reached its lantern. Whether it is the first time this night. */
  finishNight(day: string, drops: number, berries: number, ticks: number, falls = 1): boolean {
    const night = this.save.night
    const first = night.day !== day || !night.done
    if (first) this.save.nights += 1
    this.save.night = { day, d: (night.day === day ? night.d : 0) | drops, done: true }
    this.visit.finished += 1
    this.bank(berries)
    this.save.pod += 1
    void this.store()
    if (!this.arcade.over) this.arcade.report("tonight", { drops: bitCount(drops), seconds: Math.min(3600, Math.round((ticks / TICK_HZ) * 10) / 10) })
    this.endRound(scoreOf(drops, falls))
    return first
  }

  /** A level reached its lantern: keep it, report it, end its round with its moon drops. */
  finishLevel(level: LevelRef, drops: number, berries: number, ticks: number, falls = 1): { newDrops: number; bestTime: boolean; firstFinish: boolean; gold: boolean } {
    const firstFinish = (this.save.lv[String(level.index)]?.t ?? 0) === 0
    const result = recordFinish(this.save, level.index, drops, berries, ticks, falls)
    delete this.save.at[String(level.index)]
    this.visit.finished += 1
    this.visit.drops += result.newDrops
    this.bank(berries)
    this.save.pod += 1
    void this.store()
    if (!this.arcade.over) {
      this.arcade.report("level-finished", { level: level.number, drops: bitCount(drops), seconds: Math.min(3600, Math.round((ticks / TICK_HZ) * 10) / 10) })
    }
    this.endRound(scoreOf(drops, falls))
    return { newDrops: result.newDrops, bestTime: result.bestTime, firstFinish, gold: result.gold }
  }

  /** An endless run as it goes: how far, and what it takes to go on with it, so that closing the page loses none of it. */
  keepFlight(flight: Flight): void {
    this.save.flight = flight
    // Floated back up after a fall: it has not ended after all.
    this.save.ended = this.save.ended.filter((seed) => seed !== flight.seed)
    this.save.best = Math.max(this.save.best, flight.m)
    this.visit.best = Math.max(this.visit.best, flight.m)
    void this.store()
  }

  /** The flight in hand is over. */
  private land(): void {
    const { flight } = this.save
    if (flight) this.save.ended = [...this.save.ended.filter((seed) => seed !== flight.seed), flight.seed].slice(-8)
    this.save.flight = null
  }

  /** A fall in Endless: the flight is over unless a problem floats it back up. How far it was is kept. */
  endFlight(metres: number): void {
    this.save.best = Math.max(this.save.best, metres)
    this.visit.best = Math.max(this.visit.best, metres)
    this.land()
    void this.store()
  }

  /** An endless run is over: keep the distance, report it, end its round. Whether it is a new best. */
  finishRun(metres: number, berries: number, revives: number, before = this.save.best): boolean {
    const m = Math.max(0, Math.floor(metres))
    // `before`: the best it had to pass, from before it, for its own has been kept on the way. A first flight has none.
    this.land()
    const best = before > 0 && m > before
    this.save.best = Math.max(this.save.best, m)
    this.save.runs += 1
    this.visit.best = Math.max(this.visit.best, m)
    this.bank(berries)
    void this.store()
    if (!this.arcade.over) this.arcade.report("endless-run", { metres: Math.min(1_000_000, m), revives: Math.min(9, revives) })
    this.endRound(m)
    return best
  }

  timeUp(): void {
    this.pending = null
  }

  // ─── Offers ────────────────────────────────────────────────────────────────

  private canAsk(): boolean {
    return this.arcade.problems.available && !this.arcade.over && !this.arcade.clock.grace && !this.asking
  }

  /** After a finish: a chest every few levels, if problems can be asked. */
  offerAfterFinish(): Offer | null {
    this.pending = null
    if (!this.canAsk() || this.save.pod < CHEST_EVERY) return null
    this.pending = "chest"
    return "chest"
  }

  /** After a fall in endless: whether a bubble back up can be offered. */
  canRevive(revivesUsed: number): boolean {
    return this.canAsk() && revivesUsed < REVIVES_PER_RUN
  }

  dropOffer(): void {
    this.pending = null
  }

  /** Ask the host for a problem: the chest on the card, or a revive. `null` if nothing could be asked. */
  async ask(kind: Offer): Promise<OfferAnswer | null> {
    if (kind === "chest" && this.pending !== "chest") return null
    if (this.asking || this.arcade.over) return null
    this.asking = true
    this.pending = null
    let outcome: ProblemOutcome = "unavailable"
    let moreTime = false
    try {
      const result = await this.arcade.problems.ask(kind)
      outcome = result.outcome
      moreTime = result.secondsAdded > 0
    } catch (error) {
      console.error("[glowvine] the problem could not be asked", error)
    } finally {
      this.asking = false
    }
    // The pod waits, visit after visit, until a problem solved opens it; only then does the count begin again.
    if (kind === "chest" && outcome === "correct") {
      this.save.pod = 0
      void this.store()
    }
    if (outcome !== "unavailable" && !this.arcade.over) this.arcade.report("offer", { reason: kind, outcome })
    let gift: Item | null = null
    let berries = 0
    if (outcome === "correct" && kind === "chest") {
      this.save.chests += 1
      gift = nextGift(this.save, this.owned())
      if (gift) this.save.gifts.push(itemKey(gift))
      else {
        berries = CHEST_BERRIES
        this.save.berries += berries
      }
      void this.store()
    }
    return { kind, outcome, moreTime, gift, berries }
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
      const asked = !have && item.sku !== null && this.canSpend() ? this.arcade.wallet.price(item.sku) : null
      // A price is shown only where a tap could pay it: nothing on the shelf looks like a button and is not.
      const price = asked !== null && balance !== null && balance >= asked ? asked : null
      const action = have ? "wear" : price !== null ? "buy" : null
      return { item, have, price, action }
    })
  }

  /** What Bobbin wears: the save's choice if the child has it, else the first of the shelf. */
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
    this.dressed.add(shelf)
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
      console.error(`[glowvine] the spend on ${sku} failed`, error)
      return "unavailable"
    } finally {
      this.buying = false
    }
  }

  /** Something shown once (a bit of `save.seen`). */
  seen(bit: number): boolean {
    return (this.save.seen & bit) !== 0
  }

  see(bit: number): void {
    if (this.seen(bit)) return
    this.save.seen |= bit
    void this.store()
  }
}
