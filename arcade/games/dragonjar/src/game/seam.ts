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
import { bitCount, emptySave, goalSet, type JarKey, JAR_KEYS, jarOpen, type Kept, mergeSaves, readSave, recordDaily, type SaveData, SHORT_RUN, TOLD_ALL } from "../save.ts"
import type { Daily } from "../sim/daily.ts"
import { POWERS, type PowerKind, type Stats } from "../sim/game.ts"
import { goalsOf, met, metBits, PER_SET } from "../sim/goals.ts"
import { JAR_IDS, type JarId, JARS } from "../sim/jars.ts"
import { DRAGON, KINDS } from "../sim/kinds.ts"
import { type Age, ageOf } from "../sim/mates.ts"
import { hatchedNest, NEST_MIN_DROPS, nestFill, nestReady, warmed, warmthOf } from "../sim/nest.ts"
import { visited } from "../tour.ts"
import { findItem, has, type Item, ITEMS, itemKey, nextGift, type Shelf } from "../wardrobe.ts"

export type Offer = "chest" | "revive"

/** Runs finished between offers of a gift. */
export const CHEST_EVERY = 2
/** Overflows a run may sweep away. */
export const REVIVES_PER_RUN = 1

const KEEP_WAITS_MS = [500, 1000, 2000, 4000, 8000, 15000]
/** Tries again for a change the host did not keep. A purchase is tried until it is kept. */
const KEEP_TRIES = 5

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
  /** What the child had when the run began: stars won and a best set since were kept at once. Left out: what the save has now. */
  readonly before?: { readonly stars: number; readonly best: number; readonly set: number }
  /** The dragon that came along. */
  readonly mate?: string
  /** The jar filled to its line: only such a run says how hard it was. */
  readonly full?: boolean
}

/** Something new a run brought: a look, a place, or a dragon grown a size. */
/** Many looks of one shelf at once, as a child back with an older save has: one piece of news, not ten. */
export type Heap = { readonly shelf: Shelf; readonly items: readonly Item[] }
export type News = { readonly item: Item } | { readonly jar: JarId } | { readonly mate: JarId; readonly age: Age }

/** One piece of news, by name, as the save keeps it. */
export const newsKey = (n: News): string => ("item" in n ? itemKey(n.item) : "jar" in n ? `jar:${n.jar}` : `age:${n.mate}:${n.age}`)

const SHELVES: readonly Shelf[] = ["hat", "glass", "trail", "parasol"]
/** In `told`: the parasols a child had earned before there were any have been put up as news. */
const PARASOLS_CAME = "parasols-came"
/** From this many looks of one shelf, they are told together. In play they come one or two at a time, each by its name. */
const HEAP = 5

/** News as a card shows it: a heap of one shelf's looks as one piece, first of all. */
export function onCard(news: readonly News[]): (News | Heap)[] {
  const heaps: Heap[] = []
  let rest = news
  for (const shelf of SHELVES) {
    const items = rest.flatMap((n) => ("item" in n && n.item.shelf === shelf ? [n.item] : []))
    if (items.length < HEAP) continue
    heaps.push({ shelf, items })
    rest = rest.filter((n) => !("item" in n && n.item.shelf === shelf))
  }
  return [...heaps, ...rest]
}

export type RunResult = {
  /** A new best for this jar (or today's jar). */
  readonly best: boolean
  /** Goals newly met in this run's set, as three bits. */
  readonly newStars: number
  /** Today's goal met for the first time today. */
  readonly dailyFirst: boolean
  /** The nest before and after this run's warmth, and whether it is now full. */
  readonly nest: { readonly from: number; readonly to: number; readonly ready: boolean }
  /** All a card could tell now; `tell` what it draws. */
  readonly news: readonly News[]
}

export type SeamOptions = { readonly wait?: (ms: number) => Promise<void> }

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

export class Seam {
  save: SaveData = emptySave()
  /** This visit, for the end card. */
  readonly visit = { runs: 0, best: 0, record: 0, met: 0, dragons: 0, stars: 0 }
  /** A power a gift gave, kept until the first drop of the run it starts. */
  get bonusPower(): PowerKind | null {
    return (this.save.bonus || null) as PowerKind | null
  }

  spendBonus(): void {
    if (this.save.bonus === "") return
    this.save.bonus = ""
    void this.store()
  }

  private readonly arcade: Arcade
  private readonly wait: (ms: number) => Promise<void>
  private revision = 0
  private loaded = false
  private readonly loading: Promise<void>
  private markLoaded: () => void = () => {}
  private dirty = false
  /** The child's own save has been read: until then, `save` is only what this visit has done. */
  private met = false
  private draining: Promise<void> | null = null
  private readonly unkept = new Set<string>()
  private roundOpen = false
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
        this.save = this.welcome(this.knowing(readSave(loaded.save.data)))
        this.revision = Math.max(this.revision, loaded.save.revision)
        changed = true
      }
      // Heard from the host, even if only that there is no save yet.
      if (loaded.ok) this.met = true
    } catch (error) {
      console.error("[dragonjar] the save could not be loaded", error)
    } finally {
      this.loaded = true
      this.markLoaded()
    }
    this.settleLeft()
    return changed
  }

  /**
   * The child's save, met for the first time this visit, at the load or, when
   * that failed, at the first store: all that is in it, and on top of it what
   * this visit has done. A choice made in this visit stands; one never touched
   * is the save's.
   */
  private welcome(theirs: SaveData): SaveData {
    const mine = this.save
    const start = emptySave()
    const out = mergeSaves(theirs, mine)
    for (const choice of ["hat", "glass", "trail", "parasol", "jar", "mate"] as const) if (mine[choice] !== start[choice]) out[choice] = mine[choice]
    // Counted from nothing this visit, so they add.
    out.merges = theirs.merges + mine.merges
    out.runs = theirs.runs + mine.runs
    out.chests = theirs.chests + mine.chests
    out.sinceGift = mine.chests > 0 ? mine.sinceGift : Math.min(99, theirs.sinceGift + mine.sinceGift)
    out.bonus = mine.bonus || theirs.bonus
    out.short = mine.runs > 0 ? mine.short : theirs.short
    out.made = theirs.made.map((n, i) => n + (mine.made[i] ?? 0))
    out.nest = warmed(theirs.nest, mine.nest.warmth)
    for (const id of JAR_IDS) {
      const dragons = (theirs.dragons[id] ?? 0) + (mine.dragons[id] ?? 0)
      if (dragons > 0) out.dragons[id] = dragons
      const grown = (theirs.grown[id] ?? 0) + (mine.grown[id] ?? 0)
      if (grown > 0) out.grown[id] = grown
    }
    // A jar left waiting is still waiting; the one played further stays.
    out.turns = { ...theirs.turns }
    out.kept = { ...theirs.kept }
    for (const key of JAR_KEYS) {
      const now = mine.kept[key]
      const then = theirs.kept[key]
      if (now && (!then || now.game.tick > then.game.tick)) out.kept[key] = { ...now, turn: out.turns[key] ?? 0 }
    }
    return out
  }

  private settleLeft(): void {
    // A jar that was full when the child left has nothing left to play: it is finished now, with all it won.
    for (const key of JAR_KEYS) {
      const kept = this.save.kept[key]
      if (kept?.game.over) this.settle(key, kept)
    }
  }

  get ready(): boolean {
    return this.loaded
  }

  /** Another day's jar begins: one left from an earlier day is finished as it stands, and what it made counts. */
  beginDaily(day: string): void {
    const kept = this.save.kept.daily
    if (kept && kept.day !== day) this.settle("daily", kept)
  }

  private settle(key: JarKey, kept: Kept): void {
    this.countRun(key, kept.game.stats, kept.mate, true)
    void this.store()
  }

  // ─── News ──────────────────────────────────────────────────────────────────

  /** Everything the child has that a card can tell of, in the order it is told: places, dragons grown, looks. */
  private tellable(save: SaveData): News[] {
    const owned = this.owned()
    return [
      ...JARS.filter((jar) => jar.opensAt > 0 && jarOpen(save, jar.id)).map((jar) => ({ jar: jar.id })),
      ...JAR_IDS.flatMap((mate) => Array.from({ length: ageOf(save.grown[mate] ?? 0) }, (_, i) => ({ mate, age: (i + 1) as Age }))),
      ...ITEMS.filter((item) => item.earn !== null && has(save, item, owned)).map((item) => ({ item })),
    ]
  }

  /** What the child has and no card has told it of. It stays untold until a card has drawn it (`tell`), in this visit or a later one. */
  untold(): News[] {
    const told = new Set(this.save.told)
    return this.tellable(this.save).filter((n) => !told.has(newsKey(n)))
  }

  /** A card has drawn these. */
  tell(news: readonly (News | Heap)[]): void {
    const fresh = news.flatMap((n) => ("shelf" in n ? n.items.map(itemKey) : [newsKey(n)])).filter((key) => !this.save.told.includes(key))
    if (fresh.length === 0) return
    this.save.told.push(...fresh)
    void this.store()
  }

  /**
   * A save from before news was kept: whatever is in it, the child knows of.
   * Except the parasols: they came with this version, to a child who had
   * already earned up to ten of them. Those are news, once.
   */
  private knowing(save: SaveData): SaveData {
    const older = save.told.includes(TOLD_ALL)
    if (older) save.told = this.tellable(save).map(newsKey)
    // An old best says it too: a save of that child's, written before this was put right.
    if ((older || Object.keys(save.oldBest).length > 0) && !save.told.includes(PARASOLS_CAME)) save.told = [...save.told.filter((key) => !key.startsWith("parasol:")), PARASOLS_CAME]
    return save
  }

  // ─── A run, kept as it goes ────────────────────────────────────────────────

  /**
   * The jar as it is now, put away: closing the game, a lost connection or the
   * end of play time never loses it, or a best already on the screen.
   */
  keep(key: JarKey, kept: Omit<Kept, "turn">): Promise<void> {
    this.save.kept[key] = { ...kept, turn: this.save.turns[key] ?? 0 }
    const score = kept.game.stats.score
    if (key === "daily") {
      if (this.save.daily.day !== kept.day) this.save.daily = { day: kept.day, best: 0, done: false }
      this.save.daily.best = Math.max(this.save.daily.best, score)
    } else this.save.best[key] = Math.max(this.save.best[key] ?? 0, score)
    return this.store()
  }

  /** Stars just won, kept the moment the screen says so. */
  win(jar: JarId, bits: number): void {
    const fresh = bits & ~(this.save.stars[jar] ?? 0)
    if (fresh === 0) return
    this.save.stars[jar] = (this.save.stars[jar] ?? 0) | fresh
    this.visit.stars += bitCount(fresh)
    void this.store()
  }

  /** Today's goal just met: kept at once. */
  winToday(day: string, score: number): boolean {
    const { firstToday } = recordDaily(this.save, day, score, true)
    void this.store()
    return firstToday
  }

  /** Leave a run for later: its round ends with its score, and the jar stays as it is. */
  putAway(key: JarKey, kept: Omit<Kept, "turn">): void {
    this.visit.best = Math.max(this.visit.best, kept.game.stats.score)
    if (kept.game.stats.score > kept.best) this.visit.record = Math.max(this.visit.record, kept.game.stats.score)
    visited(this.save, key)
    void this.keep(key, kept)
    this.endRound(kept.game.stats.score)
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
      if (this.unkept.size === 0 && tries >= KEEP_TRIES) return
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
          this.met = true
          return data
        }
        if (result.code !== "stale") {
          console.error(`[dragonjar] the save was not kept (${result.code})`)
          return null
        }
        const theirs = this.knowing(readSave(result.save.data))
        this.save = this.met ? mergeSaves(this.save, theirs) : this.welcome(theirs)
        this.met = true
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
    // The newest friend comes along, until the child chooses one in the Book.
    if (!this.save.chose && this.save.dragons[jar] === 1) this.save.mate = jar
    this.visit.dragons += 1
    // Only a full nest is emptied: an older egg from it, in another jar, hatches for free.
    if (fromNest && this.nestReady()) this.save.nest = hatchedNest(this.save.nest)
    void this.store()
  }

  /** Whether the next run starts with the nest's egg: the nest is full, and its egg is not in a jar left waiting. */
  nestLays(): boolean {
    return this.nestReady() && !JAR_IDS.some((id) => (this.save.kept[id]?.game.egg ?? -1) >= 0)
  }

  /** The nest is full: its egg is ready, or in a jar already. */
  nestReady(): boolean {
    return nestReady(this.save.nest)
  }

  nestFill(): number {
    return nestFill(this.save.nest)
  }

  /** A dragon that has hatched comes along, or none does. */
  choose(jar: JarId | ""): void {
    if (this.arcade.over || (jar !== "" && this.firstDragon(jar))) return
    this.save.mate = jar === "" ? "home" : jar
    this.save.chose = true
    void this.store()
  }

  /** The dragon that comes along on the next run. */
  get mate(): JarId | null {
    const id = this.save.mate as JarId
    return JAR_IDS.includes(id) && !this.firstDragon(id) ? id : null
  }

  /** What a finished run adds to the save for good. */
  private countRun(key: JarKey, stats: Stats, mate: string, full: boolean): void {
    const save = this.save
    save.turns[key] = (save.turns[key] ?? 0) + 1
    delete save.kept[key]
    stats.made.forEach((n, i) => {
      save.made[i] = (save.made[i] ?? 0) + n
    })
    save.merges += stats.merges
    save.runs += 1
    save.sinceGift = Math.min(99, save.sinceGift + 1)
    save.nest = warmed(save.nest, warmthOf(stats))
    if (full && key !== "daily") save.short = stats.drops < SHORT_RUN ? Math.min(9, save.short + 1) : 0
    if (mate !== "" && stats.drops >= NEST_MIN_DROPS) save.grown[mate] = (save.grown[mate] ?? 0) + 1
  }

  /** A run is over: keep what it did, report it, end its round with its score. */
  finishRun(record: RunRecord): RunResult {
    const { jar, stats, daily } = record
    const save = this.save
    const score = stats.score
    const before = record.before ?? { stars: save.stars[jar] ?? 0, best: daily ? (save.daily.day === daily.day ? save.daily.best : 0) : (save.best[jar] ?? 0), set: goalSet(save, jar) }
    const best = score > before.best
    let newStars = 0
    let dailyFirst = false
    if (daily) visited(save, "daily")
    if (daily) dailyFirst = recordDaily(save, daily.day, score, met(daily.goal, stats)).firstToday
    else {
      save.best[jar] = Math.max(save.best[jar] ?? 0, score)
      const shift = before.set * PER_SET
      const bits = metBits(goalsOf(jar, before.set), stats) << shift
      newStars = (bits & ~before.stars) >> shift
      this.win(jar, bits)
      save.jar = jar
      visited(save, jar)
    }
    const nestFrom = nestFill(save.nest)
    this.countRun(daily ? "daily" : jar, stats, record.mate ?? "", record.full === true)
    const nest = { from: nestFrom, to: nestFill(save.nest), ready: nestReady(save.nest) }
    this.visit.runs += 1
    this.visit.best = Math.max(this.visit.best, score)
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
    if (best) this.visit.record = Math.max(this.visit.record, score)
    return { best, newStars, dailyFirst, nest, news: this.untold() }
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
    if (!this.canAsk() || this.save.sinceGift < CHEST_EVERY) return null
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
    if (kind === "chest" && (outcome === "correct" || outcome === "incorrect")) {
      this.pending = null
      // Opened: the count to the next one starts here, not when this one was shown.
      this.save.sinceGift = 0
      void this.store()
    }
    if (outcome !== "unavailable" && !this.arcade.over) this.arcade.report("offer", { reason: kind, outcome })
    let gift: Item | null = null
    let power: PowerKind | null = null
    if (outcome === "correct" && kind === "chest") {
      this.save.chests += 1
      gift = nextGift(this.save, this.owned())
      if (gift) this.save.gifts.push(itemKey(gift))
      else {
        power = POWERS[this.save.chests % POWERS.length] as PowerKind
        this.save.bonus = power
      }
      // The gift's own card shows it.
      if (gift) this.tell([{ item: gift }])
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
      this.tell([{ item }])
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
