// The game's side of the kit, apart from the screens: the save and its store,
// rounds, offers of a problem, and the shop. No DOM here; seam.test.ts drives
// it against a fake Arcade in every configuration an adult can choose.
//
// Rules this keeps:
//   * The game is whole with points or problems off. Everything is earned by
//     play; points only open one sooner; a basket only gives one sooner.
//   * A purchase is never lost. Where the host has a record of what was
//     bought, that record is what the child owns. Where it has none, the save
//     is stored after a spend until kept, and no spend is offered meanwhile.
//     No spend is offered where saves are not kept.
//   * Nothing is stored before the load resolves; the revision never goes down.
//   * Problems are asked only at a rest: a basket on the card after a win, and
//     the hedgehog's digging when nothing is left to turn. Never with a card in
//     hand. An offer not taken stays on offer; nothing is reported after time-up.

import type { Arcade, Json, ProblemOutcome } from "../../../../kit/src/index.ts"
import { dealNumber } from "../core/deals.ts"
import { type Deal, Game, type GameData, type Mood } from "../core/game.ts"
import type { VariantId } from "../core/variants.ts"
import { emptySave, mergeSaves, type Pressed, pressFinds, readSave, recordDay, type SaveData } from "../save.ts"
import { findItem, has, haveKeys, type Item, ITEMS, itemKey, type Look, nextGift, type Shelf } from "../wardrobe.ts"

export type Offer = "chest" | "revive"

/** Wins between offers of a basket. */
export const CHEST_EVERY = 2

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
}

/** What a finished game brought. */
export type Harvest = {
  readonly cards: number
  readonly finds: readonly Pressed[]
  readonly opened: readonly Item[]
  /** Today's deal, won for the first time. */
  readonly day: boolean
  /** The fewest moves yet in this patience (not on a first win). */
  readonly fewest: boolean
}

export type SeamOptions = { readonly wait?: (ms: number) => Promise<void>; readonly chance?: () => number }

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

export class Seam {
  save: SaveData = emptySave()
  /** This visit, for the end card. */
  readonly visit = { won: 0, cards: 0, finds: 0 }

  private readonly arcade: Arcade
  private readonly wait: (ms: number) => Promise<void>
  private readonly chance: () => number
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
  /** The basket on the win card, not yet opened. */
  pending: Offer | null = null

  constructor(arcade: Arcade, options: SeamOptions = {}) {
    this.arcade = arcade
    this.wait = options.wait ?? sleep
    this.chance = options.chance ?? Math.random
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
      if (!loaded.ok) console.error(`[fernpatience] the save could not be loaded (${loaded.code})`)
      else if (loaded.save) {
        const theirs = readSave(loaded.save.data)
        // Before anything was played, every choice comes from the save.
        const fresh = !this.dirty && this.save.cards === 0 && this.save.resume === null
        this.save = fresh ? theirs : mergeSaves(this.save, theirs)
        this.revision = Math.max(this.revision, loaded.save.revision)
        changed = true
      }
    } catch (error) {
      console.error("[fernpatience] the save could not be loaded", error)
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
          console.error(`[fernpatience] the save was not kept (${result.code})`)
          return null
        }
        this.save = mergeSaves(this.save, readSave(result.save.data))
        this.revision = Math.max(this.revision, result.save.revision)
      }
      console.error("[fernpatience] the save was not kept (stale three times)")
      return null
    } catch (error) {
      console.error("[fernpatience] the save was not kept", error)
      return null
    }
  }

  // ─── Deals and games in progress ───────────────────────────────────────────

  /** The next deal of a patience, never one dealt before while there are new ones. */
  nextDeal(v: VariantId, mood: Mood): Deal {
    const n = mood === "wild" ? 0 : this.save.dealt[mood][v]
    if (mood !== "wild") this.save.dealt[mood][v] = n + 1
    this.save.game = v
    this.save.mood = mood
    return dealNumber(v, mood, n, this.chance())
  }

  /** Keep a game in progress: today's deal has a place of its own. */
  keep(game: Game | null, daily: boolean): void {
    const data: GameData | null = game && !game.won ? game.toData() : null
    if (daily) this.save.today = data
    else this.save.resume = data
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

  /** A game is over, won or left: its cards count either way. The round ends with the cards that got home. */
  finish(game: Game): Harvest {
    const { variant, mood, day } = game.deal
    const before = haveKeys(this.save, this.owned())
    const won = game.won
    const cards = game.home
    const best = this.save.best[variant]
    let finds: Pressed[] = []
    let first = false
    if (day) this.save.today = null
    else this.save.resume = null
    if (cards > 0 || game.moves.length > 0) {
      // A deal left, taken back and played on counts only what it brought home since.
      const more = Math.max(0, cards - Math.max(0, game.counted))
      this.save.cards += more
      if (game.counted < 0) this.save.played[variant] += 1
      this.visit.cards += more
    }
    if (won) this.save.aside = null
    else if (game.moves.length > 0) this.save.aside = { ...game.toData(), c: Math.max(cards, game.counted) }
    if (won) {
      this.save.wins[variant] += 1
      this.save.best[variant] = best === 0 ? game.moves.length : Math.min(best, game.moves.length)
      finds = pressFinds(this.save, mood, this.chance)
      if (day) first = recordDay(this.save, day)
      this.visit.won += 1
      this.visit.finds += finds.length
      this.sinceChest += 1
    }
    void this.store()
    if (!this.arcade.over && game.moves.length > 0) this.arcade.report("game-over", { patience: variant, deal: day ? "today" : mood, won: won ? 1 : 0, cards, moves: Math.min(9999, game.moves.length) })
    this.endRound(cards)
    const after = haveKeys(this.save, this.owned())
    return { cards, finds, opened: ITEMS.filter((i) => after.has(itemKey(i)) && !before.has(itemKey(i))), day: first, fewest: won && best > 0 && game.moves.length < best }
  }

  /** The deal starts from its first card again: how it stood can be taken back too. */
  setAside(game: Game): void {
    if (game.moves.length > 0) this.save.aside = game.toData()
  }

  /** The deal left for `fresh`, while `fresh` is still untouched; `fresh` goes back to be the next one dealt. */
  takeBack(fresh: Game): Game | null {
    const game = Game.from(this.save.aside)
    if (!game || fresh.moves.length > 0) return null
    this.save.aside = null
    const { variant, mood, seed, day } = fresh.deal
    if (!day && mood !== "wild" && seed !== game.deal.seed && this.save.dealt[mood][variant] > 0) this.save.dealt[mood][variant] -= 1
    if (!game.deal.day) {
      this.save.game = game.deal.variant
      this.save.mood = game.deal.mood
    }
    return game
  }

  timeUp(): void {
    this.pending = null
  }

  // ─── Offers ────────────────────────────────────────────────────────────────

  get canAsk(): boolean {
    return this.arcade.problems.available && !this.arcade.over && !this.arcade.clock.grace && !this.asking
  }

  /** After a win: a basket every few wins, if problems can be asked. */
  offerAfterWin(): Offer | null {
    this.pending = null
    if (!this.canAsk || this.sinceChest < CHEST_EVERY || !nextGift(this.save, this.owned())) return null
    this.sinceChest = 0
    this.pending = "chest"
    return "chest"
  }

  /** With nothing left to turn: whether Burr can offer to dig (once a game). */
  canDig(game: Game): boolean {
    return this.canAsk && !game.dug && !game.won
  }

  dropOffer(): void {
    this.pending = null
  }

  /** Ask the host for a problem. `null` if nothing could be asked. A declined basket stays on offer. */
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
      console.error("[fernpatience] the problem could not be asked", error)
    } finally {
      this.asking = false
    }
    if (outcome !== "unavailable" && !this.arcade.over) this.arcade.report("offer", { reason: kind, outcome })
    // Answered either way, the basket is spent; declined or unavailable, it stays.
    if (kind === "chest" && (outcome === "correct" || outcome === "incorrect")) this.pending = null
    let gift: Item | null = null
    if (outcome === "correct" && kind === "chest") {
      this.save.chests += 1
      gift = nextGift(this.save, this.owned())
      if (gift) {
        // Given, and worn at once: the next deal shows it.
        this.save.gifts.push(itemKey(gift))
        if (gift.shelf !== "games") this.save[gift.shelf] = gift.id
      }
      void this.store()
    }
    return { kind, outcome, secondsAdded, gift }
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

  hasGame(id: VariantId): boolean {
    const item = findItem("games", id)
    return item !== null && this.has(item)
  }

  entry(item: Item): ShopItem {
    const balance = this.arcade.wallet.balance
    const have = this.has(item)
    const price = !have && item.sku !== null && this.canSpend() ? this.arcade.wallet.price(item.sku) : null
    return { item, have, price, action: have ? "wear" : price !== null && balance !== null && balance >= price ? "buy" : null }
  }

  shop(shelf: Shelf): ShopItem[] {
    return ITEMS.filter((i) => i.shelf === shelf).map((item) => this.entry(item))
  }

  wearing(shelf: Look): string {
    const id = this.save[shelf]
    const item = findItem(shelf, id)
    if (item && this.has(item)) return id
    return (ITEMS.find((i) => i.shelf === shelf && i.earn === null) as Item).id
  }

  wear(shelf: Look, id: string): boolean {
    if (this.arcade.over) return false
    const item = findItem(shelf, id)
    if (!item || !this.has(item)) return false
    this.save[shelf] = id
    void this.store()
    return true
  }

  async buy(shelf: Shelf, id: string): Promise<"bought" | "declined" | "insufficient" | "unavailable" | null> {
    const item = findItem(shelf, id)
    if (!item?.sku || this.entry(item).action !== "buy") return null
    const sku = item.sku
    this.buying = true
    try {
      const result = await this.arcade.wallet.spend(sku)
      if (!result.ok) return result.code
      if (!this.save.own.includes(sku)) this.save.own.push(sku)
      if (!this.arcade.wallet.ownedKnown) this.unkept.add(sku)
      if (shelf !== "games") this.wear(shelf, id)
      void this.store()
      return "bought"
    } catch (error) {
      console.error(`[fernpatience] the spend on ${sku} failed`, error)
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
