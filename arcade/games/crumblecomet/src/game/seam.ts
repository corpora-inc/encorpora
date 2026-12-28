// What a wall earns. The host's rules are arcade/parts/seam's.

import type { Arcade } from "../../../../kit/src/index.ts"
import { type Granted, type NamesOf, Seam as HostSeam, type SeamOptions } from "../../../../parts/seam/index.ts"
import { type Item, Rack } from "../../../../parts/wardrobe/index.ts"
import { PICTURES, type Sky, SKIES, SOFT, TURNS } from "../core/bakes.ts"
import { Round } from "../core/round.ts"
import { nextWall, pushOf, SAVE, type SaveData, skyOpen, type Wall } from "../save.ts"
import { WARDROBE } from "../wardrobe.ts"

/** Walls between offers. */
export const OVEN_EVERY = 3
export type Shelf = "cloud" | "comet" | "bird"
/** What the oven gave: a look; or, with every look had, a treat for the next wall. */
export type Baked = Item<Shelf> | "treat"
export type OvenAnswer = Granted<Baked | null>
/** What a cleared wall was, for its card. */
export type Cleared = { readonly wall: Wall; readonly buns: 1 | 2 | 3; readonly crumbs: number; readonly fell: number; readonly twins: number; readonly chain: number; /** Pieces and sprinkles that went past the hat, and pieces it caught. */ readonly missed: number; readonly bites: number; /** Of what she wished for, and how many fill the basket. */ readonly gold: number; readonly basket: number; readonly safe: boolean; readonly full: boolean; /** What is left standing is tin. */ readonly tin: boolean; /** The first time this picture was finished. */ readonly first: boolean }

const gone = (round: Round): number => round.blocks.filter((b) => !b.alive).length
const result = (round: Round) => ({ buns: round.buns, crumbs: round.crumbs, fell: round.fell, twins: round.twins, chain: round.bestChain, missed: round.missed, bites: round.bites, gold: round.gold, basket: round.basket, safe: round.safe, full: round.full, tin: round.blocks.some((b) => b.kind === "T") })

export class Seam extends HostSeam<SaveData, NamesOf<typeof import("../../game.json")>> {
  /** This visit, for the end card. */
  readonly visit = { walls: 0, buns: 0, crumbs: 0, blocks: 0 }
  /** Of the wall under way, what this visit has counted already. */
  private soFar = { crumbs: 0, blocks: 0 }
  readonly rack: Rack<SaveData, Shelf, "walls" | "buns" | "caught">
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
    if (wall.picture !== null && PICTURES[wall.picture]?.soft) return { ...sky, ...SOFT }
    return { ...sky, ...wall.turn?.sky, speed: sky.speed + 20 * push, half: sky.half - 1.8 * push }
  }
  private leftOf(wall: Wall) {
    return this.save.left.find((l) => l.id === wall.id && l.seed === wall.seed) ?? null
  }
  /** The wall as it was left, or whole, only to be looked at. */
  glance(wall: Wall): Round {
    return new Round({ rows: wall.rows, sky: this.sky(wall), seed: wall.seed, ease: this.save.ease, first: this.save.walls === 0, left: this.leftOf(wall) })
  }
  /** What has been done since this was last asked, for the end card: it counts whether or not the wall is finished. */
  private addUp(round: Round): void {
    const now = { crumbs: round.crumbs, blocks: gone(round) }
    this.visit.crumbs += Math.max(0, now.crumbs - this.soFar.crumbs)
    this.visit.blocks += Math.max(0, now.blocks - this.soFar.blocks)
    this.soFar = now
  }
  /** The wall as it was left, or whole. A treat is used here. */
  round(wall: Wall): Round {
    const left = this.leftOf(wall)
    const round = this.glance(wall)
    this.soFar = { crumbs: round.crumbs, blocks: gone(round) }
    this.treated = left ? (left.treat > 0 ? "again" : null) : this.save.treats > 0 ? "new" : null
    if (this.treated) {
      round.taste("wide")
      round.taste("two")
    }
    return round
  }
  /** Whether this wall began with a treat. It is spent when the wall is first kept or cleared, never by looking in. */
  private treated: "new" | "again" | null = null
  private spendTreat(): void {
    if (this.treated !== "new") return
    this.save.treats = Math.max(0, this.save.treats - 1)
    this.treated = "again"
  }
  /** Whole again, by the child's own wish: its treat is back too. */
  again(wall: Wall): void {
    const left = this.save.left.find((l) => l.id === wall.id)
    if (left && left.treat > 0) this.save.treats = Math.min(9, this.save.treats + 1)
    this.save.left = this.save.left.filter((l) => l !== left)
    void this.store()
  }
  /** Keep it as it stands, to go on with. */
  keep(wall: Wall, round: Round): void {
    if (round.won || round.over === "clear" || round.crumbs + round.fell === 0) return
    this.putDown(wall, round)
    void this.store()
  }
  private putDown(wall: Wall, round: Round): void {
    this.spendTreat()
    this.addUp(round)
    const { bites = 0, gold = 0, twins = 0, missed = 0, working = [], ...rest } = round.kept
    this.save.left = [{ id: wall.id, seed: wall.seed, ...rest, treat: this.treated ? 1 : 0, bites, gold, twins, missed, working }, ...this.save.left.filter((l) => l.id !== wall.id)].slice(0, 4)
  }

  /** The last block is gone: all that the wall earned, at once (`win`). */
  clear(wall: Wall, round: Round): Cleared {
    this.spendTreat()
    const { save } = this
    const had = WARDROBE.keys(save, this.owned())
    const skies = SKIES.map((_, i) => skyOpen(save, i))
    const { buns } = round
    const first = wall.picture !== null && save.pics[wall.picture] === 0
    save.walls += 1
    save.buns += buns
    save.caught += round.bites
    if (wall.picture === null) save.since = Math.min(9, save.since + 1)
    else {
      save.pics[wall.picture] = Math.max(save.pics[wall.picture] ?? 0, buns)
      save.since = 0
    }
    save.left = save.left.filter((l) => l.id !== wall.id)
    if (round.fell >= 4) save.ease = Math.min(4, save.ease + 1)
    else if (round.fell <= 1) save.ease = Math.max(0, save.ease - 1)
    const news = [...SKIES.filter((_, i) => skyOpen(save, i) && !skies[i]).map((s) => `sky:${s.id}`), ...TURNS.filter((t) => t.from === save.walls).map((t) => `turn:${t.id}`), ...[...WARDROBE.keys(save, this.owned())].filter((k) => !had.has(k))]
    save.fresh = [...new Set([...save.fresh, ...news])]
    this.visit.walls += 1
    this.visit.buns += buns
    this.addUp(round)
    this.done(wall, round, buns)
    return { wall, first, ...result(round) }
  }
  /** The last pieces are down: what was caught of them counts too, and may have filled the basket. */
  landed(won: Cleared, round: Round): Cleared {
    const now = { ...won, ...result(round) }
    const { save } = this
    save.caught += now.bites - won.bites
    save.buns += now.buns - won.buns
    this.visit.buns += now.buns - won.buns
    this.addUp(round)
    if (won.wall.picture !== null) save.pics[won.wall.picture] = Math.max(save.pics[won.wall.picture] ?? 0, now.buns)
    void this.store()
    return now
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
