// Aim and let go, every way in. A finger: touch to aim, drag to move, lift to
// drop. A mouse: the dropper follows it; click to drop. Keys: left and right
// (or A and D) move it, Space, Enter or Down drops, X uses the power.

export type Aim = {
  /** Where a pointer is aiming (screen x, css px), or null. */
  readonly pointerX: number | null
  /** Keys held: -1 left, 1 right, 0 none. */
  readonly keyDir: number
  /** Forget everything held (a screen change, a pause). */
  release(): void
}

export type AimHooks = {
  active(): boolean
  aimAt(screenX: number): void
  drop(): void
  power(): void
}

export function createAim(surface: HTMLElement, hooks: AimHooks): Aim {
  let pointerX: number | null = null
  let pressed: number | null = null
  const left = new Set<string>()
  const right = new Set<string>()

  surface.addEventListener("pointerdown", (event) => {
    if (!hooks.active()) return
    if (event.pointerType === "mouse" && event.button !== 0) return
    event.preventDefault()
    pressed = event.pointerId
    try {
      surface.setPointerCapture(event.pointerId)
    } catch (error) {
      console.warn("[dragonjar] pointer capture was refused", error)
    }
    pointerX = event.clientX
    hooks.aimAt(event.clientX)
  })
  surface.addEventListener("pointermove", (event) => {
    if (!hooks.active()) return
    // A mouse aims as it moves; a finger only while it is down.
    if (event.pointerType !== "mouse" && pressed !== event.pointerId) return
    pointerX = event.clientX
    hooks.aimAt(event.clientX)
  })
  const up = (event: PointerEvent, drop: boolean) => {
    if (pressed !== event.pointerId) return
    pressed = null
    if (event.pointerType !== "mouse") pointerX = null
    if (drop && hooks.active()) {
      hooks.aimAt(event.clientX)
      hooks.drop()
    }
  }
  surface.addEventListener("pointerup", (event) => up(event, true))
  surface.addEventListener("pointercancel", (event) => up(event, false))

  window.addEventListener("keydown", (event) => {
    if (!hooks.active()) return
    if (event.target instanceof HTMLButtonElement && (event.key === " " || event.key === "Enter")) return
    const k = event.key
    if (k === "ArrowLeft" || k === "a" || k === "A") {
      left.add(k)
      event.preventDefault()
    } else if (k === "ArrowRight" || k === "d" || k === "D") {
      right.add(k)
      event.preventDefault()
    } else if (k === " " || k === "Enter" || k === "ArrowDown" || k === "s" || k === "S") {
      event.preventDefault()
      if (!event.repeat) hooks.drop()
    } else if (k === "x" || k === "X") {
      event.preventDefault()
      if (!event.repeat) hooks.power()
    }
  })
  window.addEventListener("keyup", (event) => {
    left.delete(event.key)
    right.delete(event.key)
  })
  const clear = () => {
    left.clear()
    right.clear()
    pressed = null
  }
  window.addEventListener("blur", clear)
  return {
    get pointerX() {
      return pointerX
    },
    get keyDir() {
      return (right.size > 0 ? 1 : 0) - (left.size > 0 ? 1 : 0)
    },
    release: clear,
  }
}
