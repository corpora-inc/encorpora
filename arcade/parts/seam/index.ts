// The game's side of the host, apart from the screens. No DOM. A game extends
// `Seam` with what its own play does to the save, and cannot get these wrong:
//
//   * The game is whole with points or problems off.
//   * A purchase is never lost. Where the host has a record of what was
//     bought, that record is what the child owns. Where it has none, the save
//     is stored after a spend until kept, and no spend is offered meanwhile.
//     No spend is offered where saves are not kept.
//   * One round is open at a time, and none is left open when time is up.
//   * A problem is an offer. It is asked only while the host would show one,
//     never in the grace, one at a time. An offer not taken stays on offer.
//   * After a problem the game shows what it meant (`take`).
//   * Nothing is reported once time is up.
//
// `./store.ts` keeps the save; `./host.ts` carries the host's events;
// `./fake.ts` is the host for a game's own tests.

import type { Arcade, AwardResult, ProblemOutcome, ProblemReason } from "../../kit/src/index.ts"
import type { Bought } from "../wardrobe/index.ts"
import { Store, type StoreSpec } from "./store.ts"

export { type HostHandlers, wearSettings, wireHost } from "./host.ts"
export { Store, type StoreSpec } from "./store.ts"

/** The names a game declared. `NamesOf<typeof import("../game.json")>` reads them from the manifest, so a misspelt sku does not compile. */
export type Names = { skus: string; awards: string; events: string }
export type NamesOf<M extends { skus: object; awards: object; events: object }> = {
  skus: keyof M["skus"] & string
  awards: keyof M["awards"] & string
  events: keyof M["events"] & string
}

export type OfferSpec = {
  /** Offered on a card after this many rests, and it waits there until taken (`offer`). Left out: asked at the moment itself (a second chance). */
  readonly every?: number
}
/** What an answer does in the game. Each changes the save or the round, and returns what the screen will show. */
export type Grant<G> = { readonly right: () => G; readonly wrong: () => G }
/** An answer with what it did: `given` is `null` when nothing was answered. */
export type Granted<G> = Answer & { readonly given: G | null }
export type Answer = {
  readonly outcome: ProblemOutcome
  /** Time the host added. Show it as time ("+1:00"). */
  readonly secondsAdded: number
}

export type SeamSpec<S> = Omit<StoreSpec<S>, "wait"> & {
  readonly offers: Readonly<Partial<Record<ProblemReason, OfferSpec>>>
  /** The declared event an answered or declined offer is reported as, with `reason` and `outcome`; `null` for none. */
  readonly offerEvent: string | null
  /**
   * Count the rounds toward an offer over visits, in `save.rests` (a `tally`),
   * and spend them when the offer is taken, not when it is shown. Without it
   * a child who plays a round or two a visit never comes to one.
   */
  readonly keepRests?: boolean
}
export type SeamOptions = { readonly wait?: (ms: number) => Promise<void> }

export class Seam<S extends { own: string[]; seen: number }, N extends Names = Names> {
  protected readonly arcade: Arcade
  private readonly spec: SeamSpec<S>
  private readonly keeper: Store<S>
  private roundOpen = false
  private rests = 0
  private wish: (() => void) | null = null
  private buying = false
  /** The host is showing a problem. */
  asking = false
  /** The offer on the card, not yet taken. */
  pending: ProblemReason | null = null

  constructor(arcade: Arcade, spec: SeamSpec<S>, options: SeamOptions = {}) {
    this.arcade = arcade
    this.spec = spec
    if (spec.keepRests && typeof (spec.save.empty() as { rests?: unknown }).rests !== "number") throw new Error(`[${spec.game}] keepRests needs a "rests" tally in the save`)
    this.keeper = new Store(arcade, { ...spec, ...(options.wait ? { wait: options.wait } : {}) })
  }

  // ─── The save ──────────────────────────────────────────────────────────────

  get save(): S {
    return this.keeper.data
  }
  set save(next: S) {
    this.keeper.data = next
  }
  /** Once, at the start. Whether there was one. Then what was asked for meanwhile is done (`whenLoaded`). */
  load(): Promise<boolean> {
    void this.keeper.ready.then(() => {
      const { wish } = this
      this.wish = null
      if (!this.arcade.over) wish?.()
    })
    return this.keeper.load()
  }
  /**
   * Do it once the save is here: now, or as soon as it has come. Everything a
   * tap on the title leads to goes through this, or a child who is quick
   * starts on an empty save. Asked twice, the last is done, once.
   */
  whenLoaded(run: () => void): void {
    if (this.isLoaded) run()
    else this.wish = run
  }
  get isLoaded(): boolean {
    return this.keeper.loaded
  }
  /** Called if the load failed and the save came later: draw again whatever shows it (`wireHost` sets it). */
  set onLate(run: () => void) {
    this.keeper.late = run
  }
  store(): Promise<void> {
    return this.keeper.store()
  }
  settled(): Promise<void> {
    return this.keeper.settled()
  }
  /** Something shown once: a bit of `save.seen`. */
  seen(bit: number): boolean {
    return (this.save.seen & bit) !== 0
  }
  see(bit: number): void {
    if (this.seen(bit)) return
    this.save.seen |= bit
    void this.store()
  }

  /**
   * A win, at the moment the screen says it: `keep` changes the save, it is
   * stored, and then `show` is called with what was won. The card may come a
   * second later; closing the page or time running out before it loses nothing.
   */
  win<W>(keep: () => W, show: (won: W) => void): void {
    const won = keep()
    void this.store()
    // Ending the last round of the visit may itself have brought the end card.
    if (!this.arcade.over) show(won)
  }

  // ─── Rounds and reports ────────────────────────────────────────────────────

  get over(): boolean {
    return this.arcade.over
  }
  /** The way to start play: `play` puts the round on screen once the save is here, and the round is begun. */
  startRound(play: () => void): void {
    this.whenLoaded(() => {
      if (this.arcade.over) return
      play()
      this.beginRound()
    })
  }
  beginRound(): void {
    if (this.arcade.over || this.roundOpen) return
    // The check's heaviest load has no save to wait for. Anyone else is told, and the store still keeps the child's save whole.
    if (!this.isLoaded && !this.arcade.settings.stress) console.error(`[${this.spec.game}] a round began before the save had come: use startRound`)
    this.arcade.round.begin()
    this.roundOpen = true
  }
  /** Ending one that is not open does nothing. */
  endRound(score: number): void {
    if (!this.roundOpen) return
    this.arcade.round.end(score)
    this.roundOpen = false
  }
  get inRound(): boolean {
    return this.roundOpen
  }
  /** A declared event; dropped quietly once time is up. */
  report(name: N["events"], fields: Readonly<Record<string, number | string>>): void {
    if (!this.arcade.over) this.arcade.report(name, fields)
  }
  /** Claim a declared award. The host owns the amount and how often. */
  async award(name: N["awards"]): Promise<AwardResult> {
    if (this.arcade.over) return { ok: false, code: "unavailable" }
    try {
      return await this.arcade.wallet.award(name)
    } catch (error) {
      console.error(`[${this.spec.game}] the award ${name} could not be claimed`, error)
      return { ok: false, code: "unavailable" }
    }
  }

  // ─── Offers ────────────────────────────────────────────────────────────────

  get canAsk(): boolean {
    return this.arcade.problems.available && !this.arcade.over && !this.arcade.clock.grace && !this.asking
  }
  /** A round is done and the game is at a rest: one nearer the next offer. */
  rested(): void {
    this.count(this.counted + 1)
  }
  private get counted(): number {
    return this.spec.keepRests ? (this.save as unknown as { rests: number }).rests : this.rests
  }
  private count(n: number): void {
    if (!this.spec.keepRests) {
      this.rests = n
      return
    }
    ;(this.save as unknown as { rests: number }).rests = n
    void this.store()
  }
  /** On the card after a round: the offer, if it is due and could be asked. */
  offer(reason: ProblemReason): ProblemReason | null {
    this.pending = null
    const every = this.spec.offers[reason]?.every
    if (every === undefined) throw new Error(`"${reason}" is asked at once (ask), not offered: give it "every" to offer it`)
    if (!this.canAsk || this.counted < every) return null
    if (!this.spec.keepRests) this.rests = 0
    this.pending = reason
    return reason
  }
  /** Whether the offer on the card can be taken now: show it only while this is true. */
  get onOffer(): boolean {
    return this.pending !== null && this.canAsk
  }
  dropOffer(): void {
    this.pending = null
  }

  /**
   * Ask for a problem, and do at once what the answer does: the gift is given,
   * the round goes on, and it is stored, before any card is drawn. The card
   * only shows it, so time running out under the card takes nothing back.
   * Show it with `take`. `null`: nothing could be asked.
   */
  async askFor<G>(reason: ProblemReason, grant: Grant<G>): Promise<Granted<G> | null> {
    const answer = await this.asked(reason)
    if (!answer) return null
    const { outcome } = answer
    if (outcome !== "correct" && outcome !== "incorrect") return { ...answer, given: null }
    // The offer spent and what it gave, in one breath: they are in one store, or in none.
    this.spendOffer(reason)
    const given = outcome === "correct" ? grant.right() : grant.wrong()
    void this.store()
    return { ...answer, given }
  }

  /** The asking alone. Whatever the answer gives must be given here and now, not in the card: use `askFor`. */
  async askHost(reason: ProblemReason): Promise<Answer | null> {
    const answer = await this.asked(reason)
    if (answered(answer)) this.spendOffer(reason)
    return answer
  }
  private spendOffer(reason: ProblemReason): void {
    if (this.spec.offers[reason]?.every !== undefined && this.spec.keepRests) this.count(0)
  }
  private async asked(reason: ProblemReason): Promise<Answer | null> {
    const spec = this.spec.offers[reason]
    if (!spec) throw new Error(`the seam was not told of "${reason}"`)
    if (spec.every !== undefined && this.pending !== reason) return null
    if (!this.canAsk) return null
    this.asking = true
    let answer: Answer = { outcome: "unavailable", secondsAdded: 0 }
    try {
      const { outcome, secondsAdded } = await this.arcade.problems.ask(reason)
      answer = { outcome, secondsAdded: Math.max(0, secondsAdded) }
    } catch (error) {
      console.error(`[${this.spec.game}] the problem could not be asked`, error)
    } finally {
      this.asking = false
    }
    if (answer.outcome !== "unavailable" && this.spec.offerEvent) this.report(this.spec.offerEvent, { reason, outcome: answer.outcome })
    if (spec.every !== undefined && answered(answer)) this.pending = null
    return answer
  }

  // ─── Money ─────────────────────────────────────────────────────────────────

  get balance(): number | null {
    return this.arcade.wallet.balance
  }
  price(sku: string): number | null {
    return this.arcade.wallet.price(sku)
  }
  /** The skus this child owns: the host's record where it can say, else the save's. */
  owned(): ReadonlySet<string> {
    const wallet = this.arcade.wallet
    return new Set(wallet.ownedKnown ? wallet.owned : this.save.own)
  }
  /** Not before the child's own save is known: on an empty one they would be sold what they have. */
  get canSpend(): boolean {
    return this.arcade.wallet.balance !== null && this.arcade.saves.available && this.keeper.known && !this.arcade.over && !this.buying && this.keeper.owing === 0
  }
  async spend(sku: N["skus"]): Promise<Bought> {
    if (!this.canSpend) return "unavailable"
    this.buying = true
    try {
      const result = await this.arcade.wallet.spend(sku)
      if (!result.ok) return result.code
      if (!this.save.own.includes(sku)) this.save.own.push(sku)
      if (!this.arcade.wallet.ownedKnown) this.keeper.owe(sku)
      void this.store()
      return "bought"
    } catch (error) {
      console.error(`[${this.spec.game}] the spend on ${sku} failed`, error)
      return "unavailable"
    } finally {
      this.buying = false
    }
  }

  /** Time is up: called by `wireHost` after the game's own. */
  timeUp(): void {
    this.endRound(0)
    this.pending = null
  }
}

/** The child answered: right or wrong, something happened in the game. */
export const answered = (answer: Answer | null): answer is Answer => answer?.outcome === "correct" || answer?.outcome === "incorrect"

/**
 * Take an offer, and show what came of it. `ask` is the seam's or the game's
 * own ask (one that also gives the gift). Both ends must be given:
 *
 *   `meant`  the child answered. Show what it meant in the game, a moment, then
 *            go on: never the screen you asked from. Its change is on screen
 *            before the host resumes.
 *   `back`   nothing happened (declined, or not to be had). The screen as it
 *            was, with every choice on it one that works.
 *
 * Neither is called once time is up: the end card has the screen.
 */
export async function take<A extends Answer>(seam: { readonly over: boolean }, ask: () => Promise<A | null>, show: { readonly meant: (answer: A) => void; readonly back: () => void }): Promise<void> {
  const answer = await ask()
  if (seam.over) return
  if (answer !== null && answered(answer)) show.meant(answer)
  else show.back()
}
