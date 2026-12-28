// What a pond gives, and what is kept of it. The host's rules are arcade/parts/seam's.

import type { Arcade } from "../../../../kit/src/index.ts"
import { type Granted, type NamesOf, Seam as HostSeam, type SeamOptions } from "../../../../parts/seam/index.ts"
import { type Item, Rack } from "../../../../parts/wardrobe/index.ts"
import { opened } from "../core/ponds.ts"
import { gathered } from "./gather.ts"
import { pictureFor, Round } from "../core/round.ts"
import { DEEPEST, readWild } from "../core/wild.ts"
import { EARLY, FRIENDS, friendCount, PAIRED, RINGED, type SaveData, SAVE, SLEEPY } from "../save.ts"
import { WARDROBE } from "../wardrobe.ts"

/** Ponds between baskets. */
export const BASKET_EVERY = 3
/** Of the pads, how much is there at the start for each step of ease. */
export const EASE_STEP = 0.13

/** What a basket held: a pad to plant with, or a koi for the title's pond. */
export type Gift = { readonly look: Item | null }
export type Won = { readonly glow: 1 | 2 | 3; /** Never met before. */ readonly first: boolean }

export class Seam extends HostSeam<SaveData, NamesOf<typeof import("../../game.json")>> {
  /** This visit, for the end card. */
  readonly visit = { met: 0, again: 0, glow: 0 }
  readonly rack: Rack<SaveData, "pad", "glow" | "met">
  constructor(arcade: Arcade, options: SeamOptions = {}) {
    super(arcade, { game: "pixelpond", save: SAVE, offers: { chest: { every: BASKET_EVERY } }, offerEvent: "offer", keepRests: true }, options)
    this.rack = new Rack(this, WARDROBE)
  }

  /** The pond of this name: as it was put down, or new, and gentler for a child who has had a hard time. */
  round(id: string): Round {
    const kept = this.save.open.find((k) => k.id === id)
    const back = kept ? Round.from(kept) : null
    if (back) return back
    const picture = pictureFor(id)
    if (!picture) throw new Error(`no pond is called ${id}`)
    const round = new Round(picture)
    if (this.save.rounds < EARLY && round.n === 5) round.early = 1
    if (this.save.ease > 0 && round.n > 3) round.start(this.save.ease * EASE_STEP)
    return round
  }
  /** After every stroke. What has not been touched is not kept: it would stand in the way of the next. */
  keep(round: Round): void {
    if (round.done || !round.begun) return
    this.save.open = [round.data(), ...this.save.open.filter((k) => k.id !== round.picture.id)].slice(0, 4)
    void this.store()
  }

  /** For someone else's sake: it is kept, and Play does not go back to it by itself. */
  putAside(round: Round): void {
    this.keep(round)
    this.save.open = this.save.open.map((k) => (k.id === round.picture.id ? { ...k, aside: 1 } : k))
    if (!this.save.open.some((k) => k.id === round.picture.id)) this.save.open = [...this.save.open, { ...round.data(), aside: 1 }].slice(-4)
    void this.store()
  }

  /** The last pad is down: everything it earns, at once (`win`). The card comes later and only shows it. */
  finish(round: Round): Won {
    const { save } = this
    const { glow, n, picture } = round
    const had = this.opened()
    const wild = readWild(picture.id)
    const kind = wild?.two ? "twos" : "wilds"
    const first = wild ? wild.seed > save[kind] : (save.met[picture.id] ?? 0) === 0
    if (wild) {
      save[kind] = Math.max(save[kind], wild.seed)
      save.friends = [picture.id, ...save.friends.filter((id) => id !== picture.id)].slice(0, FRIENDS)
    }
    else save.met[picture.id] = Math.max(save.met[picture.id] ?? 0, glow)
    save.rounds += 1
    save.glow += glow
    // Swiping with no look at a number does not make the next pond easier, and takes back a step of what did.
    if (n > 3) save.ease = round.hard && !round.blind ? Math.min(4, save.ease + 1) : glow === 3 || round.blind ? Math.max(0, save.ease - 1) : save.ease
    // A stranger's pond goes deeper for a child who reads it alone, and comes up again after a hard one.
    if (wild && n > 5) save.deep = round.alone ? Math.min(DEEPEST, save.deep + 1) : glow === 1 ? Math.max(0, save.deep - 1) : save.deep
    if (round.two) save.seen |= PAIRED
    for (const veil of picture.veils?.values() ?? []) save.seen |= veil === "ring" ? RINGED : SLEEPY
    save.open = save.open.filter((k) => k.id !== picture.id)
    for (const key of this.opened()) if (!had.has(key) && !save.news.includes(key)) save.news.push(key)
    if (first) this.visit.met += 1
    else this.visit.again += 1
    this.visit.glow += glow
    void this.store()
    this.report("round-over", { size: n, glow, stranger: wild ? 1 : 0, colors: round.two ? 2 : 1 })
    this.endRound(glow)
    this.rested()
    this.offer("chest")
    return { glow, first }
  }
  /** Everything that opens: ponds and pads, by key. */
  private opened(): Set<string> {
    return new Set([...gathered(this.save).map((g) => `swim:${g.id}`), ...opened(friendCount(this.save)).map((p) => `pond:${p.id}`), ...WARDROBE.keys(this.save, this.owned())])
  }
  /** What opened and has not been shown, the first `most`: showing it strikes it off. */
  tellNews(most: number): string[] {
    const told = this.save.news.slice(0, most)
    if (told.length > 0) {
      this.save.news = this.save.news.slice(most)
      void this.store()
    }
    return told
  }

  /** Open the basket on the card: a problem, and what it gives, given on the answer. */
  openBasket(): Promise<Granted<Gift | null> | null> {
    return this.askFor<Gift | null>("chest", {
      right: () => {
        const look = this.rack.gift()
        if (!look) this.save.koi = Math.min(99, this.save.koi + 1)
        return { look }
      },
      wrong: () => null,
    })
  }
}
