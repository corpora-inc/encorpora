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
import { wildSeed } from "../core/deals.ts"
import { type Guest, guestDue, GUESTS } from "../core/guests.ts"
import { moved, nextSeed, putBack } from "../core/ladder.ts"
import { type Deal, Game, type GameData, type Mood } from "../core/game.ts"
import { DIG, type Step } from "../core/rules.ts"
import { VARIANTS, type VariantId } from "../core/variants.ts"
import { CHOSEN, type Choice, emptySave, fitted, markOver, joinSaves, type Pressed, pressFinds, readSave, recordDay, type SaveData, TOUR, totalPlayed, totalWins, wait } from "../save.ts"
import { findItem, has, haveKeys, type Item, ITEMS, itemKey, type Look, nextGift, type Shelf } from "../wardrobe.ts"

export type Offer = "chest" | "revive"

/** Moves that make a deal left one that was played, not only looked at. */
const TRIED = 10
/** Gentle wins in a row before Burr speaks of a trickier deal. */
const READY = 4
/** Deals Play stays away from a patience after a visit that was lost: the longer, the harder it is for a young child. */
const AWAY: Readonly<Record<VariantId, number>> = { classic: 10, three: 20, cobweb: 20, windfall: 20, burrows: 24, tangle: 40 }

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
  /** The save as the host last had it, and this visit too. */
  private base: SaveData = emptySave()
  private readonly unkept = new Set<string>()
  private roundOpen = false
  /** The choices made by hand since this visit began: these, and no others, win over a save that comes late. */
  private readonly chose = new Set<Choice>()
  /** What play opened and no card has shown yet. */
  get fresh(): readonly Item[] {
    return ITEMS.filter((i) => this.save.unseen.includes(itemKey(i)))
  }
  private known: Set<string> | null = null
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
        this.save = fresh ? structuredClone(theirs) : joinSaves(this.base, this.save, theirs, this.chose)
        this.base = structuredClone(theirs)
        this.known = null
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
        const data = fitted(JSON.parse(JSON.stringify(this.save)) as SaveData)
        const result = await this.arcade.saves.store(data as unknown as Json, this.revision)
        if (result.ok) {
          this.revision = Math.max(this.revision, result.revision)
          this.base = data
          return data
        }
        if (result.code !== "stale") {
          console.error(`[fernpatience] the save was not kept (${result.code})`)
          return null
        }
        const theirs = readSave(result.save.data)
        this.save = joinSaves(this.base, this.save, theirs, this.chose)
        this.base = structuredClone(theirs)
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

  /** The next deal of a patience chosen by hand: near where the child stands, and new while there are new ones there. */
  nextDeal(v: VariantId, mood: Mood): Deal {
    const before = this.standing()
    this.choose("game", v)
    this.choose("mood", mood)
    this.save.tour = CHOSEN
    return this.dealt(this.dealOf(v, mood), before)
  }

  /** A deal of this patience, whatever the child has chosen. */
  dealOf(v: VariantId, mood: Mood): Deal {
    return { variant: v, mood, seed: mood === "wild" ? wildSeed(this.chance()) : nextSeed(v, mood, this.save.climb[mood][v]) }
  }

  /** The child's own patience: the one last chosen by hand. */
  get own(): VariantId {
    return this.hasGame(this.save.game) ? this.save.game : "classic"
  }

  /**
   * What Play deals next: mostly the child's own patience, in the mood they
   * chose, and now and then another that is open, so a child who only ever taps
   * Play sees them all. One just opened comes first; else the one played least.
   * A visit is always gentle, never follows a loss, and after one that was lost
   * Play stays away from that patience for a good while.
   */
  playsNext(): { variant: VariantId; mood: Mood } {
    const own = { variant: this.own, mood: this.save.mood }
    const other = this.visits()
    return other ? { variant: other, mood: "gentle" } : own
  }

  private visits(): VariantId | null {
    const { played, tour, away } = this.save
    const others = VARIANTS.map((v) => v.id).filter((id) => id !== this.own && this.hasGame(id) && away[id] === 0)
    const fresh = others.find((id) => played[id] === 0)
    if (fresh && tour < TOUR) return fresh
    if (others.length === 0 || tour > 0) return null
    return others.reduce((a, b) => (played[b] < played[a] ? b : a))
  }

  playDeal(): Deal {
    const before = this.standing()
    const { variant, mood } = this.playsNext()
    const { away } = this.save
    this.save.tour = variant === this.own ? Math.max(0, this.save.tour - 1) : TOUR
    for (const v of VARIANTS) away[v.id] = Math.max(0, away[v.id] - 1)
    return this.dealt(this.dealOf(variant, mood), before)
  }

  /** What stood before the last deal was dealt: taking it back puts that back too. */
  private before: { seed: number; game: VariantId; mood: Mood; tour: number } | null = null
  private standing() {
    return { game: this.save.game, mood: this.save.mood, tour: this.save.tour }
  }
  private dealt(d: Deal, before: { game: VariantId; mood: Mood; tour: number }): Deal {
    this.before = { seed: d.seed, ...before }
    return d
  }

  /** The finale of this win: the one chosen every other time, and between them the others there are, in turn. */
  finale(): string {
    const worn = this.wearing("flourish")
    const others = ITEMS.filter((i) => i.shelf === "flourish" && i.id !== worn && this.has(i))
    const wins = totalWins(this.save)
    return wins % 2 === 1 || others.length === 0 ? worn : (others[(wins / 2) % others.length] as Item).id
  }

  /** A choice made by hand. One that only says again what the save says is none. */
  choose<K extends Choice>(what: K, value: SaveData[K]): void {
    if (this.save[what] === value) return
    this.save[what] = value
    this.chose.add(what)
  }

  /**
   * Keep a game in progress: today's deal has a place of its own. Its cards
   * count as they come home, each once, however often it is undone.
   */
  keep(game: Game | null, daily: boolean): void {
    if (game && !game.won) {
      if (game.id === 0) game.id = this.newId()
      this.count(game)
    }
    const data: GameData | null = game && !game.won ? game.toData() : null
    if (daily) this.save.today = data
    else {
      // A merge may have put another deal here while this one lay on the table: that one waits.
      const other = this.save.resume
      if (data && other && other.i !== data.i && !(other.v === data.v && other.s === data.s)) wait(this.save, other)
      this.save.resume = data
    }
    void this.store()
  }

  /** With no deal in hand, one that waits is the next to go on. */
  nextWaiting(): void {
    if (this.save.resume !== null || this.save.waiting.length === 0) return
    const [first, ...rest] = this.save.waiting
    this.save.resume = first ?? null
    this.save.waiting = rest
    void this.store()
  }

  /** Tells one game from another, on any device: the clock is in it, so a seed alone never makes the same twice. */
  private newId(): number {
    return 1 + ((Math.floor(this.chance() * 0x7ffffffe) ^ (Date.now() + 2 * this.ids++)) & 0x7ffffffe)
  }
  private ids = 0

  private count(game: Game): void {
    const before = this.known ?? haveKeys(this.save, this.owned())
    const more = Math.max(0, game.home - game.counted)
    this.save.cards += more
    this.visit.cards += more
    game.counted = Math.max(game.counted, game.home)
    this.notice(before)
  }

  /** What was opened since `before`, kept until a card has shown it. */
  private notice(before: ReadonlySet<string>): void {
    const after = haveKeys(this.save, this.owned())
    for (const i of ITEMS) if (after.has(itemKey(i)) && !before.has(itemKey(i)) && !this.save.unseen.includes(itemKey(i))) this.save.unseen.push(itemKey(i))
    this.known = after
  }

  /** Today's deal of another day, still unfinished: it goes on as any deal does, now or when the one in hand is done. */
  settleDay(day: string): void {
    const kept = this.save.today
    if (!kept || kept.d === day) return
    this.save.today = null
    const game = Game.from(kept)
    if (game && game.moves.length > 0) {
      this.count(game)
      const { d: _day, ...plain } = game.toData()
      if (this.save.resume === null) this.save.resume = plain
      // Too long to wait beside the others: it has the place of the deal the child gave up.
      else if (!wait(this.save, plain)) this.save.aside = { ...plain, c: game.counted }
    }
    void this.store()
  }

  /** Who comes to see Burr now, in a deal in hand: someone new when they are due. */
  guest(): Guest | null {
    const who = guestDue(this.save.guests, totalPlayed(this.save) + 1)
    if (who) {
      this.save.guests[who.id] = 1
      void this.store()
    }
    return who
  }

  /** One who has come before, or null. */
  oldGuest(): Guest | null {
    const met = GUESTS.filter((g) => this.save.guests[g.id])
    return met[Math.min(met.length - 1, Math.floor(this.chance() * met.length))] ?? null
  }

  /** After gentle wins in a row Burr may speak of a trickier deal; then not for as many again. */
  offerTrickier(): boolean {
    if (this.save.mood !== "gentle" || this.save.run.gentle < READY) return false
    this.save.run.gentle = 0
    void this.store()
    return true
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
    const won = game.won
    const cards = game.home
    const best = this.save.best[variant]
    let finds: Pressed[] = []
    let first = false
    if (day) this.save.today = null
    else this.save.resume = null
    markOver(this.save, game.id)
    this.count(game)
    const touched = cards > 0 || game.moves.length > 0
    if (touched && !game.left) this.save.played[variant] += 1
    if (!day && mood !== "wild" && (won || (!game.left && game.moves.length >= TRIED))) {
      moved(variant, mood, this.save.climb[mood][variant], won)
      this.save.run[mood] = won ? this.save.run[mood] + 1 : 0
    }
    if (touched && !won) {
      this.save.tour = Math.max(TOUR, this.save.tour)
      if (variant !== this.own) this.save.away[variant] = AWAY[variant]
    }
    if (won) this.dropAside()
    else if (game.moves.length > 0) {
      game.left = true
      this.save.aside = game.toData()
    }
    if (won) {
      const before = haveKeys(this.save, this.owned())
      this.save.wins[variant] += 1
      this.save.best[variant] = best === 0 ? game.moves.length : Math.min(best, game.moves.length)
      finds = pressFinds(this.save, mood, this.chance)
      if (day) first = recordDay(this.save, day)
      this.visit.won += 1
      this.visit.finds += finds.length
      this.save.since += 1
      this.notice(before)
    }
    void this.store()
    if (!this.arcade.over && game.moves.length > 0) this.arcade.report("game-over", { patience: variant, deal: day ? "today" : mood, won: won ? 1 : 0, cards, moves: Math.min(9999, game.moves.length) })
    this.endRound(cards)
    // The card after a win shows all that was opened on the way to it; a deal left shows nothing, so it waits.
    const opened = won ? this.fresh : []
    return { cards, finds, opened, day: first, fewest: won && best > 0 && game.moves.length < best }
  }

  /** Burr digs, and what is dug is kept at once. */
  dig(game: Game): Step | null {
    const step = game.play(DIG)
    if (step) this.keep(game, game.deal.day !== undefined)
    return step
  }

  /** These have been drawn on a card: they are news no longer. */
  shown(items: readonly Item[]): void {
    const keys = new Set(items.map(itemKey))
    if (!this.save.unseen.some((k) => keys.has(k))) return
    this.save.unseen = this.save.unseen.filter((k) => !keys.has(k))
    void this.store()
  }

  /** The deal starts from its first card again: how it stood can be taken back too. */
  setAside(game: Game): void {
    if (game.moves.length > 0) this.save.aside = { ...game.toData(), i: this.newId() }
  }

  private dropAside(): void {
    markOver(this.save, -(this.save.aside?.i ?? 0))
    this.save.aside = null
  }

  /** The deal left for `fresh`, while `fresh` is still untouched; `fresh` goes back to be the next one dealt. */
  takeBack(fresh: Game): Game | null {
    const game = Game.from(this.save.aside)
    if (!game || fresh.moves.length > 0) return null
    this.dropAside()
    // The deal goes on as a new game: the old one was marked over when it was left.
    game.id = 0
    markOver(this.save, fresh.id)
    const { variant, mood, seed, day } = fresh.deal
    if (!day && mood !== "wild" && seed !== game.deal.seed) putBack(variant, this.save.climb[mood][variant], seed)
    if (this.before?.seed === seed) {
      this.choose("game", this.before.game)
      this.choose("mood", this.before.mood)
      this.save.tour = this.before.tour
    } else if (!game.deal.day) this.choose("mood", game.deal.mood)
    return game
  }

  /** A child leaves a deal for the next one: a deal that waits is first. */
  goesOn(): Game | null {
    this.nextWaiting()
    return Game.from(this.save.resume)
  }

  /** Whether a deal that waited had to give way since Burr last said so. */
  get hasSwept(): boolean {
    return this.save.swept > 0
  }
  saidSwept(): void {
    this.save.swept = 0
    void this.store()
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
    if (!this.canAsk || this.save.since < CHEST_EVERY || !nextGift(this.save, this.owned())) return null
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
    if (kind === "chest" && (outcome === "correct" || outcome === "incorrect")) {
      this.pending = null
      this.save.since = 0
      void this.store()
    }
    let gift: Item | null = null
    if (outcome === "correct" && kind === "chest") {
      this.save.chests += 1
      gift = nextGift(this.save, this.owned())
      if (gift) {
        // Given, and worn at once: the next deal shows it.
        this.save.gifts.push(itemKey(gift))
        if (gift.shelf !== "games") this.choose(gift.shelf, gift.id)
        this.known = haveKeys(this.save, this.owned())
        // News until a card has drawn it, even if the visit ends first.
        this.save.unseen = [...new Set([...this.save.unseen, itemKey(gift)])]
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
    this.choose(shelf, id)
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
      this.known = haveKeys(this.save, this.owned())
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
