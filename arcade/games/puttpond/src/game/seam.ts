// What a hole and a round earn. The host's rules are arcade/parts/seam's.

import type { Arcade } from "../../../../kit/src/index.ts"
import { dayBefore } from "../../../../parts/rng/index.ts"
import { playedToday } from "../../../../parts/save/index.ts"
import { type Granted, type NamesOf, Seam as HostSeam, type SeamOptions } from "../../../../parts/seam/index.ts"
import { type Item, itemKey, Rack } from "../../../../parts/wardrobe/index.ts"
import { GARDENS, GROWN_HOLES, roundOf, TODAY_FROM, waysMet } from "../core/gardens.ts"
import { PLANTS, plantsAfter } from "../core/plants.ts"
import { gardensOpen, type Left, left, SAVE, type SaveData } from "../save.ts"
import { WARDROBE } from "../wardrobe.ts"

/** Rounds between offers. */
export const BASKET_EVERY = 3
export type BasketAnswer = Granted<Item | null>
export type Blooms = 1 | 2 | 3

/** Blooms kept at a hole: all three for a child who made par; one always. */
export const bloomsFor = (strokes: number, par: number): Blooms => (strokes <= par ? 3 : strokes <= par + 2 ? 2 : 1)

export type HoleDone = { /** On the way; -1 is the day's. */ readonly n: number; readonly day: string; readonly strokes: number; readonly par: number; readonly nudged: boolean; /** So many that the snail offered. */ readonly long: boolean; readonly hops: number; readonly before: readonly number[] }

export class Seam extends HostSeam<SaveData, NamesOf<typeof import("../../game.json")>> {
  /** This visit, for the end card. */
  readonly visit = { holes: 0, blooms: 0, aces: 0 }
  readonly rack: Rack<SaveData, "acorn" | "shell", "holes" | "blooms" | "aces" | "hops">
  constructor(arcade: Arcade, options: SeamOptions = {}) {
    super(arcade, { game: "puttpond", save: SAVE, offers: { chest: { every: BASKET_EVERY } }, offerEvent: "offer", keepRests: true }, options)
    this.rack = new Rack(this, WARDROBE)
  }

  /** Where the acorn lies, after each stroke. */
  leave(at: Left): void {
    const { way } = this.save
    const next = this.save.left.find((l) => l.n === way)
    this.save.left = left.put(this.save.left, at)
    // However many others are looked in on, the hole Play leads to keeps its place.
    if (next && at.n !== way && !this.save.left.some((l) => l.n === way)) this.save.left = [...this.save.left.slice(0, -1), next]
    void this.store()
  }

  /** In the cup: all that it earned, at once. True: that was the last of the round. */
  holed(done: HoleDone): { readonly blooms: Blooms; readonly over: boolean } {
    const s = this.save
    const blooms = bloomsFor(done.strokes, done.par)
    s.holes += 1
    s.allBlooms += blooms
    s.hops += done.hops
    const ace = done.strokes === 1 && !done.nudged
    if (ace) s.aces += 1
    this.visit.holes += 1
    this.visit.blooms += blooms
    if (ace) this.visit.aces += 1
    // A child who needs the snail meets a wider cup tomorrow too; three blooms take one step back.
    if (done.nudged || done.long) s.ease = Math.min(3, s.ease + 1)
    else if (blooms === 3) s.ease = Math.max(0, s.ease - 1)
    if (done.n >= 0 && done.n < GROWN_HOLES) s.blooms[done.n] = Math.max(s.blooms[done.n] ?? 0, blooms)
    if (done.n === s.way) s.way += 1
    const here: Left = { n: done.n, day: done.day, x: 0, y: 0, strokes: 0, nudged: false, hops: 0, did: 0, log: 0, blooms: [] }
    s.left = left.drop(s.left, here)
    const over = done.n < 0 || roundOf(done.n + 1).first === done.n + 1
    if (done.n < 0) playedToday(s.day, done.day, dayBefore(done.day), blooms)
    if (over) {
      const all = [...done.before, blooms]
      s.rounds += 1
      this.report("round-over", { hole: Math.min(9999, done.n + 1), blooms: all.reduce((a, b) => a + b, 0) })
      this.rested()
      this.offer("chest")
      this.endRound(all.reduce((a, b) => a + b, 0))
    }
    void this.store()
    return { blooms, over }
  }

  /** Everything come by so far, by name. */
  had(): string[] {
    return [...PLANTS.slice(0, plantsAfter(this.save.rounds)).map((p) => `plant:${p.id}`), ...[...WARDROBE.keys(this.save, this.owned())].filter((k) => k !== "acorn:plain" && k !== "shell:amber"), ...GARDENS.slice(1, Math.min(16, gardensOpen(this.save))).map((g) => `garden:${g.id}`), ...waysMet(this.save.way).map((id) => `way:${id}`), ...(this.save.way >= TODAY_FROM ? ["today:hole"] : [])]
  }
  /** New since a card last said so: a way to play before anything else. */
  news(): string[] {
    const fresh = this.had().filter((k) => !this.save.told.includes(k))
    return [...fresh.filter((k) => k.startsWith("way")), ...fresh.filter((k) => !k.startsWith("way"))]
  }
  /** A card drew these. */
  tell(shown: readonly string[]): void {
    if (shown.length === 0) return
    this.save.told = [...new Set([...this.save.told, ...shown])]
    void this.store()
  }

  /** Open the basket on the card: a problem, and what it gives, given on the answer. */
  openBasket(): Promise<BasketAnswer | null> {
    return this.askFor("chest", {
      right: () => {
        const gift = this.rack.gift()
        // Its own card shows it.
        if (gift) this.save.told = [...new Set([...this.save.told, itemKey(gift)])]
        return gift
      },
      wrong: () => null,
    })
  }
}
