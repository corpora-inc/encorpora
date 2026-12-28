// The table in play: the owls, the piles and the hand, as they look and as
// they are touched. It holds no rules. The game says what happened (`show`),
// and hears what the hand asked for (`Asked`).

import { ease, Particles, Spring } from "../../../../parts/fx/index.ts"
import { Rng } from "../../../../parts/rng/index.ts"
import { type Box, CardTable, inside, type Spot, touched } from "../card-table/index.ts"
import { type Advice, advice, bestSuit, EYE } from "../core/mind.ts"
import { OWLS } from "../core/places.ts"
import { toward, type Wish } from "../core/deeds.ts"
import type { Playing } from "./seam.ts"
import { DECK, type Happened, isHouse, isOwl, matesOf, type Move, moves, OPEN, OWL, playable, type Power, powerOf, POWERS, type State, SUITS, topOf, type Way } from "../core/rules.ts"
import { sorted } from "../../../../parts/deck/index.ts"
import { Hints } from "../../../../parts/search/teach.ts"
import { CREAM, CardPrinter, dot, drawBack, drawFace, drawHabit, drawHouse, drawPower, drawWish, wishWide, drawSuit, type G, INK, SERIF, slab, SUIT_INK } from "./cards.ts"
import { fitsPlace, introRoom, type Layout, layout, type Room, sayAt, sayHalf, sayPx, spotBox, TAIL, wishCard } from "./layout.ts"
import { drawOwl, drawSaid, REST } from "./owls.ts"
import { drawDrift, drawLight, drawPlace } from "./scenes.ts"
import type { Sound } from "./sound.ts"
import { type About, speech } from "./speech.ts"
import { type Moment, Voice, wishLine } from "./words.ts"

/** What the child's hand asked for. */
export type Asked = { readonly card: number; readonly named: number | null } | { readonly take: Move }
export type Looks = { readonly back: string; readonly lamp: string }

type Seat = { readonly owl: number; readonly hop: Spring; readonly wing: Spring; blink: number; nap: number; /** It holds back for its own kind: the thought beside its head shows which, so many seconds. */ waits: number; /** The same, as it lays one of its own kind. */ shows: number; look: [number, number]; said: { text: string; t: number; readonly long: number; /** Its wish. */ readonly asks?: boolean } | null; readonly tempo: number }
type Sign = { readonly power: Power | "rest" | "ball" | "wish"; readonly x: number; readonly y: number; t: number }

/** The words beside what is new: the picture says the same. */
export const SAYS: Readonly<Record<Power | Way, string>> = { open: "Take one you like", pairs: "Same numbers go together", nap: "The next one naps", gift: "Two for the next one", wind: "Round the other way", echo: "Go again", flock: "Its suit flies too", steps: "One up or down goes too", ball: "Same number: a snowball!", light: "The lit suit always goes", bell: "An eight can't go last" }
/** A tap that follows a move this soon was the second half of a double tap. */
const AFTER_MOVE = 0.42
/** Seconds a card tapped in somebody else's turn is remembered: about as long as a turn or two. It is marked all that time. */
const EARLY = 4
/** How long an owl's words stay, and its wish. */
const SAID = 1.9
const ASKED = 3.6
/** How long the thought of an owl that holds back stays. */
const WAITS = 2.6
/** And of one that lays its own. */
const SHOWS = 1.3

export class Table {
  calm = false
  day = false
  share = 1
  keys = false
  /** Not the first deal of the visit: it goes quicker. */
  brisk = false
  /** What the owl of the house asks for, and whether it has it. */
  wish: Wish | null = null
  wishDone = false
  looks: Looks = { back: "rings", lamp: "candle" }
  at: Layout
  /** The eight whose suit is being named. */
  picking: number | null = null
  /** A card that does something, being shown before the first move with it. */
  intro: Power | Way | null = null
  /** The hand that shows a child who has never played. */
  teach = false
  /** Where the keys are: a card of the hand by its place, or what can be taken, as its move is written. */
  focus: number | Move = 0
  private playing: Playing | null = null
  private room: Room = { w: 390, h: 844, inset: { top: 0, right: 0, bottom: 0, left: 0 } }
  private seats: Seat[] = []
  private hand: number[] = []
  private readonly cards: CardTable
  private readonly printer = new CardPrinter()
  private readonly voice = new Voice()
  private readonly sound: Sound
  private readonly ask: (asked: Asked) => void
  private readonly bits: Particles<"mote" | "plume" | "dust" | "mark">
  private cheers = 0
  /** The suit of the card that ended the round. */
  private ended = 0
  /** Who laid the last card. */
  private byChild = false
  private signs: Sign[] = []
  private scale = 1
  private back: { readonly key: string; readonly canvas: HTMLCanvasElement } | null = null
  private t = 0
  private introT = 0
  private quiet = 0
  private idle = 0
  private pickT = 0
  private hint = 0
  /** So many looks in a round, with turns between: whoever only asks has to play most of it. */
  private eye = new Hints({ ...EYE, wait: Number.POSITIVE_INFINITY })
  /** What the eye found, while it shows. */
  private seen: Advice | null = null
  private awake = 1
  private spin = 0
  private spinTo = 0
  private stockHop = new Spring(0, 260, 0.4)
  private pressed: { card: number; x: number; y: number } | null = null
  private grace: { card: number; t: number } | null = null
  /** What of the hand can be laid now, worked out once a move. */
  private can = new Set<number>()

  constructor(sound: Sound, ask: (asked: Asked) => void) {
    this.sound = sound
    this.ask = ask
    this.at = layout(this.room, 1, 5)
    this.cards = new CardTable({
      ratio: 1.4,
      stiff: 170,
      damp: 0.82,
      landed: (card) => this.landed(card),
      paint: (g, card, w, face, held) => this.paint(g, card, w, face, held),
    })
    this.bits = new Particles(
      {
        mote: { colors: ["#ffe9a8", "#ffd046", "#ffffff"], gravity: 160, drag: { x: 1.4, y: 1 }, draw: (c, b) => dot(c, 0, 0, b.r, b.color) },
        mark: { colors: SUIT_INK, gravity: 60, drag: { x: 1.6, y: 1.8 }, draw: (c, b) => drawSuit(c, this.ended, b.r * 2.6, SUIT_INK[this.ended]) },
        dust: { colors: ["#f6e6c4", "#e2cba0"], gravity: -10, drag: { x: 5, y: 5 }, draw: (c, b) => dot(c, 0, 0, b.r * 1.3, b.color) },
        plume: {
          colors: ["#8fe0d0", "#ffd46e", "#f0a0b8", "#cfd8ff"],
          gravity: 46,
          drag: { x: 1.8, y: 2.2 },
          draw: (c, b) => {
            c.rotate(b.turn)
            drawSuit(c, 2, b.r * 2.4, b.color, "rgba(31,36,56,0.4)")
          },
        },
      },
      140,
    )
  }

  // ─── A round ───────────────────────────────────────────────────────────────

  private get state(): State | null {
    return this.playing?.round.state ?? null
  }
  /** Sit down. `dealt`: a round picked up, its cards already where they were. */
  begin(playing: Playing, dealt: boolean): void {
    this.playing = playing
    this.eye = new Hints({ ...EYE, wait: Number.POSITIVE_INFINITY }, { used: playing.round.hints, since: EYE.rest })
    this.picking = this.intro = null
    this.pressed = this.grace = null
    this.signs = []
    this.hint = this.idle = this.quiet = 0
    this.awake = 1
    this.spin = this.spinTo = playing.round.state.way === 1 ? 0 : Math.PI
    this.bits.clear()
    this.cards.clear()
    this.seats = playing.sitting.owls.map((owl) => ({ owl, hop: new Spring(0, 240, 0.35), wing: new Spring(0, 130, 0.6), blink: 1 + Math.random() * 3, nap: 0, waits: 0, shows: 0, look: [0, 0.4], said: null, tempo: OWLS[owl]?.mind.tempo ?? 1 }))
    this.place()
    this.refocus()
    if (dealt) {
      this.sync()
      this.cards.settle()
      return
    }
    // One each, round and round.
    const s = playing.round.state
    const n = s.hands.length
    this.sync(true)
    s.hands.forEach((h, seat) => {
      h.forEach((card, i) => {
        const wait = (i * n + seat) * this.each
        if (seat === 0) return
        this.cards.put(card, this.seatSpot(seat), { from: this.at.stock, leave: true, wait, z: 400 })
      })
    })
  }
  /** Seconds between one card dealt and the next. */
  private get each(): number {
    return this.brisk ? 0.028 : 0.055
  }
  /** A card has come to rest. On the pile it is a slap, a nudge to the one under it, and a little dust. */
  private landed(card: number): void {
    const s = this.state
    if (!s || topOf(s) !== card || s.pile.length < 2) return
    this.sound.land(this.byChild)
    const { x, y, w } = this.at.pile
    this.cards.shake(s.pile.at(-2) as number, 1.6)
    for (const side of [-1, 1]) this.puff("dust", x + side * w * 0.42, y + w * 0.6, 3)
  }
  leave(): void {
    this.playing = null
    this.picking = this.intro = null
    this.cards.clear()
    this.bits.clear()
  }
  /** Cards are still on their way: the owls wait for them, the child need not. */
  get busy(): boolean {
    return this.cards.moving || this.intro !== null
  }
  get dealing(): boolean {
    return (this.playing?.round.moves.length ?? 0) === 0 && this.cards.moving
  }
  /** Whether a card lies on the table or in the hand, for a test. */
  shows(card: number): boolean {
    return this.cards.has(card)
  }
  introduce(power: Power | Way): void {
    this.intro = power
    this.introT = 0
    this.sound.hint()
  }

  /** What the last move did, shown and heard. */
  show(happened: readonly Happened[], about: About = {}): void {
    const s = this.state
    if (!s) return
    this.idle = this.hint = 0
    this.picking = null
    const pan = (seat: number) => (seat === 0 ? 0 : ((this.at.owls[seat - 1]?.x ?? 0) / this.room.w - 0.5) * 0.8)
    for (const e of happened) {
      if (e.what === "wind") {
        this.spinTo += Math.PI
        this.sign("wind", this.at.pile.x, this.at.pile.y)
        this.sound.power("wind")
        continue
      }
      const { seat } = e
      if (e.what === "ball") {
        this.sound.ball()
        const [bx, by] = this.above(seat)
        this.sign("ball", bx, by)
        this.puff("mote", bx, by, 12)
        continue
      }
      if (e.what === "keep") {
        const waiting = this.seats[seat - 1]
        if (waiting) waiting.waits = WAITS
        this.sound.waits(pan(seat))
        continue
      }
      const owl = this.seats[seat - 1]
      const [x, y] = this.above(seat)
      if (e.what === "lay") {
        if (e.mates.length > 0) this.sound.mates(DECK.rankOf(e.card), seat === 0)
        else this.sound.lay(DECK.rankOf(e.card), seat === 0, pan(seat))
        this.byChild = seat === 0
        if (seat === 0) {
          this.quiet = AFTER_MOVE
          this.eye.moved()
        }
        const together = [...e.mates, ...e.flock, e.card]
        if (seat > 0) for (const [i, card] of together.entries()) this.cards.put(card, { ...this.at.pile, w: this.at.pile.w * 0.999 }, { from: this.seatSpot(seat), wait: i * 0.13, z: 150 })
        if (e.mates.length > 0) this.puff("mote", this.at.pile.x, this.at.pile.y, 6 * e.mates.length)
        if (owl) {
          owl.hop.kick(3.4 / owl.tempo)
          owl.wing.value = 0.5
        }
        if (isOwl(e.card)) {
          this.awake = 0
          this.sound.owl()
          this.puff("mote", this.at.pile.x, this.at.pile.y, 14)
        }
        if (owl && about.overlooked) owl.wing.value = 0.9
        // What it is known for stands beside its head each time it does it, so that a child who cannot read sees it too.
        if (owl && about.own) owl.shows = SHOWS
        if (e.flock.length > 0) {
          this.sound.power("flock")
          this.sign("flock", this.at.pile.x, this.at.pile.y)
          this.puff("plume", this.at.pile.x, this.at.pile.y, 8 + e.flock.length * 5)
        }
        const left = s.hands[seat]?.length ?? 0
        if (left === 1) {
          this.sound.last()
          if (owl) owl.wing.value = 1
        }
      } else if (e.what === "take") {
        if (e.turned) this.sound.shuffle()
        this.sound.take(seat === 0, pan(seat))
        this.stockHop.kick(-90)
        if (e.gift) this.sign("gift", x, y)
        if (seat > 0) {
          e.cards.forEach((card, i) => {
            this.cards.put(card, this.seatSpot(seat), { from: this.at.stock, leave: true, wait: i * 0.12, z: 400 })
          })
        } else this.quiet = 0.2
      } else if (e.what === "nap") {
        this.sound.power("nap")
        this.sign("nap", x, y)
        if (owl) {
          owl.nap = 1.8
        }
      } else if (e.what === "rest") {
        this.sound.no()
        this.sign("rest", x, y)
      } else if (e.what === "echo") {
        this.sound.power("echo")
        this.sign("echo", x, y)
      }
    }
    for (const { seat, line } of speech(s, happened, about, Math.random)) {
      const owl = this.seats[seat - 1]
      if (!owl) continue
      if (line === "manner") owl.said = { text: this.voice.manner(owl.owl), t: 0, long: SAID }
      else this.say(seat, line)
    }
    this.along = this.wish && this.playing ? toward(this.wish, this.playing.round.history) : []
    this.sync()
    this.refocus()
  }
  /** The keys start each turn on something that can be done. */
  private refocus(): void {
    this.focus = this.playableAt()[0] ?? this.takes().sort().find((m) => m !== "take") ?? (this.mine ? "take" : 0)
  }
  /** Somebody is out. */
  finish(winner: number | "draw"): void {
    this.teach = false
    const owl = typeof winner === "number" ? this.seats[winner - 1] : undefined
    if (owl) {
      owl.wing.value = 1.3
      owl.hop.kick(6)
      if (this.state?.hands[winner as number]?.length === 0) this.say(winner as number, "won")
    } else if (winner === 0) {
      for (const [i, seat] of this.seats.entries()) {
        seat.hop.kick(4 + i)
        seat.wing.value = 0.8
      }
      if (this.hand.length === 0) this.say(1 + Math.floor(Math.random() * this.seats.length), "lost")
    }
    const [x, y] = this.above(typeof winner === "number" ? winner : 0)
    this.ended = this.state?.suit ?? 0
    this.cheer(x, y)
  }
  /** For whoever is out: feathers, lights, or the marks of the card that ended it, thrown four ways. Twelve in all, and never the same twice running. */
  private cheer(x: number, y: number): void {
    this.cheers = (this.cheers + 1 + Math.floor(Math.random() * 11)) % 12
    const kind = (["plume", "mote", "mark"] as const)[Math.floor(this.cheers / 4)] as "plume" | "mote" | "mark"
    const { w } = this.room
    const floor = this.at.handRoom.y
    const ways: readonly ((k: number) => readonly [x: number, y: number, vx: number, vy: number])[] = [
      // A burst.
      () => {
        const a = Math.random() * Math.PI * 2
        const v = 60 + Math.random() * 190
        return [x, y, Math.cos(a) * v, Math.sin(a) * v - 70]
      },
      // A ring that opens.
      (k) => [x, y, Math.cos(k * Math.PI * 2) * 210, Math.sin(k * Math.PI * 2) * 210 - 60],
      // Down from the rafters.
      (k) => [k * w, -10 - Math.random() * 60, (Math.random() - 0.5) * 60, 90 + Math.random() * 80],
      // Two fountains, one from each side.
      (k) => [k < 0.5 ? 0 : w, floor, (k < 0.5 ? 1 : -1) * (90 + Math.random() * 170), -190 - Math.random() * 120],
    ]
    const from = ways[this.cheers % 4] as (typeof ways)[number]
    const many = this.bits.many(34, 6)
    for (let i = 0; i < many; i++) {
      const [px, py, vx, vy] = from(i / many)
      this.bits.add(kind, px, py, vx, vy, 1 + Math.random() * 0.8, 2 + Math.random() * 3)
    }
  }

  private say(seat: number, moment: Moment): void {
    const owl = this.seats[seat - 1]
    if (owl) owl.said = { text: this.voice.say(moment), t: 0, long: SAID }
  }
  /** How far along the wish is. */
  private along: readonly number[] = []
  /** A round goes on that has some of the wish done already. */
  remember(): void {
    this.along = this.wish && this.playing ? toward(this.wish, this.playing.round.history) : []
  }
  /** What the owl of the house is asking just now, where its words do not fit over its own head: the bar says it. */
  get asking(): string | null {
    const said = this.seats[0]?.said
    if (!said?.asks || !this.wish) return null
    const px = sayPx(this.room)
    // As wide as a wide letter makes it: the bar may say it twice, and never not at all.
    return fitsPlace(this.at, wishWide(this.wish, wishCard(px)) / 2 + px * 0.7 + said.text.length * px * 0.3) ? null : said.text
  }
  /** The owl of the house says what it would like. */
  ask4(): void {
    const owl = this.seats[0]
    if (owl && this.wish && !this.wishDone) owl.said = { text: wishLine(this.wish), t: 0, long: ASKED, asks: true }
  }
  /** It has it. */
  grant(): void {
    if (!this.wish || this.wishDone) return
    this.wishDone = true
    this.sound.granted()
    const [x, y] = this.above(1)
    this.sign("wish", x, y)
    this.puff("plume", x, y, 18)
    this.say(1, "granted")
    this.seats[0]?.hop.kick(5)
  }
  private sign(power: Sign["power"], x: number, y: number): void {
    this.signs.push({ power, x, y, t: 0 })
  }
  private puff(kind: "mote" | "plume" | "dust", x: number, y: number, n: number): void {
    for (let i = this.bits.many(n, 3); i > 0; i--) {
      const a = Math.random() * Math.PI * 2
      const v = 60 + Math.random() * 190
      this.bits.add(kind, x, y, Math.cos(a) * v, Math.sin(a) * v - 70, 0.7 + Math.random() * 0.7, 2 + Math.random() * 3)
    }
  }
  /** Over somebody's cards: a seat's, or the child's own. */
  private above(seat: number): [number, number] {
    const o = this.at.owls[seat - 1]
    return o ? [o.x, o.y + o.r * 0.5] : [this.at.handRoom.x + this.at.handRoom.w / 2, this.at.handRoom.y + 16]
  }
  private seatSpot(seat: number): Spot {
    const o = this.at.owls[seat - 1] ?? { x: this.at.pile.x, y: 0, r: 40 }
    return { x: o.x, y: o.y + o.r * 0.7, w: o.r * 0.5, turn: 0, up: false }
  }

  // ─── Where the cards are ───────────────────────────────────────────────────

  resize(room: Room, scale: number): void {
    this.room = room
    if (scale !== this.scale) this.printer.clear()
    this.scale = scale
    this.place()
    this.sync()
    this.cards.settle()
  }
  private place(): void {
    const s = this.state
    this.hand = sorted(s?.hands[0] ?? [])
    this.can = new Set(s && this.mine ? playable(s, 0) : [])
    this.at = layout(this.room, Math.max(1, this.seats.length), this.hand.length, s?.table.ways.includes("open") ? OPEN : 0)
  }
  /** Every card to where the rules have it. */
  private sync(dealing = false): void {
    const s = this.state
    if (!s) return
    this.place()
    const n = s.hands.length
    const up = new Set(this.playableAt())
    // While others play the hand lies lower, and what was tapped early stands up in it.
    const low = this.waiting ? Math.max(0, Math.min(12, this.room.h - this.room.inset.bottom - Math.max(...this.at.hand.spots.map((c) => c.y + c.w * 0.7)))) : 0
    this.hand.forEach((card, i) => {
      const spot = this.at.hand.spots[i] as Spot
      const lift = this.picking === card ? this.at.hand.lift * 1.6 : up.has(i) || this.grace?.card === card ? this.at.hand.lift : -low
      const wait = dealing ? (s.hands[0] as readonly number[]).indexOf(card) * n * this.each : 0
      this.cards.put(card, { ...spot, y: spot.y - lift }, { from: this.at.stock, wait, z: 200 + i })
    })
    const pile = s.pile.slice(-4)
    const lies = (card: number, top: boolean): Spot => {
      const r = new Rng(card * 7919 + 3)
      return { ...this.at.pile, x: this.at.pile.x + (top ? 0 : r.range(-5, 5)), y: this.at.pile.y + (top ? 0 : r.range(-3, 3)), turn: r.range(-0.09, 0.09) }
    }
    pile.forEach((card, i) => {
      this.cards.put(card, lies(card, i === pile.length - 1), { from: this.at.stock, z: i === pile.length - 1 ? 150 : 100 + i })
    })
    s.open.forEach((card, i) => {
      this.cards.put(card, this.at.open[i] as Spot, { from: this.at.stock, wait: dealing ? 0.3 + i * 0.12 : 0.1, z: 90 + i })
    })
    const mine = new Set([...this.hand, ...pile, ...s.open])
    const played = new Set(s.pile)
    for (const card of DECK.all) {
      if (mine.has(card) || !this.cards.has(card)) continue
      if (played.has(card)) this.cards.put(card, lies(card, false), { leave: true, z: 1 })
      else {
        const seat = s.hands.findIndex((h) => h.includes(card))
        if (seat <= 0) this.cards.leave(card, this.at.stock)
        // Whatever way it got there, no card stays on the table that is not on it.
        else if (!this.cards.isLeaving(card)) this.cards.leave(card, this.seatSpot(seat))
      }
    }
  }

  // ─── Whose turn, and what can be done ──────────────────────────────────────

  /** Somebody else's turn, in a round that goes on. */
  get waiting(): boolean {
    return this.playing !== null && this.playing.round.over === null && !this.playing.round.mine
  }
  get mine(): boolean {
    return this.playing?.round.mine ?? false
  }
  /** Places in the hand of what can be laid now. */
  private playableAt(): number[] {
    return this.hand.flatMap((c, i) => (this.can.has(c) ? [i] : []))
  }
  /** Nothing fits: what lies beside the pile is what to touch. */
  get mustTake(): boolean {
    return this.takes().length > 0
  }
  /** What the child may take now, as moves: only when nothing in the hand goes. */
  private takes(): Move[] {
    const s = this.state
    return s && this.mine && this.can.size === 0 ? moves(s).filter((m) => m.startsWith("take")) : []
  }
  /** What a wing tip points at: in the first lesson the best there is, and later what the eye found. */
  private advice(): Advice | null {
    if (this.hint > 0) return this.seen
    const s = this.state
    return s && this.mine ? advice(s, moves(s).includes("take")) : null
  }
  /** Whether the eye can show one now. */
  get sees(): boolean {
    return this.eye.ready
  }

  /** The child wants help: the best card stands up and shines, or the best to take. It is not laid: the child does that. */
  help(): void {
    const s = this.state
    const { playing } = this
    if (!s || !playing || !this.mine || this.intro !== null || this.hint > 0) return
    const { round } = playing
    if (!this.eye.ask()) {
      // Every one that goes answers, as for a child who waits: that is never used up.
      this.sound.step()
      this.nudgeAll()
      return
    }
    round.hints = this.eye.used
    this.sound.hint()
    this.hint = 2.6
    this.seen = advice(s, moves(s).includes("take"))
    if (this.seen && "card" in this.seen) this.cards.hop(this.seen.card, 330)
    else if (this.seen) this.nudge(this.seen.take, 1.6)
  }

  /** A hop from something that can be taken. */
  private nudge(m: Move, by = 1): void {
    const card = m === "take" ? undefined : this.state?.open[Number(m.slice(4))]
    if (card === undefined) this.stockHop.kick(-90 * by)
    else this.cards.hop(card, 190 * by)
  }
  private nudgeAll(): void {
    for (const i of this.playableAt()) this.cards.hop(this.hand[i] as number, 150)
    for (const m of this.takes()) this.nudge(m)
  }
  /** It has been looked at: on with the round. */
  dismiss(): void {
    if (this.introT > 0.45) this.intro = null
  }

  // ─── The hand ──────────────────────────────────────────────────────────────

  press(x: number, y: number): void {
    if (this.intro !== null) {
      this.dismiss()
      return
    }
    if (!this.state || this.quiet > 0) return
    this.idle = 0
    if (this.picking !== null) {
      const i = this.at.names.findIndex((b) => inside(b, x, y, 3))
      if (i >= 0) this.name(i)
      // A tap elsewhere changes its mind, but not the second tap of the first.
      else if (this.pickT > 0.45) this.unpick()
      return
    }
    const i = touched(this.at.hand.boxes, x, y)
    if (i >= 0 && y > this.at.handRoom.y - 12) {
      const card = this.hand[i] as number
      this.focus = i
      this.pressed = { card, x, y }
      this.cards.lift(card, x, y)
      this.sound.lift()
      // What would go with it answers too.
      const s = this.state
      if (this.can.has(card)) for (const c of matesOf(s.table, this.hand, card)) this.cards.hop(c, 130)
      return
    }
    // The nearest of them: they stand close on a phone.
    const near = this.takeable().filter((t) => inside(t.box, x, y, 10)).sort((a, b) => Math.abs(a.box.x + a.box.w / 2 - x) - Math.abs(b.box.x + b.box.w / 2 - x))[0]
    if (near) {
      this.takeOne(near.move)
      return
    }
    this.at.owls.forEach((o, k) => {
      if (Math.hypot(x - o.x, y - o.y) > o.r * 1.15) return
      const seat = this.seats[k] as Seat
      seat.hop.kick(3)
      seat.nap = 0
      if (k === 0 && this.wish && !this.wishDone) this.ask4()
      else this.say(k + 1, "tickle")
      this.sound.tickle(seat.owl)
    })
  }
  move(x: number, y: number): void {
    if (this.pressed && Math.hypot(x - this.pressed.x, y - this.pressed.y) > 5) this.cards.drag(x, y, this.at.hand.w * 0.12)
  }
  /** Let go. `tap`: it never went anywhere. */
  release(y: number, tap: boolean, flung: boolean): void {
    const { pressed } = this
    this.pressed = null
    if (!pressed) return
    this.cards.drop()
    // Anywhere above the hand is the table; a flick up is thrown there.
    if (tap || flung || y < this.at.handRoom.y + this.at.hand.lift) this.want(pressed.card)
  }
  cancel(): void {
    this.pressed = null
    this.cards.drop()
  }
  /** Lay it, if it can be laid. */
  want(card: number): void {
    const s = this.state
    if (!s) return
    if (!this.mine) {
      if (!this.waiting) return
      // A moment early is not a mistake: it stands up, marked, until the turn comes, and is tried then.
      this.grace = { card, t: EARLY }
      this.sync()
      this.cards.hop(card, 160)
      return
    }
    if (!this.can.has(card)) {
      this.cards.shake(card, 5)
      this.sound.no()
      this.nudgeAll()
      return
    }
    if (!isOwl(card)) this.ask({ card, named: null })
    // The last card needs no suit after it.
    else if (this.hand.length === 1) this.ask({ card, named: DECK.suitOf(card) })
    else {
      this.picking = card
      this.pickT = 0
      this.focus = 0
      this.sound.hint()
      this.sync()
    }
  }
  name(suit: number): void {
    const card = this.picking
    if (card === null) return
    this.sound.named(suit)
    this.ask({ card, named: suit })
  }
  unpick(): void {
    const card = this.picking
    this.picking = null
    this.focus = Math.max(0, card === null ? 0 : this.hand.indexOf(card))
    this.sync()
  }
  /** What stands to be taken, and where. */
  private takeable(): { readonly move: Move; readonly box: Box }[] {
    return [{ move: "take", box: spotBox(this.at.stock) }, ...(this.state?.open ?? []).map((_, i) => ({ move: `take${i}`, box: spotBox(this.at.open[i] as Spot) }))]
  }
  takeOne(move: Move = "take"): void {
    if (this.takes().includes(move)) this.ask({ take: move })
    else {
      this.nudge(move, 0.5)
      this.sound.no()
      this.nudgeAll()
    }
  }
  key(what: "left" | "right" | "up" | "down" | "go"): void {
    if (this.intro !== null) {
      this.dismiss()
      return
    }
    if (this.picking !== null) {
      const i = typeof this.focus === "number" ? this.focus : 0
      if (what === "go") {
        if (this.pickT > 0.2) this.name(i)
      } else if (what === "left" || what === "right") {
        this.focus = (i + (what === "left" ? SUITS.length - 1 : 1)) % SUITS.length
        this.sound.step()
      } else if (what === "down") this.unpick()
      return
    }
    if (what === "go") {
      if (this.quiet > 0) return
      if (typeof this.focus === "string") this.takeOne(this.focus)
      else if (this.hand[this.focus] !== undefined) this.want(this.hand[this.focus] as number)
      return
    }
    this.sound.step()
    const n = this.hand.length
    const by = what === "left" ? -1 : 1
    if (typeof this.focus === "string") {
      if (what === "down") this.focus = this.playableAt()[0] ?? 0
      else if (what !== "up") {
        const row = this.takeable().map((t) => t.move)
        this.focus = row[(row.indexOf(this.focus) + by + row.length) % row.length] as Move
      }
    } else if (what === "up") this.focus = this.takeable().at(-1)?.move ?? "take"
    else if (what !== "down") this.focus = (this.focus + by + n) % n
  }

  /** For the layout walk: what can be touched, as it is drawn. */
  touch(): { name: string; x: number; y: number; w: number; h: number }[] {
    if (this.picking !== null) return this.at.names.map((b) => ({ name: "a suit", ...b }))
    return [...this.at.hand.boxes.slice(0, this.hand.length).map((b) => ({ name: "a card", ...b })), ...this.takeable().map((t) => ({ name: t.move === "take" ? "the stock" : "an open card", ...t.box }))]
  }

  // ─── Every frame ───────────────────────────────────────────────────────────

  update(dt: number): void {
    this.t += dt
    this.introT += dt
    this.pickT += dt
    this.quiet = Math.max(0, this.quiet - dt)
    this.hint = Math.max(0, this.hint - dt)
    this.awake = Math.min(1, this.awake + dt * 2.2)
    this.spin += (this.spinTo - this.spin) * Math.min(1, dt * 6)
    this.stockHop.update(dt, this.calm)
    this.cards.calm = this.calm
    this.cards.update(dt)
    this.bits.calm = this.calm
    this.bits.budget = this.share
    this.bits.update(dt)
    for (const s of this.signs) s.t += dt
    this.signs = this.signs.filter((s) => s.t < 1.3)
    if (this.grace) {
      // It ages while the others play, and not while the card that ends their turn is on its way.
      if (!this.mine) this.grace.t -= dt
      const { card, t } = this.grace
      const here = this.hand.includes(card)
      if (!here || t <= 0 || (!this.mine && !this.waiting)) {
        this.grace = null
        this.sync()
        if (here && t <= 0) {
          this.cards.shake(card, 4)
          this.sound.back()
        }
      } else if (this.mine && !this.cards.moving && this.intro === null) {
        this.grace = null
        // It fits, and is laid; or it does not, and is answered as any other: a shake, and what goes gives a hop.
        this.want(card)
        if (!this.can.has(card)) this.sync()
      }
    }
    const s = this.state
    if (s && this.mine && this.picking === null && this.intro === null && !this.pressed) {
      this.idle += dt
      // A child who waits is shown what can be done, a little at a time.
      if (this.idle > 6) {
        this.idle = 2.5
        this.nudgeAll()
      }
    }
    this.seats.forEach((seat, i) => {
      seat.hop.update(dt, this.calm)
      seat.wing.goal = s && s.hands[i + 1]?.length === 1 ? 0.85 : 0
      seat.wing.update(dt, this.calm)
      seat.nap = Math.max(0, seat.nap - dt)
      seat.waits = Math.max(0, seat.waits - dt)
      seat.shows = Math.max(0, seat.shows - dt)
      seat.blink -= dt
      if (seat.blink < -0.14) seat.blink = 1.6 + Math.random() * 3.6
      if (seat.said) {
        seat.said.t += dt
        if (seat.said.t > seat.said.long) seat.said = null
      }
      // Its own cards when it thinks, the pile when others do, and the child's card in the air.
      const o = this.at.owls[i]
      if (!o) return
      const held = this.cards.held === null ? null : this.cards.where(this.cards.held)
      const own = s?.seat === i + 1 && !this.mine
      const to = held ?? (own ? { x: o.x + Math.sin(this.t * 2.4) * 30, y: o.y + 90 } : { x: this.at.pile.x, y: this.at.pile.y })
      const d = Math.hypot(to.x - o.x, to.y - o.y) || 1
      const k = Math.min(1, dt * 7)
      seat.look[0] += ((to.x - o.x) / d - seat.look[0]) * k
      seat.look[1] += ((to.y - o.y) / d - seat.look[1]) * k
    })
  }

  private paint(g: G, card: number, w: number, face: boolean, held: boolean): void {
    const s = this.state
    if (!s) return
    const top = topOf(s) === card
    const i = this.hand.indexOf(card)
    const can = i >= 0 && this.can.has(card)
    const lies = i < 0 ? s.open.indexOf(card) : -1
    if (held) {
      g.save()
      g.globalAlpha = 0.28
      g.translate(w * 0.07, w * 0.14)
      slab(g, -w / 2, -w * 0.7, w, w * 1.4, w * 0.12)
      g.fillStyle = "#000000"
      g.fill()
      g.restore()
    }
    if (!face) {
      const { back } = this.looks
      this.printer.print(g, `back ${back}`, w, this.scale, (c, size) => drawBack(c, back, size))
      return
    }
    const power = powerOf(s.table, card)
    const waking = top && isOwl(card) && this.awake < 1
    const named = top && isOwl(card) && s.pile.length > 1 ? s.suit : null
    if (waking) drawFace(g, card, w, { power, named, awake: ease.out(this.awake) })
    else this.printer.print(g, `${card} ${power ?? ""} ${named ?? ""}`, w, this.scale, (c, size) => drawFace(c, card, size, { power, named, awake: isOwl(card) && i >= 0 && !can ? 0 : 1 }))
    const best = this.hint > 0 ? this.advice() : null
    if (lies >= 0) {
      const move = `take${lies}`
      const may = this.takes().includes(move)
      const chosen = best !== null && "take" in best && best.take === move
      if (!may) {
        slab(g, -w / 2, -w * 0.7, w, w * 1.4, w * 0.12)
        g.fillStyle = "rgba(24,26,54,0.26)"
        g.fill()
      } else {
        slab(g, -w / 2 - 2, -w * 0.7 - 2, w + 4, w * 1.4 + 4, w * 0.13)
        g.lineWidth = chosen ? 6 : 3.5
        g.strokeStyle = chosen ? "#ffffff" : "#ffd046"
        g.stroke()
      }
      if (this.keys && this.picking === null && this.focus === move) this.ring(g, { x: -w / 2, y: -w * 0.7, w, h: w * 1.4 })
      return
    }
    if (i < 0) return
    const chosen = best !== null && "card" in best && best.card === card
    const goes = this.pressed !== null && this.can.has(this.pressed.card) && matesOf(s.table, this.hand, this.pressed.card).includes(card)
    if (this.mine && !can && !held) {
      // It cannot go now: in the shade as well as lower down.
      slab(g, -w / 2, -w * 0.7, w, w * 1.4, w * 0.12)
      g.fillStyle = "rgba(24,26,54,0.42)"
      g.fill()
    }
    if (this.waiting && !held) {
      // Not now: the whole hand in a light shade, but for the one that waits its turn, in a broken edge.
      const early = this.grace?.card === card
      slab(g, -w / 2, -w * 0.7, w, w * 1.4, w * 0.12)
      if (!early) {
        g.fillStyle = "rgba(24,26,54,0.34)"
        g.fill()
      } else {
        g.setLineDash([w * 0.12, w * 0.08])
        g.lineWidth = 5
        g.strokeStyle = "#ffd046"
        g.stroke()
        g.setLineDash([])
      }
    }
    if (can || chosen) {
      slab(g, -w / 2 - 2, -w * 0.7 - 2, w + 4, w * 1.4 + 4, w * 0.13)
      g.lineWidth = chosen || goes ? 6 : 3.5
      g.strokeStyle = chosen || goes ? "#ffffff" : "#ffd046"
      g.stroke()
    }
    if (this.keys && this.picking === null && this.focus === i) this.ring(g, { x: -w / 2, y: -w * 0.7, w, h: w * 1.4 })
  }
  private ring(g: G, b: Box): void {
    slab(g, b.x - 5, b.y - 5, b.w + 10, b.h + 10, 12)
    g.lineWidth = 6
    g.strokeStyle = INK
    g.stroke()
    g.lineWidth = 3
    g.strokeStyle = "#7fe8ff"
    g.stroke()
  }

  /** The place itself, painted once for each size. */
  private scene(g: G, place: number): void {
    const { w, h } = this.room
    const { table } = this.at
    const key = [place, w, h, this.scale, this.day, table.x, table.y, table.w, table.h].join(" ")
    if (this.back?.key !== key) {
      const canvas = this.back?.canvas ?? document.createElement("canvas")
      canvas.width = Math.max(1, Math.round(w * this.scale))
      canvas.height = Math.max(1, Math.round(h * this.scale))
      const c = canvas.getContext("2d")
      if (!c) throw new Error("eightowl: no canvas for a place")
      c.setTransform(this.scale, 0, 0, this.scale, 0, 0)
      drawPlace(c, place, w, h, table, this.day)
      this.back = { key, canvas }
    }
    g.drawImage(this.back.canvas, 0, 0, w, h)
  }

  /** The title: three owls round a table, and a card that wakes. */
  drawTitle(g: G, place: number, owls: readonly number[], area: Box): void {
    const { w, h } = this.room
    const cw = Math.min(area.w * 0.2, area.h * 0.34)
    const table: Box = { x: area.x + area.w * 0.04, y: area.y + area.h * 0.52, w: area.w * 0.92, h: area.h * 0.42 }
    this.at = { ...this.at, table }
    this.scene(g, place)
    drawDrift(g, place, w, h, this.t, this.calm, this.share)
    const now = this.calm ? 0 : this.t
    g.save()
    g.translate(area.x + area.w / 2, area.y + area.h * 0.08)
    drawLight(g, this.looks.lamp, Math.min(18, area.h * 0.06), now)
    g.restore()
    const r = Math.min(area.w / 6.6, area.h * 0.25)
    owls.forEach((owl, i) => {
      const k = i - (owls.length - 1) / 2
      g.save()
      g.translate(area.x + area.w / 2 + k * r * 2.1, area.y + area.h * 0.42 + Math.abs(k) * r * 0.16)
      const blink = (now + i * 1.7) % (3.2 + i * 0.6) < 0.13 ? 0 : 1
      drawOwl(g, owl, r, { ...REST, look: [Math.sin(now * 0.6 + i) * 0.7 - k * 0.3, 0.6], open: blink, breath: Math.sin(now * 2 + i), tilt: Math.sin(now * 0.8 + i * 2) * 0.6 })
      g.restore()
    })
    const wake = this.calm ? 1 : Math.max(0, Math.min(1, Math.sin(now * 0.9) * 2.2 + 0.7))
    const cy = table.y + table.h * 0.46
    for (const [i, card] of [DECK.card(0, 3), DECK.card(3, 6)].entries()) {
      g.save()
      g.translate(area.x + area.w / 2 + (i ? 1 : -1) * cw * 1.02, cy + cw * 0.1)
      g.rotate((i ? 1 : -1) * 0.16)
      this.printer.print(g, `title ${card}`, cw * 0.9, this.scale, (c, size) => drawFace(c, card, size, { power: null, named: null, awake: 1 }))
      g.restore()
    }
    g.save()
    g.translate(area.x + area.w / 2, cy)
    drawFace(g, DECK.card(2, OWL), cw, { power: null, named: Math.floor(now / 7) % 4, awake: wake })
    g.restore()
  }

  draw(g: G): void {
    const s = this.state
    const p = this.playing
    if (!s || !p) return
    const { w, h } = this.room
    const { at } = this
    const now = this.calm ? 0 : this.t
    this.scene(g, p.sitting.place)
    drawDrift(g, p.sitting.place, w, h, this.t, this.calm, this.share)
    // The light the child chose, between the owls.
    const [one, two] = [at.owls[at.owls.length - 2], at.owls.at(-1)]
    if (two) {
      g.save()
      g.translate(one ? (one.x + two.x) / 2 : Math.min(w - 30, two.x + two.r * 2.5), two.y - two.r * 0.55)
      drawLight(g, this.looks.lamp, Math.min(20, two.r * 0.36), now)
      g.restore()
    }
    this.drawSeats(g, s, now)
    this.drawPiles(g, s, now)
    // The child's own light: along the hand, while it is their turn.
    if (this.mine) {
      const b = at.handRoom
      const glow = g.createLinearGradient(0, b.y - 6, 0, b.y + b.h)
      glow.addColorStop(0, "rgba(255,214,110,0)")
      glow.addColorStop(1, `rgba(255,214,110,${0.24 + 0.06 * Math.sin(now * 3)})`)
      g.fillStyle = glow
      g.fillRect(0, b.y - 6, w, h - b.y + 6)
    }
    this.cards.draw(g)
    if (this.picking !== null) this.drawNames(g)
    this.bits.draw(g)
    this.drawSaying(g)
    for (const sign of this.signs) this.drawSign(g, sign)
    if (this.mine && (this.teach || this.hint > 0) && !this.busy) this.drawPointer(g, now)
    if (this.intro !== null) this.drawIntro(g, this.intro)
  }

  private drawSeats(g: G, s: State, now: number): void {
    this.seats.forEach((seat, i) => {
      const o = this.at.owls[i]
      if (!o) return
      const { r } = o
      const turn = s.seat === i + 1 && !this.mine
      const n = s.hands[i + 1]?.length ?? 0
      g.save()
      g.translate(o.x, o.y)
      if (turn) {
        const glow = g.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 1.7)
        glow.addColorStop(0, "rgba(255,222,130,0.75)")
        glow.addColorStop(1, "rgba(255,222,130,0)")
        g.fillStyle = glow
        g.fillRect(-r * 1.7, -r * 1.7, r * 3.4, r * 3.4)
      }
      const open = seat.nap > 0 ? 0 : seat.blink < 0 ? 0 : 1
      drawOwl(g, seat.owl, r, { look: seat.look, open, hop: Math.max(-0.1, seat.hop.value), wing: seat.wing.value, tilt: turn ? Math.sin((now * 2.4) / seat.tempo) * 0.8 : 0, breath: Math.sin(now * 2 + i * 2) })
      // Its cards, held low: as many as it has, and the number of them.
      const show = Math.min(n, 7)
      const cw = r * 0.44
      for (let k = 0; k < show; k++) {
        const a = (k - (show - 1) / 2) * 0.2
        g.save()
        g.translate(Math.sin(a) * r * 1.1, r * 0.78 - Math.cos(a) * r * 0.1 + Math.abs(a) * r * 0.12)
        g.rotate(a)
        this.printer.print(g, `back ${this.looks.back}`, cw, this.scale, (c, size) => drawBack(c, this.looks.back, size))
        g.restore()
      }
      const k = Math.max(12, r * 0.27)
      const bx = Math.min(r * 1.12, this.room.w - o.x - k - 4)
      dot(g, bx, r * 0.62, k, n === 1 ? "#ffd046" : CREAM)
      g.strokeStyle = INK
      g.lineWidth = 2
      g.stroke()
      g.fillStyle = INK
      g.font = `900 ${k * 1.35}px ${SERIF}`
      g.textAlign = "center"
      g.textBaseline = "middle"
      g.fillText(String(n), bx, r * 0.65)
      // A thought beside its head while it holds back: the kind it waits for.
      const habit = OWLS[seat.owl]?.mind.habit
      if ((seat.waits > 0 || seat.shows > 0) && habit && habit.is !== "plain") {
        const wr = Math.max(r < 26 ? 15 : 17, r * 0.42)
        // Clear of its eyes, and of the bar and the edge.
        const wx = Math.max(-(r * 0.62 + wr), wr + 3 - o.x + (this.at.wide ? this.at.bar.x + this.at.bar.w : 0))
        const wy = -r * 0.2
        for (const [dx, dy, dr] of [[0.8, 0.86, 0.17], [1.02, 1.16, 0.1]] as const) dot(g, wx + wr * dx, wy + wr * dy, wr * dr, CREAM)
        dot(g, wx, wy, wr, seat.shows > 0 ? "#ffe9a8" : CREAM)
        g.strokeStyle = INK
        g.lineWidth = 2
        g.stroke()
        g.translate(wx, wy)
        drawHabit(g, habit, wr * 1.6)
      }
      g.restore()
    })
  }

  private drawPiles(g: G, s: State, now: number): void {
    const { stock, pile, sign } = this.at
    g.save()
    // Which way round the turns go, when there are enough to go round.
    if (s.hands.length > 2) {
      g.save()
      g.translate(pile.x, pile.y)
      g.scale(1.75, 1)
      g.rotate(now * 0.12 * s.way)
      // Feathers on the air, all blown one way.
      const flip = Math.cos(this.spin)
      const r = pile.w * 0.92
      for (let i = 0; i < 7; i++) {
        g.save()
        g.rotate((i * Math.PI * 2) / 7)
        g.translate(r, 0)
        g.scale(1 / 1.75, 1)
        // A feather lies up and to the right: turned to fly along the ring, quill last.
        g.rotate((flip >= 0 ? Math.PI : 0) - 0.62)
        drawSuit(g, 2, 9 * Math.max(0.2, Math.abs(flip)), "rgba(255,240,200,0.62)", "rgba(60,50,60,0.5)")
        g.restore()
      }
      g.restore()
    }
    const must = this.takes().includes("take")
    const deep = Math.min(5, Math.ceil(s.stock.length / 6))
    g.translate(stock.x, stock.y + this.stockHop.value * 0.4 + (must ? Math.sin(now * 5) * 2.5 - 3 : 0))
    if (deep === 0) {
      slab(g, -stock.w / 2, -stock.w * 0.7, stock.w, stock.w * 1.4, stock.w * 0.12)
      g.setLineDash([6, 6])
      g.strokeStyle = "rgba(255,240,200,0.6)"
      g.lineWidth = 2.5
      g.stroke()
      g.setLineDash([])
    }
    for (let i = 0; i < Math.max(deep, 0); i++) {
      g.save()
      g.translate(i * 1.6, -i * 2.6)
      this.printer.print(g, `back ${this.looks.back}`, stock.w, this.scale, (c, size) => drawBack(c, this.looks.back, size))
      g.restore()
    }
    const b: Box = { x: -stock.w / 2, y: -stock.w * 0.7 - deep * 2.6 + 2.6, w: stock.w + deep * 1.6, h: stock.w * 1.4 + deep * 2.6 }
    if (must) {
      slab(g, b.x - 3, b.y - 3, b.w + 6, b.h + 6, stock.w * 0.14)
      // White is for the one thing the eye points at.
      const best = this.hint > 0 ? this.advice() : null
      const chosen = best !== null && "take" in best && best.take === "take"
      g.lineWidth = chosen ? 6 : 4
      g.strokeStyle = chosen ? "#ffffff" : "#ffd046"
      g.stroke()
    }
    if (this.keys && this.focus === "take" && this.picking === null) this.ring(g, b)
    g.restore()
    // The suit to match, always in one place: an owl may have changed it.
    g.save()
    g.translate(sign.x, sign.y)
    const beat = isOwl(topOf(s)) ? 1 + 0.06 * Math.sin(now * 4) : 1
    g.scale(beat, beat)
    dot(g, 0, 0, sign.r, CREAM)
    g.lineWidth = isOwl(topOf(s)) ? 5 : 2.5
    g.strokeStyle = isOwl(topOf(s)) ? "#ffd046" : INK
    g.stroke()
    drawSuit(g, s.suit, sign.r * 0.58)
    g.restore()
    // The rule of the house, over the sign: its own picture, or the suit the lantern is on.
    const house = s.table.ways.find(isHouse)
    if (house) {
      const r = Math.max(13, sign.r * 0.56)
      g.save()
      g.translate(sign.x, sign.y - sign.r - r * 0.94)
      if (house === "light") {
        const glow = g.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 1.9)
        glow.addColorStop(0, "rgba(255,226,130,0.9)")
        glow.addColorStop(1, "rgba(255,226,130,0)")
        g.fillStyle = glow
        g.fillRect(-r * 1.9, -r * 1.9, r * 3.8, r * 3.8)
      }
      dot(g, 0, 0, r, house === "light" ? "#fff0b0" : "#ffd46e")
      g.strokeStyle = INK
      g.lineWidth = 2
      g.stroke()
      if (house === "light") drawSuit(g, s.lit, r * 0.6)
      else drawHouse(g, house, r * 1.4)
      g.restore()
    }
  }

  /** Four suits to choose from, each with a mark for every card of it in the hand. */
  private drawNames(g: G): void {
    const t = this.calm ? 1 : Math.min(1, this.pickT * 5)
    const { table } = this.at
    slab(g, table.x + 2, table.y, table.w - 4, table.h, 22)
    g.fillStyle = `rgba(20,20,44,${0.72 * t})`
    g.fill()
    const kept = this.hand.filter((c) => c !== this.picking)
    const best = this.hint > 0 || this.teach ? bestSuit(kept, -1) : null
    this.at.names.forEach((b, i) => {
      const k = this.calm ? 1 : ease.over(Math.max(0, Math.min(1, this.pickT * 5 - i * 0.2)))
      g.save()
      g.translate(b.x + b.w / 2, b.y + b.h / 2)
      g.scale(k, k)
      slab(g, -b.w / 2, -b.h / 2, b.w, b.h, b.w * 0.24)
      g.fillStyle = CREAM
      g.fill()
      g.lineWidth = best === i ? 6 : 3
      g.strokeStyle = best === i ? "#ffd046" : (SUIT_INK[i] as string)
      g.stroke()
      g.save()
      g.translate(0, -b.h * 0.1)
      drawSuit(g, i, b.w * 0.27)
      g.restore()
      const n = this.hand.filter((c) => !isOwl(c) && DECK.suitOf(c) === i).length
      for (let j = 0; j < Math.min(n, 6); j++) {
        slab(g, (j - (Math.min(n, 6) - 1) / 2) * b.w * 0.13 - b.w * 0.045, b.h * 0.28, b.w * 0.09, b.w * 0.13, 1.5)
        g.fillStyle = SUIT_INK[i] as string
        g.fill()
      }
      if (this.keys && this.focus === i) this.ring(g, { x: -b.w / 2, y: -b.h / 2, w: b.w, h: b.h })
      g.restore()
    })
  }

  private drawSaying(g: G): void {
    const px = sayPx(this.room)
    this.seats.forEach((seat, i) => {
      if (!this.at.owls[i]) return
      const wish = i === 0 ? this.wish : null
      // Its wish stands over its head all the while, as cards; when it asks, the words stand beside them. What else it says takes their place for a moment.
      if (wish && (!seat.said || seat.said.asks)) {
        this.drawAsking(g, wish, seat.said, px)
        return
      }
      if (!seat.said) return
      const { text, t, long } = seat.said
      g.save()
      g.font = `800 ${px}px ${SERIF}`
      const half = g.measureText(text).width / 2 + px
      const at = sayAt(this.at, this.room, i, half, sayHalf(px, false))
      g.translate(at.x, at.y)
      const k = this.calm ? 1 : ease.over(Math.min(1, t * 6))
      g.scale(k, k)
      drawSaid(g, text, px, Math.max(0, Math.min(1, (long - t) * 4)))
      g.restore()
    })
  }
  private drawAsking(g: G, wish: Wish, said: Seat["said"], px: number): void {
    const s = this.state
    if (!s) return
    const w = wishCard(px)
    const tall = sayHalf(px, true)
    const cards = wishWide(wish, w)
    g.save()
    g.font = `800 ${px}px ${SERIF}`
    const bare = cards / 2 + px * 0.4
    const wide = said ? g.measureText(said.text).width + px * 0.6 : 0
    // Beside its cards where its own place is wide enough; else the bar has them.
    const words = said && fitsPlace(this.at, bare + wide / 2) ? wide : 0
    const half = bare + words / 2
    const at = sayAt(this.at, this.room, 0, half, tall, true)
    const o = this.at.owls[0] as Layout["owls"][number]
    // While it asks, the row beats like a heart; and a tail points to who it is.
    const beat = said && !this.calm ? 1 + 0.05 * Math.max(0, Math.sin(said.t * 7)) : 1
    g.translate(at.x, at.y + tall)
    g.scale(beat, beat)
    g.translate(0, -tall)
    // To the side of its head: a crown stands in the middle.
    const tip = Math.max(-half + 14, Math.min(half - 14, o.x - o.r * 0.62 - at.x))
    slab(g, -half, -tall, half * 2, tall * 2, tall * 0.5)
    g.fillStyle = this.wishDone ? "#fff0b0" : CREAM
    g.fill()
    g.strokeStyle = this.wishDone ? "#a96f0c" : INK
    g.lineWidth = 2
    g.stroke()
    g.beginPath()
    g.moveTo(tip - 6, tall - 1)
    g.lineTo(tip, tall + TAIL)
    g.lineTo(tip + 6, tall - 1)
    g.fillStyle = this.wishDone ? "#fff0b0" : CREAM
    g.fill()
    g.stroke()
    if (words > 0 && said) {
      g.fillStyle = INK
      g.textAlign = "center"
      g.textBaseline = "middle"
      g.fillText(said.text, half - px * 0.4 - (words - px * 0.6) / 2, px * 0.05)
    }
    g.translate(-half + px * 0.4 + cards / 2, 0)
    drawWish(g, wish, w, { suit: s.suit, lit: s.lit, laid: this.along })
    g.restore()
  }
  /** What a card did, over whoever it was done to. */
  private drawSign(g: G, { power, x, y, t }: Sign): void {
    const r = Math.min(34, this.room.w * 0.08)
    g.save()
    g.globalAlpha = Math.min(1, (1.3 - t) * 3)
    g.translate(x, y - (this.calm ? 0 : ease.out(Math.min(1, t)) * 18))
    const k = this.calm ? 1 : ease.over(Math.min(1, t * 4))
    g.scale(k, k)
    dot(g, 0, 0, r, "#ffd46e")
    g.strokeStyle = INK
    g.lineWidth = 3
    g.stroke()
    if (power === "rest") {
      // An open wing, and nothing done.
      g.lineWidth = 4
      g.lineCap = "round"
      g.beginPath()
      for (const x of [-0.45, 0, 0.45]) {
        g.moveTo(x * r - 1, 0)
        g.lineTo(x * r + 1, 0)
      }
      g.stroke()
    } else if (power === "ball") drawHouse(g, "ball", r * 1.4)
    else if (power === "wish") {
      drawHabit(g, { is: "show" }, r * 1.7)
    } else drawPower(g, power, r * 1.3)
    g.restore()
  }
  /** A wing tip, tapping what to touch. */
  private drawPointer(g: G, now: number): void {
    const best = this.advice()
    let to: { x: number; y: number } | null = null
    if (this.picking !== null) {
      const b = this.at.names[bestSuit(this.hand.filter((c) => c !== this.picking), -1)]
      if (b) to = { x: b.x + b.w * 0.6, y: b.y + b.h * 0.72 }
    } else if (best && "card" in best) {
      const c = this.cards.where(best.card)
      if (c) to = { x: c.x - this.at.hand.w * 0.2, y: c.y + this.at.hand.w * 0.2 }
    } else if (best) {
      const b = this.takeable().find((t) => t.move === best.take)?.box
      if (b) to = { x: b.x + b.w * 0.6, y: b.y + b.h * 0.65 }
    }
    if (!to) return
    const tap = this.calm ? 0 : Math.abs(Math.sin(now * 3.2)) * 12
    g.save()
    g.translate(to.x + tap * 0.6, to.y + tap)
    g.rotate(-0.5)
    g.lineJoin = "round"
    g.beginPath()
    g.moveTo(0, 0)
    g.bezierCurveTo(20, 10, 26, 34, 18, 58)
    g.lineTo(6, 50)
    g.lineTo(-2, 60)
    g.lineTo(-8, 46)
    g.bezierCurveTo(-14, 28, -10, 10, 0, 0)
    g.closePath()
    g.fillStyle = "#ffffff"
    g.fill()
    g.lineWidth = 3
    g.strokeStyle = INK
    g.stroke()
    g.beginPath()
    g.moveTo(1, 10)
    g.lineTo(5, 44)
    g.stroke()
    g.restore()
  }

  /** Something new, met: what it looks like, and what comes of it, over and over until it is touched. */
  private drawIntro(g: G, what: Power | Way): void {
    const { w, h } = this.room
    const once = Math.min(1, this.introT * 4)
    const t = this.calm ? 1.6 : this.introT % 3
    g.fillStyle = `rgba(16,16,40,${0.84 * once})`
    g.fillRect(0, 0, w, h)
    const { x, y: cy, u, px: most, words, button } = introRoom(this.room)
    const then = this.calm ? 1 : ease.inOut(Math.max(0, Math.min(1, (t - 0.7) * 1.4)))
    const card = (c: number, x: number, y: number, size: number, turn: number, power: Power | null = null) => {
      g.save()
      g.translate(x, y)
      g.rotate(turn)
      drawFace(g, c, size, { power, named: null, awake: 1 })
      g.restore()
    }
    if (what === "open") {
      // The stock and two open cards; one of them comes to the hand.
      const k = u * 0.62
      g.save()
      g.translate(x - k * 1.25, cy - u * 0.45)
      drawBack(g, this.looks.back, k)
      g.restore()
      card(DECK.card(0, 3), x, cy - u * 0.45, k, 0)
      card(DECK.card(3, 6), x + k * 1.25, cy - u * 0.45 + then * u * 1.05, k, then * 0.1)
      for (const [i, c] of [DECK.card(3, 2), DECK.card(3, 4)].entries()) card(c, x - k * 0.95 + i * k * 0.8, cy + u * 0.62, k, (i - 1) * 0.1)
    } else if (what === "pairs") {
      // Two fours from one hand, onto one card.
      const k = u * 0.74
      card(DECK.card(2, 4), x, cy - u * 0.5, k, -0.05)
      const go = (delay: number) => (this.calm ? 0.75 : ease.inOut(Math.max(0, Math.min(1, (t - 0.6 - delay) * 1.5))))
      card(DECK.card(1, 4), x - k * 0.72 * (1 - go(0)), cy + u * 0.68 - go(0) * u * 1.18, k, -0.08)
      card(DECK.card(0, 4), x + k * 0.72 * (1 - go(0.25)), cy + u * 0.68 - go(0.25) * u * 1.12, k, 0.1)
    } else if (what === "steps") {
      // A five, and from either side a four and a six.
      const k = u * 0.72
      card(DECK.card(1, 5), x, cy - u * 0.15, k, 0)
      const off = u * (1.5 - then * 0.62)
      card(DECK.card(0, 4), x - off, cy + u * (0.5 - then * 0.42), k, -0.14)
      card(DECK.card(3, 6), x + off, cy + u * (0.5 - then * 0.42), k, 0.14)
    } else if (what === "ball") {
      // A four on a four; a snowball flies, and a card comes after it.
      const k = u * 0.78
      card(DECK.card(2, 4), x - u * 0.75, cy, k, -0.08)
      card(DECK.card(0, 4), x - u * 0.62, cy - (1 - then) * u * 0.6, k, 0.08)
      g.save()
      g.translate(x + u * 0.95, cy + u * 0.1)
      drawOwl(g, 2, u * 0.5, { ...REST, open: then > 0.9 ? 0 : 1, tilt: then > 0.9 ? 0.8 : 0 })
      if (then > 0.9) {
        g.translate(0, u * 0.5)
        drawBack(g, this.looks.back, u * 0.34)
      }
      g.restore()
      dot(g, x - u * 0.2 + then * u * 1.1, cy - Math.sin(then * Math.PI) * u * 0.6 - u * 0.1, u * 0.13, "#ffffff")
      g.strokeStyle = INK
      g.lineWidth = 2
      g.stroke()
    } else if (what === "light") {
      // The lantern shines on the mushroom, and a mushroom goes on anything.
      const k = u * 0.78
      card(DECK.card(0, 3), x, cy + u * 0.35, k, -0.05)
      card(DECK.card(3, 6), x + (1 - then) * u * 1.05, cy + u * (0.35 + (1 - then) * 0.1), k, 0.1)
      const r = u * 0.26
      const glow = g.createRadialGradient(x, cy - u * 0.66, r * 0.4, x, cy - u * 0.66, r * 2.2)
      glow.addColorStop(0, "rgba(255,226,130,0.9)")
      glow.addColorStop(1, "rgba(255,226,130,0)")
      g.fillStyle = glow
      g.fillRect(x - r * 2.2, cy - u * 0.66 - r * 2.2, r * 4.4, r * 4.4)
      dot(g, x, cy - u * 0.66, r, "#fff0b0")
      g.save()
      g.translate(x, cy - u * 0.66)
      drawSuit(g, 3, r * 0.6)
      g.restore()
    } else if (what === "bell") {
      // An eight by itself shakes its head; a plain card goes, and the wing is empty.
      const k = u * 0.78
      const no = this.calm ? 0 : Math.sin(t * 16) * 0.1 * (1 - then)
      card(DECK.card(2, OWL), x - u * 0.72, cy, k, no)
      g.strokeStyle = "#e85d5d"
      g.lineWidth = u * 0.07
      g.lineCap = "round"
      g.beginPath()
      g.moveTo(x - u * 1.08, cy + u * 0.5)
      g.lineTo(x - u * 0.36, cy - u * 0.5)
      g.stroke()
      card(DECK.card(1, 3), x + u * 0.72, cy - then * u * 0.24, k, 0.06)
    } else {
      // `ease.over(0)` is a hair under nothing, and a browser draws no card of less than no size.
      const k = this.calm ? 1 : Math.max(0, ease.over(once))
      card(DECK.card(1, POWERS[what]), x - u * 0.8, cy, u * k, -0.06, what)
      g.save()
      g.translate(x + u * 0.85, cy)
      if (what === "nap") drawOwl(g, 1, u * 0.55, { ...REST, open: then > 0.5 ? 0 : 1, tilt: then * 1.4 })
      else if (what === "gift") {
        drawOwl(g, 2, u * 0.55, { ...REST, hop: Math.sin(then * Math.PI) * 0.2 })
        for (const i of [0, 1]) {
          g.save()
          g.translate((i - 0.5) * u * 0.42 - (1 - then) * u, u * 0.5)
          g.rotate((i - 0.5) * 0.4)
          drawBack(g, this.looks.back, u * 0.36)
          g.restore()
        }
      } else if (what === "flock") {
        for (const i of [0, 1, 2]) {
          g.save()
          g.translate((i - 1) * u * 0.3 - then * u * 0.35, (i - 1) * u * 0.1 - then * u * 0.12 * i)
          g.rotate((i - 1) * 0.2)
          drawFace(g, DECK.card(1, 3 + i), u * 0.5, { power: null, named: null, awake: 1 })
          g.restore()
        }
      } else if (what === "wind") {
        // Three owls, and a feather that goes round them, and back.
        for (const i of [0, 1, 2]) {
          const a = (i * Math.PI * 2) / 3 - Math.PI / 2
          g.save()
          g.translate(Math.cos(a) * u * 0.42, Math.sin(a) * u * 0.42)
          drawOwl(g, i, u * 0.24, REST)
          g.restore()
        }
        const a = -Math.PI / 2 + (then < 0.5 ? then * 2 : 2 - then * 2) * 3.6
        g.translate(Math.cos(a) * u * 0.74, Math.sin(a) * u * 0.74)
        g.rotate(a + (then < 0.5 ? Math.PI : 0) - 0.62)
        drawSuit(g, 2, u * 0.13, "#8fe0d0", INK)
      } else {
        // The same owl lays another.
        drawOwl(g, 7, u * 0.5, { ...REST, wing: then > 0 && then < 1 ? 0.7 : 0 })
        drawFace(g, DECK.card(1, 6), u * 0.4, { power: null, named: null, awake: 1 })
        g.translate(-then * u * 1.4, -then * u * 0.3)
        drawFace(g, DECK.card(1, 3), u * 0.4, { power: null, named: null, awake: 1 })
      }
      g.restore()
    }
    g.fillStyle = CREAM
    g.textAlign = "center"
    g.textBaseline = "middle"
    let px = most
    g.font = `800 ${px}px ${SERIF}`
    const wide = g.measureText(SAYS[what]).width
    const across = w - this.room.inset.left - this.room.inset.right - 24
    if (wide > across) px *= across / wide
    g.font = `800 ${px}px ${SERIF}`
    g.fillText(SAYS[what], x, words)
    // Go on when you like: it waits for a touch.
    if (this.introT > 1.2) {
      const r = button.r + (this.calm ? 0 : Math.sin(this.introT * 4) * 1.6)
      const { y } = button
      dot(g, x, y, r, "#ffd046")
      g.strokeStyle = INK
      g.lineWidth = 2.5
      g.stroke()
      g.beginPath()
      g.moveTo(x - r * 0.3, y - r * 0.45)
      g.lineTo(x + r * 0.5, y)
      g.lineTo(x - r * 0.3, y + r * 0.45)
      g.closePath()
      g.fillStyle = INK
      g.fill()
    }
  }
}
