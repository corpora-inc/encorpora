// The game's side of the kit, apart from the screens: the save and its store,
// rounds, what a finished game or puzzle earns, offers of a problem, and the
// shop. No DOM here; seam.test.ts drives it against a fake Arcade in every
// configuration an adult can choose.
//
// Rules this keeps:
//   * The game is whole with points or problems off. Every look is earned by
//     play; points only buy one sooner; a bud only gives one sooner.
//   * A purchase is never lost. Where the host has a record of what was
//     bought, that record is what the child owns. Where it has none, the save
//     is stored after a spend until kept, and no spend is offered meanwhile.
//     No spend is offered where saves are not kept.
//   * Nothing is stored before the load resolves; the revision never goes down.
//   * Problems are asked only at a pause: a lotus bud on the card after a game
//     Playing any game again never
//     needs one. An offer not taken stays; nothing is reported after time-up.

import type { Arcade, Json, ProblemOutcome } from "../../../../kit/src/index.ts"
import type { Bot } from "../core/bots.ts"
import { BOTS, botRank, EASE_MOST, softened, stepsFor } from "../core/bots.ts"
import { type FeatId, FEATS, featsOfMatch, featsOfSave } from "../core/feats.ts"
import { type Kind, KINDS } from "../core/kinds.ts"
import type { Match } from "../core/match.ts"
import { bendEase, friendsAt } from "../core/upstream.ts"
import { beaten, emptySave, flowerKey, flowersOf, joinSaves, kindOpen, markEnded, markStep, park, readSave, recordDaily, type Resume, type SaveData, tell, unpark } from "../save.ts"
import { comfort } from "../tour.ts"
import { findItem, freeItem, has, haveKeys, type Item, ITEMS, itemKey, nextGift, openRivals, type Shelf } from "../wardrobe.ts"

export type Offer = "chest"

/** Games (or as many puzzles as `PUZZLES_A_GAME` each) between lotus buds, over as many visits as they take. */
export const BUD_EVERY = 3
export const PUZZLES_A_GAME = 3

/** The ponds and the rivals the child has, as they wait to be told. */
const openings = (save: SaveData): string[] => [...KINDS.filter((k) => kindOpen(save, k.id)).map((k) => `pond:${k.id}`), ...openRivals(save).map((id) => `rival:${id}`)]

/** The longest a child waits for the save before play begins without it; it is merged when it comes. */
const LOAD_WAITS_MS = 6000
/** Askings before play may begin without the save. It is asked for again before anything is stored. */
const LOAD_TRIES = 3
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

/** What a game or a puzzle brought: flowers (bits), feats and looks not had before. */
export type Haul = { readonly bits: number; readonly newBits: number; readonly feats: readonly FeatId[]; readonly items: readonly Item[] }

export type SeamOptions = { readonly wait?: (ms: number) => Promise<void> }

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
const count = (bits: number) => (bits & 1) + ((bits >> 1) & 1) + ((bits >> 2) & 1)

/** The flowers a won game gives. */
export function flowersFor(match: Match, kind: Kind): number {
  if (match.over?.winner !== 1) return 0
  const kept = kind.rules.goal === "lose" ? match.frogs(-1) : match.frogs(1)
  return 1 | (kept >= kind.keep ? 2 : 0) | (match.hints === 0 && match.takebacks === 0 ? 4 : 0)
}

export class Seam {
  save: SaveData = emptySave()
  /** This visit, for the end card. */
  readonly visit = { games: 0, wins: 0, flowers: 0, puzzles: 0, bends: 0 }

  private readonly arcade: Arcade
  private readonly wait: (ms: number) => Promise<void>
  private revision = 0
  private loaded = false
  /** The host has answered a load: what it keeps has been seen. */
  private met = false
  /** Told when a save that would not load at first has come after all. */
  onLate: () => void = () => {}
  /** The last save the host and this visit both had: what differs from it has changed since. */
  private base: SaveData = emptySave()
  private readonly loading: Promise<void>
  /** One wait for the visit. */
  private patience: Promise<void> | null = null
  private markLoaded: () => void = () => {}
  private dirty = false
  private draining: Promise<void> | null = null
  private readonly unkept = new Set<string>()
  private roundOpen = false
  private held = false
  private heldScore: number | null = null
  private asking = false
  private buying = false
  /** The bud on the card, not yet opened. */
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
      for (let tries = 0; tries < LOAD_TRIES && !this.met; tries++) {
        if (tries > 0) await this.wait(KEEP_WAITS_MS[tries - 1] as number)
        changed = await this.meet()
      }
    } finally {
      this.loaded = true
      this.markLoaded()
    }
    return changed
  }

  /** Ask the host for its save and take it up. Until one asking has been answered, nothing is stored. True if there was a save. */
  private async meet(): Promise<boolean> {
    try {
      const loaded = await this.arcade.saves.load()
      if (!loaded.ok) {
        console.error(`[hopcrown] the save could not be loaded (${loaded.code})`)
        return false
      }
      if (loaded.save) {
        this.take(readSave(loaded.save.data))
        this.revision = Math.max(this.revision, loaded.save.revision)
      }
      this.met = true
      return loaded.save !== null
    } catch (error) {
      console.error("[hopcrown] the save could not be loaded", error)
      return false
    }
  }

  /** Bring the host's save and this one together: what this visit has not touched is as the host has it. */
  private take(theirs: SaveData): void {
    this.save = joinSaves(this.base, this.save, theirs)
    this.base = theirs
  }

  /** When the save is here (or is not coming): nothing begins before. A host that takes very long is not waited for. */
  whenLoaded(): Promise<void> {
    this.patience ??= Promise.race([this.loading, this.wait(LOAD_WAITS_MS)])
    return this.patience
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
      // With the host's save not yet seen, or a purchase not yet kept, it is tried again.
      if (this.unkept.size === 0 && (this.met || this.arcade.over)) return
      this.dirty = true
      await this.wait(KEEP_WAITS_MS[Math.min(tries, KEEP_WAITS_MS.length - 1)] as number)
      tries += 1
    }
  }

  private async storeOnce(): Promise<SaveData | null> {
    if (!this.met) {
      const late = await this.meet()
      if (!this.met) return null
      if (late) this.onLate()
    }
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
          console.error(`[hopcrown] the save was not kept (${result.code})`)
          return null
        }
        this.take(readSave(result.save.data))
        this.revision = Math.max(this.revision, result.save.revision)
      }
      console.error("[hopcrown] the save was not kept (stale three times)")
      return null
    } catch (error) {
      console.error("[hopcrown] the save was not kept", error)
      return null
    }
  }

  // ─── A game in progress ────────────────────────────────────────────────────

  keepResume(resume: Resume): void {
    park(this.save, resume)
    void this.store()
  }

  /** A game that is over, or that no longer fits the rules. */
  dropResume(key: string): void {
    unpark(this.save, key)
    void this.store()
  }

  /** A switch flipped or a pond chosen. */
  choose(change: Partial<Pick<SaveData, "must" | "look" | "last">>): void {
    Object.assign(this.save, change)
    void this.store()
  }

  // ─── Rounds ────────────────────────────────────────────────────────────────

  beginRound(): void {
    if (this.arcade.over || this.roundOpen) return
    this.arcade.round.begin()
    this.roundOpen = true
  }

  /** The save is written the moment a game is won or lost; the host hears that the round is over when the child sees it. */
  holdRound(): void {
    this.held = true
  }

  releaseRound(): void {
    this.held = false
    if (this.heldScore === null) return
    const score = this.heldScore
    this.heldScore = null
    this.endRound(score)
  }

  endRound(score: number): void {
    if (!this.roundOpen) return
    if (this.held) {
      this.heldScore ??= score
      return
    }
    this.arcade.round.end(score)
    this.roundOpen = false
  }

  get inRound(): boolean {
    return this.roundOpen
  }

  /** What changed in the save, told as feats and looks that are new. */
  private haul(change: () => { bits: number; newBits: number; feats: readonly FeatId[] }): Haul {
    const before = haveKeys(this.save, this.owned())
    const open = openings(this.save)
    const { bits, newBits, feats } = change()
    const fresh: FeatId[] = []
    for (const f of [...feats, ...featsOfSave(this.save)]) {
      if (this.save.feats.includes(f)) continue
      this.save.feats.push(f)
      fresh.push(f)
    }
    const after = haveKeys(this.save, this.owned())
    const items = ITEMS.filter((i) => after.has(itemKey(i)) && !before.has(itemKey(i)))
    // They wait in the save until a card has shown them: time may run out first, or there may be too many for one.
    tell(this.save, [...openings(this.save).filter((k) => !open.includes(k)), ...items.map((i) => `look:${itemKey(i)}`), ...fresh.map((f) => `feat:${f}`)])
    void this.store()
    return { bits, newBits, feats: fresh, items }
  }

  /** What a card has room to tell now: a pond or a rival first, then looks, then feats. */
  news(big = 2, most = 3): string[] {
    const list = this.save.unshown.filter((k) => {
      if (k.startsWith("feat:")) return FEATS.some((f) => `feat:${f.id}` === k)
      if (k.startsWith("look:")) return ITEMS.some((i) => `look:${itemKey(i)}` === k)
      return KINDS.some((x) => `pond:${x.id}` === k) || BOTS.some((b) => `rival:${b.id}` === k)
    })
    const of = (...kinds: string[]) => list.filter((k) => kinds.includes(k.split(":")[0] as string))
    return [...[...of("pond", "rival"), ...of("look")].slice(0, big), ...of("feat")].slice(0, most)
  }

  /** These are on a card before the child. */
  shown(keys: readonly string[]): void {
    if (keys.length === 0) return
    this.save.unshown = this.save.unshown.filter((k) => !keys.includes(k))
    void this.store()
  }

  /** A game against a rival is over. */
  finishMatch(match: Match, kind: Kind, bot: Bot): Haul {
    const won = match.over?.winner === 1
    const bits = flowersFor(match, kind)
    const out = this.haul(() => {
      const had = flowersOf(this.save, kind.id, bot.id)
      const newBits = bits & ~had
      this.save.games += 1
      unpark(this.save, flowerKey(kind.id, bot.id))
      markEnded(this.save, match.id)
      markStep(this.save, { kind: kind.id, bot: bot.id, how: won ? "w" : match.over?.winner === -1 ? "l" : "d", first: !beaten(this.save, bot.id) })
      if (bits) this.save.fl[flowerKey(kind.id, bot.id)] = had | bits
      if (won) {
        this.save.wins += 1
        if (bits & 4) this.save.clean += 1
        // One step back, not all the way: a first win against someone hard is not the last for a week.
        const eased = Math.min(EASE_MOST, (this.save.ease[bot.id] ?? 0) - 1)
        if (eased > 0) this.save.ease[bot.id] = eased
        else delete this.save.ease[bot.id]
      } else if (match.over?.winner === -1) this.save.ease[bot.id] = Math.min(EASE_MOST + 1, (this.save.ease[bot.id] ?? 0) + stepsFor(bot, match.lostBy))
      return { bits, newBits, feats: featsOfMatch(match, kind.id, bot) }
    })
    this.visit.games += 1
    if (won) this.visit.wins += 1
    this.visit.flowers += count(out.newBits)
    if (!this.arcade.over) this.arcade.report("game", { pond: kind.id, rival: botRank(bot.id) + 1, result: won ? "won" : match.over?.winner === 0 ? "drawn" : "lost", moves: Math.min(999, match.log.length) })
    this.endRound(count(bits))
    this.count(PUZZLES_A_GAME)
    return out
  }

  /** A bend of an upstream run is over: passed (a win or a draw) or not. */
  finishBend(match: Match, n: number, bot: Bot): Haul {
    const passed = match.over?.winner !== -1
    const out = this.haul(() => {
      this.save.games += 1
      unpark(this.save, "up")
      markEnded(this.save, match.id)
      if (match.over?.winner === 1) this.save.wins += 1
      if (n > this.save.up.best) {
        // As with a rival: a step easier for each loss, and not all of it back for one pass.
        this.save.up.lost = passed ? Math.max(0, this.save.up.lost - 2) : this.save.up.lost + 1
        if (passed) this.save.up.best = n
      }
      return { bits: 0, newBits: 0, feats: featsOfMatch(match, null, bot) }
    })
    this.visit.games += 1
    if (match.over?.winner === 1) this.visit.wins += 1
    if (passed) this.visit.bends = Math.max(this.visit.bends, n)
    this.endRound(passed ? 1 : 0)
    this.count(PUZZLES_A_GAME)
    return out
  }

  /** An upstream run is over, after `passed` bends. */
  finishRun(passed: number): void {
    this.save.up.runs += 1
    unpark(this.save, "up")
    void this.store()
    if (!this.arcade.over) this.arcade.report("upstream", { bends: Math.min(9999, passed) })
  }

  /** How much a rival eases after wins of its own: from the second in a row; or, for one beaten before, because the child has not won for a while. */
  easeOf(bot: Bot): number {
    return softened(bot, Math.max(0, (this.save.ease[bot.id] ?? 0) - 1, comfort(this.save, bot)))
  }

  /** How much the rival at this bend eases. */
  easeOfBend(n: number): number {
    return n > this.save.up.best ? bendEase(this.save.up.lost) : 0
  }

  /** Lost a few times: friends come along. */
  friendsAt(n: number): number {
    return n > this.save.up.best ? friendsAt(this.save.up.lost) : 0
  }

  /** A puzzle solved: one of the book, or the day's. */
  finishPuzzle(which: { readonly book: number } | { readonly day: string }, misses: number): Haul {
    const out = this.haul(() => {
      if ("book" in which) {
        if (!this.save.puz.includes(which.book)) this.save.puz = [...this.save.puz, which.book].sort((a, b) => a - b)
      } else recordDaily(this.save, which.day)
      return { bits: 0, newBits: 0, feats: [] }
    })
    this.visit.puzzles += 1
    if (!this.arcade.over) this.arcade.report("puzzle", { place: "book" in which ? which.book + 1 : 0, misses: Math.min(99, misses) })
    this.endRound(1)
    this.count(1)
    return out
  }

  timeUp(): void {
    this.pending = null
  }

  // ─── Offers ────────────────────────────────────────────────────────────────

  get isAsking(): boolean {
    return this.asking
  }

  get canAsk(): boolean {
    return this.arcade.problems.available && !this.arcade.over && !this.arcade.clock.grace && !this.asking
  }

  /** Toward the next lotus bud: kept, so a child who plays one game a visit meets it too. */
  private count(thirds: number): void {
    this.save.since = Math.min(99, this.save.since + thirds)
    void this.store()
  }

  /** On a card: a lotus bud every few games, while there is something left to give. */
  offerBud(): Offer | null {
    this.pending = null
    if (!this.canAsk || this.save.since < BUD_EVERY * PUZZLES_A_GAME || !nextGift(this.save, this.owned())) return null
    this.pending = "chest"
    return "chest"
  }

  dropOffer(): void {
    this.pending = null
  }

  /** Ask the host for a problem. `null` if nothing could be asked. A declined bud stays on offer. */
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
      console.error("[hopcrown] the problem could not be asked", error)
    } finally {
      this.asking = false
    }
    if (outcome !== "unavailable" && !this.arcade.over) this.arcade.report("offer", { reason: kind, outcome })
    // Answered either way, the bud is spent; declined or unavailable, it stays.
    if (kind === "chest" && (outcome === "correct" || outcome === "incorrect")) {
      this.pending = null
      this.save.since = 0
      void this.store()
    }
    let gift: Item | null = null
    if (outcome === "correct" && kind === "chest") {
      this.save.buds += 1
      gift = nextGift(this.save, this.owned())
      if (gift) {
        // Given, and worn at once: the next game shows it.
        this.save.gifts.push(itemKey(gift))
        this.save[gift.shelf] = gift.id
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
    return freeItem(shelf).id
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
      console.error(`[hopcrown] the spend on ${sku} failed`, error)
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
