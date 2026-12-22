// What a wall earns. The host's rules are arcade/parts/seam's.

import type { Arcade } from "../../../../kit/src/index.ts"
import { type Granted, type NamesOf, Seam as HostSeam, type SeamOptions } from "../../../../parts/seam/index.ts"
import { type Item, Rack } from "../../../../parts/wardrobe/index.ts"
import { type Sky, SKIES, TURNS } from "../core/bakes.ts"
import { Round } from "../core/round.ts"
import { nextWall, pushOf, SAVE, type SaveData, skyOf, type Wall } from "../save.ts"
import { WARDROBE } from "../wardrobe.ts"

/** Walls between offers. */
export const OVEN_EVERY = 3
export type Shelf = "cloud" | "comet" | "bird"
/** What the oven gave: a look; or, with every look had, a treat for the next wall. */
export type Baked = Item<Shelf> | "treat"
export type OvenAnswer = Granted<Baked | null>
/** What a cleared wall was, for its card. */
export type Cleared = { readonly wall: Wall; readonly buns: 1 | 2 | 3; readonly crumbs: number; readonly fell: number; readonly chain: number; /** The first time this picture was finished. */ readonly first: boolean }

export class Seam extends HostSeam<SaveData, NamesOf<typeof import("../../game.json")>> {
  /** This visit, for the end card. */
  readonly visit = { walls: 0, buns: 0, crumbs: 0 }
  readonly rack: Rack<SaveData, Shelf, "walls" | "buns">
  constructor(arcade: Arcade, options: SeamOptions = {}) {
    super(arcade, { game: "crumblecomet", save: SAVE, offers: { chest: { every: OVEN_EVERY } }, offerEvent: "offer", keepRests: true }, options)
    this.rack = new Rack(this, WARDROBE)
  }

  next(seed: number): Wall {
    return nextWall(this.save, seed)
  }
  /** The sky as it is for this child now. */
  sky(wall: Wall): Sky {
    const sky = SKIES[wall.sky] as Sky
    const push = wall.picture === null ? pushOf(this.save) : 0
    return { ...sky, ...wall.turn?.sky, speed: sky.speed + 20 * push, half: sky.half - 1.8 * push }
  }
  /** The wall as it was left, or whole. A treat is used here. */
  round(wall: Wall): Round {
    const left = this.save.left.find((l) => l.id === wall.id && l.seed === wall.seed) ?? null
    const round = new Round({ rows: wall.rows, sky: this.sky(wall), seed: wall.seed, ease: this.save.ease, left })
    if (!left && this.save.treats > 0) {
      this.save.treats -= 1
      round.taste("wide")
      round.taste("two")
      void this.store()
    }
    return round
  }
  /** Keep it as it stands, to go on with. */
  keep(wall: Wall, round: Round): void {
    if (round.over === "clear" || round.crumbs + round.fell === 0) return
    this.putDown(wall, round)
    void this.store()
  }
  private putDown(wall: Wall, round: Round): void {
    this.save.left = [{ id: wall.id, seed: wall.seed, hits: round.hits, drops: round.fell, crumbs: round.crumbs }, ...this.save.left.filter((l) => l.id !== wall.id)].slice(0, 4)
  }

  /** The last block is gone: all that the wall earned, at once (`win`). */
  clear(wall: Wall, round: Round): Cleared {
    const { save } = this
    const had = WARDROBE.keys(save, this.owned())
    const sky = skyOf(save)
    const { buns } = round
    const first = wall.picture !== null && save.pics[wall.picture] === 0
    save.walls += 1
    save.buns += buns
    if (wall.picture === null) save.since = Math.min(9, save.since + 1)
    else {
      save.pics[wall.picture] = Math.max(save.pics[wall.picture] ?? 0, buns)
      save.since = 0
    }
    save.left = save.left.filter((l) => l.id !== wall.id)
    if (round.fell >= 4) save.ease = Math.min(4, save.ease + 1)
    else if (round.fell === 0) save.ease = Math.max(0, save.ease - 1)
    const now = skyOf(save)
    const news = [...(now > sky ? [`sky:${(SKIES[now] as Sky).id}`] : []), ...TURNS.filter((t) => t.from === save.walls).map((t) => `turn:${t.id}`), ...[...WARDROBE.keys(save, this.owned())].filter((k) => !had.has(k))]
    save.fresh = [...new Set([...save.fresh, ...news])]
    this.visit.walls += 1
    this.visit.buns += buns
    this.visit.crumbs += round.crumbs
    this.done(wall, round, buns)
    return { wall, buns, crumbs: round.crumbs, fell: round.fell, chain: round.bestChain, first }
  }
  /** The oven went cold: the wall waits as it is, and the next try is gentler. */
  cold(wall: Wall, round: Round): void {
    this.putDown(wall, round)
    this.save.ease = Math.min(4, this.save.ease + 1)
    this.done(wall, round, 0)
  }
  private done(wall: Wall, round: Round, buns: number): void {
    void this.store()
    this.report("round-over", { sky: wall.sky + 1, buns })
    this.endRound(round.crumbs)
    this.rested()
    this.offer("chest")
  }

  /** Shown on a card now: struck off. */
  shown(key: string): void {
    this.save.fresh = this.save.fresh.filter((k) => k !== key)
    void this.store()
  }

  /** Open the oven on the card: a problem, and what it bakes, given on the answer. */
  openOven(): Promise<OvenAnswer | null> {
    return this.askFor<Baked | null>("chest", {
      right: () => {
        const look = this.rack.gift()
        if (look) return look
        this.save.treats = Math.min(9, this.save.treats + 1)
        return "treat"
      },
      wrong: () => null,
    })
  }
}
