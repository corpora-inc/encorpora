// What planting earns. The host's rules are arcade/parts/seam's.

import type { Arcade } from "../../../../kit/src/index.ts"
import { bookAdd } from "../../../../parts/save/index.ts"
import { type Granted, type NamesOf, Seam as HostSeam, type SeamOptions } from "../../../../parts/seam/index.ts"
import { BEDS, bedOf, bringBack, firstPot, flowers, newPot, type Pot, rake, rowsIn, TUNE, type Tune } from "../core/bed.ts"
import { type Dance, DANCES, danceOf, dancesIn, danced, shaped, wishOf } from "../core/dance.ts"
import { mothsOf, mothTune } from "../core/moths.ts"
import { keyOf, ORDER, overnight, type Shed, shed, type Thing, things, upTo } from "../core/grow.ts"
import { dancesOf, duetsOf, MOST, POTS, pots, SAVE, type SaveData } from "../save.ts"

/** Things that come up between one packet and the next. */
export const PACKET_EVERY = 2
/** What a line to sing, or a shape the dancer knows, adds to the growing when it is left to play a whole round as it is, after it was made: hearing it is part of making it. */
const FOR_LISTENING = 8
/** What a new tune adds, and what it adds when it is one to sing: one flower to a column, four or more. */
const FOR_A_CHANGE = 1
const FOR_A_LINE = 4
/** Something to sing: four flowers or more, one to a column. */
const singable = (tune: Tune, cols: number): boolean => flowers(tune, cols) >= 4 && tune.slice(0, cols).every((bits) => rowsIn(bits).length <= 1)
/** What a shaped dance adds to the growing, the first time in a visit in each bed: making a shape brings more than planting anywhere. */
const FOR_A_SHAPE = 5

/** What a packet had in it, or nothing. */
export type PacketAnswer = Granted<Thing | null>

/** What came of a round of the light: what came up, a thing or a moth or both; a dance found. `listened`: a tune just made was left to play. */
export type Round = { readonly things: readonly Thing[]; readonly dance: Dance | null; readonly listened: boolean }
const NOTHING: Round = { things: [], dance: null, listened: false }

/** The host as it is, but for each answer to a store, which is noted: the screen says a garden is kept only when it is. */
function listening(arcade: Arcade, told: { kept: boolean | null }): Arcade {
  const store: Arcade["saves"]["store"] = async (data, revision) => {
    told.kept = false
    const answer = await arcade.saves.store(data, revision)
    told.kept = answer.ok
    return answer
  }
  const saves = new Proxy(arcade.saves, { get: (of, key) => (key === "store" ? store : Reflect.get(of, key)) })
  return new Proxy(arcade, { get: (of, key) => (key === "saves" ? saves : Reflect.get(of, key)) })
}

export class Seam extends HostSeam<SaveData, NamesOf<typeof import("../../game.json")>> {
  /** This visit, for the end card. */
  readonly visit = { dances: 0, things: 0, duets: 0, moths: 0 }
  /** The bed as it was when the light last crossed it whole. */
  private heard = ""
  /** Every shape heard in this visit: the same one again is not something made. */
  private readonly shapes = new Set<string>()
  /** The shaped dances danced in this visit, by bed. */
  private readonly found = new Set<string>()
  /** Those that were left to play. */
  private readonly listened = new Set<string>()
  /** The garden has grown in the night: once a visit. */
  private woke = false
  /** Whether the last save was kept. `null`: none has been answered. */
  private readonly told: { kept: boolean | null }
  constructor(arcade: Arcade, options: SeamOptions = {}) {
    const told: { kept: boolean | null } = { kept: null }
    super(listening(arcade, told), { game: "beatbloom", save: SAVE, offers: { chest: { every: PACKET_EVERY } }, offerEvent: "offer", keepRests: true }, options)
    this.told = told
  }
  /** Whether all there is has been kept, once every store has been answered. */
  async isKept(): Promise<boolean> {
    await this.settled()
    return this.arcade.saves.available && this.told.kept === true
  }

  get shed(): Shed {
    return shed(things(this.save.grown, this.save.gifts))
  }
  isFresh(key: string): boolean {
    return this.save.fresh.includes(key)
  }
  /** A bed with something in it not tried yet: the bed itself, a flower or a ground. */
  isFreshBed(bed: number): boolean {
    return this.save.fresh.some((k) => k === `bed:${bed}` || k.startsWith(`seed:${bed}:`) || k.startsWith(`ground:${bed}:`))
  }
  /** It has been tried: no bud on it now. */
  tried(key: string): void {
    if (!this.isFresh(key)) return
    this.save.fresh = this.save.fresh.filter((k) => k !== key)
    void this.store()
  }

  // ─── Pots ──────────────────────────────────────────────────────────────────

  /** The pot the child is at. Ask each time: another device's save may have been joined in. */
  get pot(): Pot | null {
    return this.shelf[0] ?? null
  }
  /** The pots that stand where they can be seen, the one played last first; and those put away. */
  get shelf(): readonly Pot[] {
    return this.save.pots.filter((p) => !p.away)
  }
  get cellar(): readonly Pot[] {
    return this.save.pots.filter((p) => p.away)
  }
  /** Every place is taken, in the cellar too: one must be composted. */
  get full(): boolean {
    return this.save.pots.length >= MOST && this.cellar.length > 0
  }
  get canPot(): boolean {
    return this.shelf.length < POTS && this.save.pots.length < MOST
  }
  /** Off the shelf, with all that is in it. The last one stays. */
  putAway(id: number): boolean {
    const pot = this.shelf.find((p) => p.id === id)
    if (!pot || this.shelf.length < 2) return false
    pot.away = true
    void this.store()
    return true
  }
  /** Composted in this visit, the last first: there is a way back until the game is closed. */
  readonly composted: Pot[] = []
  /** Out of the cellar for good, because the child chose it. */
  compost(id: number): boolean {
    const pot = this.cellar.find((p) => p.id === id)
    if (!pot) return false
    this.save.pots = pots.drop(this.save.pots, pot)
    this.composted.unshift(pot)
    void this.store()
    return true
  }
  uncompost(): boolean {
    const pot = this.composted.shift()
    if (!pot) return false
    this.save.pots = [...this.save.pots, pot]
    void this.store()
    return true
  }

  /** Go to a pot; with no id, to the last one, or to the first there ever was. */
  goTo(id?: number): Pot {
    const pot = this.save.pots.find((p) => p.id === id) ?? this.pot ?? firstPot(this.newId())
    pot.away = false
    this.save.pots = pots.put(this.save.pots, pot)
    this.heard = this.sung(pot)
    return pot
  }
  /** A new pot, in a bed. `tune`: a moth's. When there is no room for another, `null`: nothing is ever thrown out to make some. */
  potNew(bed: number, tune: Tune | null = null): Pot | null {
    if (!this.canPot) return null
    const pot = newPot(this.newId(), bed)
    if (tune) pot.tune = [...tune]
    this.save.pots = pots.put(this.save.pots, pot)
    this.heard = this.sung(pot)
    void this.store()
    return pot
  }
  /** The rake: one tap clears any bed, and keeps what was in it for the way back. `left`: the raking, long ago, that it took the place of. */
  rake(): { readonly did: boolean; readonly left: string | null } {
    return this.pot ? rake(this.pot) : { did: false, left: null }
  }
  /** The way back: what was raked last, then the one before it, and round. */
  back(): boolean {
    return this.pot !== null && bringBack(this.pot)
  }
  /** By chance and not by count, so that pots made on two devices are two pots. */
  private newId(): number {
    let id = 0
    do id = Math.floor(Math.random() * 2 ** 40)
    while (this.save.pots.some((p) => p.id === id))
    return id
  }
  private sung = (p: Pot): string => JSON.stringify([p.id, p.bed, p.tune, p.drums, p.wind])

  // ─── Growing ───────────────────────────────────────────────────────────────

  /**
   * The light has crossed the whole bed. If it is a tune, or a wind on one,
   * not heard yet in this visit, the garden grows by one, and by more for a shape the dancer
   * has not danced to in this visit. Left to play once more as it is, a tune made in this
   * visit makes it grow again. Something may come up; and the dancer may have
   * found a dance. All of it is in the save when this returns.
   */
  round(): Round {
    const { pot } = this
    if (!pot) return NOTHING
    const sung = this.sung(pot)
    const { cols, id } = bedOf(pot.bed)
    const n = flowers(pot.tune, cols)
    const again = sung === this.heard
    this.heard = sung
    if (n + flowers(pot.drums, cols) < TUNE) {
      if (!again) void this.store()
      return NOTHING
    }
    const listened = again && (singable(pot.tune, cols) || this.knows(pot)) && this.shapes.has(sung) && !this.listened.has(sung)
    if (again && !listened) return NOTHING
    const before = upTo(this.save.grown, this.save.gifts)
    const moths = this.moths
    if (listened) {
      this.listened.add(sung)
      this.save.grown += FOR_LISTENING
    } else if (!this.shapes.has(sung)) {
      this.shapes.add(sung)
      if (!this.woke) {
        this.woke = true
        this.save.grown = overnight(this.save.grown, this.save.nights)
        this.save.nights += 1
      }
      this.save.grown += singable(pot.tune, cols) ? FOR_A_LINE : FOR_A_CHANGE
    }
    const got = dancesOf(this.save, pot.bed)
    const now = danceOf(pot.tune, pot.drums, pot.bed, got)
    if (now && shaped(now) && !this.found.has(`${id}:${now}`)) {
      this.found.add(`${id}:${now}`)
      this.save.grown += FOR_A_SHAPE
    }
    // The next moth's own tune brings it, once there is no dance left to dream of.
    if (this.asksForMoth && !again && mothTune(moths).slice(0, cols).join() === pot.tune.slice(0, cols).join()) this.save.called += 1
    const things: Thing[] = []
    if (upTo(this.save.grown, this.save.gifts) > before) things.push(ORDER[before] as Thing)
    if (this.moths > moths) things.push({ kind: "moth", n: moths })
    for (const t of things) this.came(t)
    const dance = now && !danced(got, now) ? now : null
    if (dance) {
      bookAdd(this.save.dances, id, DANCES.indexOf(dance))
      this.visit.dances += 1
      this.report("dance", { bed: pot.bed, dance: DANCES.indexOf(dance) })
    }
    void this.store()
    return { things, dance, listened }
  }
  /** A shape the dancer knows is in the bed, not only flowers. */
  private knows(pot: Pot): boolean {
    return dancesIn(pot.tune, pot.drums, pot.bed).some(shaped)
  }
  /** Moths that have come to this garden. */
  get moths(): number {
    return mothsOf(this.save.grown, this.save.called)
  }
  /** The dancer of this bed has danced all it can: it dreams of the next moth. */
  get asksForMoth(): boolean {
    return this.pot !== null && wishOf(dancesOf(this.save, this.pot.bed), this.pot.bed) === null
  }
  private came(thing: Thing): void {
    if (thing.kind === "moth") {
      this.visit.moths += 1
      this.rested()
      this.offer("chest")
      return
    }
    this.save.fresh = [...new Set([...this.save.fresh, keyOf(thing)])]
    this.visit.things += 1
    this.rested()
    this.offer("chest")
    this.report("came-up", { number: upTo(this.save.grown, this.save.gifts) })
  }

  /** A seed packet: a problem, and the next thing comes up on the answer. */
  openPacket(): Promise<PacketAnswer | null> {
    return this.askFor("chest", {
      right: () => {
        const n = upTo(this.save.grown, this.save.gifts)
        const thing = ORDER[n]
        if (!thing) {
          // All of the shed is up: a moth.
          this.save.called += 1
          this.visit.moths += 1
          return { kind: "moth", n: this.moths - 1 }
        }
        this.save.gifts += 1
        this.save.fresh = [...new Set([...this.save.fresh, keyOf(thing)])]
        this.visit.things += 1
        return thing
      },
      wrong: () => null,
    })
  }
  /** Whether to show the packet: rounds toward it are kept from visit to visit. */
  packetWaits(): boolean {
    if (!this.onOffer) this.offer("chest")
    return this.onOffer
  }

  /** The tune the guest sings: the last the child left in the guest's own bed. `null`: there is none yet, and it only dances. */
  get song(): Tune | null {
    const from = this.save.guest - 1
    const { pot } = this
    if (from < 0 || !pot || from === pot.bed) return null
    return this.save.pots.find((p) => p !== pot && p.bed === from && flowers(p.tune, bedOf(from).cols) >= TUNE)?.tune ?? null
  }
  /** A guest has sung its round over the child's bed. True the first time for these two. */
  sang(): boolean {
    const { pot, song } = this
    if (!pot || !song || flowers(pot.tune, bedOf(pot.bed).cols) < TUNE) return false
    if (!bookAdd(this.save.duets, bedOf(pot.bed).id, this.save.guest - 1)) return false
    this.visit.duets += 1
    void this.store()
    return true
  }
  /** Who has sung in a bed, of the four who could. */
  heardIn(bed: number): number {
    return duetsOf(this.save, bed)
  }

  /** The dancer who comes along: nobody, then each guest in turn. */
  nextGuest(): number {
    const list = [0, ...this.shed.guests.map((b) => b + 1).filter((g) => g - 1 !== this.pot?.bed)]
    this.save.guest = list[(list.indexOf(this.save.guest) + 1) % list.length] ?? 0
    for (const b of this.shed.guests) this.tried(`guest:${b}`)
    void this.store()
    return this.save.guest
  }
}
if (BEDS.length > 9) throw new Error("beatbloom: a key has room for one digit")
