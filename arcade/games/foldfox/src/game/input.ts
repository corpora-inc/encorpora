// Swipes with one thumb (or a mouse), taps, and keys. A swipe fires as soon
// as the finger has moved far enough, not on lifting it, and then it is spent:
// one swipe is one move, however long. A thumb that stays down can swipe again
// once it has rested, or by turning back. A tap jumps.

import type { Action } from "../sim/physics.ts"

export type Controls = {
  /** Stop following any finger (a screen changed). */
  release(): void
  /** Last input was a key: hints show keys, not fingers. */
  readonly lastWasKey: boolean
}

/** Milliseconds nearly still that end one swipe and let the next begin. */
const REST = 110
/** Less than this between two samples, pixels, is resting. */
const STILL = 2.5
/** A finger lifted within this long, milliseconds, was a tap or a flick. */
const TAP = 350
/** A flick this long, pixels, goes where it points; shorter is a tap. */
const FLICK = 11

const opposite: Record<Action, Action> = { left: "right", right: "left", jump: "slide", slide: "jump" }

/** The longer axis wins; sideways a little favoured, it is the common move. */
const pointing = (dx: number, dy: number): Action => (Math.abs(dx) * 1.15 >= Math.abs(dy) ? (dx < 0 ? "left" : "right") : dy < 0 ? "jump" : "slide")

/** How far `dx`, `dy` goes along a move's own direction. */
const along = (action: Action, dx: number, dy: number): number => (action === "left" ? -dx : action === "right" ? dx : action === "jump" ? -dy : dy)

export function createControls(target: HTMLElement, active: () => boolean, send: (action: Action) => void, clock: () => number = () => performance.now()): Controls {
  let id: number | null = null
  // Where this swipe began, and when the finger came down.
  let sx = 0
  let sy = 0
  let st = 0
  // The last sample, and when the finger last really moved.
  let lx = 0
  let ly = 0
  let movedAt = 0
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
    sx = lx = event.clientX
    sy = ly = event.clientY
    st = movedAt = clock()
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
    sx = fx = x
    sy = fy = y
  }

  target.addEventListener("pointermove", (event) => {
    if (event.pointerId !== id || !active()) return
    const x = event.clientX
    const y = event.clientY
    const now = clock()
    const t = threshold()
    // The end of a slow swipe creeps: only a real rest lets the next one begin.
    if (spent && now - movedAt >= REST) {
      spent = null
      sx = lx
      sy = ly
    }
    if (Math.hypot(x - lx, y - ly) > STILL) movedAt = now
    lx = x
    ly = y
    if (spent) {
      if (along(spent, x - fx, y - fy) > 0) {
        fx = x
        fy = y
      } else if (along(opposite[spent], x - fx, y - fy) >= t * 1.8) fire(opposite[spent], x, y)
      return
    }
    if (Math.abs(x - sx) < t && Math.abs(y - sy) < t) return
    fire(pointing(x - sx, y - sy), x, y)
  })

  target.addEventListener("pointerup", (event) => {
    if (event.pointerId !== id) return
    id = null
    if (!active() || fired || clock() - st >= TAP) return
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
    release() {
      id = null
    },
    get lastWasKey() {
      return lastWasKey
    },
  }
}
