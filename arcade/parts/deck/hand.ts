// A hand of cards on a screen: every card a finger's width at least, on the
// smallest phone, and nothing ever scrolls. A long hand draws together, then
// stands in two rows, or three. Nothing here draws a card: it says where each
// one is, which one a finger means, and what the child did.
//
// What may be played stands up from the rest and has a mark of its own, so it
// is seen without color.
//
//   `fitHand`, `cardAt`, `pointOn`
//                 where each card is, and which one is under a finger
//   `Fingers`     finger, mouse and keys, as looks and plays
//   `cardMarks`   may be played, chosen, the cursor: shapes, in your colors
//   `fitBacks`    another player's hand, from behind
//   `handTouch`   what `../layout-tool` asks of a drawn hand

import { contrast, FINGER, type Pen } from "../grid/index.ts"
import { type Act, meaning, nearest } from "../input/index.ts"
import type { Touchable } from "../layout-tool/measure.ts"
import type { Rect } from "../shell/rooms.ts"

// ─── Where the cards are ─────────────────────────────────────────────────────

export type HandSpec = {
  readonly count: number
  /** The room for it, inside the safe area. The cards stand on its floor. */
  readonly area: Rect
  /** A card's height over its width: about 1.4. */
  readonly ratio: number
  /** The widest a card is worth making. */
  readonly most: number
  /** How far the first and last card of a single row lean, in radians: 0 is straight, 0.12 is a fan in the hand. */
  readonly fan: number
}
/** A card's place: its corner before it leans, about the middle of its foot. */
export type Spot = { readonly x: number; readonly y: number; readonly lean: number; readonly row: number }
export type Hand = {
  readonly w: number
  readonly h: number
  readonly spots: readonly Spot[]
  /** How far a card stands up when it may be played; twice that under the cursor. Room is kept for it, and for a mark on top. */
  readonly lift: number
  /** What shows of a covered card: from the left edge, and from the top. Put its suit and rank there. */
  readonly step: number
  readonly rowStep: number
  readonly rows: number
  /** Too many for the room: a touch looks first, and a second one plays. */
  readonly tight: boolean
}

/** Up to twice the finger's width between cards; a hand of two is not spread over the whole table. */
const APART = 1.1

export function fitHand({ count, area, ratio, most, fan }: HandSpec): Hand {
  if (!Number.isInteger(count) || count < 0) throw new Error(`deck: a hand of ${count}`)
  if (fan < 0 || fan > 0.3) throw new Error("deck: a fan leans from 0 to 0.3")
  const n = Math.max(1, count)
  type Try = { w: number; rows: number; lean: number; tight: boolean }
  let best: Try | null = null
  // What a card may be at so many rows, when each shows `finger` of itself.
  const at = (rows: number, finger: number): Try => {
    const across = Math.ceil(n / rows)
    const lean = rows === 1 && n > 2 ? fan : 0
    // Leaning, the outer cards reach out by their height·sin, and the ends hang lower. A row that stands up must not hide the one behind it.
    const wide = (area.w - finger * (across - 1)) / (1 + 2 * (ratio + LIFT * 3) * Math.sin(lean))
    const tall = (area.h - finger * (rows - 1)) / (ratio + (ratio + LIFT * 3) * Math.sin(lean) * SAG + Math.sin(lean) / 2 + LIFT * (2 * rows + 1))
    return { w: Math.min(most, wide, tall), rows, lean, tight: finger < FINGER }
  }
  for (let rows = 1; rows <= n; rows++) {
    const t = at(rows, FINGER)
    if (t.w < FINGER) continue
    // Another row has to earn itself: a hand is easier to read in one.
    if (!best || t.w > best.w * 1.18) best = t
  }
  // No way to give each its finger's width: the best there is, and look before you play.
  for (let finger = FINGER - 2; !best && finger >= 6; finger -= 2) for (let rows = 1; rows <= n && !best; rows++) if (at(rows, finger).w >= Math.min(FINGER, most) * 0.6) best = at(rows, finger)
  if (!best) throw new Error(`deck: no room for ${count} cards in ${Math.round(area.w)}x${Math.round(area.h)}`)
  const { w, rows, lean, tight } = best
  const h = w * ratio
  const lift = w * LIFT
  const across = Math.ceil(n / rows)
  const reach = (h + lift * 3) * Math.sin(lean)
  const sag = reach * SAG
  const step = across > 1 ? Math.min(w * APART, (area.w - w - reach * 2) / (across - 1)) : w
  const rowStep = rows > 1 ? Math.min(h + lift * 2, (area.h - h - lift * 3) / (rows - 1)) : h
  // A leaning card's outer corner is lower than the middle of its foot.
  const foot = area.y + area.h - h - (w * Math.sin(lean)) / 2
  const spots = Array.from({ length: count }, (_, i): Spot => {
    const row = Math.floor(i / across)
    const inRow = Math.min(across, count - row * across)
    const u = inRow > 1 ? ((i - row * across) / (inRow - 1)) * 2 - 1 : 0
    return { x: area.x + area.w / 2 - w / 2 + (u * step * (inRow - 1)) / 2, y: foot - (rows - 1 - row) * rowStep - sag * (1 - u * u), lean: u * lean, row }
  })
  return { w, h, spots, lift, step: Math.min(w, step), rowStep: Math.min(h, rowStep - lift * 2), rows, tight }
}
/** How far a card stands up, as a share of its width. */
const LIFT = 0.13
/** How much lower the ends of a fan hang than its middle, as a share of how far they reach out. */
const SAG = 0.6

/** A point of a card as it leans: `u` along it and `v` down it, 0 to 1. `up`: how far it stands up. */
export function pointOn(hand: Hand, i: number, u: number, v: number, up = 0): { readonly x: number; readonly y: number } {
  const spot = hand.spots[i] as Spot
  const [x, y] = [(u - 0.5) * hand.w, (v - 1) * hand.h - up]
  const [c, s] = [Math.cos(spot.lean), Math.sin(spot.lean)]
  return { x: spot.x + hand.w / 2 + x * c - y * s, y: spot.y + hand.h + x * s + y * c }
}

/** Whether a place is on this card, as it leans; `up`: standing up by so much, and still answering where it stood. */
function on(hand: Hand, spot: Spot, x: number, y: number, up: number, slack: number): boolean {
  // Turned back about the middle of its foot.
  const [px, py] = [spot.x + hand.w / 2, spot.y + hand.h]
  const [c, s] = [Math.cos(-spot.lean), Math.sin(-spot.lean)]
  const lx = (x - px) * c - (y - py) * s + hand.w / 2
  const ly = (x - px) * s + (y - py) * c + hand.h
  return lx >= -slack && lx < hand.w + slack && ly >= -up - slack && ly < hand.h + slack
}
/** Which card is under a place, the uppermost first, or -1. `up`: how far each stands up. `slack`: pixels past the hand's edge that still count. */
export function cardAt(hand: Hand, x: number, y: number, up: (i: number) => number = () => 0, slack = 0): number {
  for (const s of slack > 0 ? [0, slack] : [0]) for (let i = hand.spots.length - 1; i >= 0; i--) if (on(hand, hand.spots[i] as Spot, x, y, up(i), s)) return i
  return -1
}
/** What shows of each card, for `arcadeTest.touch`; a tight hand is one place. */
export function handTouch(hand: Hand, name = "a card"): Touchable[] {
  if (hand.spots.length === 0) return []
  const boxes = hand.spots.map((s, i) => {
    const last = hand.spots[i + 1]?.row !== s.row
    return { name, x: s.x, y: s.y, w: last ? hand.w : Math.min(hand.w, hand.step), h: s.row === hand.rows - 1 ? hand.h : Math.min(hand.h, hand.rowStep) }
  })
  if (!hand.tight) return boxes
  const x = Math.min(...boxes.map((b) => b.x))
  const y = Math.min(...boxes.map((b) => b.y))
  return [{ name: "the hand", x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y }]
}

/** Another player's cards, seen from behind: how many, in a room of any size. They are not for touching, so they may lie as close as they must. */
export function fitBacks(count: number, area: Rect, ratio: number): { readonly w: number; readonly h: number; readonly spots: readonly { readonly x: number; readonly y: number }[] } {
  const h = Math.min(area.h, (area.w * 0.8) * ratio)
  const w = h / ratio
  const step = count > 1 ? Math.min(w * 0.45, (area.w - w) / (count - 1)) : 0
  const x0 = area.x + (area.w - w - step * Math.max(0, count - 1)) / 2
  return { w, h, spots: Array.from({ length: count }, (_, i) => ({ x: x0 + i * step, y: area.y + (area.h - h) / 2 })) }
}

// ─── What the child does ─────────────────────────────────────────────────────

export type HandAct<P extends string = string> =
  /** The cursor is on this card: stand it up, say it. `asks`: touched again, it is played. */
  | { readonly kind: "look"; readonly card: number; readonly asks: boolean }
  /** Played, once, by a tap or a key: where it goes is the game's to know. */
  | { readonly kind: "play"; readonly card: number }
  /** It cannot be played now. A shake of the head; nothing has happened. */
  | { readonly kind: "no"; readonly card: number }
  | { readonly kind: "grab"; readonly card: number }
  /** In hand: draw it at the finger. `over`: a place that would take it. */
  | { readonly kind: "carry"; readonly card: number; readonly x: number; readonly y: number; readonly over: P | null }
  | { readonly kind: "drop"; readonly card: number; readonly to: P }
  /** Let go where it cannot be, or taken away by a pause: it goes back to its place. */
  | { readonly kind: "back"; readonly card: number }

export type FingersSpec<P extends string> = {
  /** Asked at every touch: the hand moves as cards come and go. */
  readonly hand: () => Hand
  /** The cards in it, in the order of its spots. The cursor stays on its card, not on its place. */
  readonly cards: () => readonly number[]
  /** Whether a card may be played now: false while the others play. Looking is always allowed. */
  readonly live: () => boolean
  /** Whether this card may be played at all; or, with `to`, dropped there. */
  readonly allowed: (card: number, to: P | null) => boolean
  /** The place on the table under a finger, or `null`. Be generous: a card is large and a thumb hides it. */
  readonly over: (x: number, y: number) => P | null
  readonly tell: (act: HandAct<P>) => void
}
type Held = { readonly id: number; readonly touch: boolean; readonly x: number; readonly y: number; card: number; slid: boolean; carried: boolean }

/** The child's fingers and keys on a hand of cards. Feed it `listen`'s acts (../input) and the shell's keys. */
export class Fingers<P extends string = string> {
  /** The card the cursor is on. */
  cursor: number | null = null
  /** Whether to stand it up as the cursor. */
  shown = false
  /** In a tight hand: the card that will be played if it is touched again. */
  chosen: number | null = null
  /** The card in hand: draw it at the finger and leave its place empty. */
  carrying: number | null = null
  private readonly spec: FingersSpec<P>
  private held: Held | null = null
  constructor(spec: FingersSpec<P>) {
    this.spec = spec
  }

  /** How far a card stands up: what may be played, and further under the cursor. Draw it so, and it is hit so. */
  up(card: number): number {
    const { lift } = this.spec.hand()
    if (this.shown && card === this.cursor) return lift * 2
    return this.spec.live() && this.spec.allowed(card, null) ? lift : 0
  }
  /** The card under a place, or `null`. */
  private under(x: number, y: number, slack: number): number | null {
    const cards = this.spec.cards()
    return cards[cardAt(this.spec.hand(), x, y, (i) => this.up(cards[i] as number), slack)] ?? null
  }

  /** True: the hand took it. */
  hand(act: Act): boolean {
    switch (act.kind) {
      case "press": {
        if (this.held) return false
        const card = this.under(act.x, act.y, 10)
        if (card === null) {
          this.forget()
          return false
        }
        this.held = { id: act.id, touch: act.by === "touch", x: act.x, y: act.y, card, slid: false, carried: false }
        this.look(card)
        return true
      }
      case "move":
        return this.move(act.id, act.x, act.y)
      case "release":
        return this.release(act.id, act.x, act.y)
      case "cancel":
        if (this.held?.id === act.id) this.letGo()
        return true
      case "hover": {
        const card = this.under(act.x, act.y, 0)
        if (card === null) this.shown = this.chosen !== null
        else this.look(card)
        return card !== null
      }
      default:
        return false
    }
  }
  private move(id: number, x: number, y: number): boolean {
    const t = this.held
    if (!t || t.id !== id) return false
    const hand = this.spec.hand()
    if (!t.carried) {
      const [dx, dy] = [x - t.x, y - t.y]
      const card = this.under(x, y, 0)
      // Up and away from the hand it is carried; along the hand it only looks from card to card.
      if (this.spec.live() && dy < -hand.h * 0.22 && (-dy > Math.abs(dx) * 0.8 || card === null)) {
        t.carried = true
        this.chosen = null
        this.carrying = t.card
        this.spec.tell({ kind: "grab", card: t.card })
      } else if (card !== null && card !== t.card && Math.abs(dx) > 8) {
        t.card = card
        t.slid = true
        this.look(card)
      }
    }
    if (t.carried) this.spec.tell({ kind: "carry", card: t.card, x, y, over: this.landing(t.card, x, y) })
    return true
  }
  private landing(card: number, x: number, y: number): P | null {
    const to = this.spec.over(x, y)
    return to !== null && this.spec.live() && this.spec.allowed(card, to) ? to : null
  }
  private release(id: number, x: number, y: number): boolean {
    const t = this.held
    if (!t || t.id !== id) return false
    this.held = null
    if (t.carried) {
      const to = this.landing(t.card, x, y)
      this.carrying = null
      this.shown = false
      this.spec.tell(to === null ? { kind: "back", card: t.card } : { kind: "drop", card: t.card, to })
      return true
    }
    if (this.under(x, y, 24) !== t.card) {
      // Lifted off the hand, going nowhere: a change of mind.
      this.forget()
      return true
    }
    // Slid along the hand to look: the card stays up, and a tap plays it. In a tight hand the first touch is such a look.
    if (t.slid || (t.touch && this.spec.hand().tight && this.chosen !== t.card)) {
      this.chosen = t.card
      this.look(t.card, true)
      return true
    }
    this.play(t.card)
    if (t.touch) this.shown = false
    return true
  }

  /** A key in play (the shell's `keys`): left and right along the hand, up and down between rows, Enter and Space play. True: it was used. */
  key(event: { readonly key: string; readonly repeat: boolean }): boolean {
    const what = meaning(event.key)
    const cards = this.spec.cards()
    if (what === null || what === "back" || cards.length === 0) return false
    const at = this.place()
    // Its card was played or taken: the one now in its place is shown before a key does anything to it.
    const seen = this.shown && cards[at] === this.cursor
    if (what === "go") {
      // One press, one card.
      if (event.repeat || this.held) return true
      if (!seen) this.look(cards[at] as number)
      else this.play(cards[at] as number)
      return true
    }
    const hand = this.spec.hand()
    // A game with other places to go to by key takes up and down for itself where there is one row.
    if ((what === "up" || what === "down") && hand.rows === 1) return false
    const spot = (i: number) => ({ left: (hand.spots[i] as Spot).x, top: (hand.spots[i] as Spot).y, width: hand.w, height: hand.h })
    const to = !seen ? at : what === "left" ? Math.max(0, at - 1) : what === "right" ? Math.min(cards.length - 1, at + 1) : (nearest(spot(at), cards.flatMap((_, i) => (hand.spots[i]?.row === hand.spots[at]?.row ? [] : [[i, spot(i)] as const])), what) ?? at)
    this.look(cards[to] as number)
    return true
  }
  private at = 0
  /** Where the cursor's card is now; if it is gone, the card that has its place. */
  private place(): number {
    const cards = this.spec.cards()
    const i = this.cursor === null ? -1 : cards.indexOf(this.cursor)
    this.at = i >= 0 ? i : Math.max(0, Math.min(cards.length - 1, this.at))
    return this.at
  }

  /** The table has changed under the hand (another's turn, a menu, a card taken): what was held goes back. The cursor stays with its card. */
  letGo(): void {
    const t = this.held
    this.held = null
    this.forget()
    if (!t?.carried) return
    this.carrying = null
    this.spec.tell({ kind: "back", card: t.card })
  }
  private forget(): void {
    this.chosen = null
    this.shown = false
  }
  private look(card: number, asks = false): void {
    const moved = card !== this.cursor || !this.shown || asks
    this.cursor = card
    this.place()
    this.shown = true
    if (this.chosen !== null && this.chosen !== card) this.chosen = null
    if (moved) this.spec.tell({ kind: "look", card, asks })
  }
  private play(card: number): void {
    this.chosen = null
    if (this.spec.live()) this.spec.tell({ kind: this.spec.allowed(card, null) ? "play" : "no", card })
  }
}

// ─── Marks ───────────────────────────────────────────────────────────────────

/**
 * Three marks, each a shape of its own, in `ink` on `edge`: with the two 3 to 1
 * apart or more (or it throws) one of them shows on any card and any table.
 * Draw what may be played standing up as well (`fingers.up`).
 */
export function cardMarks(colors: { readonly ink: string; readonly edge: string }): {
  /** May be played: a point on top of the card, over the part of it that shows. */
  readonly playable: (pen: Pen, hand: Hand, i: number, up: number) => void
  /** Chosen, and asking to be touched again: two lines round the card, one in the other. */
  readonly chosen: (pen: Pen, hand: Hand, i: number, up: number) => void
  /** Where the keys or the finger are: a line round the card. */
  readonly cursor: (pen: Pen, hand: Hand, i: number, up: number) => void
} {
  if (contrast(colors.ink, colors.edge) < 3) throw new Error(`deck: ${colors.ink} on ${colors.edge} cannot be told apart by everyone: 3 to 1 or more`)
  const draw = (pen: Pen, width: number, points: readonly { readonly x: number; readonly y: number }[]) => {
    pen.save()
    pen.lineJoin = "round"
    for (const [color, w] of [[colors.edge, width * 2.2], [colors.ink, width]] as const) {
      pen.strokeStyle = color
      pen.lineWidth = w
      pen.beginPath()
      points.forEach((p, k) => {
        if (k === 0) pen.moveTo(p.x, p.y)
        else pen.lineTo(p.x, p.y)
      })
      pen.stroke()
    }
    pen.restore()
  }
  const line = (hand: Hand) => Math.max(2, hand.w * 0.045)
  const frame = (pen: Pen, hand: Hand, i: number, up: number, inset: number) => {
    const [a, b] = [inset / hand.w, inset / hand.h]
    draw(pen, line(hand), [[a, b], [1 - a, b], [1 - a, 1 - b], [a, 1 - b], [a, b], [1 - a, b]].map(([u, v]) => pointOn(hand, i, u as number, v as number, up)))
  }
  const point = (pen: Pen, hand: Hand, i: number, up: number) => {
    // In the middle of the strip that shows, so the next card does not hide it.
    const u = hand.step / hand.w / 2
    const [du, dv] = [0.1, (0.1 * hand.w) / hand.h]
    draw(pen, line(hand), [[u - du, 0], [u, -dv], [u + du, 0]].map(([a, b]) => pointOn(hand, i, a as number, (b as number) - dv * 0.2, up)))
  }
  return {
    playable: (pen, hand, i, up) => point(pen, hand, i, up),
    chosen: (pen, hand, i, up) => {
      frame(pen, hand, i, up, 0)
      frame(pen, hand, i, up, line(hand) * 3)
    },
    cursor: (pen, hand, i, up) => frame(pen, hand, i, up, 0),
  }
}

/** For a child who listens: "7 of moons, card 3 of 8, can be played". */
export const sayCard = (what: string, at: number, of: number, can: boolean): string => `${what}, card ${at + 1} of ${of}${can ? ", can be played" : ""}`
