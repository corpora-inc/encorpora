// The game's side of the kit, apart from the screens: rounds, what each match
// earns, the gardens, and what a parcel gives. No DOM here; seam.test.ts
// drives it against a fake Arcade in every configuration an adult can choose.
// The rules of the host (the save's store, offers, money) are the part's:
// arcade/parts/seam.
//
// This game's own:
//   * Every look is earned by play; points only buy one sooner; a parcel only
//     gives one sooner.
//   * Problems are asked only at a rest: a parcel on the card after a hill,
//     and new lights when a walk's lanterns are out. Never with a door open.

import type { Arcade } from "../../../../kit/src/index.ts"
import { type Answer, type Grant, type NamesOf, Seam as HostSeam, type SeamOptions } from "../../../../parts/seam/index.ts"
import { type Bought, Rack, type ShopItem as AnyShopItem } from "../../../../parts/wardrobe/index.ts"
import { type Deed, type Errand, progress } from "../core/errands.ts"
import { EASED_BY, YARDS, type YardId } from "../core/friends.ts"
import { loves, setOut, thingsFor, whereIs } from "../core/garden.ts"
import type { Hill } from "../core/hills.ts"
import { familyOf, type Pic } from "../core/pictures.ts"
import { tierOf } from "../core/village.ts"
import { addToBook, forgetGame, goldAt, keepGame, recordDaily, type Ref, type Resume, SAVE, type SaveData, turnErrands } from "../save.ts"
import { type Item, type Measure, type Shelf, WARDROBE } from "../wardrobe.ts"

export type Offer = "chest" | "revive"

/** Hills done between parcels. */
export const PARCEL_EVERY = 3
/** A parcel with no look left to give plants flowers instead. */
export const PARCEL_FLOWERS = 2
export const PAIRS_A_FLOWER = 25
/** Lanterns lit again when a walk goes on. */
export const RELIT = 3

export type ShopItem = AnyShopItem<Shelf, Measure>
export type OfferAnswer = Answer & { readonly kind: Offer; readonly gift: Item | null; readonly flowers: number }
/** What a match did for the village. */
export type Settled = { readonly family: number; readonly tier: number; readonly rose: boolean; readonly fresh: boolean; readonly errands: readonly Errand[] }

export class Seam extends HostSeam<SaveData, NamesOf<typeof import("../../game.json")>> {
  /** This visit, for the end card. */
  readonly visit = { pairs: 0, hills: 0, daisies: 0, moved: 0, pictures: 0, wins: 0, walk: 0 }
  private readonly rack: Rack<SaveData, Shelf, Measure>

  constructor(arcade: Arcade, options: SeamOptions = {}) {
    super(
      arcade,
      {
        game: "peekaburrow",
        save: SAVE,
        offers: { chest: { every: PARCEL_EVERY }, revive: {} },
        offerEvent: "offer",
        // A child who does one hill a day comes to a parcel too, and one not opened waits.
        keepRests: true,
      },
      options,
    )
    this.rack = new Rack(this, WARDROBE)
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

  private turn(): void {
    turnErrands(this.save)
    void this.store()
  }

  /**
   * What is won is kept at the moment the screen shows it, not when the card
   * comes: `held` leaves the round open while the hill has its moment, and
   * `close` ends it with the same score.
   */
  held = false
  private due: number | null = null
  private ended(score: number): void {
    this.due = score
    if (!this.held) this.close()
  }
  /** Lit again: the round that was to end goes on. */
  reopen(): void {
    this.held = false
    this.due = null
  }
  close(): void {
    this.held = false
    if (this.due !== null) this.endRound(this.due)
    this.due = null
  }

  /** A hill done. New daisies, and errands met by it. */
  finishHill(hill: Hill, daisies: 1 | 2 | 3, slips: number, help: { readonly woken?: number; readonly looked?: boolean; readonly winds?: number } = {}): { more: number; gold: boolean; errands: Errand[] } {
    const list = hill.moon ? this.save.moon : this.save.day
    const before = list[hill.index] ?? 0
    list[hill.index] = Math.max(before, daisies)
    const more = Math.max(0, daisies - before)
    this.visit.hills += 1
    this.visit.daisies += more
    // Every petal, and by the child's own memory: Nod asleep, no second look on another day, and no pair shown by the wind.
    const gold = slips === 0 && !help.woken && !help.looked && !help.winds
    this.save.gold[goldAt(hill.index, hill.moon)] = Math.max(this.save.gold[goldAt(hill.index, hill.moon)] ?? 0, Number(gold))
    const errands = slips === 0 ? this.deed({ clean: true }) : []
    this.save.plays += 1
    this.turn()
    this.report("hill-finished", { hill: hill.number, moon: hill.moon ? "yes" : "no", daisies, slips: Math.min(999, slips) })
    this.ended(daisies)
    this.rested()
    return { more, gold, errands }
  }

  finishDaily(day: string, daisies: 1 | 2 | 3, slips: number): { first: boolean; errands: Errand[] } {
    const { first } = recordDaily(this.save, day, daisies)
    if (first) this.save.flowers += 1
    this.visit.hills += 1
    const errands = slips === 0 ? this.deed({ clean: true }) : []
    this.save.plays += 1
    this.turn()
    this.report("daily", { daisies, slips: Math.min(999, slips) })
    this.ended(daisies)
    this.rested()
    return { first, errands }
  }

  /** One hill of a walk done; the walk, and its round, go on. */
  walkOn(pairs: number, slipped: boolean): Errand[] {
    const errands = this.deed(slipped ? { walk: pairs } : { walk: pairs, clean: true })
    this.save.walk.best = Math.max(this.save.walk.best, pairs)
    void this.store()
    return errands
  }
  /** Time ran out as a hill of a walk filled: it counts, and the walk waits at the next one, already kept. */
  walkWaits(pairs: number, slipped: boolean): Errand[] {
    const errands = this.walkOn(pairs, slipped)
    this.endRound(pairs)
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
    this.save.plays += 1
    this.turn()
    this.report("walk", { pairs: Math.min(100_000, pairs) })
    this.ended(pairs)
    return { best, errands }
  }

  finishMatch(who: string, yard: YardId, mine: number, theirs: number): { result: "won" | "lost" | "tied"; first: boolean; errands: Errand[] } {
    const result = mine === theirs ? "tied" : mine > theirs ? "won" : "lost"
    const r = this.save.friends[who] ?? { w: 0, l: 0, y: 0, run: 0 }
    const first = result === "won" && r.w === 0
    if (result === "won") {
      r.w += 1
      r.y |= 1 << YARDS.findIndex((y) => y.id === yard)
      this.visit.wins += 1
      // One step back, not all: or the match after a win would be as hard as the first.
      r.run = Math.max(0, Math.min(r.run, EASED_BY) - 1)
    } else if (result === "lost") {
      r.l += 1
      r.run += 1
    }
    this.save.friends[who] = r
    const errands = result === "won" ? this.deed({ friendWon: true }) : []
    this.save.plays += 1
    this.turn()
    this.report("match", { friend: who, result })
    this.ended(mine)
    this.rested()
    return { result, first, errands }
  }

  /** Left before the end: the round ends with what a walk has reached, or nothing. What was matched stays matched, and the game is kept. */
  leave(score = 0): void {
    this.turn()
    this.endRound(score)
  }

  // ─── Offers ────────────────────────────────────────────────────────────────

  /** After a hill: a parcel every few, if problems can be asked. */
  offerParcel(): Offer | null {
    return this.offer("chest") ? "chest" : null
  }
  /** When the lanterns are out: whether they can be lit again (once a walk). */
  canRelight(relit: boolean): boolean {
    return this.canAsk && !relit
  }
  /**
   * Ask the host for a problem, and do at once what its answer does: a parcel
   * gives what is in it; a walk's lanterns are `lit`, or not. `null` if
   * nothing could be asked.
   */
  async ask(kind: Offer, lit: Grant<void> = { right: () => {}, wrong: () => {} }): Promise<OfferAnswer | null> {
    let gift: Item | null = null
    let flowers = 0
    const parcel = () => {
      this.save.parcels += 1
      // Put up at once: the next hill shows it.
      gift = this.rack.gift()
      if (!gift) {
        flowers = PARCEL_FLOWERS
        this.save.flowers += flowers
      }
    }
    const answer = await this.askFor(kind, kind === "chest" ? { right: parcel, wrong: () => {} } : lit)
    return answer && { outcome: answer.outcome, secondsAdded: answer.secondsAdded, kind, gift, flowers }
  }

  // ─── The looks ─────────────────────────────────────────────────────────────

  shop(shelf: Shelf): ShopItem[] {
    return this.rack.shop(shelf)
  }
  wearing(shelf: Shelf): string {
    return this.rack.wearing(shelf)
  }
  wear(shelf: Shelf, id: string): boolean {
    return this.rack.wear(shelf, id)
  }
  buy(shelf: Shelf, id: string): Promise<Bought | null> {
    return this.rack.buy(shelf, id)
  }
}
