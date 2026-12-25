// The pool on the table: starting one, carrying one on, what each move banks,
// undo and hints, leaving, and time running out. Every rule about what a child
// keeps is here, with no DOM, so `desk.test.ts` can stop time at any moment.
//
//   * A move's friends and pearls are banked as it is made, and a win with
//     them: nothing a child did waits for an animation.
//   * An undo gives back what the move it takes back had brought.
//   * A pool in progress of each kind is kept until it is finished or started
//     again on purpose.

import { Board } from "../core/board.ts"
import { type Daily, dailyFrom, dailyShells, makeDaily } from "../core/daily.ts"
import { Game, type Mode, type MoveResult } from "../core/game.ts"
import { goalProgress, GOAL_PEARLS, type RunGoal } from "../core/goals.ts"
import { LEVELS, type LevelRef, LEVELS_PER_WORLD, levelSetup, shellsFor, type World, WORLDS } from "../core/levels.ts"
import { POOLS } from "../core/shapes.ts"
import { type Treasure, TREASURES } from "../core/treasures.ts"
import { replaySetup } from "../replay.ts"
import { endlessOpen, friendsFound, glowsFound, levelOpen, levelWaiting, nextPool, type NextUp, nextUp, type Resume, treasuresOf, waiting, won } from "../save.ts"
import { type Item, itemKey, ITEMS } from "../wardrobe.ts"
import type { Seam } from "./seam.ts"

export type Current = { readonly kind: "level"; readonly level: LevelRef } | { readonly kind: "endless"; readonly seed: number } | { readonly kind: "daily"; readonly daily: Daily }

/** Something new for a card to show. In the save it is a word: "open", "place:3", "look:pool:frost", "treasure:bell". */
export type News = { readonly kind: "open" } | { readonly kind: "place"; readonly world: World } | { readonly kind: "look"; readonly item: Item } | { readonly kind: "treasure"; readonly treasure: Treasure }
/** A card has room for this many. The rest wait in the save for the next one. */
export const NEWS_MOST = 2

function readNews(word: string): News | null {
  if (word === "open") return { kind: "open" }
  const [kind, ...rest] = word.split(":")
  const id = rest.join(":")
  if (kind === "place") {
    const world = WORLDS[Number(id)]
    return world ? { kind, world } : null
  }
  if (kind === "look") {
    const item = ITEMS.find((i) => itemKey(i) === id)
    return item ? { kind, item } : null
  }
  const treasure = TREASURES.find((t) => t.key === id)
  return kind === "treasure" && treasure ? { kind, treasure } : null
}

/** Pieces put down in a visit before the tide leaves something, if nothing else was new. */
export const FIND_AFTER = 14

export type Win = { readonly shells: number; readonly pearls: number; readonly newShells: number; readonly treasures: readonly Treasure[]; readonly looks: readonly Item[] }
/** `earlier`: a new best made by the run this one was started over from, not told yet. */
export type Summary = { readonly score: number; readonly best: boolean; readonly earlier: number | null; readonly pearls: number; readonly met: readonly RunGoal[]; readonly treasures: readonly Treasure[]; readonly looks: readonly Item[] }

const endlessGame = (seed: number) => new Game({ mode: "endless", board: new Board(8, 8), goals: [], budget: null, pool: POOLS.easy, seed })

export class Desk {
  readonly seam: Seam
  /** Today's pool, once it has been found. */
  daily: Daily | null = null
  current: Current | null = null
  game: Game | null = null
  /** The pool just won: banked already, its card still to come. */
  win: Win | null = null
  private summary: Summary | null = null
  /** What this pool's card shows that is new: chosen as it is first drawn. */
  private shown: News[] | null = null
  /** Treasures the cove has gained since this pool began. */
  private treasures: Treasure[] = []
  /** The looks had when this pool began: what is new since is told on its card. */
  private had: ReadonlySet<Item> = new Set()
  private counted = false
  /** This visit: pieces put down, what the child had when the first was, and whether a find has been thought of. */
  private pieces = 0
  private began = ""
  private found = false
  /** What has been played in this visit. */
  private readonly here = new Set<Mode>()
  /** News a card has shown in this visit: not told twice. */
  private readonly said = new Set<string>()
  private deal: number | null = null
  private earlier: number | null = null
  /** This pool was put away before and carried on. */
  private carried = false
  /** This pool's free undo has been used. */
  private undone = false
  private readonly seed: () => number

  constructor(seam: Seam, seed: () => number = () => (Date.now() % 1_000_000) + 1) {
    this.seam = seam
    this.seed = seed
  }

  // ─── Starting ──────────────────────────────────────────────────────────────

  private begin(current: Current, game: Game): void {
    if (this.pieces === 0) this.began = this.riches
    this.put()
    this.here.add(current.kind)
    this.seam.dropOffer()
    this.current = current
    this.game = game
    this.undone = false
    this.win = null
    this.summary = null
    this.shown = null
    this.treasures = []
    this.recount()
    this.carried = false
    this.earlier = null
    this.seam.beginRound()
  }

  /** A level: carried on where it was left, else from its start; one already won is dealt anew. */
  startLevel(level: LevelRef, fresh = false): void {
    const kept = levelWaiting(this.seam.save, level.number)
    if (!fresh && kept && this.resume(kept)) return
    const again = won(this.seam.save, level.index)
    this.begin({ kind: "level", level }, new Game(again ? replaySetup(level, this.nextDeal()) : levelSetup(level)))
  }

  startEndless(fresh = false): void {
    const kept = this.seam.save.pools.endless
    if (!fresh && kept && this.resume(kept)) return
    const seed = this.seed()
    this.begin({ kind: "endless", seed }, endlessGame(seed))
  }

  /** The day's pool: first one left unfinished, whatever day it was made for. False if today's is not found yet. */
  startDaily(fresh = false): boolean {
    const kept = this.seam.save.pools.daily
    if (!fresh && kept && this.resume(kept)) return true
    const daily = fresh && this.current?.kind === "daily" ? this.current.daily : this.daily
    if (!daily) return false
    this.begin({ kind: "daily", daily }, new Game(daily.setup()))
    return true
  }

  /** The pool Continue opens, if one waits. */
  get kept(): Resume | null {
    return waiting(this.seam.save, this.here)
  }

  /** Where Play leads now, with no pool waiting. A visit begins with the levels: a turn elsewhere waits for the first Next. */
  get next(): NextUp {
    const { save } = this.seam
    return this.here.size === 0 ? { kind: "level", index: nextPool(save) } : nextUp(save, this.daily?.date ?? null)
  }

  /** Continue, or the next of the tour (`nextUp`). */
  playNext(): void {
    const { kept } = this
    if (kept && this.resume(kept)) return
    const { next } = this
    if (next.kind === "level") {
      this.startLevel(LEVELS[next.index] as LevelRef)
      return
    }
    this.seam.takeTurn()
    if (next.kind === "endless") this.startEndless()
    else this.startDaily()
  }

  /** Put a kept pool back. One that no longer fits is let go. */
  private resume(kept: Resume): boolean {
    const made = this.open(kept)
    if (!made?.game.restore(kept.game)) {
      console.warn(`[tidebloom] a kept ${kept.mode} pool could not be opened; a new one takes its place`)
      if (kept.mode === "level") this.seam.forget(kept.level)
      else this.seam.keep(kept.mode, null)
      return false
    }
    this.begin(made.current, made.game)
    this.carried = true
    return true
  }

  private open(kept: Resume): { current: Current; game: Game } | null {
    if (kept.mode === "level") {
      const level = LEVELS[kept.level - 1]
      return level ? { current: { kind: "level", level }, game: new Game(levelSetup(level)) } : null
    }
    if (kept.mode === "endless") return { current: { kind: "endless", seed: kept.seed }, game: endlessGame(kept.seed) }
    const daily = kept.seed !== undefined && kept.par !== undefined ? dailyFrom(kept.date, kept.seed, kept.par) : makeDaily(kept.date)
    return { current: { kind: "daily", daily }, game: new Game(daily.setup()) }
  }

  /**
   * The pool in progress into the save. A stuck run is kept too: its card comes
   * back. One only looked at, with no piece placed, takes no other's place.
   */
  private keep(): void {
    const { current, game } = this
    if (!current || !game || game.moves === 0 || game.over === "won" || this.summary) return
    const data = game.toData()
    if (current.kind === "level") this.seam.keep("level", { mode: "level", level: current.level.number, game: data })
    else if (current.kind === "endless") this.seam.keep("endless", { mode: "endless", seed: current.seed, game: data })
    else this.seam.keep("daily", { mode: "daily", date: current.daily.date, seed: current.daily.seed, par: current.daily.par, game: data })
  }

  // ─── A move ────────────────────────────────────────────────────────────────

  /** The next of a won pool's deals: started anywhere, and none twice until all have been. */
  private nextDeal(): number {
    this.deal = this.deal === null ? this.seed() : this.deal + 1
    return this.deal
  }

  /** Count again what the child has: a pool begins, or the save has come at last. */
  recount(): void {
    // The save came after play began: what was in it is not new to this visit.
    if (!this.counted && this.seam.isLoaded) this.began = this.riches
    this.had = new Set(this.looks())
    this.counted = this.seam.isLoaded
  }

  private looks(): Item[] {
    return ITEMS.filter((item) => this.seam.has(item))
  }
  /** Everything a child can have that is new once: what a visit is measured by. */
  private get riches(): string {
    const { save } = this.seam
    return [friendsFound(save), glowsFound(save), treasuresOf(save).length, this.looks().length, Object.values(save.lv).filter((l) => l.s > 0).length, save.runs > 0, save.daily.days > 0].join()
  }

  /**
   * A visit should not go by with nothing new. If it has brought nothing when
   * this many pieces are down, the tide leaves a treasure in the cove. To be
   * shown at once; when that piece ended the pool, its card tells it.
   */
  find(): Treasure | null {
    if (this.pieces < FIND_AFTER || this.found || !this.seam.isLoaded) return null
    this.found = true
    const find = this.riches === this.began ? this.seam.leaveTreasure() : null
    if (find && this.game?.over) this.seam.tell([`treasure:${find.key}`])
    return find
  }

  /** What is new goes into the save until a card shows it. */
  private tell(more: readonly string[] = []): void {
    const all = [...more, ...this.newLooks().map((item) => `look:${itemKey(item)}`), ...this.treasures.map((t) => `treasure:${t.key}`)]
    this.seam.tell(all.filter((word) => !this.said.has(word)))
  }

  /** What this pool's card shows that is new. Asked again, the same; and it is told. `room`: how many lines the card has for it. */
  news(room = NEWS_MOST): readonly News[] {
    if (this.shown) return this.shown
    const { untold } = this.seam.save
    const rank = (word: string) => ["open", "look", "place", "treasure"].indexOf(word.split(":")[0] as string)
    const words = untold.toSorted((a, b) => rank(a) - rank(b)).slice(0, room)
    this.shown = words.map(readNews).filter((x) => x !== null)
    this.seam.told(words)
    for (const word of words) this.said.add(word)
    return this.shown
  }

  private newLooks(): Item[] {
    // Counted before the save had come, everything in it would look new.
    if (!this.counted && this.seam.isLoaded) this.recount()
    return this.looks().filter((item) => !this.had.has(item))
  }

  /** What a move brought, kept at once: friends, pearls, goals met, and the win itself. The endless goals it met. */
  settle(result: Pick<MoveResult, "outcome" | "tide"> & Partial<Pick<MoveResult, "star">>): RunGoal[] {
    const { current, game } = this
    if (!current || !game) return []
    this.pieces += 1
    const all = [result.outcome, ...(result.star ? [result.star.outcome] : []), ...result.tide]
    this.treasures.push(...this.seam.bank(all.flatMap((o) => o.freed.map((f) => f.who)), all.reduce((n, o) => n + o.pearls.length, 0)))
    const met = current.kind === "endless" ? this.seam.save.goals.list.filter((goal, i) => goalProgress(game, goal.key) >= goal.need && this.seam.meetGoal(i)) : []
    if (game.over !== "won") {
      this.keep()
      return met
    }
    const { save } = this.seam
    const before = { open: endlessOpen(save), places: WORLDS.map((_, i) => levelOpen(save, i * LEVELS_PER_WORLD)) }
    if (current.kind === "level") {
      const shells = shellsFor(current.level, game.moves, game.tides)
      this.win = { shells, ...this.seam.winLevel(current.level, shells, game.moves), treasures: this.treasures, looks: this.newLooks() }
    } else if (current.kind === "daily") {
      const shells = dailyShells(current.daily.par, game.moves, game.tides)
      this.win = { shells, pearls: this.seam.winDaily(current.daily.date, shells, game.moves).pearls, newShells: 0, treasures: this.treasures, looks: this.newLooks() }
    }
    this.tell([...(!before.open && endlessOpen(save) ? ["open"] : []), ...before.places.flatMap((was, i) => (!was && levelOpen(save, i * LEVELS_PER_WORLD) ? [`place:${i}`] : []))])
    return met
  }

  /** The wave a problem called: it banks what it woke, as a move does. */
  wave(): ReturnType<Game["wave"]> | null {
    if (!this.game) return null
    const outcome = this.game.wave()
    this.settle({ outcome, tide: [] })
    return outcome
  }

  /** The wave did not come: this run has no other. */
  noWave(): void {
    if (!this.game) return
    this.game.revived = true
    this.keep()
  }

  /** Whether the pool on the table waits in the save for another visit. */
  get waits(): boolean {
    return this.game !== null && this.game.moves > 0 && this.game.over !== "won" && this.summary === null
  }

  get canUndo(): boolean {
    return this.game !== null && this.game.over !== "won" && this.summary === null && this.game.canUndo() && (this.undoFree || this.seam.save.pearls >= 1)
  }
  /** The first in a pool costs nothing: a slip of the finger is no reason to pay. */
  get undoFree(): boolean {
    return !this.undone
  }

  /** The last move back, for a pearl after the first, and with it what the move had brought. */
  undo(): boolean {
    const { game } = this
    if (!game || !this.canUndo || (!this.undoFree && !this.seam.spendPearl())) return false
    this.undone = true
    const friends = [...game.friends]
    const pearls = game.pearls
    game.undo()
    this.seam.unbank(friends.slice(game.friends.length), pearls - game.pearls)
    // A treasure those friends had brought goes back to the sea with them.
    const have = treasuresOf(this.seam.save)
    this.treasures = this.treasures.filter((t) => have.includes(t))
    // Back at the start there is nothing to come back to.
    if (game.moves === 0 && this.current?.kind === "level") this.seam.forget(this.current.level.number)
    else if (game.moves === 0 && this.current) this.seam.keep(this.current.kind, null)
    else this.keep()
    return true
  }

  get hintFree(): boolean {
    return this.current?.kind === "level" && this.current.level.data.teach === true
  }

  /** A hint: paid for only when one is shown that was not showing already. */
  hint(showing: boolean, show: () => boolean): boolean {
    if (!this.game || this.game.over || showing) return false
    if (!this.hintFree && this.seam.save.pearls < 1) return false
    if (!show()) return false
    if (!this.hintFree) this.seam.spendPearl()
    return true
  }

  // ─── Ending ────────────────────────────────────────────────────────────────

  /** An endless run is over: its pearls, its goals turned. Asked twice, it answers the same. */
  finish(): Summary | null {
    const { game, seam } = this
    if (!game || this.current?.kind !== "endless") return null
    if (this.summary) return this.summary
    const met = seam.save.goals.list.filter((_, i) => seam.save.goals.met[i])
    const run = seam.finishRun(game.score, this.carried)
    this.summary = { score: game.score, best: run.best, earlier: run.best ? null : this.earlier, pearls: run.pearls + met.length * GOAL_PEARLS, met, treasures: this.treasures, looks: this.newLooks() }
    this.tell()
    return this.summary
  }

  /** Put the pool away as it is: it waits in the save, and its round ends. */
  private put(): void {
    const { game, current } = this
    if (!game || !current || game.over === "won" || this.summary) {
      this.seam.endRound(0)
      return
    }
    this.keep()
    if (current.kind === "endless") this.seam.parkRun(game.score)
    else this.seam.endRound(0)
    // After the run's best is kept: a look may come by it. No card is shown, so what is new waits for the next.
    this.tell()
  }

  leave(): void {
    this.seam.dropOffer()
    this.put()
    this.clear()
  }

  private clear(): void {
    this.game = null
    this.current = null
    this.win = null
    this.summary = null
    this.shown = null
  }

  /** The same pool from its start. An endless run is finished first, so what it earned is kept. */
  restart(): void {
    const { current } = this
    if (!current) return
    if (current.kind === "endless") {
      // What the run it ends had brought is told with the next one's.
      const brought = this.treasures
      const { had } = this
      const run = (this.game?.score ?? 0) > 0 ? this.finish() : null
      const earlier = run?.best ? run.score : (run?.earlier ?? this.earlier)
      this.startAfresh(() => this.startEndless(true))
      this.treasures = brought
      this.earlier = earlier
      this.had = had
    } else if (current.kind === "level") this.startAfresh(() => this.startLevel(current.level, true))
    else this.startAfresh(() => this.startDaily(true))
  }

  private startAfresh(start: () => void): void {
    // What the pool had brought is the child's, and is told on the next card.
    this.tell()
    this.seam.endRound(0)
    if (this.current?.kind === "level") this.seam.forget(this.current.level.number)
    else if (this.current) this.seam.keep(this.current.kind, null)
    this.game = null
    start()
  }

  /** Time is up, at any moment: a win is in the save already, and a pool in progress waits there. */
  timeUp(): void {
    this.put()
    this.seam.timeUp()
  }
}
