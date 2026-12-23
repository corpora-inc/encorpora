// Cards on a table, and nothing of any one game: each card glides to where the
// rules have already put it, turns over on the way, is picked up under a
// finger and let go. A hand is laid out so that every card can be touched.
// Written to be cut out as `arcade/parts/card-table`: it draws nothing itself
// and makes no sound; the game gives `paint`, and is told what was touched.
//
// The rules are always ahead of the picture. The game says where every card
// belongs (`put`, `leave`) after each move; a new touch reads where a card is
// going, so a quick child never waits for one to land.

import { Spring } from "../../../../parts/fx/index.ts"

type G = CanvasRenderingContext2D

/** The middle of a card, how wide it is, how far it is turned (radians), and whether its face shows. */
export type Spot = { readonly x: number; readonly y: number; readonly w: number; readonly turn: number; readonly up: boolean }
export type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

type Sprite = {
  readonly card: number
  readonly x: Spring
  readonly y: Spring
  readonly w: Spring
  readonly turn: Spring
  /** 0 the back, 1 the face. */
  readonly face: Spring
  z: number
  wait: number
  /** Gone once it is there. */
  leaving: boolean
  to: Spot
  landed: boolean
}

export type TableSpec = {
  /** Height over width. */
  readonly ratio: number
  /** How quickly a card goes, and how much it swings: 1 is not at all. */
  readonly stiff: number
  readonly damp: number
  /** Paint one round 0, 0. `held`: under the finger. */
  readonly paint: (g: G, card: number, w: number, face: boolean, held: boolean) => void
  /** A card has come to rest. */
  readonly landed: (card: number) => void
}

export class CardTable {
  calm = false
  private readonly spec: TableSpec
  private readonly sprites = new Map<number, Sprite>()
  private top = 0
  private hand: { readonly card: number; dx: number; dy: number } | null = null
  constructor(spec: TableSpec) {
    this.spec = spec
  }

  has(card: number): boolean {
    return this.sprites.has(card)
  }
  /** On its way off the table. */
  isLeaving(card: number): boolean {
    return this.sprites.get(card)?.leaving ?? false
  }
  /** Where a card is now, for a spark or a word over it. */
  where(card: number): { readonly x: number; readonly y: number } | null {
    const s = this.sprites.get(card)
    return s ? { x: s.x.value, y: s.y.value } : null
  }
  /** Whether the rules have sent a card anywhere it has not come to yet. What a hand does to one (a drag, a hop) holds nobody up. */
  get moving(): boolean {
    for (const s of this.sprites.values()) if (!s.landed) return true
    return false
  }
  get held(): number | null {
    return this.hand?.card ?? null
  }

  /** A card belongs here now. `from`: where it comes from if it is not on the table yet. `wait`: seconds before it sets off. */
  put(card: number, to: Spot, how: { readonly from?: Spot; readonly wait?: number; readonly z?: number; readonly leave?: boolean } = {}): void {
    let s = this.sprites.get(card)
    if (!s) {
      const at = how.from ?? to
      const spring = (v: number, stiff = this.spec.stiff) => new Spring(v, stiff, this.spec.damp)
      s = { card, x: spring(at.x), y: spring(at.y), w: spring(at.w), turn: spring(at.turn), face: spring(at.up ? 1 : 0, this.spec.stiff * 0.8), z: 0, wait: 0, leaving: false, to: at, landed: true }
      this.sprites.set(card, s)
    }
    const same = s.to.x === to.x && s.to.y === to.y && s.to.w === to.w && s.to.turn === to.turn && s.to.up === to.up
    s.z = how.z ?? s.z
    s.leaving = how.leave ?? false
    if (same) {
      if (s.leaving && s.landed) this.sprites.delete(card)
      return
    }
    s.to = to
    s.landed = false
    s.wait = Math.max(s.wait, how.wait ?? 0)
  }
  /** It goes there and is not drawn any more: into another's hand, or back into the stock. Nothing if it is not on the table. */
  leave(card: number, to: Spot, wait = 0): void {
    if (this.sprites.has(card)) this.put(card, to, { wait, leave: true, z: ++this.top + 1000 })
  }
  clear(): void {
    this.sprites.clear()
    this.hand = null
  }
  /** At once: a new size of frame, or a game picked up. */
  settle(): void {
    for (const s of [...this.sprites.values()]) {
      s.wait = 0
      this.jump(s)
      if (s.leaving) this.sprites.delete(s.card)
    }
  }
  private jump(s: Sprite): void {
    s.x.jump(s.to.x)
    s.y.jump(s.to.y)
    s.w.jump(s.to.w)
    s.turn.jump(s.to.turn)
    s.face.jump(s.to.up ? 1 : 0)
    s.landed = true
  }

  // ─── The hand ──────────────────────────────────────────────────────────────

  /** Picked up where it was touched: it does not jump under the finger. */
  lift(card: number, x: number, y: number): void {
    const s = this.sprites.get(card)
    if (s) this.hand = { card, dx: s.x.value - x, dy: s.y.value - y }
  }
  /** It stays under the finger in the same frame, a little above it so that it can be seen. */
  drag(x: number, y: number, above = 0): void {
    const s = this.hand && this.sprites.get(this.hand.card)
    if (!s || !this.hand) return
    s.x.jump(x + this.hand.dx)
    s.y.jump(y + this.hand.dy - above)
  }
  /** Let go: it glides to where it belongs. */
  drop(): void {
    const s = this.hand && this.sprites.get(this.hand.card)
    this.hand = null
    if (!s) return
    for (const [spring, to] of [[s.x, s.to.x], [s.y, s.to.y]] as const) spring.goal = to
  }
  /** A knock from below: this one, not that. */
  hop(card: number, by: number): void {
    const s = this.sprites.get(card)
    if (!s || this.calm) return
    s.y.kick(-by)
  }
  /** No: a shake of the head. */
  shake(card: number, by: number): void {
    const s = this.sprites.get(card)
    if (!s || this.calm) return
    s.turn.kick(by)
  }

  // ─── Every frame ───────────────────────────────────────────────────────────

  update(dt: number): void {
    for (const s of [...this.sprites.values()]) {
      if (s.wait > 0) {
        s.wait -= dt
        if (s.wait > 0) continue
      }
      const held = this.hand?.card === s.card
      if (!held) {
        s.x.goal = s.to.x
        s.y.goal = s.to.y
        s.x.update(dt, this.calm)
        s.y.update(dt, this.calm)
      }
      s.w.goal = s.to.w
      s.turn.goal = held ? 0 : s.to.turn
      s.face.goal = s.to.up ? 1 : 0
      s.w.update(dt, this.calm)
      s.turn.update(dt, this.calm)
      s.face.update(dt, this.calm)
      if (held || s.landed) continue
      if (Math.hypot(s.x.value - s.to.x, s.y.value - s.to.y) < 2 && Math.abs(s.x.speed) + Math.abs(s.y.speed) < 60) {
        s.landed = true
        if (s.leaving) this.sprites.delete(s.card)
        this.spec.landed(s.card)
      }
    }
  }
  draw(g: G): void {
    const held = this.hand?.card
    const order = [...this.sprites.values()].sort((a, b) => (a.card === held ? 1e9 : a.z) - (b.card === held ? 1e9 : b.z))
    for (const s of order) {
      const face = Math.max(0, Math.min(1, s.face.value))
      // Half way over it is edge on.
      const thin = Math.max(0.04, Math.abs(Math.cos(face * Math.PI)))
      g.save()
      g.translate(s.x.value, s.y.value)
      g.rotate(s.turn.value)
      g.scale(thin, 1)
      this.spec.paint(g, s.card, s.w.value, face > 0.5, s.card === held)
      g.restore()
    }
  }
}

// ─── A hand of cards ─────────────────────────────────────────────────────────

export type HandSpec = {
  readonly ratio: number
  /** The widest and narrowest a card may be. */
  readonly most: number
  readonly least: number
  /** The least of each card that shows and can be touched, each way. */
  readonly touch: number
  /** How far a card that can be played stands up, as a share of its height. */
  readonly lift: number
  /** What must show of every card, from its top left, as shares of its width: where a game puts what says which card it is. */
  readonly corner: { readonly w: number; readonly h: number }
}
export type HandLayout = { readonly w: number; readonly lift: number; /** Where each lies when it is down. */ readonly spots: readonly Spot[]; /** What of each can be touched, whether it is up or down. */ readonly boxes: readonly Box[] }

/** The biggest cards that fit the room, in as few rows as that takes, with enough of each to touch. */
export function layHand(n: number, room: Box, spec: HandSpec): HandLayout {
  if (n === 0) return { w: spec.most, lift: 0, spots: [], boxes: [] }
  const plan = (w: number) => {
    const h = w * spec.ratio
    const lift = Math.max(8, h * spec.lift)
    const stepLeast = Math.max(spec.touch, w * spec.corner.w)
    const cols = Math.max(1, Math.min(n, Math.floor((room.w - w) / stepLeast) + 1))
    const rows = Math.ceil(n / cols)
    const down = Math.max(spec.touch, w * spec.corner.h) + lift
    return { w, h, lift, rows, down, tall: h + lift + (rows - 1) * down }
  }
  // Six to a row while that leaves a card worth looking at; then as many rows as make it bigger.
  const biggest = (least: number, rows: number) => {
    let p = plan(spec.most)
    for (let w = spec.most; w > least && (p.tall > room.h || p.w > room.w || p.rows > rows); w -= 2) p = plan(Math.max(least, w - 2))
    return p
  }
  const few = biggest(spec.least, Math.ceil(n / 6))
  const p = few.w >= spec.least * 1.25 && few.tall <= room.h ? few : biggest(spec.least, n)
  const { w, h, lift, rows, down } = p
  const spots: Spot[] = []
  const boxes: Box[] = []
  const top = room.y + Math.max(0, (room.h - p.tall) / 2) + lift
  for (let r = 0; r < rows; r++) {
    // The fuller rows in front.
    const k = Math.floor(n / rows) + (r >= rows - (n % rows) ? 1 : 0)
    const step = k > 1 ? Math.min(w + 8, (room.w - w) / (k - 1)) : 0
    const x0 = room.x + room.w / 2 - (step * (k - 1)) / 2
    const y = top + r * down + h / 2
    for (let c = 0; c < k; c++) {
      const off = c - (k - 1) / 2
      const turn = rows === 1 ? off * 0.012 : 0
      // A little of a fan's arc, where there is room for it.
      const arc = rows === 1 && k > 1 ? (off / ((k - 1) / 2)) ** 2 * Math.min(8, Math.max(0, (room.h - p.tall) / 2)) : 0
      const x = x0 + c * step
      spots.push({ x, y: y + arc, w, turn, up: true })
      boxes.push({ x: x - w / 2, y: y - h / 2 - (r === 0 ? lift : 0), w: c === k - 1 ? w : Math.min(w, step), h: r === rows - 1 ? h + (r === 0 ? lift : 0) : down - (r === 0 ? 0 : lift) })
    }
  }
  return { w, lift, spots, boxes }
}

export const inside = (b: Box, x: number, y: number, by = 0): boolean => x >= b.x - by && x <= b.x + b.w + by && y >= b.y - by && y <= b.y + b.h + by
/** The one under the finger: the last laid, where two are; the nearest, just beside them. `-1`: none. */
export function touched(boxes: readonly Box[], x: number, y: number): number {
  const hit = boxes.findLastIndex((b) => inside(b, x, y))
  if (hit >= 0) return hit
  let best = -1
  let near = 10
  boxes.forEach((b, i) => {
    const far = Math.hypot(Math.max(b.x - x, 0, x - b.x - b.w), Math.max(b.y - y, 0, y - b.y - b.h))
    if (far < near) {
      near = far
      best = i
    }
  })
  return best
}
