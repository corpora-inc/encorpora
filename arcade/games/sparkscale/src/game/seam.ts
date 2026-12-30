// The game's side of the kit, apart from the screens: the save and its store,
// away time, the visit's round, offers of a problem, and the decor shop. No
// DOM here; seam.test.ts drives it against a fake Arcade in every
// configuration an adult can choose.
//
// Rules this keeps:
//   * The game is whole with points or problems off. Every decor piece is
//     earned by play; points only buy one sooner. A crate only gives pearls
//     sooner; doubling the away pearls only doubles them.
//   * A purchase is never lost. Where the host has a record of what was
//     bought, that record is what the child owns. Where it has none, the save
//     is stored after a spend until kept, and no spend is offered meanwhile.
//     No spend is offered where saves are not kept.
//   * Nothing is stored before the load resolves; the revision never goes down.
//   * Problems are asked only at a pause the child chose: a tap on the crate,
//     or the offer on the welcome-back card. The place earns nothing while
//     one is open (the host pauses the game; nothing ticks).
//   * Away time counts from the save's own time, by the device clock, capped,
//     and nothing is lost by being away (state.ts, awayEarnings).

import type { Arcade, Json, ProblemOutcome } from "../../../../kit/src/index.ts"
import { emptySave, mergeSaves, readSave, type SaveData, writeSave } from "../model/save.ts"
import { AWAY_MIN_SECONDS } from "../model/economy.ts"
import { awayEarnings, collectAway, move, openCrate, startSession, type TickEvent } from "../model/state.ts"
import { findItem, has, type Item, ITEMS, type Shelf } from "../model/wardrobe.ts"

export type Offer = "chest" | "boost"

/** The save is written at most this often while playing (ms), and on every purchase that matters. */
export const STORE_EVERY_MS = 4_000

const KEEP_WAITS_MS = [500, 1000, 2000, 4000, 8000, 15000]

export type ShopItem = {
  readonly item: Item
  readonly have: boolean
  /** The host's price, only where a spend could be offered now. */
  readonly price: number | null
  /** What a tap does: wear it, buy it, or nothing yet. */
  readonly action: "wear" | "buy" | null
}

export type Away = { seconds: number; counted: number; pearls: number; dragons: number }

export type OfferAnswer = {
  readonly kind: Offer
  readonly outcome: ProblemOutcome
  /** Seconds of play the host added (shown as time, +1:00). */
  readonly seconds: number
  /** Pearls the answer gave (a crate's, or the extra away pearls). */
  readonly pearls: number
}

export type SeamOptions = { readonly wait?: (ms: number) => Promise<void>; readonly now?: () => number }

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

export class Seam {
  save: SaveData
  /** This visit, for the end card and the round's score. */
  readonly visit = { dragons: 0, bought: 0, pearls: 0 }
  /** What happened while away (kinds met, kinds come to sparkle), for the game to show once play goes on. */
  readonly awayEvents: TickEvent[] = []
  /** Away pearls waiting on the welcome card. */
  away: Away | null = null
  /** The away pearls last taken (doubled or not), for the moment that shows them. */
  awayTaken = 0

  private readonly arcade: Arcade
  private readonly wait: (ms: number) => Promise<void>
  private readonly now: () => number
  private revision = 0
  private loaded = false
  /** The save was read (or there was none): what was bought before is known. */
  private loadOk = false
  private readonly loading: Promise<void>
  private markLoaded: () => void = () => {}
  private dirty = false
  private draining: Promise<void> | null = null
  private readonly unkept = new Set<string>()
  private roundOpen = false
  private asking = false
  private buying = false
  private lastStore = 0

  constructor(arcade: Arcade, options: SeamOptions = {}) {
    this.arcade = arcade
    this.wait = options.wait ?? sleep
    this.now = options.now ?? Date.now
    this.save = emptySave(((this.now() >>> 0) % 1_000_000) + 1)
    this.loading = new Promise<void>((resolve) => {
      this.markLoaded = resolve
    })
  }

  get state() {
    return this.save.state
  }

  // ─── The save ──────────────────────────────────────────────────────────────

  /** Load the save, then work out what was earned while away. Whether a save was read. */
  async load(): Promise<boolean> {
    let changed = false
    try {
      if (this.arcade.saves.available) {
        const loaded = await this.arcade.saves.load()
        if (!loaded.ok) console.error(`[sparkscale] the save could not be loaded (${loaded.code})`)
        else this.loadOk = true
        if (loaded.ok && loaded.save) {
          this.save = readSave(loaded.save.data)
          this.revision = Math.max(this.revision, loaded.save.revision)
          changed = true
        }
      }
    } catch (error) {
      console.error("[sparkscale] the save could not be loaded", error)
    } finally {
      this.loaded = true
      this.markLoaded()
    }
    this.startVisit(changed)
    return changed
  }

  /** A new visit: away pearls from the save's time, fresh goals. */
  private startVisit(hadSave: boolean): void {
    // A clock may have been set back a little.
    const gone = Math.abs(this.now() - this.save.w) / 1000
    startSession(this.save.state, hadSave && this.save.w > 0 && gone < AWAY_MIN_SECONDS)
    this.away = null
    if (!hadSave || this.save.t <= 0) return
    const away = awayEarnings(this.save.state, this.save.t, this.now())
    if (away.seconds >= AWAY_MIN_SECONDS && away.pearls > 0) this.away = away
  }

  /** Take the away pearls (times two after a right answer on the card). */
  collectAway(boost = 1): number {
    const away = this.away
    if (!away) return 0
    this.away = null
    const pearls = collectAway(this.save.state, away, boost, this.awayEvents)
    this.awayTaken = pearls
    this.visit.dragons += away.dragons
    void this.store(true)
    return pearls
  }

  /** Store the save: now when `now` is set, else at most every STORE_EVERY_MS. */
  store(now = false): Promise<void> {
    if (!this.arcade.saves.available || this.arcade.settings.stress) return Promise.resolve()
    const at = this.now()
    if (!now && at - this.lastStore < STORE_EVERY_MS) return this.draining ?? Promise.resolve()
    this.lastStore = at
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
        // Until the away pearls are taken the save keeps the time they are counted from.
        const data = writeSave(this.save, this.away ? this.save.t : this.now(), this.now())
        const result = await this.arcade.saves.store(data as unknown as Json, this.revision)
        if (result.ok) {
          this.revision = Math.max(this.revision, result.revision)
          return data
        }
        if (result.code !== "stale") {
          console.error(`[sparkscale] the save was not kept (${result.code})`)
          return null
        }
        // Another device saved first: keep the further place, with both collections.
        const merged = mergeSaves(this.save, readSave(result.save.data))
        // Its goals come with it: one met there is met.
        if (merged.state.goals.length === 0) startSession(merged.state)
        this.save = merged
        this.revision = Math.max(this.revision, result.save.revision)
      }
      console.error("[sparkscale] the save was not kept (stale three times)")
      return null
    } catch (error) {
      console.error("[sparkscale] the save was not kept", error)
      return null
    }
  }

  // ─── The visit's round ─────────────────────────────────────────────────────

  /** A visit is one round: it begins when the child opens the springs. */
  beginRound(): void {
    if (this.arcade.over || this.roundOpen) return
    this.arcade.round.begin()
    this.roundOpen = true
  }

  /** The round ends with the dragons washed this visit. */
  endRound(): void {
    if (!this.roundOpen) return
    this.arcade.round.end(Math.min(1_000_000_000, Math.floor(this.visit.dragons)))
    this.roundOpen = false
  }

  get inRound(): boolean {
    return this.roundOpen
  }

  /** Time is up: report the visit, end the round, keep the save. */
  timeUp(): void {
    // Away pearls not yet taken are given now: nothing is lost by the visit ending.
    if (this.away) this.collectAway(1)
    if (this.roundOpen && !this.arcade.settings.stress) {
      this.arcade.report("visit", {
        dragons: Math.min(1_000_000_000, Math.floor(this.visit.dragons)),
        bought: Math.min(100_000, this.visit.bought),
        mountain: Math.min(10_000, this.save.state.mountain),
      })
    }
    this.endRound()
    void this.store(true)
  }

  /** Move to the next mountain with a charm: reported, and kept at once. */
  move(charm: string): boolean {
    if (this.arcade.over || !move(this.save.state, charm)) return false
    // A move builds a whole new springs: it counts with the rest of the visit's building.
    this.visit.bought += 1
    if (!this.arcade.settings.stress) this.arcade.report("move", { mountain: Math.min(10_000, this.save.state.mountain) })
    void this.store(true)
    return true
  }

  // ─── Offers ────────────────────────────────────────────────────────────────

  canAsk(): boolean {
    return this.arcade.problems.available && !this.arcade.over && !this.arcade.clock.grace && !this.asking && !this.arcade.settings.stress
  }

  /** Whether the crate on the dock can be offered now. */
  get crateOffered(): boolean {
    return this.save.state.crate && this.canAsk()
  }

  /** Whether the welcome card can offer to double the away pearls. */
  get boostOffered(): boolean {
    return this.away !== null && this.canAsk()
  }

  /** Ask the host for a problem. `null` if nothing could be asked. */
  async ask(kind: Offer): Promise<OfferAnswer | null> {
    if (kind === "chest" && !this.save.state.crate) return null
    if (kind === "boost" && !this.away) return null
    if (!this.canAsk()) return null
    this.asking = true
    let outcome: ProblemOutcome = "unavailable"
    let seconds = 0
    try {
      const result = await this.arcade.problems.ask(kind)
      outcome = result.outcome
      seconds = Math.max(0, result.secondsAdded)
    } catch (error) {
      console.error("[sparkscale] the problem could not be asked", error)
    } finally {
      this.asking = false
    }
    if (outcome !== "unavailable" && !this.arcade.over) this.arcade.report("offer", { reason: kind, outcome })
    let pearls = 0
    const answered = outcome === "correct" || outcome === "incorrect"
    if (kind === "chest" && answered) {
      pearls = openCrate(this.save.state, outcome === "correct")
      void this.store(true)
    }
    if (kind === "boost" && answered) {
      // Either answer takes the away pearls; a right one doubles them.
      const base = this.away?.pearls ?? 0
      this.collectAway(outcome === "correct" ? 2 : 1)
      pearls = outcome === "correct" ? base : 0
    }
    return { kind, outcome, seconds, pearls }
  }

  // ─── Ownership and the decor shop ──────────────────────────────────────────

  owned(): ReadonlySet<string> {
    const wallet = this.arcade.wallet
    return new Set(wallet.ownedKnown ? wallet.owned : this.save.own)
  }

  private canSpend(): boolean {
    return this.arcade.wallet.balance !== null && this.arcade.saves.available && this.loaded && (this.loadOk || this.arcade.wallet.ownedKnown) && !this.arcade.over && !this.buying && this.unkept.size === 0 && !this.arcade.settings.stress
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

  /** What the springs wear: the save's choice if the child has it, else the first of the shelf. */
  wearing(shelf: Shelf): string {
    const id = this.save.decor[shelf]
    const item = findItem(shelf, id)
    if (item && this.has(item)) return id
    return (ITEMS.find((i) => i.shelf === shelf && i.earn === null) as Item).id
  }

  wear(shelf: Shelf, id: string): boolean {
    if (this.arcade.over) return false
    const item = findItem(shelf, id)
    if (!item || !this.has(item)) return false
    this.save.decor[shelf] = id
    void this.store(true)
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
      this.buying = false
      this.wear(shelf, id)
      this.visit.bought += 1
      void this.store(true)
      return "bought"
    } catch (error) {
      console.error(`[sparkscale] the spend on ${sku} failed`, error)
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
