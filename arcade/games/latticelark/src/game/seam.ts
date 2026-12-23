// The game's side of the kit, apart from the screens: the save and its store,
// rounds, the egg (a problem), and the shop. No DOM here; seam.test.ts drives
// it against a fake Arcade in every configuration an adult can choose.
//
// Rules this keeps:
//   * The game is whole with points or problems off. Every item is earned by
//     play; points only buy one sooner; an egg only gives one sooner.
//   * A purchase is never lost. Where the host has a record of what was
//     bought, that record is what the child owns. Where it has none, the save
//     is stored after a spend until kept, and no spend is offered meanwhile.
//     No spend is offered where saves are not kept.
//   * Nothing is stored before the load resolves; the revision never goes down.
//   * A problem is asked only on the card after a puzzle, never in one.
//     An offer not taken stays on offer; nothing is reported after time-up.

import type { Arcade, Json, ProblemOutcome } from "../../../../kit/src/index.ts"
import { findItem, has, haveKeys, type Item, ITEMS, itemKey, nextGift, patternOpen, type Shelf, type Worn } from "../catalog.ts"
import { type Kind, kindKey } from "../core/bank.ts"
import { dailyPuzzle, slotOf } from "../core/daily.ts"
import { Play } from "../core/play.ts"
import type { Pattern } from "../core/shape.ts"
import { ASIDE_MAX, called, eased, emptySave, GONE_MAX, kept, LEAN_MAX, leaned, mergeSaves, type Open, openId, plantClover, readSave, recordWin, type SaveData, shareOf, type Slot, today, type Won, winsOf } from "../save.ts"

/** Work done between eggs, counted in seeds: about three small puzzles or one large one. */
export const EGG_EVERY = 8
/** An egg with nothing left to give holds seeds. */
export const EGG_SEEDS = 5

/** Squares found on a board in a visit that bring the day's visitor, won or not. */
export const CALLS_AT = 3

const KEEP_WAITS_MS = [500, 1000, 2000, 4000, 8000, 15000]

export type ShopItem = {
  readonly item: Item
  readonly have: boolean
  /** The host's price, only where a spend could be offered now. */
  readonly price: number | null
  readonly action: "wear" | "buy" | null
}
export type EggAnswer = { readonly outcome: ProblemOutcome; readonly secondsAdded: number; readonly gift: Item | null; readonly seeds: number }
export type WinResult = Won & { readonly fresh: readonly Item[]; /** Not mostly the child's own finding: a clover, and once a day the bed grows too. */ readonly clover: number; /** The bird helped with it. */ readonly together: boolean }

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

export class Seam {
  save: SaveData
  /** This visit, for the end card. */
  readonly visit = { won: 0, seeds: 0, squares: 0 }
  /** The egg on the card, not yet hatched. */
  egg = false

  private readonly arcade: Arcade
  private readonly wait: (ms: number) => Promise<void>
  private readonly today: () => string
  private revision = 0
  private loaded = false
  private readonly loading: Promise<void>
  private markLoaded: () => void = () => {}
  private dirty = false
  private draining: Promise<void> | null = null
  private readonly unkept = new Set<string>()
  private roundOpen = false
  private asking = false
  private buying = false

  constructor(arcade: Arcade, options: { readonly wait?: (ms: number) => Promise<void>; readonly salt?: number; /** The day it is: a simulated child lives many. */ readonly today?: () => string } = {}) {
    this.arcade = arcade
    this.wait = options.wait ?? sleep
    this.today = options.today ?? (() => today())
    this.save = emptySave(options.salt ?? 1 + Math.floor(Math.random() * 0xfffffffe))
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
      if (!loaded.ok) console.error(`[latticelark] the save could not be loaded (${loaded.code})`)
      else if (loaded.save) {
        const theirs = readSave(loaded.save.data)
        // Nothing has been done yet: the kept save is the save, whole. The screens wait for it (`whenLoaded`).
        this.save = this.touched ? mergeSaves(this.save, theirs) : { ...theirs, salt: theirs.salt || this.save.salt }
        this.greet()
        this.turnDay()
        this.revision = Math.max(this.revision, loaded.save.revision)
        changed = true
      }
    } catch (error) {
      console.error("[latticelark] the save could not be loaded", error)
    } finally {
      this.loaded = true
      this.markLoaded()
      const run = this.wanted
      this.wanted = null
      run?.()
    }
    return changed
  }
  private touched = false

  private wanted: (() => void) | null = null
  /** What a child asks for before the save has come is done as soon as it is here (or cannot be had), so nothing kept is written over. The last thing asked for wins. */
  whenLoaded(run: () => void): void {
    if (this.loaded) run()
    else this.wanted = run
  }

  get isLoaded(): boolean {
    return this.loaded
  }

  /** Everyone who has come is written down: a visitor once met never leaves. */
  private greet(): void {
    for (const i of ITEMS) if (i.shelf === "visitor" && !this.save.guests.includes(i.id) && has(this.save, i, this.owned())) this.save.guests.push(i.id)
  }
  store(): Promise<void> {
    this.greet()
    this.touched = true
    if (!this.arcade.saves.available) return Promise.resolve()
    this.dirty = true
    this.draining ??= this.drain().finally(() => {
      this.draining = null
    })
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
          console.error(`[latticelark] the save was not kept (${result.code})`)
          return null
        }
        this.save = mergeSaves(this.save, readSave(result.save.data))
        this.revision = Math.max(this.revision, result.save.revision)
      }
      console.error("[latticelark] the save was not kept (stale three times)")
      return null
    } catch (error) {
      console.error("[latticelark] the save was not kept", error)
      return null
    }
  }

  // ─── Puzzles left open ─────────────────────────────────────────────────────

  keep(slot: Slot, puzzle: Pick<Open, "kind" | "turn" | "salt" | "date">, play: Play): void {
    this.save.open[slot] = { ...puzzle, at: Date.now(), game: play.toData(), ...(this.save.open[slot]?.late ? { late: true } : {}) }
    // A long puzzle is not won in a day; whoever has been busy in the garden is called on all the same.
    if (play.found >= CALLS_AT) this.call()
    void this.store()
  }
  /** Give a puzzle up for another: the next of its size. */
  drop(slot: Slot): void {
    const open = this.save.open[slot]
    delete this.save.open[slot]
    if (open?.late) this.finished(open)
    else if (!open?.date) this.nextTurn(slot)
    void this.store()
  }
  /** Half done, and another is wanted: it waits. */
  setAside(slot: Slot, sameKind = false): void {
    const open = this.save.open[slot]
    if (!open) return
    // Another of the very same: this one was a hard nut.
    if (sameKind) this.save.lean = Math.min(LEAN_MAX, this.save.lean + 1)
    delete this.save.open[slot]
    if (!open.late && !open.date) this.nextTurn(slot)
    this.save.aside = kept([{ ...open, late: true }, ...this.save.aside])
    void this.store()
  }
  /** The latest puzzle of this kind that waits. One of Today's waits under Today. */
  waiting(kind: Kind): Open | undefined {
    return this.save.aside.find((o) => !o.date && kindKey(o.kind) === kindKey(kind))
  }
  /** Today's of this size, if it had to make room for an earlier day's. */
  waitingToday(size: number): Open | undefined {
    return this.save.aside.find((o) => o.date === this.today() && o.kind.size === size)
  }
  /** Those of earlier days that were begun and not finished, the latest first. */
  earlier(): readonly Open[] {
    this.turnDay()
    return this.save.aside.filter((o) => o.date !== "" && o.date !== this.today()).sort((a, b) => (a.date < b.date ? 1 : -1))
  }
  /** A new day: what was begun yesterday waits, every square of it; what was only looked at goes. */
  private turnDay(): void {
    for (const slot of ["d4", "d6", "d9"] as const) {
      const open = this.save.open[slot]
      if (!open || open.date === this.today()) continue
      const d = dailyPuzzle(open.date, slotOf(open.kind.size))
      const play = new Play(d.shape, d.givens, d.solution)
      if (kindKey(d.kind) === kindKey(open.kind) && play.restore(open.game) && play.begun) this.setAside(slot)
      else this.drop(slot)
    }
  }
  /** Every puzzle that waits, the latest first. */
  allWaiting(): readonly Open[] {
    this.turnDay()
    return [...this.save.aside].sort((a, b) => b.at - a.at)
  }
  /** So many wait that one more would crowd another out: before a new one is begun, the child is asked which may go. Nothing goes by itself. */
  get crowded(): boolean {
    this.turnDay()
    return this.save.aside.length >= ASIDE_MAX
  }
  /** The child let it go: another device's save does not bring it back. One of today's may be begun again. */
  letGo(o: Open): void {
    if (o.date !== this.today()) this.save.gone = [...this.save.gone, openId(o)].slice(-GONE_MAX)
    this.forget(o)
  }
  /** No longer in the bank. */
  forget(o: Open): void {
    this.save.aside = this.save.aside.filter((x) => x !== o)
    void this.store()
  }
  /** Put it back where its size is played. */
  takeUp(o: Open): void {
    this.save.aside = this.save.aside.filter((x) => x !== o)
    this.save.open[`${o.date ? "d" : ""}${o.kind.size}` as Slot] = o
    void this.store()
  }
  private finished(o: Open): void {
    this.save.gone = [...this.save.gone, openId(o)].slice(-GONE_MAX)
  }
  private nextTurn(slot: Slot): void {
    this.save.turn[slot] = (this.save.turn[slot] ?? 0) + 1
  }
  turn(size: number): number {
    return this.save.turn[size] ?? 0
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
    this.visit.squares += score
    this.roundOpen = false
  }
  /** The day's visitor. What it brings waits to be named, as all news does. */
  private call(): void {
    if (this.save.met.date === this.today()) return
    const before = haveKeys(this.save, this.owned())
    called(this.save, this.today())
    this.save.unnamed.push(...ITEMS.filter((i) => !before.has(itemKey(i)) && this.has(i)).map(itemKey))
    void this.store()
  }
  get inRound(): boolean {
    return this.roundOpen
  }

  /** A puzzle finished: keep it, report it, end its round with the squares filled in it. */
  win(slot: Slot, kind: Kind, date: string, play: Play, squares: number): WinResult {
    const before = haveKeys(this.save, this.owned())
    const solo = play.helped === 0
    leaned(this.save, play.helped, play.open)
    eased(this.save, kind, play)
    const full = play.worked
    called(this.save, this.today())
    const won = full ? recordWin(this.save, kind, solo, date, shareOf(play)) : this.clover(kind, date)
    const open = this.save.open[slot]
    delete this.save.open[slot]
    if (open?.late) this.finished(open)
    else if (!slot.startsWith("d")) this.nextTurn(slot)
    const after = haveKeys(this.save, this.owned())
    const fresh = ITEMS.filter((i) => after.has(itemKey(i)) && !before.has(itemKey(i)))
    this.save.unnamed.push(...fresh.map(itemKey))
    this.visit.won += 1
    this.visit.seeds += won.seeds
    this.save.toEgg += won.seeds
    void this.store()
    if (!this.arcade.over) this.arcade.report("puzzle-finished", { size: kind.size, pattern: kind.pattern, strength: kind.tier, helped: Math.min(81, play.helped), daily: date ? "yes" : "no" })
    this.endRound(squares)
    return { ...won, fresh, clover: full ? 0 : (this.save.clover[kindKey(kind)] ?? 0), together: play.helped > 0 && !play.theirs }
  }
  private clover(kind: Kind, date: string): Won {
    const { grew, firstToday } = plantClover(this.save, kind, this.today(), date)
    return { seeds: grew ? 1 : 0, wins: winsOf(this.save, kindKey(kind)), firstToday }
  }

  /** Two things earned that no card has named, a visitor first; asked for by the card that draws them, and kept in the save until then. */
  nameTwo(): Item[] {
    const waiting = ITEMS.filter((i) => this.save.unnamed.includes(itemKey(i))).sort((a, b) => Number(b.shelf === "visitor") - Number(a.shelf === "visitor"))
    const now = waiting.slice(0, 2)
    if (now.length === 0) return now
    this.save.unnamed = waiting.slice(2).map(itemKey)
    void this.store()
    return now
  }

  // ─── The egg ───────────────────────────────────────────────────────────────

  /** A problem is on the screen. */
  get busy(): boolean {
    return this.asking
  }
  get canAsk(): boolean {
    return this.arcade.problems.available && !this.arcade.over && !this.arcade.clock.grace && !this.asking
  }
  /** After a win: whether an egg lies in the nest, once enough has been grown and if a problem can be asked. */
  offerEgg(): boolean {
    this.egg = false
    if (!this.canAsk || this.save.toEgg < EGG_EVERY) return false
    this.egg = true
    return true
  }
  timeUp(): void {
    this.egg = false
  }

  /** Ask the host for a problem. `null` if nothing could be asked. Declined, the egg stays. */
  async hatch(): Promise<EggAnswer | null> {
    if (!this.egg || !this.canAsk) return null
    this.asking = true
    let outcome: ProblemOutcome = "unavailable"
    let secondsAdded = 0
    try {
      const result = await this.arcade.problems.ask("chest")
      outcome = result.outcome
      secondsAdded = Math.max(0, result.secondsAdded)
    } catch (error) {
      console.error("[latticelark] the problem could not be asked", error)
    } finally {
      this.asking = false
    }
    if (outcome !== "unavailable" && !this.arcade.over) this.arcade.report("offer", { outcome })
    if (outcome === "correct" || outcome === "incorrect") {
      this.egg = false
      this.save.toEgg = 0
      if (outcome === "incorrect") void this.store()
    }
    let gift: Item | null = null
    let seeds = 0
    if (outcome === "correct") {
      this.save.eggs += 1
      gift = nextGift(this.save, this.owned())
      if (gift) {
        this.save.gifts.push(itemKey(gift))
        // Worn at once by a child who has chosen nothing yet. Over a choice of theirs it is only offered, on the card.
        if (gift.shelf !== "pattern" && gift.shelf !== "visitor" && findItem(gift.shelf, this.wearing(gift.shelf))?.earn === null) this.save[gift.shelf] = gift.id
      } else {
        seeds = EGG_SEEDS
        this.save.seeds += seeds
        this.visit.seeds += seeds
      }
      void this.store()
    }
    return { outcome, secondsAdded, gift, seeds }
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
  patternOpen(p: Pattern): boolean {
    return patternOpen(this.save, this.owned(), p)
  }

  shop(shelf: Shelf): ShopItem[] {
    const balance = this.arcade.wallet.balance
    return ITEMS.filter((i) => i.shelf === shelf).map((item) => {
      const have = this.has(item)
      const price = !have && item.sku !== null && this.canSpend() ? this.arcade.wallet.price(item.sku) : null
      return { item, have, price, action: have ? "wear" : price !== null && balance !== null && balance >= price ? "buy" : null }
    })
  }

  wearing(shelf: Worn): string {
    const item = findItem(shelf, this.save[shelf])
    if (item && this.has(item)) return item.id
    return (ITEMS.find((i) => i.shelf === shelf && i.earn === null) as Item).id
  }
  wear(shelf: Shelf, id: string): boolean {
    if (this.arcade.over) return false
    const item = findItem(shelf, id)
    if (!item || !this.has(item)) return false
    if (shelf !== "pattern" && shelf !== "visitor") this.save[shelf] = id
    void this.store()
    return true
  }

  async buy(shelf: Shelf, id: string): Promise<"bought" | "declined" | "insufficient" | "unavailable" | null> {
    const entry = this.shop(shelf).find((s) => s.item.id === id)
    const sku = entry?.item.sku
    if (entry?.action !== "buy" || !sku) return null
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
      console.error(`[latticelark] the spend on ${sku} failed`, error)
      return "unavailable"
    } finally {
      this.buying = false
    }
  }

  seen(mark: number): boolean {
    return (this.save.seen & mark) !== 0
  }
  see(mark: number): void {
    if (this.seen(mark)) return
    this.save.seen |= mark
    void this.store()
  }
}

