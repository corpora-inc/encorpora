// Swipes with one thumb (or a mouse), taps, and keys. A swipe fires as soon
// as the finger has moved far enough, not on lifting it, and then it is spent:
// one swipe is one move, however long. A thumb that stays down can swipe again
// once it has rested, or by turning back. A tap jumps.

import type { Action } from "../sim/physics.ts"

export type Controls = {
  /** Every frame of a run: a thumb that rests is answered when it must be. */
  step(): void
  /** Stop following any finger (a screen changed). */
  release(): void
  /** Last input was a key: hints show keys, not fingers. */
  readonly lastWasKey: boolean
}

/** Milliseconds within `STILL` pixels of one place: the thumb has rested, and may swipe again. */
const REST = 150
const STILL = 5
/** A second swipe without lifting is quick: this far, in screens' thresholds, within this long. A slow drag is still the first. */
const QUICK = 160
/**
 * A finger down this long, milliseconds, and still, is a slow press. With a
 * hedge a jump clears from here it jumps now. With nothing to jump it may yet
 * be a swipe: it is only seen (`held`), and jumps when lifted.
 */
const HOLD = 180
/** Down this long and still at the last moment the hedge can be cleared: a swipe would come too late. */
const LAST = 120
/** Pixels a resting thumb trembles. */
const TREMBLE = 6
/** A flick this long, pixels, goes where it points; shorter is a tap. */
const FLICK = 11

const opposite: Record<Action, Action> = { left: "right", right: "left", jump: "slide", slide: "jump" }

/** The longer axis wins; sideways a little favoured, it is the common move. */
const pointing = (dx: number, dy: number): Action => (Math.abs(dx) * 1.15 >= Math.abs(dy) ? (dx < 0 ? "left" : "right") : dy < 0 ? "jump" : "slide")

/** How far `dx`, `dy` goes along a move's own direction. */
const along = (action: Action, dx: number, dy: number): number => (action === "left" ? -dx : action === "right" ? dx : action === "jump" ? -dy : dy)

export function createControls(target: HTMLElement, active: () => boolean, send: (action: Action) => void, clock: () => number = () => performance.now(), jump: () => "good" | "last" | null = () => null, held: () => void = () => {}): Controls {
  let id: number | null = null
  // Where this swipe began.
  let sx = 0
  let sy = 0
  /** When it came down, how far it has strayed from there, and whether it has been seen to rest. */
  let since = 0
  let strayed = 0
  let seen = false
  // Where the thumb last came to, and when it got there: rest is measured from here.
  let ax = 0
  let ay = 0
  let at = 0
  /** It has rested since its last move. */
  let rested = false
  /** Where it has been in the last moment. */
  let trail: { x: number; y: number; t: number }[] = []
  /** What this swipe did, until the finger rests or turns back. */
  let spent: Action | null = null
  /** The furthest point along `spent`: turning back is measured from here. */
  let fx = 0
  let fy = 0
  let fired = false
  let lastWasKey = false

  const threshold = () => Math.max(18, Math.min(28, Math.min(window.innerWidth, window.innerHeight) * 0.045))

  target.addEventListener("pointerdown", (event) => {
    if (!active()) return
    if (event.pointerType === "mouse" && event.button !== 0) return
    lastWasKey = false
    id = event.pointerId
    sx = ax = event.clientX
    sy = ay = event.clientY
    at = since = clock()
    strayed = 0
    seen = false
    trail = []
    rested = false
    spent = null
    fired = false
    try {
      target.setPointerCapture(event.pointerId)
    } catch (error) {
      console.warn("[foldfox] pointer capture refused", error)
    }
  })

  const fire = (action: Action, x: number, y: number) => {
    send(action)
    fired = true
    spent = action
    rested = false
    trail = []
    fx = ax = x
    fy = ay = y
    at = clock()
  }

  target.addEventListener("pointermove", (event) => {
    if (event.pointerId !== id || !active()) return
    const x = event.clientX
    const y = event.clientY
    const now = clock()
    const t = threshold()
    strayed = Math.max(strayed, Math.hypot(x - sx, y - sy))
    if (!spent) {
      if (Math.abs(x - sx) >= t || Math.abs(y - sy) >= t) fire(pointing(x - sx, y - sy), x, y)
      return
    }
    // This swipe is spent, however slowly or far it goes on.
    if (now - at >= REST) rested = true
    if (Math.hypot(x - ax, y - ay) > STILL) {
      ax = x
      ay = y
      at = now
    }
    trail.push({ x, y, t: now })
    while (trail.length > 1 && now - (trail[0] as { t: number }).t > QUICK) trail.shift()
    const was = trail[0] as { x: number; y: number }
    if (rested && (Math.abs(x - was.x) >= t || Math.abs(y - was.y) >= t)) {
      fire(pointing(x - was.x, y - was.y), x, y)
      return
    }
    // Turning back is a new move: measured from the furthest it went.
    if (along(spent, x - fx, y - fy) > 0) {
      fx = x
      fy = y
    } else if (along(opposite[spent], x - fx, y - fy) >= t * 1.8) fire(opposite[spent], x, y)
  })

  target.addEventListener("pointerup", (event) => {
    if (event.pointerId !== id) return
    id = null
    if (!active() || fired) return
    const dx = event.clientX - sx
    const dy = event.clientY - sy
    send(Math.hypot(dx, dy) >= FLICK ? pointing(dx, dy) : "jump")
  })
  target.addEventListener("pointercancel", (event) => {
    if (event.pointerId === id) id = null
  })

  window.addEventListener("keydown", (event) => {
    if (!active() || event.repeat) return
    const key = event.key
    let action: Action | null = null
    if (key === "ArrowLeft" || key === "a" || key === "A") action = "left"
    else if (key === "ArrowRight" || key === "d" || key === "D") action = "right"
    else if (key === "ArrowUp" || key === "w" || key === "W" || key === " ") action = "jump"
    else if (key === "ArrowDown" || key === "s" || key === "S") action = "slide"
    if (!action) return
    event.preventDefault()
    lastWasKey = true
    send(action)
  })

  return {
    step() {
      if (id === null || fired || strayed > TREMBLE || !active()) return
      const down = clock() - since
      const now = jump()
      if ((now === "last" && down >= LAST) || (now !== null && down >= HOLD)) {
        send("jump")
        // The press has had its answer, and gets no other: the next jump is another press. A swipe from here is its own.
        fired = true
      } else if (down >= HOLD && !seen) {
        seen = true
        held()
      }
    },
    release() {
      id = null
    },
    get lastWasKey() {
      return lastWasKey
    },
  }
}
