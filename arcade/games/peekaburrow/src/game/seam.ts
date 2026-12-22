// The game's side of the kit, apart from the screens: the save and its store,
// rounds, offers of a problem, what each match earns, and the looks' shop. No
// DOM here; seam.test.ts drives it against a fake Arcade in every
// configuration an adult can choose.
//
// Rules this keeps:
//   * The game is whole with points or problems off. Every look is earned by
//     play; points only buy one sooner; a parcel only gives one sooner.
//   * A purchase is never lost. Where the host has a record of what was
//     bought, that record is what the child owns. Where it has none, the save
//     is stored after a spend until kept, and no spend is offered meanwhile.
//     No spend is offered where saves are not kept.
//   * Nothing is stored before the load resolves; the revision never goes down.
//   * Problems are asked only at a rest: a parcel on the card after a hill,
//     and new lights when a walk's lanterns are out. Never with a door open.
//     An offer not taken stays on offer; nothing is reported after time-up.

import type { Arcade, Json, ProblemOutcome } from "../../../../kit/src/index.ts"
import { type Deed, type Errand, progress } from "../core/errands.ts"
import { YARDS, type YardId } from "../core/friends.ts"
import { loves, setOut, thingsFor, whereIs } from "../core/garden.ts"
import type { Hill } from "../core/hills.ts"
import { familyOf, type Pic } from "../core/pictures.ts"
import { tierOf } from "../core/village.ts"
import { addToBook, emptySave, mergeSaves, readSave, keepGame, forgetGame, recordDaily, type Ref, type Resume, type SaveData, turnErrands } from "../save.ts"
import { findItem, has, type Item, ITEMS, itemKey, nextGift, type Shelf } from "../wardrobe.ts"

export type Offer = "chest" | "revive"

/** Hills done between parcels. */
export const PARCEL_EVERY = 3
/** A parcel with no look left to give plants flowers instead. */
export const PARCEL_FLOWERS = 2
export const PAIRS_A_FLOWER = 25
/** Lanterns lit again when a walk goes on. */
export const RELIT = 3

const KEEP_WAITS_MS = [500, 1000, 2000, 4000, 8000, 15000]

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
  readonly flowers: number
}
/** What a match did for the village. */
export type Settled = { readonly family: number; readonly tier: number; readonly rose: boolean; readonly fresh: boolean; readonly errands: readonly Errand[] }

export type SeamOptions = { readonly wait?: (ms: number) => Promise<void> }
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

export class Seam {
  save: SaveData = emptySave()
  /** This visit, for the end card. */
  readonly visit = { pairs: 0, hills: 0, daisies: 0, moved: 0, pictures: 0, wins: 0, walk: 0 }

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
  private sinceParcel = 0
  asking = false
  private buying = false
  /** The parcel on the results card, not yet opened. */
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
      if (!loaded.ok) console.error(`[peekaburrow] the save could not be loaded (${loaded.code})`)
      else if (loaded.save) {
        const theirs = readSave(loaded.save.data)
        // Looks chosen before are kept: a fresh page has chosen none.
        const mine = { ...this.save, doors: theirs.doors, hill: theirs.hill, welcome: theirs.welcome }
        this.save = mergeSaves(mine, theirs)
        this.revision = Math.max(this.revision, loaded.save.revision)
        changed = true
      }
    } catch (error) {
      console.error("[peekaburrow] the save could not be loaded", error)
    } finally {
      this.loaded = true
      this.markLoaded()
    }
    return changed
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
          console.error(`[peekaburrow] the save was not kept (${result.code})`)
          return null
        }
        this.save = mergeSaves(this.save, readSave(result.save.data))
        this.revision = Math.max(this.revision, result.save.revision)
      }
      console.error("[peekaburrow] the save was not kept (stale three times)")
      return null
    } catch (error) {
      console.error("[peekaburrow] the save was not kept", error)
      return null
    }
  }

  /** A game in progress, kept as it stands. A walk's reach counts at once, however it ends. */
  keep(resume: Resume): void {
    keepGame(this.save, resume)
    void this.store()
  }
  reached(pairs: number): void {
    this.save.walk.best = Math.max(this.save.walk.best, pairs)
  }
  /** Over, or given up for a fresh one. */
  forget(ref: Ref): void {
    forgetGame(this.save, ref)
    void this.store()
  }

  // ─── The gardens ───────────────────────────────────────────────────────────

  get things(): number {
    return thingsFor(this.save.flowers)
  }
  /** Set a thing out, or take it in. What the family makes of it. */
  setOut(family: number, thing: number): "loved" | "set" | "taken" | null {
    if (thing < 0 || thing >= this.things || (this.save.village[family] ?? 0) === 0 || this.arcade.over) return null
    this.save.garden = setOut(this.save.garden, family, thing)
    void this.store()
    return whereIs(this.save.garden, thing) !== family ? "taken" : loves(family, thing) ? "loved" : "set"
  }
  /** The new things have been seen. */
  sawThings(): void {
    if (this.save.things === this.things) return
    this.save.things = this.things
    void this.store()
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

  private deed(deed: Deed): Errand[] {
    const met = progress(this.save.errands, deed)
    this.save.errandsDone += met.length
    this.save.flowers += met.length
    return met.map((i) => this.save.errands[i] as Errand)
  }

  /** The child matched a picture: the village grows, whatever ends the hill. `host`: whose hill it is, for pictures of things. */
  matched(pic: Pic, host: number, streak: number): Settled {
    const family = familyOf(pic) ?? host
    const before = this.save.village[family] ?? 0
    this.save.village[family] = before + 1
    this.save.pairs += 1
    // The village plants one of its own for every so many who move in.
    if (this.save.pairs % PAIRS_A_FLOWER === 0) this.save.flowers += 1
    this.visit.pairs += 1
    const tier = tierOf(before + 1)
    const rose = tier > tierOf(before)
    if (rose && tier === 1) this.visit.moved += 1
    const fresh = addToBook(this.save, pic.set, pic.i)
    if (fresh) this.visit.pictures += 1
    const errands = this.deed({ pairs: 1, streak, folk: family })
    return { family, tier, rose, fresh, errands }
  }

  private rest(): void {
    turnErrands(this.save)
    void this.store()
  }

  /** A hill done. New daisies, and errands met by it. */
  finishHill(hill: Hill, daisies: 1 | 2 | 3, slips: number): { more: number; errands: Errand[] } {
    const list = hill.moon ? this.save.moon : this.save.day
    const before = list[hill.index] ?? 0
    list[hill.index] = Math.max(before, daisies)
    const more = Math.max(0, daisies - before)
    this.visit.hills += 1
    this.visit.daisies += more
    const errands = slips === 0 ? this.deed({ clean: true }) : []
    this.rest()
    if (!this.arcade.over) this.arcade.report("hill-finished", { hill: hill.number, moon: hill.moon ? "yes" : "no", daisies, slips: Math.min(999, slips) })
    this.endRound(daisies)
    this.sinceParcel += 1
    return { more, errands }
  }

  finishDaily(day: string, daisies: 1 | 2 | 3, slips: number): { first: boolean; errands: Errand[] } {
    const { first } = recordDaily(this.save, day, daisies)
    if (first) this.save.flowers += 1
    this.visit.hills += 1
    const errands = slips === 0 ? this.deed({ clean: true }) : []
    this.rest()
    if (!this.arcade.over) this.arcade.report("daily", { daisies, slips: Math.min(999, slips) })
    this.endRound(daisies)
    this.sinceParcel += 1
    return { first, errands }
  }

  /** One hill of a walk done; the walk, and its round, go on. */
  walkOn(pairs: number, slipped: boolean): Errand[] {
    const errands = this.deed(slipped ? { walk: pairs } : { walk: pairs, clean: true })
    this.save.walk.best = Math.max(this.save.walk.best, pairs)
    void this.store()
    return errands
  }
  /** `was`: the best before this walk set out. */
  finishWalk(pairs: number, was: number): { best: boolean; errands: Errand[] } {
    // The best may have been passed and kept already, a hill back.
    const best = pairs > 0 && pairs >= this.save.walk.best && pairs > was
    this.save.walk.best = Math.max(this.save.walk.best, pairs)
    this.save.walk.walks += 1
    this.visit.walk = Math.max(this.visit.walk, pairs)
    const errands = this.deed({ walk: pairs })
    this.rest()
    if (!this.arcade.over) this.arcade.report("walk", { pairs: Math.min(100_000, pairs) })
    this.endRound(pairs)
    return { best, errands }
  }

  finishMatch(who: string, yard: YardId, mine: number, theirs: number): { result: "won" | "lost" | "tied"; first: boolean; errands: Errand[] } {
    const result = mine === theirs ? "tied" : mine > theirs ? "won" : "lost"
    const r = this.save.friends[who] ?? { w: 0, l: 0, y: 0 }
    const first = result === "won" && r.w === 0
    if (result === "won") {
      r.w += 1
      r.y |= 1 << YARDS.findIndex((y) => y.id === yard)
      this.visit.wins += 1
    } else if (result === "lost") r.l += 1
    this.save.friends[who] = r
    const errands = result === "won" ? this.deed({ friendWon: true }) : []
    this.rest()
    if (!this.arcade.over) this.arcade.report("match", { friend: who, result })
    this.endRound(mine)
    this.sinceParcel += 1
    return { result, first, errands }
  }

  /** Left before the end: the round ends with what a walk has reached, or nothing. What was matched stays matched, and the game is kept. */
  leave(score = 0): void {
    this.rest()
    this.endRound(score)
  }
  timeUp(): void {
    this.pending = null
  }

  // ─── Offers ────────────────────────────────────────────────────────────────

  get canAsk(): boolean {
    return this.arcade.problems.available && !this.arcade.over && !this.arcade.clock.grace && !this.asking
  }
  /** After a hill: a parcel every few, if problems can be asked. */
  offerParcel(): Offer | null {
    this.pending = null
    if (!this.canAsk || this.sinceParcel < PARCEL_EVERY) return null
    this.sinceParcel = 0
    this.pending = "chest"
    return "chest"
  }
  /** When the lanterns are out: whether they can be lit again (once a walk). */
  canRelight(relit: boolean): boolean {
    return this.canAsk && !relit
  }
  dropOffer(): void {
    this.pending = null
  }

  /** Ask the host for a problem. `null` if nothing could be asked. A declined parcel stays on offer. */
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
      console.error("[peekaburrow] the problem could not be asked", error)
    } finally {
      this.asking = false
    }
    if (outcome !== "unavailable" && !this.arcade.over) this.arcade.report("offer", { reason: kind, outcome })
    if (kind === "chest" && (outcome === "correct" || outcome === "incorrect")) this.pending = null
    let gift: Item | null = null
    let flowers = 0
    if (outcome === "correct" && kind === "chest") {
      this.save.parcels += 1
      gift = nextGift(this.save, this.owned())
      if (gift) {
        // Given, and put up at once: the next hill shows it.
        this.save.gifts.push(itemKey(gift))
        this.save[gift.shelf] = gift.id
      } else {
        flowers = PARCEL_FLOWERS
        this.save.flowers += flowers
      }
      void this.store()
    }
    return { kind, outcome, secondsAdded, gift, flowers }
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
    if (this.shop(shelf).find((s) => s.item === item)?.action !== "buy") return null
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
      console.error(`[peekaburrow] the spend on ${sku} failed`, error)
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
