// What a round earns. The host's rules are arcade/parts/seam's.

import type { Arcade } from "../../../../kit/src/index.ts"
import { type Granted, type NamesOf, Seam as HostSeam, type SeamOptions } from "../../../../parts/seam/index.ts"
import { type Item, Rack } from "../../../../parts/wardrobe/index.ts"
import type { Round } from "../core/rules.ts"
import { starsFor } from "../core/rules.ts"
import { SAVE, type SaveData, totalStars } from "../save.ts"
import { WARDROBE } from "../wardrobe.ts"

/** Rounds between offers. */
export const BOX_EVERY = 3

/** What a box gave: a look, or nothing. */
export type BoxAnswer = Granted<Item | null>

export class Seam extends HostSeam<SaveData, NamesOf<typeof import("../../game.json")>> {
  /** This visit, for the end card. */
  readonly visit = { rounds: 0, stars: 0 }
  readonly rack: Rack<SaveData, "lamp", "stars" | "rounds">
  constructor(arcade: Arcade, options: SeamOptions = {}) {
    super(arcade, { game: "starter", save: SAVE, offers: { chest: { every: BOX_EVERY } }, offerEvent: "offer", keepRests: true }, options)
    this.rack = new Rack(this, WARDROBE)
  }

  /** The last lamp is out or pressed: all that the round earned, at once (`win`). The card comes later and only shows it. */
  finish(round: Round): 0 | 1 | 2 | 3 {
    const stars = starsFor(round.score)
    const before = totalStars(this.save)
    this.save.rounds += 1
    this.save.stars[round.level - 1] = Math.max(this.save.stars[round.level - 1] ?? 0, stars)
    this.visit.rounds += 1
    this.visit.stars += totalStars(this.save) - before
    void this.store()
    this.report("round-over", { level: round.level, stars })
    this.endRound(round.score)
    this.rested()
    this.offer("chest")
    return stars
  }

  /** Open the box on the card: a problem, and what it gives, given on the answer. */
  openBox(): Promise<BoxAnswer | null> {
    return this.askFor("chest", { right: () => this.rack.gift(), wrong: () => null })
  }
}
