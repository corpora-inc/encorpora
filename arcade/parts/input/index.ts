// What the child's hands do, as one stream: a finger, a mouse and the
// keyboard say the same things. Nothing gets through while the host holds the
// game, once time is up, or while the game says it is not listening.
//
//   press     the moment of touch: answer here, on the press
//   move      while down
//   release   with how it ended: a tap, a swipe one way, or a drag
//   hold      down in one place for HOLD_S, still down
//   hover     a mouse that is not down
//   cancel    the touch was taken away (a pause, a turn of the phone): put it back
//   key       a key, by what it means; `raw` for letters of the game's own

import type { Arcade } from "../../kit/src/index.ts"

export type Way = "left" | "right" | "up" | "down"
export type By = "touch" | "mouse"
/** Places are in CSS pixels from the element's top left. */
export type Act =
  | { readonly kind: "press"; readonly id: number; readonly x: number; readonly y: number; readonly by: By }
  | { readonly kind: "move"; readonly id: number; readonly x: number; readonly y: number; readonly dx: number; readonly dy: number; readonly by: By }
  | { readonly kind: "release"; readonly id: number; readonly x: number; readonly y: number; readonly dx: number; readonly dy: number; readonly by: By; readonly as: "tap" | "drag" | Way }
  | { readonly kind: "hold"; readonly id: number; readonly x: number; readonly y: number; readonly by: By }
  | { readonly kind: "hover"; readonly x: number; readonly y: number }
  | { readonly kind: "cancel"; readonly id: number }

/** A finger wanders this far and it is still a tap: a six-year-old's does. */
export const TAP_PX = 14
/** A swipe is at least this long, this quick, and mostly one way. */
export const SWIPE_PX = 26
export const SWIPE_S = 0.45
export const HOLD_S = 0.38

type Touch = { readonly id: number; readonly by: By; readonly x0: number; readonly y0: number; x: number; y: number; readonly at: number; far: number; held: number; told: boolean }

/** The gestures without the page: feed it touches, read acts. `Hands` below feeds it from an element. */
export class Gestures {
  private readonly touches = new Map<number, Touch>()
  private readonly tell: (act: Act) => void
  constructor(tell: (act: Act) => void) {
    this.tell = tell
  }
  get down(): number {
    return this.touches.size
  }
  press(id: number, x: number, y: number, by: By, now: number): void {
    this.touches.set(id, { id, by, x0: x, y0: y, x, y, at: now, far: 0, held: 0, told: false })
    this.tell({ kind: "press", id, x, y, by })
  }
  move(id: number, x: number, y: number): void {
    const t = this.touches.get(id)
    if (!t) return
    t.x = x
    t.y = y
    t.far = Math.max(t.far, Math.hypot(x - t.x0, y - t.y0))
    this.tell({ kind: "move", id, x, y, dx: x - t.x0, dy: y - t.y0, by: t.by })
  }
  release(id: number, x: number, y: number, now: number): void {
    const t = this.touches.get(id)
    if (!t) return
    this.touches.delete(id)
    const dx = x - t.x0
    const dy = y - t.y0
    const far = Math.max(t.far, Math.hypot(dx, dy))
    const long = Math.max(Math.abs(dx), Math.abs(dy))
    const as = far <= TAP_PX ? "tap" : long >= SWIPE_PX && now - t.at <= SWIPE_S && long > 1.4 * Math.min(Math.abs(dx), Math.abs(dy)) ? wayOf(dx, dy) : "drag"
    this.tell({ kind: "release", id, x, y, dx, dy, by: t.by, as })
  }
  /** Everything down is let go of, and nothing it was doing is done. */
  cancel(id?: number): void {
    for (const t of [...this.touches.values()]) {
      if (id !== undefined && t.id !== id) continue
      this.touches.delete(t.id)
      this.tell({ kind: "cancel", id: t.id })
    }
  }
  /** From the loop, so a hold is measured in play time. */
  update(dt: number): void {
    for (const t of this.touches.values()) {
      t.held += dt
      if (t.told || t.held < HOLD_S || t.far > TAP_PX) continue
      t.told = true
      this.tell({ kind: "hold", id: t.id, x: t.x, y: t.y, by: t.by })
    }
  }
}
const wayOf = (dx: number, dy: number): Way => (Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up")

/** Listen to an element. Returns the gestures: call `update` from the loop where the game uses `hold`. */
export function listen(arcade: Arcade, el: HTMLElement, tell: (act: Act) => void, options: { /** Keep a drag that leaves the element. Leave it off where the first press may change the screen. */ readonly capture?: boolean } = {}): Gestures {
  const gestures = new Gestures(tell)
  const deaf = () => arcade.over || arcade.paused
  const at = (event: PointerEvent): [number, number] => {
    const r = el.getBoundingClientRect()
    return [event.clientX - r.left, event.clientY - r.top]
  }
  el.addEventListener("pointerdown", (event) => {
    if (deaf() || (event.pointerType === "mouse" && event.button !== 0)) return
    if (options.capture) {
      try {
        el.setPointerCapture(event.pointerId)
      } catch (error) {
        console.warn("pointer capture was refused: a drag ends at the edge", error)
      }
    }
    gestures.press(event.pointerId, ...at(event), event.pointerType === "mouse" ? "mouse" : "touch", event.timeStamp / 1000)
  })
  el.addEventListener("pointermove", (event) => {
    if (deaf()) return
    const [x, y] = at(event)
    if (event.pointerType === "mouse" && event.buttons === 0) {
      // Let go outside the frame, where nobody heard it: what was being dragged is put back.
      gestures.cancel(event.pointerId)
      tell({ kind: "hover", x, y })
    }
    else gestures.move(event.pointerId, x, y)
  })
  el.addEventListener("pointerup", (event) => {
    if (!deaf()) gestures.release(event.pointerId, ...at(event), event.timeStamp / 1000)
  })
  el.addEventListener("pointercancel", (event) => gestures.cancel(event.pointerId))
  for (const event of ["pause", "time-up"] as const) arcade.on(event, () => gestures.cancel())
  return gestures
}

// ─── Keys ────────────────────────────────────────────────────────────────────

/** What a key means, by its name; `null`: nothing here. Arrows and WASD, Space and Enter, Escape. */
export function meaning(key: string): Way | "go" | "back" | null {
  return MEANING[key.length === 1 ? key.toLowerCase() : key] ?? null
}
const MEANING: Readonly<Record<string, Way | "go" | "back">> = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down", a: "left", d: "right", w: "up", s: "down", " ": "go", Enter: "go", Escape: "back" }

/** Which ways are held down now, by keys or by buttons on screen: for steering. Held keys are let go when the page or the host takes them. */
export class Held {
  private readonly down = new Set<string>()
  press(key: string): void {
    this.down.add(key)
  }
  release(key: string): void {
    this.down.delete(key)
  }
  clear(): void {
    this.down.clear()
  }
  has(what: Way | "go"): boolean {
    for (const key of this.down) if (key === what || meaning(key) === what) return true
    return false
  }
  /** -1, 0 or 1 each way: both at once is neither. */
  get steer(): { readonly x: number; readonly y: number } {
    return { x: Number(this.has("right")) - Number(this.has("left")), y: Number(this.has("down")) - Number(this.has("up")) }
  }
}

// ─── A press meant for the screen before ─────────────────────────────────────

/** For this long after a new screen, a second press in the same place was meant for the last one; and so is each that follows it as closely, up to `SETTLE_MOST_MS`. */
export const SETTLE_MS = 450
/** Tapping that goes on through a new screen is refused no longer than this after it came: a child whose button does nothing taps faster. */
export const SETTLE_MOST_MS = 1200
/** How near is the same place. */
export const SAME_PX = 48

/**
 * One press, one act. A finger that is still tapping, or a key still down, as
 * a new screen comes up does nothing on it. `Shell` has one and feeds it from
 * the page; a game with screens of its own does the same. Times in
 * milliseconds. Each says true when the press must do nothing. `id` is the
 * pointer's: a child has two thumbs.
 */
export class Settle {
  private came = Number.NEGATIVE_INFINITY
  /** Where the last screen was being pressed. */
  private marks: readonly { readonly x: number; readonly y: number }[] = []
  private recent: { readonly x: number; readonly y: number; readonly at: number }[] = []
  private keyAt = Number.NEGATIVE_INFINITY
  private pressAt = Number.NEGATIVE_INFINITY
  /** Tapping went on as the screen came: each tap that follows the last this closely is still for what was there before. */
  private keysOn = false
  private tapsOn = false
  /** Out of play: a tap anywhere was meant for the play, not only one where the last fell. */
  private anywhere = false
  /** How long after the screen came tapping that goes on is refused. */
  private most = SETTLE_MOST_MS
  private readonly down = new Set<number>()
  private readonly fell = new Set<number>()
  private lastId = 0

  /** A screen, a card or a sheet is in front, with something on it to be read. `fromPlay`: it covers the play, where a tap may fall anywhere. */
  turned(now: number, fromPlay = false): void {
    this.came = now
    this.most = SETTLE_MOST_MS
    this.anywhere = fromPlay
    this.keysOn = now - this.keyAt < SETTLE_MS
    this.tapsOn = now - this.pressAt < SETTLE_MS
    // The last press of all, however long ago, and any other of a moment ago.
    this.marks = this.recent.filter((p, i) => i === this.recent.length - 1 || now - p.at < SETTLE_MS)
    this.letGo()
  }
  /**
   * Play is in front. A finger already down pressed what was there before; but
   * the next one is the child's first move, wherever and however soon it comes.
   */
  began(): void {
    this.came = Number.NEGATIVE_INFINITY
    this.keysOn = this.tapsOn = false
    this.letGo()
  }
  /** Play is in front, and the game asked for the wait: a second press in the same place falls for `SETTLE_MS`, and not a moment more. */
  beganSettled(now: number): void {
    this.turned(now)
    this.most = SETTLE_MS
  }
  /** The fingers that are down pressed the last screen, however late they lift. */
  private letGo(): void {
    for (const id of this.down) this.fell.add(id)
  }
  /** A finger or the mouse comes down. */
  press(x: number, y: number, now: number, id = 0): boolean {
    for (const old of this.fell) if (!this.down.has(old)) this.fell.delete(old)
    this.fell.delete(id)
    this.down.add(id)
    this.lastId = id
    const on = this.tapsOn && now - this.came < this.most && now - this.pressAt < SETTLE_MS
    this.pressAt = now
    if ((on || now - this.came < SETTLE_MS) && (this.anywhere || this.marks.some((p) => Math.hypot(x - p.x, y - p.y) <= SAME_PX))) {
      this.fell.add(id)
      return true
    }
    this.tapsOn = false
    this.recent = [...this.recent.filter((p) => now - p.at < 2 * SETTLE_MS), { x, y, at: now }]
    return false
  }
  release(id = 0): void {
    this.down.delete(id)
  }
  /** The click that follows a press. Keys and scripts click with none: ask only of a click with a `detail`. */
  click(id = this.lastId): boolean {
    return this.fell.has(id)
  }
  /** Space or Enter. A held one never acts again; one tapped again as the screen came up was for the last. */
  key(repeat: boolean, now: number): boolean {
    if (repeat) return true
    const falls = this.keysOn && now - this.came < this.most && (now - this.came < SETTLE_MS || now - this.keyAt < SETTLE_MS)
    this.keyAt = now
    if (!falls) this.keysOn = false
    return falls
  }
  /** It comes up. A browser presses a button with Space only then. */
  keyUp(now: number): void {
    if (now - this.came < SETTLE_MS || (this.keysOn && now - this.came < this.most && now - this.keyAt < SETTLE_MS)) return
    this.keyAt = now
    this.keysOn = false
  }
}

// ─── A moment early, a moment late ───────────────────────────────────────────

/**
 * The hand is a little early or a little late; the game is not strict about
 * it. `early.press("jump")` when the button goes down, `early.take("jump")`
 * on every step that could jump: a press made up to `seconds` before still
 * counts, once. For the other way round, `late.press("ground")` on every step
 * on the ground, and `late.take("ground")` when the jump is pressed.
 */
export class Grace<K extends string> {
  private readonly left = new Map<K, number>()
  private readonly seconds: number
  constructor(seconds: number) {
    this.seconds = seconds
  }
  press(what: K): void {
    this.left.set(what, this.seconds)
  }
  has(what: K): boolean {
    return this.left.has(what)
  }
  take(what: K): boolean {
    return this.left.delete(what)
  }
  clear(): void {
    this.left.clear()
  }
  /** Every step, after the rules have looked. */
  update(dt: number): void {
    for (const [what, left] of this.left) {
      if (left - dt <= 1e-9) this.left.delete(what)
      else this.left.set(what, left - dt)
    }
  }
}

// ─── From button to button ───────────────────────────────────────────────────

export type Spot = { readonly left: number; readonly top: number; readonly width: number; readonly height: number }

/** The arrows on a menu: the nearest that way, `null` for none. What lies straight ahead is nearer than what lies aside. */
export function nearest<T>(from: Spot, list: readonly (readonly [T, Spot])[], way: Way): T | null {
  const dx = way === "right" ? 1 : way === "left" ? -1 : 0
  const dy = way === "down" ? 1 : way === "up" ? -1 : 0
  let best: T | null = null
  let cost = Number.POSITIVE_INFINITY
  for (const [one, r] of list) {
    const x = r.left + r.width / 2 - from.left - from.width / 2
    const y = r.top + r.height / 2 - from.top - from.height / 2
    const along = x * dx + y * dy
    if (along < 8) continue
    const c = along + (Math.abs(x * dy) + Math.abs(y * dx)) * 2.2
    if (c < cost) {
      cost = c
      best = one
    }
  }
  return best
}
