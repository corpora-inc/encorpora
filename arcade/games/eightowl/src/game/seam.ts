// What a round does to the save. The host's rules are arcade/parts/seam's.

import type { Arcade } from "../../../../kit/src/index.ts"
import { type Granted, type NamesOf, Seam as HostSeam, type SeamOptions } from "../../../../parts/seam/index.ts"
import { afterMatch, easeOf } from "../../../../parts/turns/index.ts"
import { type Item, Rack } from "../../../../parts/wardrobe/index.ts"
import { granted } from "../core/deeds.ts"
import { homeSitting, PLACES, type Sitting } from "../core/places.ts"
import { newRound, type Round, roundFrom, wonBy } from "../core/round.ts"
import { isOwl, playable } from "../core/rules.ts"
import { DRY_MOST, giltKeys, giver, GOING, keepKeys, nextPlace, nextSitting, placesOpen, roundsOf, SAVE, type SaveData, wishAt } from "../save.ts"
import { WARDROBE } from "../wardrobe.ts"

/** Rounds between nest boxes. */
export const BOX_EVERY = 4
/** What a nest box gave: a look, or nothing. */
export type BoxAnswer = Granted<Item | null>
export type Result = "won" | "lost" | "draw"
export type Playing = { readonly sitting: Sitting; readonly round: Round }

/** Everything a child has found, by key: what is there after and not before is new. */
export const found = (s: SaveData, owned: ReadonlySet<string> = new Set()): string[] => [...Array.from({ length: placesOpen(s) }, (_, i) => `place:${i}`), ...keepKeys(s).map((k) => `keep:${k}`), ...giltKeys(s).map((k) => `gilt:${k}`), ...WARDROBE.keys(s, owned)]

export class Seam extends HostSeam<SaveData, NamesOf<typeof import("../../game.json")>> {
  /** This visit, for the end card. */
  readonly visit = { rounds: 0, wins: 0, finds: 0 }
  readonly rack: Rack<SaveData, "back" | "lamp", "wins" | "rounds">
  constructor(arcade: Arcade, options: SeamOptions = {}) {
    super(arcade, { game: "eightowl", save: SAVE, offers: { chest: { every: BOX_EVERY } }, offerEvent: "offer", keepRests: true }, options)
    this.rack = new Rack(this, WARDROBE)
  }

  /** The round that was put down last, or one where Play leads. */
  goOn(seed: number): Playing & { readonly resumed: boolean } {
    return this.goTo(this.save.going[0]?.sitting.place ?? nextPlace(this.save), seed)
  }
  /** To a place: its own round if one was put down there, else a new one. */
  goTo(place: number, seed: number): Playing & { readonly resumed: boolean } {
    const kept = this.save.going.find((k) => k.sitting.place === place)
    const round = kept ? roundFrom(kept.sitting, kept.match) : null
    if (kept && round && round.over === null) return { sitting: kept.sitting, round, resumed: true }
    return { ...this.sit(place, seed), resumed: false }
  }
  sit(place: number, from: number): Playing {
    // The very first hand has something that goes: a child's first touch does something.
    let seed = from
    while (roundsOf(this.save) === 0 && place === 0 && !playable(newRound(homeSitting(0), seed, 0).state).some((c) => !isOwl(c))) seed += 1
    const sitting = nextSitting(this.save, place, seed)
    const { id, eases } = PLACES[place] as (typeof PLACES)[number]
    return { sitting, round: newRound(sitting, seed, Math.min(eases, easeOf(this.save.lost, id))) }
  }
  /** After every move: closed now, it goes on from here. Dealt again, it takes the old one's place only once a card has moved. */
  keep({ sitting, round }: Playing): void {
    if (round.over !== null || round.moves.length === 0) return
    this.save.going = GOING.put(this.save.going, { sitting, match: round.data() })
    void this.store()
  }

  /** The last card is down: all that the round brought, at once (`win`). The card comes later and only shows it. */
  finish({ sitting, round }: Playing): Result {
    const s = this.save
    const won = wonBy(round)
    const result: Result = won === 0 ? "won" : won === "draw" ? "draw" : "lost"
    const { place, owls } = sitting
    const before = new Set(found(s, this.owned()))
    s.going = s.going.filter((k) => k.sitting.place !== place)
    s.played[place] = (s.played[place] ?? 0) + 1
    const wish = wishAt(s, sitting)
    if (wish && granted(wish, round.history)) s.gilt[owls[0] as number] = (s.gilt[owls[0] as number] ?? 0) + 1
    if (result === "won") {
      s.won[place] = (s.won[place] ?? 0) + 1
      for (const o of new Set(owls)) s.beat[o] = (s.beat[o] ?? 0) + 1
    }
    afterMatch(s.lost, (PLACES[place] as (typeof PLACES)[number]).id, result)
    const fresh = () => found(s, this.owned()).filter((k) => !before.has(k))
    // Nobody waits for ever: after a long time with nothing new an owl gives one of its keepsakes in gold.
    s.dry = fresh().length > 0 ? 0 : s.dry + 1
    const giving = s.dry >= DRY_MOST ? giver(s, sitting) : null
    if (giving !== null) {
      s.gilt[giving] = (s.gilt[giving] ?? 0) + 1
      s.dry = 0
    }
    const news = fresh()
    s.news.push(...news.filter((k) => !s.news.includes(k)))
    this.visit.rounds += 1
    this.visit.wins += result === "won" ? 1 : 0
    this.visit.finds += news.length
    void this.store()
    this.report("round-over", { place: place + 1, players: owls.length + 1, result })
    // Cards still held count against it: nothing on screen names this.
    this.endRound(result === "won" ? 10 : Math.max(0, 6 - (round.state.hands[0]?.length ?? 0)))
    this.rested()
    // With every look had there is nothing in the nest to ask for.
    if (WARDROBE.nextGift(s, this.owned())) this.offer("chest")
    else this.dropOffer()
    return result
  }
  /** What a card has drawn is struck off; what it had no room for waits for the next. */
  shown(news: readonly string[]): void {
    if (news.length === 0) return
    this.save.news = this.save.news.filter((k) => !news.includes(k))
    void this.store()
  }

  /** Open the box on the card: a problem, and what it gives, given on the answer. */
  openBox(): Promise<BoxAnswer | null> {
    return this.askFor("chest", { right: () => this.rack.gift(), wrong: () => null })
  }
}
