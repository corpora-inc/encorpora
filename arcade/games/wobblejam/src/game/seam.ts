// The game's side of the kit, apart from the screens: the save and its store,
// rounds, offers of a problem, and the wardrobe's shop. No DOM here;
// seam.test.ts drives it against a fake Arcade in every configuration an
// adult can choose.
//
// Rules this keeps:
//   * The game is whole with points or problems off. Every item is earned by
//     play; points only buy one sooner; a crate only gives one sooner.
//   * A purchase is never lost. Where the host has a record of what was
//     bought, that record is what the child owns. Where it has none, the save
//     is stored after a spend until kept, and no spend is offered meanwhile.
//     No spend is offered where saves are not kept.
//   * Nothing is stored before the load resolves; the revision never goes down.
//   * Problems are asked only at a pause: on the results card (a crate) and
//     just after a splash, with the round frozen (keep the tower, or hop back
//     into Splash Out), once a round. Nothing is reported after time-up.

import type { Arcade, Json, ProblemOutcome } from "../../../../kit/src/index.ts"
import { type News, recordRound, type RoundSummary } from "../career.ts"
import { emptySave, mergeSaves, readSave, type SaveData } from "../save.ts"
import { findItem, has, type Item, ITEMS, itemKey, nextGift, type Shelf } from "../wardrobe.ts"

export type Offer = "chest" | "revive"

/** Rounds between offers of a crate. */
export const CRATE_EVERY = 3
/** A crate with nothing left to give gives stars instead. */
export const CRATE_STARS = 3

/** Tries at keeping a save the host could not take, before it waits for the next thing worth keeping. */
const KEEP_TRIES = 4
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
  /** What a crate gave. */
  readonly gift: Item | null
  readonly stars: number
}

export type SeamOptions = { readonly wait?: (ms: number) => Promise<void> }

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

export class Seam {
  save: SaveData = emptySave()
  /** This visit, for the end card. */
  readonly visit = { rounds: 0, wins: 0, stars: 0, stamps: 0 }

  private readonly arcade: Arcade
  private readonly wait: (ms: number) => Promise<void>
  private revision = 0
  private loaded = false
  /** The child's own save has been read, or this device has made it. */
  private met = false
  private readonly loading: Promise<void>
  private markLoaded: () => void = () => {}
  private dirty = false
  private draining: Promise<void> | null = null
  private readonly unkept = new Set<string>()
  private roundOpen = false
  private asking = false
  private buying = false
  private revived = false
  /** Said just before a problem is asked: the host pauses the game once it is up. */
  beforeAsk: (() => void) | null = null
  /** The crate on the results card, not yet opened. */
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
      if (!loaded.ok) console.error(`[wobblejam] the save could not be loaded (${loaded.code})`)
      else if (loaded.save) {
        this.save = this.welcome(readSave(loaded.save.data))
        this.met = true
        this.revision = Math.max(this.revision, loaded.save.revision)
        changed = true
      }
    } catch (error) {
      console.error("[wobblejam] the save could not be loaded", error)
    } finally {
      this.loaded = true
      this.markLoaded()
    }
    return changed
  }

  /**
   * The child's save has come: it is what counts. A new page starts from an
   * empty save, and an empty save chooses nothing: only what the child has
   * really changed while waiting (a round played, a power picked) goes on top.
   */
  private welcome(kept: SaveData): SaveData {
    const fresh = emptySave()
    const { save } = this
    const out = mergeSaves(kept, save)
    for (const k of ["mode", "arena", "perk", "coat", "tray", "topper"] as const) if (save[k] !== fresh[k]) out[k] = save[k]
    if (save.held) out.held = save.held
    return out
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
      // A win, a crate or a coat is not left to the next round to save.
      if (this.unkept.size === 0 && tries >= KEEP_TRIES - 1) return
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
          this.met = true
          this.revision = Math.max(this.revision, result.revision)
          return data
        }
        if (result.code === "too-large" && this.save.held !== null) {
          // The round left part-way is the one thing that can go: the career never is.
          console.warn("[wobblejam] the save was too large: the round under way is not kept in it")
          this.save.held = null
          continue
        }
        if (result.code !== "stale") {
          console.error(`[wobblejam] the save was not kept (${result.code})`)
          return null
        }
        // Another device saved first; or ours never came at the load, and this is it.
        const theirs = readSave(result.save.data)
        this.save = this.met ? mergeSaves(this.save, theirs) : this.welcome(theirs)
        this.met = true
        this.revision = Math.max(this.revision, result.save.revision)
      }
      console.error("[wobblejam] the save was not kept (stale three times)")
      return null
    } catch (error) {
      console.error("[wobblejam] the save was not kept", error)
      return null
    }
  }

  // ─── Rounds ────────────────────────────────────────────────────────────────

  beginRound(): void {
    if (this.arcade.over || this.roundOpen) return
    this.arcade.round.begin()
    this.roundOpen = true
    this.revived = false
    this.pending = null
  }

  endRound(score: number): void {
    if (!this.roundOpen) return
    this.arcade.round.end(score)
    this.roundOpen = false
  }

  get inRound(): boolean {
    return this.roundOpen
  }

  /**
   * A round reached its bell: keep it in the career, report it, end it with
   * the child's score. `open` leaves the ending to `endRound`: in the host's
   * grace the end of the round is the end of play, and the child should see
   * who won first.
   */
  finishRound(summary: RoundSummary, open = false): News {
    this.save.held = null
    const news = recordRound(this.save, summary, this.owned())
    if (summary.mode !== "first") this.save.mode = summary.mode
    this.save.arena = summary.arena
    this.visit.rounds += 1
    if (news.won) this.visit.wins += 1
    this.visit.stars += news.stars
    this.visit.stamps += news.stamps.length
    void this.store()
    if (!this.arcade.over) {
      const me = summary.state.cs[summary.child]
      this.arcade.report("round-finished", {
        mode: summary.mode,
        arena: summary.arena,
        place: news.place,
        score: Math.min(9999, news.score),
        bonks: Math.min(999, me?.st.bonks ?? 0),
      })
    }
    if (!open) this.endRound(news.score)
    return news
  }

  /** The child's save is in, or is known not to come: play may start on it. */
  get ready(): boolean {
    return this.loaded
  }

  /** Keep the round under way, to come back to; `null` lets it go. Stored only when that changes something. */
  hold(round: unknown): void {
    if (round === null && this.save.held === null) return
    this.save.held = round
    void this.store()
  }

  /** A problem is on screen now. */
  get busy(): boolean {
    return this.asking
  }

  /** The bell rang after time ran out: keep what happened, quietly. */
  timeUp(): void {
    this.pending = null
  }

  // ─── Offers ────────────────────────────────────────────────────────────────

  private canAsk(): boolean {
    return this.arcade.problems.available && !this.arcade.over && !this.arcade.clock.grace && !this.asking
  }

  /** After a round: a crate every few rounds, if problems can be asked. */
  offerAfterRound(): Offer | null {
    this.pending = null
    if (!this.canAsk() || this.save.sinceCrate < CRATE_EVERY) return null
    this.pending = "chest"
    return "chest"
  }

  /** Whether the crate on the card can still be opened (the host may have turned problems off). */
  get crateOpen(): boolean {
    return this.pending === "chest" && this.canAsk()
  }

  /** Just after a splash: whether a second chance can be offered (once a round). */
  canRevive(): boolean {
    return this.roundOpen && !this.revived && this.canAsk()
  }

  dropOffer(): void {
    this.pending = null
  }

  /** Ask the host for a problem: the crate on the card, or a second chance. `null` if nothing could be asked. */
  async ask(kind: Offer): Promise<OfferAnswer | null> {
    if (kind === "chest" && this.pending !== "chest") return null
    if (kind === "revive" && (this.revived || !this.roundOpen)) return null
    if (this.asking || this.arcade.over) return null
    this.asking = true
    this.beforeAsk?.()
    let outcome: ProblemOutcome = "unavailable"
    let moreTime = false
    try {
      const result = await this.arcade.problems.ask(kind)
      outcome = result.outcome
      moreTime = result.secondsAdded > 0
    } catch (error) {
      console.error("[wobblejam] the problem could not be asked", error)
    } finally {
      this.asking = false
    }
    if (outcome !== "unavailable" && !this.arcade.over) this.arcade.report("offer", { reason: kind, outcome })
    // Declined or unavailable: nothing happened, the offer stays where it was.
    if (outcome === "declined" || outcome === "unavailable") return { kind, outcome, moreTime, gift: null, stars: 0 }
    let gift: Item | null = null
    let stars = 0
    if (kind === "revive") this.revived = true
    else {
      this.pending = null
      this.save.sinceCrate = 0
      if (outcome === "correct") {
        this.save.crates += 1
        gift = nextGift(this.save, this.owned())
        if (gift) this.save.gifts.push(itemKey(gift))
        else {
          stars = CRATE_STARS
          this.save.stars += stars
        }
      }
      void this.store()
    }
    return { kind, outcome, moreTime, gift, stars }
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

  /** What the critter wears: the save's choice if the child has it, else the first of the shelf. */
  wearing(shelf: Shelf): string {
    const id = shelf === "coat" ? this.save.coat : shelf === "tray" ? this.save.tray : this.save.topper
    const item = findItem(shelf, id)
    if (item && this.has(item)) return id
    return (ITEMS.find((i) => i.shelf === shelf && i.earn === null) as Item).id
  }

  wear(shelf: Shelf, id: string): boolean {
    if (this.arcade.over) return false
    const item = findItem(shelf, id)
    if (!item || !this.has(item)) return false
    if (shelf === "coat") this.save.coat = id
    else if (shelf === "tray") this.save.tray = id
    else this.save.topper = id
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
      console.error(`[wobblejam] the spend on ${sku} failed`, error)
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

  /** Choices kept for next time. */
  choose(perk: string): void {
    if (this.save.perk === perk) return
    this.save.perk = perk
    void this.store()
  }
}
