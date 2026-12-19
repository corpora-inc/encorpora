// Swipes with one thumb (or a mouse), taps, and keys. A swipe fires as soon
// as the finger has moved far enough, not on lifting it, and a long drag can
// fire again (two lanes in one stroke). A tap jumps.

import type { Action } from "../sim/physics.ts"

export type Controls = {
  /** Stop following any finger (a screen changed). */
  release(): void
  /** Last input was a key: hints show keys, not fingers. */
  readonly lastWasKey: boolean
}

export function createControls(target: HTMLElement, active: () => boolean, send: (action: Action) => void): Controls {
  let id: number | null = null
  let sx = 0
  let sy = 0
  let st = 0
  let fired = false
  let lastWasKey = false

  const threshold = () => Math.max(18, Math.min(34, Math.min(window.innerWidth, window.innerHeight) * 0.045))

  target.addEventListener("pointerdown", (event) => {
    if (!active()) return
    if (event.pointerType === "mouse" && event.button !== 0) return
    lastWasKey = false
    id = event.pointerId
    sx = event.clientX
    sy = event.clientY
    st = performance.now()
    fired = false
    try {
      target.setPointerCapture(event.pointerId)
    } catch (error) {
      console.warn("[foldfox] pointer capture refused", error)
    }
  })

  target.addEventListener("pointermove", (event) => {
    if (event.pointerId !== id || !active()) return
    const dx = event.clientX - sx
    const dy = event.clientY - sy
    const t = threshold()
    if (Math.abs(dx) < t && Math.abs(dy) < t) return
    // The longer axis wins; sideways a little favoured, it is the common move.
    const action: Action = Math.abs(dx) * 1.15 >= Math.abs(dy) ? (dx < 0 ? "left" : "right") : dy < 0 ? "jump" : "slide"
    send(action)
    fired = true
    // Carry on from here: a long drag sideways changes two lanes.
    sx = event.clientX
    sy = event.clientY
  })

  const end = (event: PointerEvent) => {
    if (event.pointerId !== id) return
    id = null
    if (!active()) return
    const dx = event.clientX - sx
    const dy = event.clientY - sy
    if (!fired && performance.now() - st < 350 && Math.hypot(dx, dy) < threshold()) send("jump")
  }
  target.addEventListener("pointerup", end)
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
