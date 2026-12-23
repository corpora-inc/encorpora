// One button, every way in: a finger or the mouse held anywhere on the
// scene, or Space, Enter, the up arrow, W, Z or X held down.

export type Button = {
  /** Held right now. */
  held(): boolean
  /** How the child last played, for the first hint. */
  readonly last: "touch" | "mouse" | "key" | null
  /** Take a press that began before the button was listening (it started the run). */
  press(event: PointerEvent): void
  /** The same, for a key. */
  pressKey(key: string): void
  /** Forget everything held (a screen change, a pause). */
  release(): void
}

const KEYS = new Set([" ", "Enter", "ArrowUp", "ArrowRight", "w", "W", "z", "Z", "x", "X"])

export function createButton(surface: HTMLElement, active: () => boolean, onPress: () => void): Button {
  const pointers = new Set<number>()
  const keys = new Set<string>()
  let last: Button["last"] = null
  let tapped = false

  const down = (event: PointerEvent) => {
    if (!active()) return
    take(event)
  }
  const take = (event: PointerEvent) => {
    if (event.pointerType === "mouse" && event.button !== 0) return
    event.preventDefault()
    pointers.add(event.pointerId)
    last = event.pointerType === "mouse" ? "mouse" : "touch"
    try {
      surface.setPointerCapture(event.pointerId)
    } catch (error) {
      console.warn("[glowvine] pointer capture was refused", error)
    }
    tapped = true
    onPress()
  }
  const up = (event: PointerEvent) => {
    pointers.delete(event.pointerId)
  }
  const keydown = (event: KeyboardEvent) => {
    if (!active() || !KEYS.has(event.key)) return
    if (event.target instanceof HTMLButtonElement) return
    event.preventDefault()
    if (event.repeat) return
    keys.add(event.key.toLowerCase())
    last = "key"
    tapped = true
    onPress()
  }
  const keyup = (event: KeyboardEvent) => {
    keys.delete(event.key.toLowerCase())
  }
  const clear = () => {
    pointers.clear()
    keys.clear()
    tapped = false
  }
  surface.addEventListener("pointerdown", down)
  surface.addEventListener("pointerup", up)
  surface.addEventListener("pointercancel", up)
  surface.addEventListener("lostpointercapture", up)
  window.addEventListener("keydown", keydown)
  window.addEventListener("keyup", keyup)
  window.addEventListener("blur", clear)
  return {
    // A tap shorter than a frame still counts as one tick held.
    held: () => {
      const now = pointers.size > 0 || keys.size > 0 || tapped
      tapped = false
      return now
    },
    get last() {
      return last
    },
    press: take,
    pressKey: (key) => {
      keys.add(key.toLowerCase())
      last = "key"
    },
    release: clear,
  }
}
