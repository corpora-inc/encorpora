// What a round earns. The host's rules are arcade/parts/seam's.

import type { Arcade } from "../../../../kit/src/index.ts"
import { type Granted, type NamesOf, Seam as HostSeam, type SeamOptions } from "../../../../parts/seam/index.ts"
import { type Item, itemKey, Rack } from "../../../../parts/wardrobe/index.ts"
import type { PieceId } from "../core/fort.ts"
import type { RivalId } from "../core/rivals.ts"
import type { Scuffle, Winner } from "../core/sim.ts"
import { earned, type Tally, trickBit } from "../core/tricks.ts"
import { setupFor, YARDS } from "../core/yards.ts"
import { easeIn, SAVE, type SaveData, toBuild, yardOpen } from "../save.ts"
import { type Measure, type Shelf, WARDROBE } from "../wardrobe.ts"

/** Rounds between parcels. */
export const PARCEL_EVERY = 4
export type Look = Item<Shelf, Measure>
export type ParcelAnswer = Granted<Look | null>
export type Result = {
  readonly yard: number
  readonly winner: Winner
  /** The child's row was full. */
  readonly full: boolean
  readonly score: number
  readonly against: number
  /** Snow this round brought. */
  readonly snow: number
}

export class Seam extends HostSeam<SaveData, NamesOf<typeof import("../../game.json")>> {
  /** This visit, for the end card. */
  readonly visit = { rounds: 0, wins: 0, hits: 0, pieces: 0 }
  readonly rack: Rack<SaveData, Shelf, Measure>
  constructor(arcade: Arcade, options: SeamOptions = {}) {
    super(arcade, { game: "snowscuffle", save: SAVE, offers: { chest: { every: PARCEL_EVERY } }, offerEvent: "offer", keepRests: true }, options)
    this.rack = new Rack(this, WARDROBE)
  }

  /** The yard as it is today. A fort piece nobody chose goes up by itself: the snow is never lost. */
  open(yard: number, seed: number) {
    const s = this.save
    for (let next = toBuild(s); next[0]; next = toBuild(s)) this.build(next[0])
    s.yard = yard
    return setupFor(yard, s.wins[yard] ?? 0, easeIn(s, yard), s.met as RivalId[], seed)
  }
  /** What the round in hand has brought and is kept already. */
  private kept: { readonly round: Scuffle; hits: number; snow: number } | null = null
  /** At each hit and each parcel: a page that closes takes nothing back. */
  bank(round: Scuffle): void {
    if (this.kept?.round !== round) this.kept = { round, hits: 0, snow: 0 }
    const snow = round.score + round.parcels * 3
    const more = round.score - this.kept.hits
    if (snow === this.kept.snow) return
    this.save.hits += more
    this.visit.hits += more
    this.save.snow += snow - this.kept.snow
    this.kept.hits = round.score
    this.kept.snow = snow
    void this.store()
  }
  /** One of the two on the card. */
  build(piece: PieceId): boolean {
    if (!toBuild(this.save).includes(piece)) return false
    const looks = this.looks()
    this.save.fort.push(piece)
    this.visit.pieces += 1
    this.tellLooks(looks)
    void this.store()
    return true
  }
  /** What has come and not been told, as the card tells it: struck off by what was drawn. */
  told(list: readonly string[]): void {
    if (list.length === 0) return
    this.save.news = this.save.news.filter((x) => !list.includes(x))
    void this.store()
  }
  private looks(): Set<string> {
    return WARDROBE.keys(this.save, this.owned())
  }
  private tellLooks(had: ReadonlySet<string>): void {
    for (const key of this.looks()) if (!had.has(key)) this.save.news.push(`look:${key}`)
  }

  /** The bell has rung: all that the round earned, at once (`win`). The card comes later and only shows it. */
  finish(yard: number, round: Scuffle, tally: Tally): Result {
    const s = this.save
    const winner = round.over ?? 2
    const looks = this.looks()
    const open = YARDS.map((_, i) => yardOpen(s, i))
    this.bank(round)
    const prize = round.full ? 8 : winner === 1 ? 5 : winner === 3 ? 3 : 1
    const snow = round.score + round.parcels * 3 + prize
    s.rounds[yard] = (s.rounds[yard] ?? 0) + 1
    s.snow += prize
    if (winner === 1) {
      s.wins[yard] = (s.wins[yard] ?? 0) + 1
      // A win takes back one step here. Where a child is stuck stays as easy as it has become.
      s.lost[yard] = Math.max(0, (s.lost[yard] ?? 0) - 1)
    } else s.lost[yard] = Math.min(9, (s.lost[yard] ?? 0) + 1)
    for (const r of round.rivals) if (!s.met.includes(r.kind.id)) s.met.push(r.kind.id)
    // All that were earned are kept; the cards tell of them a few at a time.
    for (const bauble of earned(tally, round)) {
      if ((s.tricks & trickBit(bauble)) !== 0) continue
      s.tricks |= trickBit(bauble)
      s.news.push(`trick:${bauble}`)
    }
    YARDS.forEach((_, i) => {
      if (!open[i] && yardOpen(s, i)) s.news.push(`yard:${i}`)
    })
    this.tellLooks(looks)
    this.visit.rounds += 1
    this.visit.wins += winner === 1 ? 1 : 0
    void this.store()
    this.report("round-over", { yard: yard + 1, result: winner === 1 ? "won" : winner === 2 ? "lost" : "shared" })
    this.endRound(round.score)
    this.rested()
    // A parcel with nothing in it is not offered.
    if (WARDROBE.nextGift(s, this.owned())) this.offer("chest")
    return { yard, winner, full: round.full, score: round.score, against: round.against, snow }
  }
  /** Left, or cut short by the time: the hits still count, and nobody has lost. */
  leave(round: Scuffle): void {
    if (round.over !== null) return
    this.bank(round)
    // Where they were is kept too, with nothing hit.
    void this.store()
    this.endRound(round.score)
  }

  /** Open the parcel on the card: a problem, and what it gives, given on the answer. */
  openParcel(): Promise<ParcelAnswer | null> {
    return this.askFor("chest", { right: () => this.rack.gift(), wrong: () => null })
  }
  readonly key = (look: Look): string => itemKey(look)
}
