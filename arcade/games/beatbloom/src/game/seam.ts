// What planting earns. The host's rules are arcade/parts/seam's.

import type { Arcade } from "../../../../kit/src/index.ts"
import { bookAdd } from "../../../../parts/save/index.ts"
import { type Granted, type NamesOf, Seam as HostSeam, type SeamOptions } from "../../../../parts/seam/index.ts"
import { BEDS, bedOf, firstPot, flowers, newPot, type Pot, type Tune } from "../core/bed.ts"
import { type Dance, DANCES, danceOf, danced, SHAPED } from "../core/dance.ts"
import { keyOf, ORDER, overnight, type Shed, shed, type Thing, things, upTo } from "../core/grow.ts"
import { dancesOf, duetsOf, POTS, pots, SAVE, type SaveData } from "../save.ts"

/** Things that come up between one packet and the next. */
export const PACKET_EVERY = 2
/** A bed with fewer flowers does not make the garden grow. */
const ENOUGH = 3
/** What a shaped dance adds to the growing, the first time in a visit in each bed: making a shape brings more than planting anywhere. */
const FOR_A_SHAPE = 5

/** What a packet had in it, or nothing. */
export type PacketAnswer = Granted<Thing | null>

export class Seam extends HostSeam<SaveData, NamesOf<typeof import("../../game.json")>> {
  /** This visit, for the end card. */
  readonly visit = { tunes: new Set<number>(), dances: 0, things: 0, duets: 0 }
  /** The bed as it was when the light last crossed it whole. */
  private heard = ""
  /** Every shape heard in this visit: the same one again is not something made. */
  private readonly shapes = new Set<string>()
  /** The shaped dances danced in this visit, by bed. */
  private readonly shaped = new Set<string>()
  /** The garden has grown in the night: once a visit. */
  private woke = false
  constructor(arcade: Arcade, options: SeamOptions = {}) {
    super(arcade, { game: "beatbloom", save: SAVE, offers: { chest: { every: PACKET_EVERY } }, offerEvent: "offer", keepRests: true }, options)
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
    return this.save.pots[0] ?? null
  }
  get canPot(): boolean {
    return this.save.pots.length < POTS
  }
  /** Go to a pot; with no id, to the last one, or to the first there ever was. */
  goTo(id?: number): Pot {
    const pot = this.save.pots.find((p) => p.id === id) ?? this.pot ?? firstPot(this.newId())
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
   * has not danced to in this visit; something may come up; and the dancer may have
   * found a dance. All of it is in the save when this returns.
   */
  round(): { readonly thing: Thing | null; readonly dance: Dance | null } {
    const { pot } = this
    const none = { thing: null, dance: null }
    if (!pot) return none
    const sung = this.sung(pot)
    if (sung === this.heard) return none
    this.heard = sung
    const { cols, id } = bedOf(pot.bed)
    if (flowers(pot.tune, cols) + flowers(pot.drums, cols) >= ENOUGH) {
      const before = upTo(this.save.grown, this.save.gifts)
      const made = !this.shapes.has(sung)
      this.shapes.add(sung)
      if (made && !this.woke) {
        this.woke = true
        this.save.grown = overnight(this.save.grown, this.save.nights)
        this.save.nights += 1
      }
      const now = danceOf(pot.tune, pot.drums, cols)
      if (made) this.save.grown += 1
      if (now && SHAPED.has(now) && !this.shaped.has(`${id}:${now}`)) {
        this.shaped.add(`${id}:${now}`)
        this.save.grown += FOR_A_SHAPE
      }
      this.visit.tunes.add(pot.id)
      const thing = upTo(this.save.grown, this.save.gifts) > before ? (ORDER[before] as Thing) : null
      if (thing) this.came(thing)
      const dance = now && !danced(dancesOf(this.save, pot.bed), now) ? now : null
      if (dance) {
        bookAdd(this.save.dances, id, DANCES.indexOf(dance))
        this.visit.dances += 1
        this.report("dance", { bed: pot.bed, dance: DANCES.indexOf(dance) })
      }
      void this.store()
      return { thing, dance }
    }
    void this.store()
    return none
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
    return this.save.pots.find((p) => p !== pot && p.bed === from && flowers(p.tune, bedOf(from).cols) >= ENOUGH)?.tune ?? null
  }
  /** A guest has sung its round over the child's bed. True the first time for these two. */
  sang(): boolean {
    const { pot, song } = this
    if (!pot || !song || flowers(pot.tune, bedOf(pot.bed).cols) < ENOUGH) return false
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
