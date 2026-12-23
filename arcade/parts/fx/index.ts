// What makes a thing feel alive: springs, tweens, a shake, bits that fly,
// numbers that pop. All of it honours reduced motion (`calm`): it settles at
// once, or comes small. No look of its own: a game draws every bit.
//
//   `ease`, `Tween`, `Spring`, `Squash`   motion
//   `Shake`                              the camera's
//   `Particles`                          pooled: a busy screen makes no garbage
//   `Pops`                               numbers and words that rise

type G = CanvasRenderingContext2D

// ─── Motion ──────────────────────────────────────────────────────────────────

/** 0 to 1 in, 0 to 1 out (`over` goes past and comes back). */
export const ease = {
  in: (t: number) => t * t,
  out: (t: number) => 1 - (1 - t) ** 2,
  inOut: (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2),
  /** `by`: how far past. 1.2 is a hop, 2.5 a cartoon. The ends are exact: the sum at 0 comes a hair under 0, and a canvas refuses a size below 0. */
  over: (t: number, by = 1.7) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + (by + 1) * (t - 1) ** 3 + by * (t - 1) ** 2),
} as const

/** From one value to another in a time. A new `to` starts from where it is. */
export class Tween {
  value: number
  private from: number
  private goal: number
  private t = 1
  private seconds = 1
  private curve: (t: number) => number = ease.inOut
  constructor(value: number) {
    this.value = this.from = this.goal = value
  }
  to(goal: number, seconds: number, curve: (t: number) => number = ease.inOut): void {
    this.from = this.value
    this.goal = goal
    this.seconds = seconds
    this.curve = curve
    this.t = seconds > 0 ? 0 : 1
    if (this.t === 1) this.value = goal
  }
  get done(): boolean {
    return this.t >= 1
  }
  update(dt: number): number {
    if (this.t < 1) {
      this.t = Math.min(1, this.t + dt / this.seconds)
      this.value = this.t === 1 ? this.goal : this.from + (this.goal - this.from) * this.curve(this.t)
    }
    return this.value
  }
}

/** Pulled to `goal`, with weight. `stiff` 60 (slow) to 600 (snappy); `damp` 0.3 wobbles, 1 does not. Steady at any frame rate. */
export class Spring {
  value: number
  goal: number
  speed = 0
  private readonly stiff: number
  private readonly damp: number
  constructor(value: number, stiff: number, damp: number) {
    this.value = this.goal = value
    this.stiff = stiff
    this.damp = damp
  }
  /** Knock it. */
  kick(speed: number): void {
    this.speed += speed
  }
  /** There at once: for reduced motion, or a new screen. */
  jump(value: number): void {
    this.value = this.goal = value
    this.speed = 0
  }
  get still(): boolean {
    return Math.abs(this.speed) < 1e-3 && Math.abs(this.goal - this.value) < 1e-3
  }
  update(dt: number, calm = false): number {
    if (calm) {
      this.jump(this.goal)
      return this.value
    }
    const h = 1 / 240
    for (let left = Math.min(dt, 0.1); left > 1e-9; left -= h) {
      const s = Math.min(h, left)
      this.speed += (this.stiff * (this.goal - this.value) - 2 * this.damp * Math.sqrt(this.stiff) * this.speed) * s
      this.value += this.speed * s
    }
    return this.value
  }
}

/** Squash and stretch: as much wider as it is shorter, so it keeps its weight. `hit(0.4)` as it lands, `hit(-0.3)` as it leaps. */
export class Squash {
  private readonly spring: Spring
  constructor(stiff: number, damp: number) {
    this.spring = new Spring(0, stiff, damp)
  }
  hit(amount: number): void {
    this.spring.value += amount
  }
  update(dt: number, calm = false): void {
    this.spring.update(dt, calm)
  }
  get x(): number {
    return 1 / this.y
  }
  get y(): number {
    return 1 - Math.max(-0.6, Math.min(0.6, this.spring.value))
  }
}

/** The camera's shake, by how bad it was (0 to 1): small ones add up, and it fades by itself. None at all with reduced motion. */
export class Shake {
  /** Added to the drawing: `most` pixels, and `turn` radians. */
  x = 0
  y = 0
  turn = 0
  private trauma = 0
  private t = 0
  private readonly most: number
  private readonly turnMost: number
  private readonly fade: number
  constructor(spec: { readonly most: number; readonly turn: number; /** Seconds from the worst to nothing. */ readonly fade: number }) {
    this.most = spec.most
    this.turnMost = spec.turn
    this.fade = spec.fade
  }
  add(trauma: number): void {
    this.trauma = Math.min(1, this.trauma + trauma)
  }
  update(dt: number, calm = false): void {
    this.t += dt
    this.trauma = calm ? 0 : Math.max(0, this.trauma - dt / this.fade)
    const k = this.trauma ** 2
    const wave = (a: number, b: number) => (Math.sin(this.t * a) + Math.sin(this.t * b)) / 2
    this.x = k * this.most * wave(61, 97)
    this.y = k * this.most * wave(73, 109)
    this.turn = k * this.turnMost * wave(53, 83)
  }
}

// ─── Bits ────────────────────────────────────────────────────────────────────

export type Bit = { x: number; y: number; vx: number; vy: number; age: number; life: number; /** Its size. */ r: number; turn: number; spin: number; color: string }
/** One kind of bit: how it moves, and how it is drawn. */
export type BitKind = {
  /** One is picked for each. */
  readonly colors: readonly string[]
  /** Down, in pixels a second a second; below 0 it rises. */
  readonly gravity: number
  /** The share of its speed lost in a second, about, each way: 0 none. */
  readonly drag: { readonly x: number; readonly y: number }
  /** Any other way it moves. */
  readonly move?: (b: Bit, dt: number) => void
  /** Draw it round 0, 0, moved there but not turned. `t`: its age, 0 to 1. */
  readonly draw: (g: G, b: Readonly<Bit>, t: number) => void
}

export class Particles<K extends string> {
  /** 1: all of them; less on a slow device (the governor's `effects`). */
  budget = 1
  /** Reduced motion: fewer (`many` says how many). */
  calm = false
  /** Flying now. */
  live = 0
  private readonly kinds: Readonly<Record<K, BitKind>>
  private readonly pool: (Bit & { on: boolean; kind: K })[]
  private next = 0
  constructor(kinds: Readonly<Record<K, BitKind>>, most: number) {
    this.kinds = kinds
    const any = Object.keys(kinds)[0] as K
    this.pool = Array.from({ length: most }, () => ({ on: false, kind: any, x: 0, y: 0, vx: 0, vy: 0, age: 0, life: 1, r: 1, turn: 0, spin: 0, color: "" }))
  }

  /** How many to make of `n`: fewer on a slow device, `calm` of them with reduced motion. */
  many(n: number, calm: number): number {
    return Math.round((this.calm ? calm : n) * this.budget)
  }
  /** The oldest makes way when all are flying. */
  add(kind: K, x: number, y: number, vx: number, vy: number, life: number, r: number): Bit {
    const b = this.pool[this.next] as Bit & { on: boolean; kind: K }
    this.next = (this.next + 1) % this.pool.length
    const { colors } = this.kinds[kind]
    b.on = true
    b.kind = kind
    b.x = x
    b.y = y
    b.vx = vx
    b.vy = vy
    b.age = 0
    b.life = life
    b.r = r
    b.turn = Math.random() * 6.28
    b.spin = (Math.random() - 0.5) * 6
    b.color = colors[Math.floor(Math.random() * colors.length)] as string
    return b
  }
  update(dt: number): void {
    this.live = 0
    for (const b of this.pool) {
      if (!b.on) continue
      b.age += dt
      if (b.age >= b.life) {
        b.on = false
        continue
      }
      this.live += 1
      b.x += b.vx * dt
      b.y += b.vy * dt
      b.turn += b.spin * dt
      const k = this.kinds[b.kind]
      b.vx *= Math.max(0, 1 - k.drag.x * dt)
      b.vy = b.vy * Math.max(0, 1 - k.drag.y * dt) + k.gravity * dt
      k.move?.(b, dt)
    }
  }
  /** In quickly, out slowly. */
  draw(g: G, alpha: (t: number) => number = (t) => Math.min(1, t < 0.1 ? t * 10 : (1 - t) * 2.4)): void {
    for (const b of this.pool) {
      if (!b.on) continue
      const t = b.age / b.life
      g.globalAlpha = alpha(t)
      g.save()
      g.translate(b.x, b.y)
      this.kinds[b.kind].draw(g, b, t)
      g.restore()
    }
    g.globalAlpha = 1
  }
  clear(): void {
    for (const b of this.pool) b.on = false
    this.live = 0
  }
}

// ─── Numbers and words ───────────────────────────────────────────────────────

export type PopStyle = {
  /** The font without its size: "900 {px} ui-rounded, sans-serif". */
  readonly font: string
  readonly fill: string
  readonly edge: string
  /** The edge's width, as a share of the size. */
  readonly edgeWidth: number
}
type Pop = { text: string; x: number; y: number; t: number; life: number; size: number; big: boolean; key: string; style: PopStyle }

/** "+3" over the thing that gave it. A big one is a headline: one at a time, so a second waits for the first to start fading. */
export class Pops {
  private list: Pop[] = []
  calm = false

  /** One with a key replaces the last of its key, so a count that climbs never piles up. */
  add(text: string, x: number, y: number, size: number, style: PopStyle, more: { readonly big?: boolean; readonly key?: string; readonly life?: number } = {}): void {
    const { big = false, key = "" } = more
    if (key) this.list = this.list.filter((p) => p.key !== key)
    let wait = 0
    if (big) for (const p of this.list) if (p.big) wait = Math.max(wait, p.life * 0.7 - p.t)
    if (this.list.length > 23) this.list.shift()
    this.list.push({ text, x, y, t: -wait, life: more.life ?? (big ? 1.3 : 0.95), size, big, key, style })
  }
  update(dt: number): void {
    for (const p of this.list) p.t += dt
    this.list = this.list.filter((p) => p.t < p.life)
  }
  get showing(): number {
    return this.list.length
  }
  clear(): void {
    this.list = []
  }
  /** Kept inside `width`, and below `top`: never off the edge of a phone. */
  draw(g: G, width: number, top = 0): void {
    g.textAlign = "center"
    g.textBaseline = "middle"
    g.lineJoin = "round"
    for (const p of this.list) {
      if (p.t < 0) continue
      const t = p.t / p.life
      const swell = this.calm ? 1 : p.big ? 0.6 + 0.55 * Math.min(1, t * 6) - 0.15 * Math.max(0, t - 0.2) : 0.7 + 0.3 * ease.over(Math.min(1, t * 6))
      let px = p.size * swell
      g.font = p.style.font.replace("{px}", `${px}px`)
      const room = width - 8
      const wide = g.measureText(p.text).width
      if (wide > room) {
        px *= room / wide
        g.font = p.style.font.replace("{px}", `${px}px`)
      }
      const half = Math.min(wide, room) / 2
      const x = Math.max(half + 4, Math.min(width - half - 4, p.x))
      const y = Math.max(top + px / 2, p.y - (this.calm ? 0 : t * p.size * (p.big ? 0.8 : 1.6)))
      g.globalAlpha = t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1
      if (p.style.edgeWidth > 0) {
        g.lineWidth = px * p.style.edgeWidth
        g.strokeStyle = p.style.edge
        g.strokeText(p.text, x, y)
      }
      g.fillStyle = p.style.fill
      g.fillText(p.text, x, y)
    }
    g.globalAlpha = 1
  }
}
