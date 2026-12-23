// What a run earns. The host's rules are arcade/parts/seam's.

import type { Arcade } from "../../../../kit/src/index.ts"
import { type Granted, type NamesOf, Seam as HostSeam, type SeamOptions } from "../../../../parts/seam/index.ts"
import { type Item, Rack } from "../../../../parts/wardrobe/index.ts"
import { GARDENS } from "../core/gardens.ts"
import { KNOTS } from "../core/knots.ts"
import { PACES, type Run, type RunSpec } from "../core/run.ts"
import { came, enoughOf, gardenOpen, isHot, pairsOpen, pepperOpen, SAVE, type SaveData, wishList } from "../save.ts"
import { type Shelf, WARDROBE } from "../wardrobe.ts"

/** Runs between offers. */
export const POT_EVERY = 3
export type PotAnswer = Granted<Item | null>
/** What a card says of a run. */
export type Done = { readonly garden: number; readonly long: number; readonly eaten: number; readonly met: readonly number[]; /** The longest of its kind in this garden: with peppers, or without. */ readonly best: boolean; /** And longer than any of the other kind. */ readonly ever: boolean; readonly by: "tide" | "bump"; readonly hot: boolean; readonly bumps: number; /** Wishes granted for a part of the shape. */ readonly parts: number }

/** Everything open now that a card can show: gardens, looks, guests, the peppers. */
export const openKeys = (s: SaveData, owned: ReadonlySet<string> = new Set()): string[] => [
  ...GARDENS.flatMap((g, i) => (gardenOpen(s, i) ? [`garden:${g.id}`] : [])),
  ...KNOTS.flatMap((k, i) => ((s.knots[i] ?? 0) > 0 ? [`guest:${k.id}`] : [])),
  ...(pepperOpen(s) ? ["way:peppers"] : []),
  ...(pairsOpen(s) ? ["way:pairs"] : []),
  ...WARDROBE.keys(s, owned),
]

export class Seam extends HostSeam<SaveData, NamesOf<typeof import("../../game.json")>> {
  /** This visit, for the end card. */
  readonly visit = { runs: 0, eaten: 0, wishes: 0, long: 0 }
  readonly rack: Rack<SaveData, Shelf, "eaten" | "runs" | "wishes" | "guests">
  /** What of this run is in the save already. */
  private banked = { eaten: 0, met: 0 }
  constructor(arcade: Arcade, options: SeamOptions = {}) {
    super(arcade, { game: "noodlewyrm", save: SAVE, offers: { chest: { every: POT_EVERY } }, offerEvent: "offer", keepRests: true }, options)
    this.rack = new Rack(this, WARDROBE)
  }

  /** The run Play leads to, in that garden, for this child. */
  specFor(garden: number, seed: number): RunSpec {
    return { garden: GARDENS[garden] as (typeof GARDENS)[number], seed, pace: this.save.pace, hot: isHot(this.save), wishes: wishList(this.save), enough: enoughOf(this.save), pairs: pairsOpen(this.save) }
  }
  /** A new run: nothing of it is kept yet. */
  begin(): void {
    this.banked = { eaten: 0, met: 0 }
  }
  /** Keep what the run has gathered so far: at each lantern, at a wish, at a pause. A run left without an ending loses nothing. */
  bank(run: Run): void {
    this.gather(run)
    void this.store()
  }
  private gather(run: Run): void {
    const { save, visit } = this
    const was = new Set(openKeys(save, this.owned()))
    const more = run.eaten - this.banked.eaten
    save.eaten += more
    visit.eaten += more
    for (const k of run.met.slice(this.banked.met)) {
      save.knots[k] = (save.knots[k] ?? 0) + 1
      visit.wishes += 1
    }
    this.banked = { eaten: run.eaten, met: run.met.length }
    const g = GARDENS.indexOf(run.garden)
    const list = run.hot ? save.hotBest : save.best
    list[g] = Math.max(list[g] ?? 0, run.longest)
    visit.long = Math.max(visit.long, run.longest)
    this.tell(was)
  }
  /** What has opened since goes on the list a card strikes off as it shows it. */
  private tell(was: ReadonlySet<string>): void {
    this.save.news = [...new Set([...this.save.news, ...openKeys(this.save, this.owned()).filter((k) => !was.has(k))])]
  }

  /** The tide has come, or the peppers have: all of it is kept, at once (`win`). The card only shows it. */
  finish(run: Run): Done {
    const { save } = this
    const garden = GARDENS.indexOf(run.garden)
    // What was there before any of this run was kept: `bank` may have raised it already.
    const before = this.bestBefore
    this.gather(run)
    const was = new Set(openKeys(save, this.owned()))
    save.runs += 1
    came(save, run)
    this.visit.runs += 1
    save.plays[garden] = (save.plays[garden] ?? 0) + 1
    save.last = run.garden.id
    // A long run with few bumps: a little quicker next time. Many bumps, or a short one: slower. It is never said.
    // One cut short by the host says nothing of how the child steers.
    const whole = run.over !== null
    // Bumps are weighed against what was eaten: a longer wyrm in a longer run has more to bump into.
    if (whole && run.longest >= 16 && run.bumps <= Math.max(4, run.eaten / 6)) save.pace = Math.min(PACES, save.pace + 1)
    else if (whole && (run.bumps >= Math.max(9, run.eaten / 3) || (run.longest < 9 && !run.hot))) save.pace = Math.max(0, save.pace - 1)
    this.tell(was)
    void this.store()
    this.report("round-over", { garden: run.garden.id, length: Math.min(200, run.longest), wishes: Math.min(99, run.met.length), peppers: run.hot ? 1 : 0 })
    this.endRound(run.longest)
    this.rested()
    this.offer("chest")
    return { garden, long: run.longest, eaten: run.eaten, met: [...run.met], best: run.longest > before && before > 0, ever: run.longest > this.otherBest, by: run.over ?? "tide", hot: run.hot, bumps: run.bumps, parts: run.parts }
  }
  /** The host's time is up in the middle of a run: it counts as one. */
  cut(run: Run): void {
    this.finish(run)
  }
  /** The longest in this garden before the run began. */
  bestBefore = 0
  /** And of the other kind: with peppers for a run without them, and the other way round. */
  private otherBest = 0
  markBest(run: Run): void {
    const g = GARDENS.indexOf(run.garden)
    this.bestBefore = (run.hot ? this.save.hotBest : this.save.best)[g] ?? 0
    this.otherBest = (run.hot ? this.save.best : this.save.hotBest)[g] ?? 0
  }
  /** Up to `most` things a card is about to show; they are struck off the list. */
  takeNews(most: number): string[] {
    const shown = this.save.news.slice(0, most)
    if (shown.length > 0) {
      this.save.news = this.save.news.slice(shown.length)
      void this.store()
    }
    return shown
  }

  /** Lift the lid on the card: a problem, and what it gives, given on the answer. */
  openPot(): Promise<PotAnswer | null> {
    return this.askFor("chest", { right: () => this.rack.gift(), wrong: () => null })
  }
}
