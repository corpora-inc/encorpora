// What planting earns. The host's rules are arcade/parts/seam's.

import type { Arcade } from "../../../../kit/src/index.ts"
import { bookAdd } from "../../../../parts/save/index.ts"
import { type Granted, type NamesOf, Seam as HostSeam, type SeamOptions } from "../../../../parts/seam/index.ts"
import { BEDS, bedOf, bringBack, firstPot, flowers, newPot, type Pot, rake, TUNE, type Tune, unpack } from "../core/bed.ts"
import { type Dance, DANCES, danceOf, dancesIn, danced, shaped, wishOf } from "../core/dance.ts"
import { BEATS, chordsOf, madeOf } from "../core/harmony.ts"
import { hatsFor, hatsOf, wearerOf } from "../core/hats.ts"
import { byThemselves, dreamedMoth, mothsHere, mothTune } from "../core/moths.ts"
import { keyOf, ORDER, overnight, type Shed, shed, type Thing, things, upTo } from "../core/grow.ts"
import { beatBits, blown, chordBits, dancesOf, duetsOf, HELD, MOST, POTS, pots, SAVE, type SaveData } from "../save.ts"

/** Things that come up between one packet and the next. */
export const PACKET_EVERY = 2
/**
 * Hearing it is part of making it, and the greater part. What a tune, a groove or
 * a shape the dancer knows adds, once, when the child stops for it: it plays on as
 * it is for longer than this hand has lately waited between one change and the
 * next. So a slow hand is not taken for a listening one, nor held to a quick one's
 * measure.
 */
const FOR_STOPPING = 20
/** Played again so often after the first, a tune has been heard, however long the one before was left on. */
const HEARD = 3
/** A groove alone, with no tune over it, has fewer dances and no chords to find: it grows the garden by so many times as much. */
const GROOVE = 1.5
/** What a change adds, once the light has crossed it: the same in a tune as out of one, or two flowers marched down the columns would bring as much as a tune that is listened to. */
const FOR_A_CHANGE = 1
/** Changes that add so, in a visit, with no tune, groove or shape in the bed: anybody's first flowers bring something, and strewing on and on does not. */
const STREWN = 5
/** What a shaped dance adds to the growing, the first time in a visit in each bed: making a shape brings more than planting anywhere. */
const FOR_A_SHAPE = 5

/** What a packet had in it, or nothing. */
export type PacketAnswer = Granted<Thing | null>

/** What came of a round of the light: what came up; a dance found; a chord heard for the first time in this bed, as its column of flowers; a groove. `listened`: what was just made was left to play. */
export type Round = { readonly things: readonly Thing[]; readonly dance: Dance | null; readonly chord: number | null; readonly beat: number | null; readonly listened: boolean }
/** What the rake or the way back did. `left`: the raking that went to the basket. `gone`: the oldest there, that had to leave it: its bed, and the tune. */
export type Raked = { readonly did: boolean; readonly left: string | null; readonly gone: string | null }
const NOTHING: Round = { things: [], dance: null, chord: null, beat: null, listened: false }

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
  readonly visit = { dances: 0, things: 0, duets: 0, moths: 0, hats: 0, chords: 0, beats: 0 }
  /** The bed as it was when the light last crossed it whole. */
  private heard = ""
  /** Every shape heard in this visit: the same one again is not something made. */
  private readonly shapes = new Set<string>()
  /** The shaped dances danced in this visit, by bed. */
  private readonly found = new Set<string>()
  /** Those the child stopped for. */
  private readonly stopped = new Set<string>()
  /** Rounds the bed has now played unchanged; and how many it did each of the last times, before it was changed. */
  private still = 0
  private waits: number[] = []
  private strewn = 0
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
    return !this.canPot
  }
  /** Two gardens joined may hold more than one makes by itself: then there is room to go on, up to what a save holds. */
  get canPot(): boolean {
    const n = this.save.pots.length
    return n < MOST || (n > MOST && n < HELD)
  }
  /** One more stands on the shelf: the one played longest ago makes room, and is in the cellar. */
  settle(): void {
    for (const p of this.shelf.slice(POTS)) {
      p.away = true
      this.shelved = p
    }
  }
  /** The last pot that went to the cellar by itself, until it has been told. */
  shelved: Pot | null = null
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
    this.settle()
    this.heard = this.sung(pot)
    return pot
  }
  /** A new pot, in a bed. `from`: a moth's tune, or one out of the basket. When there is no room for another, `null`: nothing is ever thrown out to make some. */
  potNew(bed: number, from: { readonly tune: Tune; readonly drums?: Tune } | null = null): Pot | null {
    if (!this.canPot) return null
    const pot = newPot(this.newId(), bed)
    if (from) pot.tune = [...from.tune]
    if (from?.drums) pot.drums = [...from.drums]
    this.save.pots = pots.put(this.save.pots, pot)
    this.settle()
    this.heard = this.sung(pot)
    void this.store()
    return pot
  }
  /** The rake: one tap clears any bed, and keeps what was in it for the way back. `left`: the oldest raking, that went to the basket for it. */
  rake(): Raked {
    return this.basketed((pot) => rake(pot))
  }
  /** The way back: what was raked last, then the one made before it, and round. */
  back(): Raked {
    return this.basketed((pot) => bringBack(pot))
  }
  private basketed(act: (pot: Pot) => { readonly did: boolean; readonly left: string | null }): Raked {
    const { pot } = this
    if (!pot) return { did: false, left: null, gone: null }
    const done = act(pot)
    if (!done.left) return { ...done, gone: null }
    const last = this.save.blown.at(-1) ?? null
    this.save.blown = blown.put(this.save.blown, `${pot.bed}${done.left}`)
    return { ...done, gone: last !== null && !this.save.blown.includes(last) ? last : null }
  }
  /** Out of the basket, into a pot of its own. `null`: there is no room for one yet, and it stays where it is. */
  fetch(text: string): Pot | null {
    if (!this.save.blown.includes(text)) return null
    const pot = this.potNew(Number(text[0]), unpack(text.slice(1)))
    if (!pot) return null
    this.save.blown = blown.drop(this.save.blown, text)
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
   * has not danced to in this visit. Left to play once more as it is, a tune made in this
   * visit makes it grow again. Something may come up; and the dancer may have
   * found a dance. All of it is in the save when this returns.
   */
  round(): Round {
    const { pot } = this
    if (!pot) return NOTHING
    const sung = this.sung(pot)
    const { cols, id } = bedOf(pot.bed)
    const { tune: isTune, beat } = madeOf(pot.tune, pot.drums, pot.bed)
    const made = isTune || beat !== null
    const again = sung === this.heard
    this.heard = sung
    if (flowers(pot.tune, cols) + flowers(pot.drums, cols) < TUNE) {
      if (!again) void this.store()
      return NOTHING
    }
    if (again) this.still += 1
    else {
      // How long the bed was still before the first change says nothing of the hand.
      if (this.shapes.size > 0) this.waits = [Math.min(this.still, HEARD - 1), ...this.waits].slice(0, 4)
      this.still = 0
    }
    const stops = this.still > (this.waits.length > 0 ? Math.min(...this.waits) : 0)
    const listened = again && stops && this.shapes.has(sung) && !this.stopped.has(sung) && (made || this.unheard(pot))
    // A chord lights up when the child stops to hear the tune it is in: one a round, so that each is heard for itself.
    const chord = isTune && stops && this.shapes.has(sung) ? (pot.tune.slice(0, cols).find((bits) => chordsOf(pot.bed).includes(bits) && !this.hasChord(pot.bed, bits)) ?? null) : null
    if (again && !listened && chord === null) return NOTHING
    const times = beat !== null && !isTune ? GROOVE : 1
    const before = upTo(this.save.grown, this.save.gifts)
    const [moths, hats] = [byThemselves(this.save.grown), hatsOf(this.save.grown)]
    if (listened) {
      this.stopped.add(sung)
      for (const d of this.shapesIn(pot)) this.heardOut.add(`${id}:${d}`)
      this.save.grown += Math.round(FOR_STOPPING * times)
    } else if (!this.shapes.has(sung)) {
      this.shapes.add(sung)
      if (!this.woke) {
        this.woke = true
        this.save.grown = overnight(this.save.grown, this.save.nights)
        this.save.nights += 1
      }
      this.save.grown += made ? Math.round(FOR_A_CHANGE * times) : this.knows(pot) || this.strewn++ < STREWN ? FOR_A_CHANGE : 0
    }
    const got = dancesOf(this.save, pot.bed)
    const now = danceOf(pot.tune, pot.drums, pot.bed, got)
    if (now && shaped(now) && !this.found.has(`${id}:${now}`)) {
      this.found.add(`${id}:${now}`)
      this.save.grown += FOR_A_SHAPE
    }
    // A groove is a shape too.
    if (beat && !this.found.has(`${id}:${beat}`)) {
      this.found.add(`${id}:${beat}`)
      this.save.grown += FOR_A_SHAPE
    }
    // The next moth's own tune brings it, once there is no dance left to dream of.
    const dreamed = this.dreamed
    const came = this.asksForMoth && !again && mothTune(dreamed).slice(0, cols).join() === pot.tune.slice(0, cols).join()
    if (came) this.save.called += 1
    const things: Thing[] = []
    // A tune heard out can bring two at once: the child is told of each.
    things.push(...ORDER.slice(before, upTo(this.save.grown, this.save.gifts)))
    if (came) things.push({ kind: "moth", n: dreamed })
    if (byThemselves(this.save.grown) > moths) things.push({ kind: "moth", n: moths * 3 })
    if (hatsOf(this.save.grown) > hats) things.push({ kind: "hat", n: hats })
    for (const t of things) this.came(t)
    const dance = now && !danced(got, now) ? now : null
    if (dance) {
      bookAdd(this.save.dances, id, DANCES.indexOf(dance))
      this.visit.dances += 1
      this.report("dance", { bed: pot.bed, dance: DANCES.indexOf(dance) })
    }
    if (chord !== null) {
      bookAdd(this.save.chords, id, chordsOf(pot.bed).indexOf(chord))
      this.visit.chords += 1
    }
    const kind = beat === null ? -1 : BEATS.indexOf(beat)
    const groove = kind >= 0 && bookAdd(this.save.beats, id, kind) ? kind : null
    if (groove !== null) this.visit.beats += 1
    void this.store()
    return { things, dance, chord, beat: groove, listened }
  }
  /** A shape the dancer knows is in the bed, not only flowers. */
  private knows(pot: Pot): boolean {
    return this.shapesIn(pot).length > 0
  }
  private shapesIn(pot: Pot): readonly Dance[] {
    return dancesIn(pot.tune, pot.drums, pot.bed).filter(shaped)
  }
  /** One of them has not been left to play in this visit: a shape that only stays, while other things are strewn round it, is heard out once. */
  private unheard(pot: Pot): boolean {
    return this.shapesIn(pot).some((d) => !this.heardOut.has(`${bedOf(pot.bed).id}:${d}`))
  }
  private readonly heardOut = new Set<string>()
  hasChord(bed: number, bits: number): boolean {
    return ((chordBits(this.save, bed) >> chordsOf(bed).indexOf(bits)) & 1) === 1
  }
  hasBeat(bed: number, kind: number): boolean {
    return ((beatBits(this.save, bed) >> kind) & 1) === 1
  }
  /** Moths that have come to this garden, the last first. */
  get moths(): readonly number[] {
    return mothsHere(this.save.grown, this.save.called, this.save.brought)
  }
  /** The moth a dancer dreams of. It stays the same until its tune is made. */
  get dreamed(): number {
    return dreamedMoth(this.save.called)
  }
  /** The hat a dancer has on, or -1. */
  hatOn(bed: number): number {
    const own = hatsFor(bed, this.save.grown)
    const pick = this.save.worn[bed] ?? 0
    return pick === 1 ? -1 : own.includes(pick - 2) ? pick - 2 : (own[0] ?? -1)
  }
  wear(bed: number, n: number): void {
    this.save.worn = this.save.worn.map((w, i) => (i === bed ? n + 2 : w))
    void this.store()
  }
  /** The dancer of this bed has danced all it can: it dreams of the next moth. */
  get asksForMoth(): boolean {
    return this.pot !== null && wishOf(dancesOf(this.save, this.pot.bed), this.pot.bed) === null
  }
  private came(thing: Thing): void {
    if (thing.kind === "moth" || thing.kind === "hat") {
      this.visit[thing.kind === "moth" ? "moths" : "hats"] += 1
      // A new hat is put on as it is given.
      if (thing.kind === "hat") this.wear(wearerOf(thing.n), thing.n)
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
          this.save.brought += 1
          this.visit.moths += 1
          return { kind: "moth", n: (this.save.brought - 1) * 3 + 2 }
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
