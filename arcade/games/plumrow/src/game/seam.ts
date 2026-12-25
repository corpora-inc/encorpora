// The game's side of the kit, apart from the screens: the save and its store,
// rounds, offers of a problem, and the wardrobe's shop. No DOM here;
// seam.test.ts drives it against a fake Arcade in every configuration an
// adult can choose.
//
// Rules this keeps:
//   * The game is whole with points or problems off. Every look is earned by
//     play; points only buy one sooner; a basket only gives one sooner.
//   * A purchase is never lost. Where the host has a record of what was
//     bought, that record is what the child owns. Where it has none, the save
//     is stored after a spend until kept, and no spend is offered meanwhile.
//     No spend is offered where saves are not kept.
//   * Nothing is stored before the load resolves; the revision never goes down.
//   * Problems are asked only at a pause: a picnic basket on the card after a
//     game, and a second chance after a lost one. Never in a game. An offer
//     not taken stays on offer; nothing is reported after time-up. Playing
//     again never asks for one.

import type { Arcade, Json, ProblemOutcome } from "../../../../kit/src/index.ts"
import { ANIMALS, type AnimalId } from "../core/animals.ts"
import type { Facts } from "../core/jars.ts"
import { jarsFrom } from "../core/jars.ts"
import { PACK, type PuzzleKind } from "../core/puzzles.ts"
import { Rng } from "../core/rng.ts"
import { TWISTS, type TwistId } from "../core/twists.ts"
import type { Match } from "./match.ts"
import { beaten, emptySave, ended, GOLD_LID, LEFT, markSolved, mergeSaves, packSolved, readSave, recordDaily, type Resume, RUN_OPENS, type SaveData, takeUp, twistOpen, WON, WON_ALONE, WON_SECOND } from "../save.ts"
import { findItem, GIFT_ORDER, has, haveKeys, type Item, ITEMS, itemKey, nextGift, type Shelf } from "../wardrobe.ts"

export type Offer = "chest" | "revive"

/** Games and puzzles finished between picnic baskets. */
export const BASKET_EVERY = 3

/** Puzzles past the pack between lanterns, and days of today's puzzle, in a row or not. */
export const LANTERN_EVERY = 10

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
  /** A lantern for the home tree, when every look has been given. */
  readonly lantern: boolean
}

/** What a finished game or puzzle brought: for its card. */
export type News = {
  /** Blossom bits won for the first time. */
  readonly blossoms: number
  /** Jars filled for the first time, by index. */
  readonly jars: readonly number[]
  /** Jars that have just had their gold lid. */
  readonly gold: readonly number[]
  /** This animal beaten in this twist for the first time. */
  readonly ribbon: TwistId | null
  /** And with no help for the first time. */
  readonly goldRibbon: TwistId | null
  readonly looks: readonly Item[]
  readonly met: AnimalId | null
  readonly twist: TwistId | null
  readonly runOpened: boolean
  readonly best: boolean
  /** A lantern, for every tenth puzzle past the pack. */
  readonly lantern: boolean
}

/** Things finished in a visit with nothing new, before something kept back is given. */
export const QUIET = 5
/** The visits in which there is always something. Later a look is given in the third quiet visit running; and the last few are kept for a long career, where none waits for news longer than this. */
const FIRST_VISITS = 12
const LONGEST_QUIET = 9
const KEPT = 6

export type SeamOptions = { readonly wait?: (ms: number) => Promise<void> }

/** The harvest run: which animal, and which twist, stands at each step. */
export function runStep(save: SaveData, at: number, seed: number): { who: AnimalId; twist: TwistId } {
  const climb = [0, 1, 2, 3, 4, 5, 5, 6, 6, 7, 7, 8] as const
  const rng = new Rng((seed + at * 977) >>> 0)
  const rung = at < climb.length ? (climb[at] as number) : 6 + rng.int(3)
  const open = TWISTS.filter((t) => t.id !== "classic" && twistOpen(save, t.id))
  const twist = at % 2 === 1 && open.length > 0 ? rng.pick(open).id : "classic"
  return { who: (ANIMALS[rung] as { id: AnimalId }).id, twist }
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

export class Seam {
  save: SaveData = emptySave()
  /** This visit, for the end card. */
  readonly visit = { games: 0, won: 0, blossoms: 0, jars: 0, puzzles: 0, run: 0 }

  private readonly arcade: Arcade
  private readonly wait: (ms: number) => Promise<void>
  private revision = 0
  private loaded = false
  /** The child's own save has been read, or this device has made it. */
  private met = false
  /** Told when that save comes late, by way of a store: what is put on may have changed. */
  onMet: () => void = () => {}
  private readonly loading: Promise<void>
  private markLoaded: () => void = () => {}
  private dirty = false
  private draining: Promise<void> | null = null
  private readonly unkept = new Set<string>()
  private roundOpen = false
  private asking = false
  /** The puzzle Play led to, until it is solved. */
  private trying = false
  /** Things finished in this visit, and whether any of them brought something new. */
  private done = 0
  private fresh = false
  private buying = false
  /** The basket on the card, not yet opened. */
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
      if (!loaded.ok) console.error(`[plumrow] the save could not be loaded (${loaded.code})`)
      else if (loaded.save) {
        this.save = takeUp(this.save, readSave(loaded.save.data))
        this.met = true
        this.revision = Math.max(this.revision, loaded.save.revision)
        changed = true
      }
    } catch (error) {
      console.error("[plumrow] the save could not be loaded", error)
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
      // Whatever it was is tried again; a purchase, until it is kept.
      if (this.unkept.size === 0 && tries >= KEEP_WAITS_MS.length) return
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
        if (result.code !== "stale") {
          console.error(`[plumrow] the save was not kept (${result.code})`)
          return null
        }
        // Another device saved first; or ours never came at the load, and this is it: an empty save chooses nothing.
        const late = !this.met
        const theirs = readSave(result.save.data)
        this.save = late ? takeUp(this.save, theirs) : mergeSaves(this.save, theirs)
        this.met = true
        this.revision = Math.max(this.revision, result.save.revision)
        if (late) this.onMet()
      }
      console.error("[plumrow] the save was not kept (stale three times)")
      return null
    } catch (error) {
      console.error("[plumrow] the save was not kept", error)
      return null
    }
  }

  // ─── A game in progress ──────────────────────────────────────────────────

  keepResume(resume: Resume | null): void {
    // A harvest game is not lost, nor got out of, by playing something else: it waits.
    const { resume: before } = this.save
    if (resume?.mode === "run") this.save.held = null
    else if (before?.mode === "run") this.save.held = before
    this.save.resume = resume
    void this.store()
  }

  /** Keep the game being played, once there is a move in it: one only looked in on does not take the place of the one kept. */
  keepGame(match: Pick<Match, "resume">): void {
    const resume = match.resume()
    if (resume) this.keepResume(resume)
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

  /** Do something to the save and say what it opened. */
  private news(change: () => { blossoms?: number; jars?: number[]; gold?: number[]; ribbon?: TwistId | null; goldRibbon?: TwistId | null; best?: boolean; lantern?: boolean }): News {
    const { save } = this
    const owned = this.owned()
    const looks = haveKeys(save, owned)
    const wasBeaten = beaten(save)
    const twists = new Set(TWISTS.filter((t) => twistOpen(save, t.id)).map((t) => t.id))
    const puzzled = packSolved(save) > 0
    const dailied = save.daily.days > 0
    const did = change()
    const now = beaten(save)
    this.done += 1
    if (this.done === 1) {
      save.visits += 1
      save.quiet += 1
    }
    const brought = () => TWISTS.some((t) => !twists.has(t.id) && twistOpen(save, t.id)) || ITEMS.some((i) => !looks.has(itemKey(i)) && has(save, i, owned))
    if (now > wasBeaten || (did.blossoms ?? 0) > 0 || (did.jars ?? []).length > 0 || did.ribbon || did.goldRibbon || (!puzzled && packSolved(save) > 0) || (!dailied && save.daily.days > 0) || brought()) this.fresh = true
    // A visit well under way that has brought nothing new: something was kept back for it.
    let present: Item | null = null
    if (!this.fresh && this.done >= QUIET && now > 0) {
      const next = TWISTS.findIndex((t) => !twistOpen(save, t.id))
      if (next >= 0) save.early = next
      else if (save.visits <= FIRST_VISITS || save.quiet >= (GIFT_ORDER.filter((key) => !looks.has(key)).length > KEPT ? 3 : LONGEST_QUIET)) {
        present = nextGift(save, owned)
        if (present) save.gifts.push(itemKey(present))
      }
      this.fresh = next >= 0 || present !== null
    }
    if (this.fresh) save.quiet = 0
    const news: News = {
      blossoms: did.blossoms ?? 0,
      jars: did.jars ?? [],
      gold: did.gold ?? [],
      ribbon: did.ribbon ?? null,
      goldRibbon: did.goldRibbon ?? null,
      looks: ITEMS.filter((i) => !looks.has(itemKey(i)) && has(save, i, owned)),
      met: now > wasBeaten ? (ANIMALS.find((a) => (save.animals[a.id].b & WON) === 0)?.id ?? null) : null,
      twist: TWISTS.find((t) => !twists.has(t.id) && twistOpen(save, t.id))?.id ?? null,
      runOpened: wasBeaten < RUN_OPENS && now >= RUN_OPENS,
      best: did.best ?? false,
      lantern: did.lantern ?? false,
    }
    this.visit.jars += news.jars.length
    void this.store()
    return news
  }

  /** A game has ended: keep it, report it, end its round (3 for a win, 1 shared, 0 lost). */
  finishGame(facts: Facts, mode: "game" | "run"): News {
    const { save, visit } = this
    const news = this.news(() => {
      const tally = save.animals[facts.who]
      save.games += 1
      visit.games += 1
      if (mode === "run") save.held = null
      else if (save.resume?.mode === "run") save.held = save.resume
      save.resume = null
      ended(save, facts.won ? "w" : facts.shared ? "s" : "l")
      let fresh = 0
      let ribbon: TwistId | null = null
      let goldRibbon: TwistId | null = null
      const gold: number[] = []
      if (facts.won) {
        tally.w += 1
        tally.r = 0
        visit.won += 1
        // Blossoms are for the plain game against each animal; the run and the twists have their own marks.
        if (facts.twist === "classic" && mode === "game") {
          const won = WON | (facts.second ? WON_SECOND : 0) | (facts.helped ? 0 : WON_ALONE)
          fresh = won & ~tally.b
          tally.b |= won
        }
        const bit = 1 << ANIMALS.findIndex((a) => a.id === facts.who)
        if (facts.twist !== "classic" && (save.twists[facts.twist] & bit) === 0) ribbon = facts.twist
        save.twists[facts.twist] |= bit
        if (facts.twist !== "classic" && !facts.helped) {
          if ((save.alone[facts.twist] & bit) === 0) goldRibbon = facts.twist
          save.alone[facts.twist] |= bit
        }
      } else if (facts.shared) {
        tally.s += 1
        tally.r = 0
      } else {
        tally.l += 1
        tally.r = Math.min(99, tally.r + 1)
      }
      for (let b = fresh; b > 0; b &= b - 1) visit.blossoms += 1
      const jars = jarsFrom(facts).filter((i) => {
        save.jars[i] = (save.jars[i] ?? 0) + 1
        if (save.jars[i] === GOLD_LID) gold.push(i)
        return save.jars[i] === 1
      })
      let best = false
      if (mode === "run") {
        if (facts.won || facts.shared) {
          // Shared is not lost: the run goes on past it.
          save.run.at += 1
          visit.run = Math.max(visit.run, save.run.at)
          if (save.run.at > save.run.best) {
            save.run.best = save.run.at
            best = true
          }
        } else save.run.lost = true
      }
      return { blossoms: fresh, jars, gold, ribbon, goldRibbon, best }
    })
    const result = facts.won ? "won" : facts.shared ? "shared" : "lost"
    if (!this.arcade.over) this.arcade.report("game", { who: facts.who, twist: facts.twist, result, moves: Math.min(200, facts.total) })
    this.endRound(facts.won ? 3 : facts.shared ? 1 : 0)
    this.save.since += 1
    void this.store()
    return news
  }

  /** A lost game carried on after a second chance: the loss is taken back. */
  takeBackLoss(who: AnimalId): void {
    const tally = this.save.animals[who]
    tally.l = Math.max(0, tally.l - 1)
    tally.r = Math.max(0, tally.r - 1)
    this.save.games = Math.max(0, this.save.games - 1)
    this.done = Math.max(0, this.done - 1)
    if (this.done === 0) {
      this.save.visits = Math.max(0, this.save.visits - 1)
      this.save.quiet = Math.max(0, this.save.quiet - 1)
    }
    if (this.save.form.endsWith("l")) this.save.form = this.save.form.slice(0, -1)
    this.visit.games = Math.max(0, this.visit.games - 1)
    this.save.since = Math.max(0, this.save.since - 1)
    void this.store()
  }

  /** A second chance won: the loss is taken back, the last turns come out, and the game is kept, all before anything is shown. */
  carryOn(match: Pick<Match, "start" | "secondChance" | "resume">): void {
    this.takeBackLoss(match.start.who)
    match.secondChance()
    delete this.save.run.lost
    this.keepResume(match.resume())
  }

  /** Begin a new harvest run. */
  startRun(seed: number): void {
    this.save.run.at = 0
    this.save.run.seed = seed
    delete this.save.run.lost
    this.save.held = null
    void this.store()
  }

  /** The run is over: how far it came. */
  endRun(): number {
    const at = this.save.run.at
    if (this.save.run.seed === 0) return at
    this.save.run.at = 0
    this.save.run.seed = 0
    delete this.save.run.lost
    this.save.run.runs += 1
    if (!this.arcade.over) this.arcade.report("run", { length: Math.min(9999, at) })
    void this.store()
    return at
  }

  /** Play has led to this puzzle (`null`: the day's). It counts as left until it is solved, whichever way the child goes from it. */
  tryPuzzle(index: number | null, day: string): void {
    const { save } = this
    this.trying = true
    ended(save, "q")
    save.left.n += 1
    if (index === null) save.left.day = day
    else save.left.puzzles = [...save.left.puzzles.filter((i) => i !== index), index].slice(-LEFT)
    void this.store()
  }

  /** Solved: it was not left after all. */
  private solved(index: number | null): void {
    const { save } = this
    if (this.trying) {
      save.left.n = Math.max(0, save.left.n - 1)
      if (save.form.endsWith("q")) save.form = save.form.slice(0, -1)
      if (index === null) save.left.day = ""
    }
    if (index !== null) save.left.puzzles = save.left.puzzles.filter((i) => i !== index)
    this.trying = false
    ended(save, "p")
  }

  /** A puzzle solved. Its round scores 1. */
  finishPuzzle(index: number, kind: PuzzleKind, tries: number): News {
    const news = this.news(() => {
      if (!markSolved(this.save, index)) return {}
      this.solved(index)
      this.visit.puzzles += 1
      const lantern = index >= PACK.length && this.save.more % LANTERN_EVERY === 0
      if (lantern) this.save.lanterns += 1
      return { lantern }
    })
    if (!this.arcade.over) this.arcade.report("puzzle", { kind, number: Math.min(1_000_000, index + 1), tries: Math.min(99, tries) })
    this.endRound(1)
    this.save.since += 1
    void this.store()
    return news
  }

  /** The day's puzzle solved. */
  finishDaily(day: string, tries: number): News {
    const news = this.news(() => {
      if (!recordDaily(this.save, day)) return {}
      this.solved(null)
      this.visit.puzzles += 1
      const lantern = this.save.daily.days % LANTERN_EVERY === 0
      if (lantern) this.save.lanterns += 1
      return { lantern }
    })
    if (!this.arcade.over) this.arcade.report("daily", { tries: Math.min(99, tries), streak: Math.max(1, Math.min(9999, this.save.daily.streak)) })
    this.endRound(1)
    this.save.since += 1
    void this.store()
    return news
  }

  timeUp(): void {
    this.pending = null
  }

  // ─── Offers ────────────────────────────────────────────────────────────────

  get canAsk(): boolean {
    return this.arcade.problems.available && !this.arcade.over && !this.arcade.clock.grace && !this.asking
  }

  /** After a game or a puzzle: a picnic basket every few, if problems can be asked. */
  offerAfter(): Offer | null {
    this.pending = null
    if (!this.canAsk || this.save.since < BASKET_EVERY) return null
    this.save.since = 0
    void this.store()
    this.pending = "chest"
    return "chest"
  }

  /** After a lost game: whether a second chance can be offered (once a game). */
  canRevive(revived: boolean): boolean {
    return this.canAsk && !revived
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
      console.error("[plumrow] the problem could not be asked", error)
    } finally {
      this.asking = false
    }
    if (outcome !== "unavailable" && !this.arcade.over) this.arcade.report("offer", { reason: kind, outcome })
    // Answered either way, the basket is spent; declined or unavailable, it stays.
    if (kind === "chest" && (outcome === "correct" || outcome === "incorrect")) this.pending = null
    let gift: Item | null = null
    let lantern = false
    if (outcome === "correct" && kind === "chest") {
      this.save.baskets += 1
      gift = nextGift(this.save, this.owned())
      if (gift) {
        // Given to keep. What the child has put on stays on: the card asks.
        this.save.gifts.push(itemKey(gift))
      } else {
        lantern = true
        this.save.lanterns += 1
      }
      void this.store()
    }
    return { kind, outcome, secondsAdded, gift, lantern }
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
      console.error(`[plumrow] the spend on ${sku} failed`, error)
      return "unavailable"
    } finally {
      this.buying = false
    }
  }

  seen(bit: number): boolean {
    return (this.save.seen & bit) !== 0
  }

  unsee(bit: number): void {
    this.save.seen &= ~bit
    void this.store()
  }

  see(bit: number): void {
    if (this.seen(bit)) return
    this.save.seen |= bit
    void this.store()
  }
}
