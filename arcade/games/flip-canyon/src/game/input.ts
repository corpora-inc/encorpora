// Two controls, three ways in: the left and right halves of the screen
// (touch or mouse, held), the arrow keys, or A and D (W and S too).
// Right is gas, and leans forward in the air; left is brake and reverse,
// and leans back.

import { BACK, GAS } from "../sim/sim.ts"

export type Controls = {
  /** The input bits right now. */
  bits(): number
  /** Which way the child last played: for the hints. */
  readonly last: "touch" | "mouse" | "key" | null
  /** Forget everything held (a screen change, a pause). */
  release(): void
  /** Listen on `surface` only while `active()` says play is on. */
  dispose(): void
}

const RIGHT_KEYS = new Set(["ArrowRight", "d", "D", "ArrowUp", "w", "W"])
const LEFT_KEYS = new Set(["ArrowLeft", "a", "A", "ArrowDown", "s", "S"])

export function createControls(surface: HTMLElement, active: () => boolean, onPress: (bits: number) => void): Controls {
  const pointers = new Map<number, "left" | "right">()
  let keyLeft = false
  let keyRight = false
  let last: Controls["last"] = null

  const sideOf = (event: PointerEvent): "left" | "right" => {
    const box = surface.getBoundingClientRect()
    return event.clientX - box.left < box.width / 2 ? "left" : "right"
  }
  const bits = () => {
    let left = keyLeft
    let right = keyRight
    for (const side of pointers.values()) {
      if (side === "left") left = true
      else right = true
    }
    return (right ? GAS : 0) | (left ? BACK : 0)
  }

  const down = (event: PointerEvent) => {
    if (!active()) return
    if (event.pointerType === "mouse" && event.button !== 0) return
    event.preventDefault()
    pointers.set(event.pointerId, sideOf(event))
    last = event.pointerType === "touch" || event.pointerType === "pen" ? "touch" : "mouse"
    try {
      surface.setPointerCapture(event.pointerId)
    } catch (error) {
      console.warn("[flip-canyon] pointer capture was refused", error)
    }
    onPress(bits())
  }
  const move = (event: PointerEvent) => {
    if (!pointers.has(event.pointerId)) return
    pointers.set(event.pointerId, sideOf(event))
  }
  const up = (event: PointerEvent) => {
    pointers.delete(event.pointerId)
  }
  const keydown = (event: KeyboardEvent) => {
    if (!active()) return
    if (RIGHT_KEYS.has(event.key)) keyRight = true
    else if (LEFT_KEYS.has(event.key)) keyLeft = true
    else return
    event.preventDefault()
    last = "key"
    onPress(bits())
  }
  const keyup = (event: KeyboardEvent) => {
    if (RIGHT_KEYS.has(event.key)) keyRight = false
    if (LEFT_KEYS.has(event.key)) keyLeft = false
  }
  const blur = () => {
    pointers.clear()
    keyLeft = keyRight = false
  }

  surface.addEventListener("pointerdown", down)
  surface.addEventListener("pointermove", move)
  surface.addEventListener("pointerup", up)
  surface.addEventListener("pointercancel", up)
  surface.addEventListener("lostpointercapture", up)
  window.addEventListener("keydown", keydown)
  window.addEventListener("keyup", keyup)
  window.addEventListener("blur", blur)

  return {
    bits,
    get last() {
      return last
    },
    release: blur,
    dispose() {
      surface.removeEventListener("pointerdown", down)
      surface.removeEventListener("pointermove", move)
      surface.removeEventListener("pointerup", up)
      surface.removeEventListener("pointercancel", up)
      surface.removeEventListener("lostpointercapture", up)
      window.removeEventListener("keydown", keydown)
      window.removeEventListener("keyup", keyup)
      window.removeEventListener("blur", blur)
    },
  }
}
