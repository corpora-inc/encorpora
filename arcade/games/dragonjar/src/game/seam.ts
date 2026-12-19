// The game's side of the kit, apart from the screens: the save and its store,
// rounds, offers of a problem, and the wardrobe's shop. No DOM here;
// seam.test.ts drives it against a fake Arcade in every configuration an
// adult can choose.
//
// Rules this keeps:
//   * The game is whole with points or problems off. Every item is earned by
//     play; points only buy one sooner; a gift only gives one sooner.
//   * A purchase is never lost. Where the host has a record of what was
//     bought, that record is what the child owns. Where it has none, the save
//     is stored after a spend until kept, and no spend is offered meanwhile.
//     No spend is offered where saves are not kept.
//   * Nothing is stored before the load resolves; the revision never goes down.
//   * Problems are asked only at a pause in play: after an overflow (sweep
//     the top and carry on, once a run) and on the run's card (a gift).
//     Never while creatures fall. An offer not taken stays on offer.

import type { Arcade, Json, ProblemOutcome } from "../../../../kit/src/index.ts"
import { bitCount, emptySave, mergeSaves, readSave, recordDaily, type SaveData } from "../save.ts"
import type { Daily } from "../sim/daily.ts"
import { POWERS, type PowerKind, type Stats } from "../sim/game.ts"
import { GOALS, met, metBits } from "../sim/goals.ts"
import { JAR_IDS, type JarId } from "../sim/jars.ts"
import { DRAGON, KINDS } from "../sim/kinds.ts"
import { hatchedNest, nestFill, nestReady, warmed, warmthOf } from "../sim/nest.ts"
import { findItem, has, type Item, ITEMS, itemKey, nextGift, type Shelf } from "../wardrobe.ts"

export type Offer = "chest" | "revive"

/** Runs finished between offers of a gift. */
export const CHEST_EVERY = 2
/** Overflows a run may sweep away. */
export const REVIVES_PER_RUN = 1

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
  /** What a gift gave: a wardrobe item, or else a power for the next run. */
  readonly gift: Item | null
  readonly power: PowerKind | null
}

export type RunRecord = {
  readonly jar: JarId
  readonly stats: Stats
  readonly seconds: number
  readonly daily: Daily | null
}

export type RunResult = {
  /** A new best for this jar (or today's jar). */
  readonly best: boolean
  /** Goals newly met, as bits. */
  readonly newStars: number
  /** Today's goal met for the first time today. */
  readonly dailyFirst: boolean
  /** The nest before and after this run's warmth, and whether it is now full. */
  readonly nest: { readonly from: number; readonly to: number; readonly ready: boolean }
}

export type SeamOptions = { readonly wait?: (ms: number) => Promise<void> }

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

export class Seam {
  save: SaveData = emptySave()
  /** This visit, for the end card. */
  readonly visit = { runs: 0, best: 0, met: 0, dragons: 0, stars: 0 }
  /** A power a gift gave, for the start of the next run. */
  bonusPower: PowerKind | null = null

  private readonly arcade: Arcade
  private readonly wait: (ms: number) => Promise<void>
  private revision = 0
  private loaded = false
  private readonly loading: Promise<void>
  private markLoaded: () => void = () => {}
  private dirty = false
  private draining: Promise<void> | null = null
  private readonly unkept = new Set<string>()
  private roundOpen = false
  private sinceChest = 0
  private asking = false
  private buying = false
  /** The offer on the run's card, not yet taken. */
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
      if (!loaded.ok) console.error(`[dragonjar] the save could not be loaded (${loaded.code})`)
      else if (loaded.save) {
        // The kept save's choices (hat, glass, trail, jar) win over the empty one this started with.
        this.save = mergeSaves(readSave(loaded.save.data), this.save)
        this.revision = Math.max(this.revision, loaded.save.revision)
        changed = true
      }
    } catch (error) {
      console.error("[dragonjar] the save could not be loaded", error)
    } finally {
      this.loaded = true
      this.markLoaded()
    }
    return changed
  }

  store(): Promise<void> {
    if (!this.arcade.saves.available || this.arcade.settings.stress) return Promise.resolve()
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
          console.error(`[dragonjar] the save was not kept (${result.code})`)
          return null
        }
        this.save = mergeSaves(this.save, readSave(result.save.data))
        this.revision = Math.max(this.revision, result.save.revision)
      }
      console.error("[dragonjar] the save was not kept (stale three times)")
      return null
    } catch (error) {
      console.error("[dragonjar] the save was not kept", error)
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

  /** A kind seen in a jar. Whether it is the first ever (a page of the Book). */
  meet(tier: number): boolean {
    if (tier < 0 || tier >= KINDS.length) return false
    const bit = 1 << tier
    if (this.save.met & bit) return false
    this.save.met |= bit
    this.visit.met += 1
    void this.store()
    return true
  }

  /** Whether this jar's dragon has never hatched before. */
  firstDragon(jar: JarId): boolean {
    return (this.save.dragons[jar] ?? 0) === 0
  }

  /** A dragon hatched: kept at once (it is the rarest thing in the game). From the nest's egg, the nest starts again. */
  hatched(jar: JarId, fromNest = false): void {
    this.save.dragons[jar] = (this.save.dragons[jar] ?? 0) + 1
    this.visit.dragons += 1
    if (fromNest) this.save.nest = hatchedNest(this.save.nest)
    void this.store()
  }

  /** The nest is full: the next run in a jar starts with its egg. */
  nestReady(): boolean {
    return nestReady(this.save.nest)
  }

  nestFill(): number {
    return nestFill(this.save.nest)
  }

  /** Goals met in this jar so far in this run, beyond those already starred. */
  newGoals(jar: JarId, stats: Stats, daily: Daily | null): number {
    if (daily) return 0
    return metBits(GOALS[jar], stats) & ~(this.save.stars[jar] ?? 0)
  }

  /** A run is over: keep what it did, report it, end its round with its score. */
  finishRun(record: RunRecord): RunResult {
    const { jar, stats, daily } = record
    const save = this.save
    const score = stats.score
    let best = false
    let newStars = 0
    let dailyFirst = false
    if (daily) {
      best = score > (save.daily.day === daily.day ? save.daily.best : 0)
      dailyFirst = recordDaily(save, daily.day, score, met(daily.goal, stats)).firstToday
    } else {
      best = score > (save.best[jar] ?? 0)
      if (best) save.best[jar] = score
      newStars = this.newGoals(jar, stats, null)
      save.stars[jar] = (save.stars[jar] ?? 0) | newStars
      save.jar = jar
    }
    stats.made.forEach((n, i) => {
      save.made[i] = (save.made[i] ?? 0) + n
    })
    save.merges += stats.merges
    save.runs += 1
    const nestFrom = nestFill(save.nest)
    save.nest = warmed(save.nest, warmthOf(stats))
    const nest = { from: nestFrom, to: nestFill(save.nest), ready: nestReady(save.nest) }
    this.visit.runs += 1
    this.visit.best = Math.max(this.visit.best, score)
    this.visit.stars += bitCount(newStars)
    void this.store()
    if (!this.arcade.over) {
      this.arcade.report("run-ended", {
        jar: daily ? "daily" : jar,
        score: Math.min(10_000_000, score),
        highest: Math.max(0, Math.min(DRAGON, stats.highest)),
        seconds: Math.round(Math.min(3600, record.seconds) * 10) / 10,
      })
    }
    this.endRound(score)
    this.sinceChest += 1
    return { best, newStars, dailyFirst, nest }
  }

  timeUp(): void {
    this.pending = null
  }

  // ─── Offers ────────────────────────────────────────────────────────────────

  private canAsk(): boolean {
    return this.arcade.problems.available && !this.arcade.over && !this.arcade.clock.grace && !this.asking && !this.arcade.settings.stress
  }

  /** On the run's card: a gift every few runs, if problems can be asked. */
  offerAfterRun(): Offer | null {
    this.pending = null
    if (!this.canAsk() || this.sinceChest < CHEST_EVERY) return null
    this.sinceChest = 0
    this.pending = "chest"
    return "chest"
  }

  /** The gift is still there to open (it stays until opened or the card is left). */
  get chestOnOffer(): boolean {
    return this.pending === "chest" && this.canAsk()
  }

  /** After an overflow: whether sweeping the top can be offered. */
  canRevive(revivesUsed: number): boolean {
    return this.canAsk() && revivesUsed < REVIVES_PER_RUN
  }

  dropOffer(): void {
    this.pending = null
  }

  /** Ask the host for a problem: the gift on the card, or a sweep. `null` if nothing could be asked. */
  async ask(kind: Offer): Promise<OfferAnswer | null> {
    if (kind === "chest" && this.pending !== "chest") return null
    if (this.asking || this.arcade.over) return null
    this.asking = true
    let outcome: ProblemOutcome = "unavailable"
    let moreTime = false
    try {
      const result = await this.arcade.problems.ask(kind)
      outcome = result.outcome
      moreTime = result.secondsAdded > 0
    } catch (error) {
      console.error("[dragonjar] the problem could not be asked", error)
    } finally {
      this.asking = false
    }
    // Declined or unavailable: nothing happened, and the gift stays on offer.
    if (kind === "chest" && (outcome === "correct" || outcome === "incorrect")) this.pending = null
    if (outcome !== "unavailable" && !this.arcade.over) this.arcade.report("offer", { reason: kind, outcome })
    let gift: Item | null = null
    let power: PowerKind | null = null
    if (outcome === "correct" && kind === "chest") {
      this.save.chests += 1
      gift = nextGift(this.save, this.owned())
      if (gift) this.save.gifts.push(itemKey(gift))
      else {
        power = POWERS[this.save.chests % POWERS.length] as PowerKind
        this.bonusPower = power
      }
      void this.store()
    }
    return { kind, outcome, moreTime, gift, power }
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

  /** What is worn: the save's choice if the child has it, else the shelf's first. */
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
      console.error(`[dragonjar] the spend on ${sku} failed`, error)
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

  /** Every jar's stars, for the end card and the jar shelf. */
  starsByJar(): Record<JarId, number> {
    const out = {} as Record<JarId, number>
    for (const id of JAR_IDS) out[id] = this.save.stars[id] ?? 0
    return out
  }
}
