// The table in play: the owls, the piles and the hand, as they look and as
// they are touched. It holds no rules. The game says what happened (`show`),
// and hears what the hand asked for (`Asked`).

import { ease, Particles, Spring } from "../../../../parts/fx/index.ts"
import { Rng } from "../../../../parts/rng/index.ts"
import { type Box, CardTable, inside, type Spot, touched } from "../card-table/index.ts"
import { advice } from "../core/mind.ts"
import type { Playing } from "./seam.ts"
import { DECK, fits, type Happened, isOwl, moves, OWL, playable, type Power, powerOf, POWERS, type State, SUITS, topOf } from "../core/rules.ts"
import { sorted } from "../deck/index.ts"
import { CREAM, CardPrinter, dot, drawBack, drawFace, drawPower, drawSuit, type G, INK, SERIF, slab, SUIT_INK } from "./cards.ts"
import { type Layout, layout, type Room, spotBox } from "./layout.ts"
import { drawOwl, drawSaid, REST } from "./owls.ts"
import { drawDrift, drawLight, drawPlace } from "./scenes.ts"
import type { Sound } from "./sound.ts"
import { type Moment, Voice } from "./words.ts"

/** What the child's hand asked for. */
export type Asked = { readonly card: number; readonly named: number | null } | "take"
export type Looks = { readonly back: string; readonly lamp: string }

type Seat = { readonly owl: number; readonly hop: Spring; readonly wing: Spring; blink: number; nap: number; look: [number, number]; said: { text: string; t: number } | null }
type Sign = { readonly power: Power; readonly x: number; readonly y: number; t: number }

/** The words beside a card that is new: the picture says the same. */
export const POWER_SAYS: Readonly<Record<Power, string>> = { nap: "The next one naps", gift: "Two for the next one", wind: "Round the other way", echo: "Go again", flock: "Its suit flies too" }
/** A tap that follows a move this soon was the second half of a double tap. */
const AFTER_MOVE = 0.42

export class Table {
  calm = false
  day = false
  share = 1
  keys = false
  looks: Looks = { back: "rings", lamp: "candle" }
  at: Layout
  /** The eight whose suit is being named. */
  picking: number | null = null
  /** A card that does something, being shown before the first move with it. */
  intro: Power | null = null
  /** The hand that shows a child who has never played. */
  teach = false
  /** Where the keys are: a card of the hand by its place, or the stock. */
  focus: number | "stock" = 0
  private playing: Playing | null = null
  private room: Room = { w: 390, h: 844, inset: { top: 0, right: 0, bottom: 0, left: 0 } }
  private seats: Seat[] = []
  private hand: number[] = []
  private readonly cards: CardTable
  private readonly printer = new CardPrinter()
  private readonly voice = new Voice()
  private readonly sound: Sound
  private readonly ask: (asked: Asked) => void
  private readonly bits: Particles<"mote" | "plume">
  private signs: Sign[] = []
  private scale = 1
  private back: { readonly key: string; readonly canvas: HTMLCanvasElement } | null = null
  private t = 0
  private introT = 0
  private quiet = 0
  private idle = 0
  private pickT = 0
  private hint = 0
  private awake = 1
  private spin = 0
  private spinTo = 0
  private stockHop = new Spring(0, 260, 0.4)
  private pressed: { card: number; x: number; y: number } | null = null
  private grace: { card: number; t: number } | null = null

  constructor(sound: Sound, ask: (asked: Asked) => void) {
    this.sound = sound
    this.ask = ask
    this.at = layout(this.room, 1, 5)
    this.cards = new CardTable({
      ratio: 1.4,
      stiff: 170,
      damp: 0.82,
      landed: () => {},
      paint: (g, card, w, face, held) => this.paint(g, card, w, face, held),
    })
    this.bits = new Particles(
      {
        mote: { colors: ["#ffe9a8", "#ffd046", "#ffffff"], gravity: 160, drag: { x: 1.4, y: 1 }, draw: (c, b) => dot(c, 0, 0, b.r, b.color) },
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
    this.picking = this.intro = null
    this.pressed = this.grace = null
    this.signs = []
    this.hint = this.idle = this.quiet = 0
    this.awake = 1
    this.spin = this.spinTo = playing.round.state.way === 1 ? 0 : Math.PI
    this.bits.clear()
    this.cards.clear()
    this.seats = playing.sitting.owls.map((owl) => ({ owl, hop: new Spring(0, 240, 0.35), wing: new Spring(0, 130, 0.6), blink: 1 + Math.random() * 3, nap: 0, look: [0, 0.4], said: null }))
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
        const wait = (i * n + seat) * 0.055
        if (seat === 0) return
        this.cards.put(card, this.seatSpot(seat), { from: this.at.stock, leave: true, wait, z: 400 })
      })
    })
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
  introduce(power: Power): void {
    this.intro = power
    this.introT = 0
    this.sound.hint()
  }

  /** What the last move did, shown and heard. */
  show(happened: readonly Happened[]): void {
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
      const owl = this.seats[seat - 1]
      const [x, y] = this.above(seat)
      if (e.what === "lay") {
        this.sound.lay(DECK.rankOf(e.card), seat === 0, pan(seat))
        if (seat === 0) this.quiet = AFTER_MOVE
        for (const card of [...e.flock, e.card]) if (seat > 0) this.cards.put(card, { ...this.at.pile, w: this.at.pile.w * 0.999 }, { from: this.seatSpot(seat), z: 150 })
        if (owl) {
          owl.hop.kick(3.4)
          owl.wing.value = 0.5
        }
        if (isOwl(e.card)) {
          this.awake = 0
          this.sound.owl()
          this.puff("mote", this.at.pile.x, this.at.pile.y, 14)
          if (owl) this.say(seat, "eight")
        }
        if (e.flock.length > 0) {
          this.sound.power("flock")
          this.sign("flock", this.at.pile.x, this.at.pile.y)
          this.puff("plume", this.at.pile.x, this.at.pile.y, 8 + e.flock.length * 5)
        }
        const left = s.hands[seat]?.length ?? 0
        if (left === 1) {
          this.sound.last()
          if (owl) {
            owl.wing.value = 1
            this.say(seat, "last")
          } else this.say(1 + Math.floor(Math.random() * this.seats.length), "yours")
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
          if (!e.gift) this.say(seat, "take")
          else if (e.cards.length === 2) this.say(seat, "gift")
        } else this.quiet = 0.2
      } else if (e.what === "nap") {
        this.sound.power("nap")
        this.sign("nap", x, y)
        if (owl) {
          owl.nap = 1.8
          this.say(seat, "nap")
        }
      } else if (e.what === "echo") {
        this.sound.power("echo")
        this.sign("echo", x, y)
      }
    }
    this.sync()
    this.refocus()
  }
  /** The keys start each turn on something that can be done. */
  private refocus(): void {
    this.focus = this.playableAt()[0] ?? (this.mine ? "stock" : 0)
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
    this.puff("plume", x, y, 26)
    this.puff("mote", x, y, 20)
  }

  private say(seat: number, moment: Moment): void {
    const owl = this.seats[seat - 1]
    if (owl) owl.said = { text: this.voice.say(moment), t: 0 }
  }
  private sign(power: Power, x: number, y: number): void {
    this.signs.push({ power, x, y, t: 0 })
  }
  private puff(kind: "mote" | "plume", x: number, y: number, n: number): void {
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
    this.at = layout(this.room, Math.max(1, this.seats.length), this.hand.length)
  }
  /** Every card to where the rules have it. */
  private sync(dealing = false): void {
    const s = this.state
    if (!s) return
    this.place()
    const n = s.hands.length
    const up = new Set(this.playableAt())
    this.hand.forEach((card, i) => {
      const spot = this.at.hand.spots[i] as Spot
      const lift = this.picking === card ? this.at.hand.lift * 1.6 : up.has(i) ? this.at.hand.lift : 0
      const wait = dealing ? (s.hands[0] as readonly number[]).indexOf(card) * n * 0.055 : 0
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
    const mine = new Set([...this.hand, ...pile])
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

  get mine(): boolean {
    return this.playing?.round.mine ?? false
  }
  /** Places in the hand of what can be laid now. */
  private playableAt(): number[] {
    const s = this.state
    if (!s || !this.mine) return []
    const can = new Set(playable(s, 0))
    return this.hand.flatMap((c, i) => (can.has(c) ? [i] : []))
  }
  /** Nothing fits: the stock is the one thing to touch. */
  get mustTake(): boolean {
    const s = this.state
    return s !== null && this.mine && this.playableAt().length === 0 && moves(s).includes("take")
  }

  /** The child wants help: the best card stands up and shines, or the stock does. */
  help(): void {
    if (!this.mine) return
    this.sound.hint()
    this.hint = 2.6
    const s = this.state
    const best = s ? advice(s) : null
    if (best) this.cards.hop(best.card, 330)
    else this.stockHop.kick(-140)
  }

  // ─── The hand ──────────────────────────────────────────────────────────────

  press(x: number, y: number): void {
    if (this.intro !== null) {
      if (this.introT > 0.45) this.intro = null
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
      return
    }
    const s = spotBox(this.at.stock)
    if (inside(s, x, y, 12)) {
      this.takeOne()
      return
    }
    this.at.owls.forEach((o, k) => {
      if (Math.hypot(x - o.x, y - o.y) > o.r * 1.15) return
      const seat = this.seats[k] as Seat
      seat.hop.kick(3)
      seat.nap = 0
      this.say(k + 1, "tickle")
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
  private want(card: number): void {
    const s = this.state
    if (!s) return
    if (!this.mine) {
      // A moment early is not a mistake: it is laid when the turn comes.
      this.grace = { card, t: 0.5 }
      this.cards.hop(card, 160)
      return
    }
    if (!fits(card, topOf(s), s.suit)) {
      this.cards.shake(card, 5)
      this.sound.no()
      for (const i of this.playableAt()) this.cards.hop(this.hand[i] as number, 150)
      if (this.mustTake) this.stockHop.kick(-90)
      return
    }
    if (!isOwl(card)) this.ask({ card, named: null })
    // The last card needs no suit after it.
    else if (this.hand.length === 1) this.ask({ card, named: DECK.suitOf(card) })
    else {
      this.picking = card
      this.pickT = 0
      this.focus = 0
      this.sound.power("nap")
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
  takeOne(): void {
    if (this.mustTake) this.ask("take")
    else {
      this.stockHop.kick(-40)
      this.sound.no()
      for (const i of this.playableAt()) this.cards.hop(this.hand[i] as number, 170)
    }
  }
  key(what: "left" | "right" | "up" | "down" | "go"): void {
    if (this.intro !== null) {
      if (this.introT > 0.45) this.intro = null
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
      if (this.focus === "stock") this.takeOne()
      else if (this.hand[this.focus] !== undefined) this.want(this.hand[this.focus] as number)
      return
    }
    this.sound.step()
    const n = this.hand.length
    if (what === "up") this.focus = "stock"
    else if (what === "down") this.focus = this.focus === "stock" ? (this.playableAt()[0] ?? 0) : this.focus
    else this.focus = this.focus === "stock" ? (what === "right" ? 0 : n - 1) : (this.focus + (what === "left" ? n - 1 : 1)) % n
  }

  /** For the layout walk: what can be touched, as it is drawn. */
  touch(): { name: string; x: number; y: number; w: number; h: number }[] {
    if (this.picking !== null) return this.at.names.map((b) => ({ name: "a suit", ...b }))
    return [...this.at.hand.boxes.slice(0, this.hand.length).map((b) => ({ name: "a card", ...b })), { name: "the stock", ...spotBox(this.at.stock) }]
  }

  // ─── Every frame ───────────────────────────────────────────────────────────

  update(dt: number): void {
    this.t += dt
    this.introT += dt
    if (this.introT > 2.6) this.intro = null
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
      this.grace.t -= dt
      if (this.mine && !this.cards.moving && this.hand.includes(this.grace.card)) {
        const { card } = this.grace
        this.grace = null
        const s = this.state
        if (s && fits(card, topOf(s), s.suit)) this.want(card)
      } else if (this.grace.t <= 0) this.grace = null
    }
    const s = this.state
    if (s && this.mine && this.picking === null && this.intro === null && !this.pressed) {
      this.idle += dt
      // A child who waits is shown what can be done, a little at a time.
      if (this.idle > 6) {
        this.idle = 2.5
        const can = this.playableAt()
        can.forEach((i) => {
          this.cards.hop(this.hand[i] as number, 120)
        })
        if (can.length === 0) this.stockHop.kick(-80)
      }
    }
    this.seats.forEach((seat, i) => {
      seat.hop.update(dt, this.calm)
      seat.wing.goal = s && s.hands[i + 1]?.length === 1 ? 0.85 : 0
      seat.wing.update(dt, this.calm)
      seat.nap = Math.max(0, seat.nap - dt)
      seat.blink -= dt
      if (seat.blink < -0.14) seat.blink = 1.6 + Math.random() * 3.6
      if (seat.said) {
        seat.said.t += dt
        if (seat.said.t > 1.9) seat.said = null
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
    const can = i >= 0 && this.mine && fits(card, topOf(s), s.suit)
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
    if (i < 0) return
    const best = this.hint > 0 && s ? advice(s)?.card === card : false
    if (this.mine && !can && !held) {
      // It cannot go now: in the shade as well as lower down.
      slab(g, -w / 2, -w * 0.7, w, w * 1.4, w * 0.12)
      g.fillStyle = "rgba(24,26,54,0.42)"
      g.fill()
    }
    if (can || best) {
      slab(g, -w / 2 - 2, -w * 0.7 - 2, w + 4, w * 1.4 + 4, w * 0.13)
      g.lineWidth = best ? 6 : 3.5
      g.strokeStyle = best ? "#ffffff" : "#ffd046"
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
    if (this.picking !== null) this.drawNames(g, s)
    this.bits.draw(g)
    this.drawSaying(g)
    for (const sign of this.signs) this.drawSign(g, sign)
    if (this.mine && (this.teach || this.hint > 0) && !this.busy) this.drawPointer(g, s, now)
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
      drawOwl(g, seat.owl, r, { look: seat.look, open, hop: Math.max(-0.1, seat.hop.value), wing: seat.wing.value, tilt: turn ? Math.sin(now * 2.2) * 0.8 : 0, breath: Math.sin(now * 2 + i * 2) })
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
      g.strokeStyle = "rgba(255,240,200,0.42)"
      g.fillStyle = "rgba(255,240,200,0.42)"
      g.lineWidth = 3
      const flip = Math.cos(this.spin) >= 0 ? 1 : -1
      const r = pile.w * 0.86
      for (let i = 0; i < 3; i++) {
        g.save()
        g.rotate((i * Math.PI * 2) / 3)
        g.beginPath()
        g.arc(0, 0, r, 0.2, 1.4)
        g.stroke()
        const a = flip > 0 ? 1.4 : 0.2
        g.translate(Math.cos(a) * r, Math.sin(a) * r)
        g.rotate(a + (flip > 0 ? Math.PI / 2 : -Math.PI / 2))
        g.beginPath()
        g.moveTo(10, 0)
        g.lineTo(-4, -7)
        g.lineTo(-4, 7)
        g.closePath()
        g.fill()
        g.restore()
      }
      g.restore()
    }
    const must = this.mustTake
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
      g.lineWidth = this.hint > 0 ? 6 : 4
      g.strokeStyle = this.hint > 0 ? "#ffffff" : "#ffd046"
      g.stroke()
    }
    if (this.keys && this.focus === "stock" && this.picking === null) this.ring(g, b)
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
  }

  /** Four suits to choose from, each with a mark for every card of it in the hand. */
  private drawNames(g: G, s: State): void {
    const t = this.calm ? 1 : Math.min(1, this.pickT * 5)
    const { table } = this.at
    slab(g, table.x + 2, table.y, table.w - 4, table.h, 22)
    g.fillStyle = `rgba(20,20,44,${0.72 * t})`
    g.fill()
    const best = this.hint > 0 || this.teach ? advice(s)?.named : null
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
    const px = this.room.w < 360 ? 14 : 16
    this.seats.forEach((seat, i) => {
      const o = this.at.owls[i]
      if (!o || !seat.said) return
      const { text, t } = seat.said
      g.save()
      g.font = `800 ${px}px ${SERIF}`
      const half = g.measureText(text).width / 2 + px
      g.translate(Math.max(half + 3, Math.min(this.room.w - half - 3, o.x)), Math.max(px + 2, o.y - o.r * 0.98))
      const k = this.calm ? 1 : ease.over(Math.min(1, t * 6))
      g.scale(k, k)
      drawSaid(g, text, px, Math.min(1, (1.9 - t) * 4))
      g.restore()
    })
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
    drawPower(g, power, r * 1.3)
    g.restore()
  }
  /** A wing tip, tapping what to touch. */
  private drawPointer(g: G, s: State, now: number): void {
    const best = advice(s)
    let to: { x: number; y: number } | null = null
    if (this.picking !== null) {
      const b = this.at.names[best?.named ?? 0]
      if (b) to = { x: b.x + b.w * 0.6, y: b.y + b.h * 0.72 }
    } else if (best) {
      const c = this.cards.where(best.card)
      if (c) to = { x: c.x - this.at.hand.w * 0.2, y: c.y + this.at.hand.w * 0.2 }
    } else if (this.mustTake) to = { x: this.at.stock.x + this.at.stock.w * 0.15, y: this.at.stock.y + this.at.stock.w * 0.3 }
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

  /** A card that does something, met: the card, and what comes of it. */
  private drawIntro(g: G, power: Power): void {
    const { w, h } = this.room
    const t = this.calm ? 1.2 : this.introT
    g.fillStyle = `rgba(16,16,40,${0.8 * Math.min(1, t * 4)})`
    g.fillRect(0, 0, w, h)
    const u = Math.min(w * 0.26, h * 0.3, 150)
    const card = DECK.card(1, POWERS[power])
    g.save()
    g.translate(w / 2 - u * 0.8, h * 0.46)
    const k = this.calm ? 1 : ease.over(Math.min(1, t * 3))
    g.scale(k, k)
    g.rotate(-0.06)
    drawFace(g, card, u, { power, named: null, awake: 1 })
    g.restore()
    g.save()
    g.translate(w / 2 + u * 0.85, h * 0.46)
    const then = this.calm ? 1 : Math.max(0, Math.min(1, (t - 0.6) * 2))
    if (power === "nap") drawOwl(g, 1, u * 0.55, { ...REST, open: then > 0.5 ? 0 : 1, tilt: then * 1.4 })
    else if (power === "gift") {
      drawOwl(g, 2, u * 0.55, { ...REST, hop: Math.sin(then * Math.PI) * 0.2 })
      for (const i of [0, 1]) {
        g.save()
        g.translate((i - 0.5) * u * 0.42 - (1 - then) * u, u * 0.5)
        g.rotate((i - 0.5) * 0.4)
        drawBack(g, this.looks.back, u * 0.36)
        g.restore()
      }
    } else if (power === "flock") {
      for (const i of [0, 1, 2]) {
        g.save()
        g.translate((i - 1) * u * 0.3 - then * u * 0.35, (i - 1) * u * 0.1 - then * u * 0.12 * i)
        g.rotate((i - 1) * 0.2)
        drawFace(g, DECK.card(1, 3 + i), u * 0.5, { power: null, named: null, awake: 1 })
        g.restore()
      }
    } else {
      g.rotate(power === "wind" ? -then * Math.PI : 0)
      dot(g, power === "echo" ? Math.sin(then * Math.PI * 2) * 8 : 0, 0, u * 0.44, "#ffd46e")
      g.lineWidth = 3
      g.strokeStyle = INK
      g.stroke()
      drawPower(g, power, u * 0.6)
    }
    g.restore()
    g.fillStyle = CREAM
    g.textAlign = "center"
    g.textBaseline = "middle"
    let px = Math.min(30, w * 0.075)
    g.font = `800 ${px}px ${SERIF}`
    const wide = g.measureText(POWER_SAYS[power]).width
    if (wide > w - 24) px *= (w - 24) / wide
    g.font = `800 ${px}px ${SERIF}`
    g.fillText(POWER_SAYS[power], w / 2, h * 0.46 + u * 0.98)
  }
}
