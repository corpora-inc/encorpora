// The game's side of the kit, apart from the screens: the save and its store,
// rounds, offers of a problem, the garage's shop, and what a room may tell us.
// No DOM here; seam.test.ts drives it against a fake Arcade in every
// configuration an adult can choose.
//
// Rules this keeps:
//   * The game is whole with points or problems off. Every paint, wheel set
//     and sticker is earned by play; points only buy one sooner.
//   * A purchase is never lost. Where the host has a record of what was
//     bought, that record is what the child owns. Where it has none, the save
//     is stored after a spend until kept, and no spend is offered meanwhile.
//     No spend is offered where saves are not kept.
//   * Nothing is stored before the load resolves; the revision never goes down.
//   * An offer not answered is dropped silently; nothing is reported after
//     time-up; an `unavailable` answer gives the offer back.

import type { Arcade, Json, ProblemOutcome, RoomScope } from "../../../../kit/src/index.ts"
import { LEVELS, type LevelRef } from "../levels.ts"
import { levelAfter, nextLevel, starsFor, totalStars, vehicleOpen } from "../progress.ts"
import { reconcile } from "../../../../parts/save/index.ts"
import { emptySave, fitSave, readSave, recordFinish, recordsOf, SAVE, type SaveData } from "../save.ts"
import { TICK_HZ } from "../sim/sim.ts"
import { encodeTape, PHYSICS_VERSION, type Tape } from "../sim/tape.ts"
import { VEHICLES, type Vehicle, vehicleById } from "../sim/vehicles.ts"
import type { Finish, Stunt } from "./play.ts"
import { foundBy, isWild, isWildIndex, WILD_INDEX, WILD_OPEN, wildLevel } from "../wild.ts"
import { type Decal, DECALS, PAINTS, type Paint, WHEELS, type WheelSet } from "./theme.ts"

export type Offer = "chest" | "extend-time"

/** Levels between offers of a chest. */
export const OFFER_EVERY = 3
/** The start boost a chest gives, in seconds of boost. */
export const START_BOOST = 1.5

/** Waits between tries to keep a purchase, growing to the last. */
const KEEP_WAITS_MS = [500, 1000, 2000, 4000, 8000, 15000]

/** What play earns an item by. */
export type Earn = { readonly stars: number } | { readonly levels: number } | { readonly stunts: number } | { readonly wilds: number }

export type ShopItem = {
  readonly id: string
  readonly name: string
  /** Earned, bought, or from a chest. */
  readonly have: boolean
  /** What play earns it by; `null` for what every child starts with. */
  readonly earn: Earn | null
  /** The host's price, only where a spend could be offered now. */
  readonly price: number | null
  /** What a tap does. `null`: nothing yet (play earns it; the price shows when there is one). */
  readonly action: "choose" | "buy" | null
}

export type Shop = { readonly paints: readonly ShopItem[]; readonly wheels: readonly ShopItem[]; readonly stickers: readonly ShopItem[] }

export type Choice = "car" | "paint" | "wheels" | "sticker"

export type FinishResult = {
  readonly stars: 1 | 2 | 3
  /** A new best time: faster, or the first under this physics. */
  readonly best: boolean
  /** The best time before this finish, in ticks, when it was driven under the same physics. */
  readonly previous: number | null
  /** What was won and not yet shown, by name, for the card. Say what it drew with `told`. */
  readonly won: readonly string[]
}

export type OfferAnswer = {
  readonly kind: Offer
  readonly outcome: ProblemOutcome
  /** Seconds the host added to the play clock; 0 for none. The host owns the amount. */
  readonly secondsAdded: number
  readonly reward: { readonly kind: "sticker"; readonly sticker: Decal } | { readonly kind: "boost" } | null
}

export type Look = { readonly car: string; readonly paint: string; readonly wheels: string; readonly decal: string }

export type SeamOptions = {
  /** How the store waits between tries. A timer by default; tests pass their own. */
  readonly wait?: (ms: number) => Promise<void>
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

export class Seam {
  save: SaveData = emptySave()
  /** This visit, for the end card. */
  readonly visit = { finished: 0, stars: 0, flips: 0, perfects: 0 }

  private readonly arcade: Arcade
  private readonly wait: (ms: number) => Promise<void>

  // The store.
  /** The last save this visit and the host both had: what neither has touched since follows the other. */
  private base: SaveData = emptySave()
  private revision = 0
  private loaded = false
  private loading: Promise<void>
  private markLoaded: () => void = () => {}
  private dirty = false
  private draining: Promise<void> | null = null
  /** Skus spent on and not yet in a kept save. */
  private readonly unkept = new Set<string>()

  // Rounds.
  private roundOpen = false

  // Offers.
  private sinceOffer = 1
  private extendWanted = false
  private extendUsed = false
  private asking = false
  private chests = 0
  /** The offer on the results card, not yet taken. The card renders from it. */
  pending: Offer | null = null

  // The shop.
  private buying = false

  constructor(arcade: Arcade, options: SeamOptions = {}) {
    this.arcade = arcade
    this.wait = options.wait ?? sleep
    this.loading = new Promise<void>((resolve) => {
      this.markLoaded = resolve
    })
  }

  // ─── The save ──────────────────────────────────────────────────────────────

  /** Load the save once. Resolves whether it changed what we hold. Stores wait for this. */
  async load(): Promise<boolean> {
    let changed = false
    try {
      if (!this.arcade.saves.available) return false
      const loaded = await this.arcade.saves.load()
      if (!loaded.ok) console.error(`[flip-canyon] the save could not be loaded (${loaded.code})`)
      else if (loaded.save) {
        this.join(readSave(loaded.save.data))
        this.revision = Math.max(this.revision, loaded.save.revision)
        changed = true
      }
    } catch (error) {
      console.error("[flip-canyon] the save could not be loaded", error)
    } finally {
      this.loaded = true
      this.markLoaded()
    }
    return changed
  }

  /** Take in what another device, or the last visit, kept. */
  private join(theirs: SaveData): void {
    this.save = reconcile(SAVE, this.base, this.save, theirs)
    this.base = structuredClone(theirs)
  }

  /** Resolves when the save is in (or cannot be), or after `atMost`: a child is never kept waiting on it for long. */
  async whenLoaded(atMost = 1500): Promise<void> {
    if (this.loaded) return
    await Promise.race([this.loading, this.wait(atMost)])
  }

  get ready(): boolean {
    return this.loaded
  }

  /** Store what we hold, after the load. Changes made meanwhile are stored after. */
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

  /** Resolves when nothing is waiting to be stored. */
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
      // An ordinary change waits for the next; a purchase is tried until kept.
      if (this.unkept.size === 0) return
      this.dirty = true
      await this.wait(KEEP_WAITS_MS[Math.min(tries, KEEP_WAITS_MS.length - 1)] as number)
      tries += 1
    }
  }

  /** One store, merging a newer save from another device. The data kept, or `null`. */
  private async storeOnce(): Promise<SaveData | null> {
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        const data = fitSave(this.save)
        const sent = structuredClone(this.save)
        const result = await this.arcade.saves.store(data as unknown as Json, this.revision)
        if (result.ok) {
          this.revision = Math.max(this.revision, result.revision)
          this.base = sent
          return data
        }
        if (result.code !== "stale") {
          console.error(`[flip-canyon] the save was not kept (${result.code})`)
          return null
        }
        // Another device saved first: keep the better of each and store over it.
        this.join(readSave(result.save.data))
        this.revision = Math.max(this.revision, result.save.revision)
      }
      console.error("[flip-canyon] the save was not kept (stale three times)")
      return null
    } catch (error) {
      console.error("[flip-canyon] the save was not kept", error)
      return null
    }
  }

  records() {
    return recordsOf(this.save)
  }

  /** Levels finished, ever. */
  levelsFinished(): number {
    return Object.values(this.save.lv).filter((level) => level.s > 0).length
  }

  /** A start boost won from a chest, taken for the level starting now. */
  takeStartBoost(): number {
    const boost = this.save.boost
    if (boost > 0) {
      this.save.boost = 0
      void this.store()
    }
    return boost
  }

  /** A flag passed: keep the run there, so nothing takes it away. */
  keepRun(level: LevelRef, tape: Tape, car: string, boost: number, attempts: number, misses = 0): void {
    this.save.mid = { i: level.index, g: encodeTape(tape), gv: PHYSICS_VERSION, gc: car, gb: boost, n: attempts, m: misses }
    void this.store()
  }

  /** The kept run is over, or the child let it go. */
  dropRun(): void {
    if (!this.save.mid) return
    this.save.mid = undefined
    void this.store()
  }

  /** Turned back at a gate, or through one: how much help the next try has. Kept, so a child who was stuck has it tomorrow. */
  misses(count: number): void {
    if (this.save.miss === count) return
    this.save.miss = count
    void this.store()
  }

  // ─── Rounds and finishes ───────────────────────────────────────────────────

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

  /** A level crossed its flag: keep it, store it, report it, and end its round with its stars. */
  finish(level: LevelRef, finish: Finish, look: Look): FinishResult {
    const stars = starsFor(level, finish.ticks)
    const hadBefore = this.haves()
    this.save.mid = undefined
    if (isWild(level)) {
      // A wild canyon is new each time: no best to beat. Its stars count once; the newest can be driven again for more.
      if (level.number > this.save.wild) {
        this.save.wild = level.number
        this.save.wildLast = 0
      }
      if (level.number === this.save.wild && stars > this.save.wildLast) {
        this.save.wildStars += stars - this.save.wildLast
        this.save.wildLast = stars
      }
      this.visit.finished += 1
      const won = this.wins(hadBefore)
      void this.store()
      this.arcade.report("canyon-finished", { canyon: Math.min(99999, level.number), seconds: Math.round((finish.ticks / TICK_HZ) * 10) / 10, stars })
      this.endRound(stars)
      this.sinceOffer += 1
      return { stars, best: false, previous: null, won }
    }
    const before = this.save.lv[String(level.index)]
    const previous = before && before.tv === PHYSICS_VERSION ? before.t : null
    const starsBefore = totalStars(this.records())
    const best = recordFinish(this.save, level.index, stars, finish.ticks, {
      tape: finish.tape,
      car: look.car,
      paint: look.paint,
      wheels: look.wheels,
      decal: look.decal,
      boost: finish.startBoost,
      misses: finish.misses ?? 0,
    })
    this.visit.finished += 1
    this.visit.stars += totalStars(this.records()) - starsBefore
    const won = this.wins(hadBefore)
    void this.store()
    this.arcade.report("level-finished", {
      level: level.number,
      seconds: Math.round((finish.ticks / TICK_HZ) * 10) / 10,
      stars,
      attempts: Math.min(999, Math.max(1, finish.attempts)),
    })
    this.endRound(stars)
    this.sinceOffer += 1
    return { stars, best, previous, won }
  }

  /** Put down what has been won since `before`, and say all that no card has shown. */
  private wins(before: readonly string[]): readonly string[] {
    const fresh = this.haves().filter((name) => !before.includes(name))
    if (fresh.length > 0) this.save.news = [...new Set([...this.save.news, ...fresh])]
    return [...this.save.news]
  }

  /** A card has shown these: they are news no more. */
  told(names: readonly string[]): void {
    if (!names.some((name) => this.save.news.includes(name))) return
    this.save.news = this.save.news.filter((name) => !names.includes(name))
    void this.store()
  }

  /** Everything play has won so far, by name. */
  haves(): string[] {
    const stars = totalStars(this.records())
    return [
      ...(this.wildOpen() ? ["Wild canyons"] : []),
      ...foundBy(this.save.wild).map((find) => find.name),
      ...VEHICLES.filter((v) => v.unlock <= stars).map((v) => v.name),
      ...PAINTS.filter((p) => this.hasItem(p)).map((p) => `${p.name} paint`),
      ...WHEELS.filter((w) => this.hasItem(w)).map((w) => `${w.name} wheels`),
      ...DECALS.filter((d) => this.hasSticker(d)).map((d) => `${d.name} sticker`),
    ]
  }

  // ─── Where the road goes ───────────────────────────────────────────────────

  /** What Play means: the run left at a flag; else the next level; with every level finished, a canyon nobody has driven. */
  upNext(): LevelRef {
    const { mid } = this.save
    if (mid) return isWildIndex(mid.i) ? wildLevel(mid.i - WILD_INDEX) : (LEVELS[mid.i] ?? nextLevel(this.records()))
    return this.levelsFinished() === LEVELS.length ? this.nextWild() : nextLevel(this.records())
  }
  /** What Next means on the card of this level; `null` when nothing after it is open. */
  after(level: LevelRef): LevelRef | null {
    return isWild(level) || level.index === LEVELS.length - 1 ? this.nextWild() : levelAfter(this.records(), level)
  }
  nextWild(): LevelRef {
    return wildLevel(this.save.wild + 1)
  }

  /** The wild canyons are open: a few levels finished. */
  wildOpen(): boolean {
    return this.levelsFinished() >= WILD_OPEN
  }

  /** A stunt landed. */
  stunt(stunt: Stunt): void {
    this.visit.flips += stunt.flips
    if (stunt.perfect && (stunt.flips > 0 || stunt.air >= 1.3)) this.visit.perfects += 1
    const before = this.haves()
    this.save.stunts += 1
    // A sticker won in the air is news for the next card, whenever that comes.
    const had = this.save.news.length
    if (this.wins(before).length > had) void this.store()
  }

  /** Time is up: an open round ends with nothing (a finish ended its own), and an open offer goes quietly. */
  timeUp(): void {
    this.endRound(0)
    this.pending = null
  }

  // ─── Offers: a problem between levels, never during one ────────────────────

  /** The minute warning: more time may be offered, once. */
  warning(seconds: number): void {
    if (seconds === 60) this.extendWanted = true
  }

  /** After a finish: the offer for its results card, if any. Any earlier offer goes quietly. */
  offerAfterFinish(): Offer | null {
    this.pending = null
    if (!this.arcade.problems.available || this.arcade.over || this.arcade.clock.grace) return null
    const kind: Offer | null = this.extendWanted && !this.extendUsed ? "extend-time" : this.sinceOffer >= OFFER_EVERY ? "chest" : null
    if (!kind) return null
    this.sinceOffer = 0
    if (kind === "extend-time") this.extendUsed = true
    this.pending = kind
    return kind
  }

  /** The child left the card without the offer: drop it, report nothing. */
  dropOffer(): void {
    this.pending = null
  }

  /** Take the pending offer. `null` when there is none to take. */
  async takeOffer(): Promise<OfferAnswer | null> {
    const kind = this.pending
    if (!kind || this.asking || this.arcade.over) return null
    this.asking = true
    this.pending = null
    let outcome: ProblemOutcome = "unavailable"
    let secondsAdded = 0
    try {
      const result = await this.arcade.problems.ask(kind)
      outcome = result.outcome
      secondsAdded = Math.max(0, result.secondsAdded)
    } catch (error) {
      console.error("[flip-canyon] the problem could not be asked", error)
    } finally {
      this.asking = false
    }
    if (outcome === "unavailable") {
      // Not asked: the offer comes back, and more time is still to offer.
      if (!this.arcade.over && this.arcade.problems.available) this.pending = kind
      if (kind === "extend-time") this.extendUsed = false
      return { kind, outcome, secondsAdded: 0, reward: null }
    }
    if (kind === "extend-time") this.extendUsed = true
    if (!this.arcade.over) this.arcade.report("offer", { reason: kind, outcome })
    // Closed without an answer: nothing happened, and the offer stays on the card to take or leave.
    if (outcome === "declined" && !this.arcade.over && this.arcade.problems.available) this.pending = kind
    let reward: OfferAnswer["reward"] = null
    if (outcome === "correct" && kind === "chest") {
      this.chests += 1
      const next = DECALS.find((d) => !this.hasSticker(d))
      if (next && this.chests % 2 === 1) {
        this.save.decals.push(next.id)
        this.save.decal = next.id
        reward = { kind: "sticker", sticker: next }
      } else {
        this.save.boost = START_BOOST
        reward = { kind: "boost" }
      }
      void this.store()
    }
    return { kind, outcome, secondsAdded, reward }
  }

  // ─── Ownership and the shop ────────────────────────────────────────────────

  /**
   * The skus this child owns. Every ownership read goes through here: the
   * host's record when it can say (it records every spend, on any device),
   * else the game's own save.
   */
  owned(): ReadonlySet<string> {
    const wallet = this.arcade.wallet
    return new Set(wallet.ownedKnown ? wallet.owned : this.save.own)
  }

  private earned(earn: Earn | null): boolean {
    if (earn === null) return true
    if ("stars" in earn) return totalStars(this.records()) >= earn.stars
    if ("levels" in earn) return this.levelsFinished() >= earn.levels
    if ("wilds" in earn) return this.save.wildStars >= earn.wilds
    return this.save.stunts >= earn.stunts
  }

  private earnOf(item: Paint | WheelSet): Earn | null {
    if ("wilds" in item && item.wilds !== undefined) return { wilds: item.wilds }
    return item.stars > 0 ? { stars: item.stars } : null
  }

  private hasItem(item: Paint | WheelSet): boolean {
    return this.earned(this.earnOf(item)) || (item.sku !== null && this.owned().has(item.sku))
  }

  private hasSticker(decal: Decal): boolean {
    return this.earned(decal.earn) || this.save.decals.includes(decal.id)
  }

  /** Whether a spend can be offered now. */
  private canSpend(): boolean {
    return this.arcade.wallet.balance !== null && this.arcade.saves.available && this.loaded && !this.arcade.over && !this.buying && this.unkept.size === 0
  }

  private item(entry: Paint | WheelSet): ShopItem {
    const have = this.hasItem(entry)
    const earn = this.earnOf(entry)
    const price = !have && entry.sku !== null && this.canSpend() ? this.arcade.wallet.price(entry.sku) : null
    const balance = this.arcade.wallet.balance
    const action = have ? "choose" : price !== null && balance !== null && balance >= price ? "buy" : null
    return { id: entry.id, name: entry.name, have, earn, price, action }
  }

  /** The next paint a wild canyon will win. */
  nextWildPaint(): Paint | null {
    return PAINTS.find((p) => p.wilds !== undefined && p.wilds > this.save.wildStars) ?? null
  }

  shop(): Shop {
    return {
      // Of the wild canyons' paints, those won and the next one: the rest are a surprise.
      paints: PAINTS.filter((p) => p.wilds === undefined || this.hasItem(p) || p === this.nextWildPaint()).map((p) => this.item(p)),
      wheels: WHEELS.map((w) => this.item(w)),
      stickers: DECALS.map((d) => {
        const have = this.hasSticker(d)
        return { id: d.id, name: d.name, have, earn: d.earn, price: null, action: have ? "choose" : null }
      }),
    }
  }

  currentVehicle(): Vehicle {
    const v = vehicleById(this.save.car)
    return vehicleOpen(this.records(), v) ? v : (VEHICLES[0] as Vehicle)
  }

  currentPaint(): Paint {
    const p = PAINTS.find((x) => x.id === this.save.paint)
    return p && this.hasItem(p) ? p : (PAINTS[0] as Paint)
  }

  currentWheels(): WheelSet {
    const w = WHEELS.find((x) => x.id === this.save.wheels)
    return w && this.hasItem(w) ? w : (WHEELS[0] as WheelSet)
  }

  currentDecal(): string {
    const d = DECALS.find((x) => x.id === this.save.decal)
    return d && this.hasSticker(d) ? d.id : "none"
  }

  /** Choose something the child has. Whether it changed anything. */
  choose(kind: Choice, id: string): boolean {
    if (this.arcade.over) return false
    if (kind === "car") {
      const v = VEHICLES.find((x) => x.id === id)
      if (!v || !vehicleOpen(this.records(), v)) return false
      this.save.car = id
    } else if (kind === "paint") {
      const p = PAINTS.find((x) => x.id === id)
      if (!p || !this.hasItem(p)) return false
      this.save.paint = id
    } else if (kind === "wheels") {
      const w = WHEELS.find((x) => x.id === id)
      if (!w || !this.hasItem(w)) return false
      this.save.wheels = id
    } else {
      const d = DECALS.find((x) => x.id === id)
      if (!d || !this.hasSticker(d)) return false
      this.save.decal = id
    }
    void this.store()
    return true
  }

  /**
   * Buy a paint or wheel set sooner than play earns it. `null` when no spend
   * could be offered (busy, over, unaffordable, not for sale here); else the
   * host's answer. A bought item is chosen and stored until kept.
   */
  async buy(kind: "paint" | "wheels", id: string): Promise<"bought" | "declined" | "insufficient" | "unavailable" | null> {
    const entry = (kind === "paint" ? PAINTS : WHEELS).find((x) => x.id === id)
    if (!entry?.sku || this.item(entry).action !== "buy") return null
    const sku = entry.sku
    this.buying = true
    try {
      const result = await this.arcade.wallet.spend(sku)
      if (!result.ok) return result.code
      // The host has recorded the spend: keep it, whatever happens next.
      if (!this.save.own.includes(sku)) this.save.own.push(sku)
      // Where the host keeps no record, the save must: it is stored until kept.
      if (!this.arcade.wallet.ownedKnown) this.unkept.add(sku)
      if (kind === "paint") this.save.paint = id
      else this.save.wheels = id
      void this.store()
      return "bought"
    } catch (error) {
      console.error(`[flip-canyon] the spend on ${sku} failed`, error)
      return "unavailable"
    } finally {
      this.buying = false
    }
  }
}

// ─── Rooms ───────────────────────────────────────────────────────────────────

/** The room to join: the narrowest scope the adults allow that is not solo. */
export function roomScope(scopes: readonly RoomScope[]): RoomScope | null {
  for (const scope of ["class", "school", "everyone"] as const) if (scopes.includes(scope)) return scope
  return null
}

/**
 * When to send our position: every so often, and at once on a level start,
 * never more than `max` in any second. The host allows ten and counts on
 * arrival, where messages can bunch up, so this keeps a margin.
 */
export class RoomPacer {
  private readonly sent: number[] = []
  private readonly max: number
  private readonly every: number

  constructor(max = 8, every = 125) {
    this.max = max
    this.every = every
  }

  /** Whether to send now. `urgent` skips the spacing (a level start), not the limit. */
  take(now: number, urgent = false): boolean {
    while (this.sent.length > 0 && (this.sent[0] as number) <= now - 1000) this.sent.shift()
    if (this.sent.length >= this.max) return false
    const last = this.sent.at(-1)
    if (!urgent && last !== undefined && now - last < this.every) return false
    this.sent.push(now)
    return true
  }
}

export type Peer = { readonly level: number; readonly x: number; readonly y: number; readonly c: number; readonly s: number }

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

/** A peer's message, `[level, x, y, cos, sin]`, clamped to what a level can show; `null` if it is not one. */
export function readPeer(state: readonly number[]): Peer | null {
  if (state.length < 5) return null
  const level = Math.round(state[0] as number)
  if (!Number.isInteger(level) || level < 0 || level >= LEVELS.length) return null
  return {
    level,
    x: clamp(state[1] as number, -50, 2000),
    y: clamp(state[2] as number, -500, 500),
    c: clamp(state[3] as number, -1, 1),
    s: clamp(state[4] as number, -1, 1),
  }
}
