// What planting earns. The host's rules are arcade/parts/seam's.

import type { Arcade } from "../../../../kit/src/index.ts"
import { bookAdd } from "../../../../parts/save/index.ts"
import { type Granted, type NamesOf, Seam as HostSeam, type SeamOptions } from "../../../../parts/seam/index.ts"
import { BEDS, bedOf, bringBack, canBring, COLS, firstPot, flowers, newPot, type Pot, rake, rowsIn, TUNE, type Tune } from "../core/bed.ts"
import { type Dance, DANCES, danceOf, danced, shaped } from "../core/dance.ts"
import { keyOf, ORDER, overnight, type Shed, shed, type Thing, things, upTo } from "../core/grow.ts"
import { dancesOf, duetsOf, HELD, POTS, pots, SAVE, type SaveData } from "../save.ts"

/** Things that come up between one packet and the next. */
export const PACKET_EVERY = 2
/** What a tune adds to the growing when it is left to play a whole round as it is, after it was made: hearing it is part of making it. */
const FOR_LISTENING = 8
/** What a new tune adds, and what it adds when it is one to sing: one flower to a column, four or more. */
const FOR_A_CHANGE = 1
const FOR_A_LINE = 4
/** Something to listen to: four flowers or more, and never more than two at once. */
const singable = (tune: Tune, cols: number, most = 2): boolean => flowers(tune, cols) >= 4 && tune.slice(0, cols).every((bits) => rowsIn(bits).length <= most)
/** Pots a child may have in all, on the shelf and put away. */
const MOST = HELD - POTS - 1
/** What a shaped dance adds to the growing, the first time in a visit in each bed: making a shape brings more than planting anywhere. */
const FOR_A_SHAPE = 5

/** What a packet had in it, or nothing. */
export type PacketAnswer = Granted<Thing | null>

/** What came of a round of the light. `listened`: a tune just made was left to play. */
export type Round = { readonly thing: Thing | null; readonly dance: Dance | null; readonly listened: boolean }
const NOTHING: Round = { thing: null, dance: null, listened: false }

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
  readonly visit = { dances: 0, things: 0, duets: 0 }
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
  /** Go to a pot; with no id, to the last one, or to the first there ever was. */
  goTo(id?: number): Pot {
    const pot = this.save.pots.find((p) => p.id === id) ?? this.pot ?? firstPot(this.newId())
    pot.away = false
    this.save.pots = pots.put(this.save.pots, pot)
    this.heard = this.sung(pot)
    return pot
  }
  /** A new pot, in a bed. When there is no room for another, `null`: nothing is ever thrown out to make some. */
  potNew(bed: number): Pot | null {
    if (!this.canPot) return null
    const pot = newPot(this.newId(), bed)
    this.save.pots = pots.put(this.save.pots, pot)
    this.heard = this.sung(pot)
    void this.store()
    return pot
  }
  /**
   * The rake: clears the bed, or, on a bed with less in it than was raked
   * last, brings that back. A tune is never lost by it: one that has no place
   * left goes into a pot of its own, put away.
   */
  rake(): "raked" | "back" | null {
    const { pot } = this
    if (!pot) return null
    const full = this.save.pots.length >= MOST
    if (canBring(pot)) {
      bringBack(pot)
      return "back"
    }
    const older = rake(pot)
    if (older) {
      const [tune, drums] = [older.slice(0, COLS), older.slice(COLS)]
      const same = this.save.pots.some((p) => p.tune.join() === tune.join() && p.drums.join() === drums.join())
      if (!same && !full) this.save.pots = [...this.save.pots, { ...pot, id: this.newId(), ways: [...pot.ways], tune, drums, raked: [], away: true }]
    }
    return pot.raked.length > 0 ? "raked" : null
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
    const listened = again && singable(pot.tune, cols) && this.shapes.has(sung) && !this.listened.has(sung)
    if (again && !listened) return NOTHING
    const before = upTo(this.save.grown, this.save.gifts)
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
      this.save.grown += singable(pot.tune, cols, 1) ? FOR_A_LINE : FOR_A_CHANGE
    }
    const got = dancesOf(this.save, pot.bed)
    const now = danceOf(pot.tune, pot.drums, pot.bed, got)
    if (now && shaped(now) && !this.found.has(`${id}:${now}`)) {
      this.found.add(`${id}:${now}`)
      this.save.grown += FOR_A_SHAPE
    }
    const thing = upTo(this.save.grown, this.save.gifts) > before ? (ORDER[before] as Thing) : null
    if (thing) this.came(thing)
    const dance = now && !danced(got, now) ? now : null
    if (dance) {
      bookAdd(this.save.dances, id, DANCES.indexOf(dance))
      this.visit.dances += 1
      this.report("dance", { bed: pot.bed, dance: DANCES.indexOf(dance) })
    }
    void this.store()
    return { thing, dance, listened }
  }
  private came(thing: Thing): void {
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
        if (!thing) return null
        this.save.gifts += 1
        this.save.fresh = [...new Set([...this.save.fresh, keyOf(thing)])]
        this.visit.things += 1
        return thing
      },
      wrong: () => null,
    })
  }
  /** Something is still to come up: a packet has something in it. */
  get hasMore(): boolean {
    return upTo(this.save.grown, this.save.gifts) < ORDER.length
  }
  /** Whether to show the packet: rounds toward it are kept from visit to visit. */
  packetWaits(): boolean {
    if (!this.onOffer && this.hasMore) this.offer("chest")
    return this.onOffer && this.hasMore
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
