// While the host has a question before the child (a problem, or "spend these
// points?"), nothing in the game answers. It takes the host a moment to put it
// up, and a button pressed in that moment ended the round the answer was for.
//
// Presses are stopped at the window, ahead of the game's own listeners. The
// focus never moves, so there is nothing to give back. What ends a press (a
// finger or a key coming up) goes through: a game that heard it go down must
// hear it come up.

type Target = { addEventListener(type: string, listener: (event: Event) => void, options: { capture: boolean; passive: boolean }): void }

/** After a finger or a key comes up, what still comes of that press: its click, and a touch told again as a mouse. */
const AFTER_MS = 400

export type Hold = {
  /** Nothing answers until the returned function is called, however often. */
  begin(): () => void
  /** Every hold ends now: play is over, or the host is gone. */
  end(): void
}

/** One way of pressing: whether the press now going on began under a hold. What comes of it is not for the game, though the hold has ended. */
class Press {
  private until = Number.NEGATIVE_INFINITY
  down(held: boolean): boolean {
    this.until = held ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY
    return held
  }
  up(): void {
    if (this.until === Number.POSITIVE_INFINITY) this.until = performance.now() + AFTER_MS
  }
  get begunHeld(): boolean {
    return performance.now() < this.until
  }
}

export function createHold(target: Target | null): Hold {
  const holds = new Set<symbol>()
  const finger = new Press()
  const key = new Press()
  const held = () => holds.size > 0
  /** `run`: whether to stop it here. */
  const listen = (types: readonly string[], run: (event: Event) => boolean) => {
    for (const type of types) {
      target?.addEventListener(
        type,
        (event) => {
          if (!run(event)) return
          if (event.cancelable) event.preventDefault()
          event.stopImmediatePropagation()
        },
        { capture: true, passive: false },
      )
    }
  }
  listen(["pointerdown"], () => finger.down(held()))
  // A key held down repeats: that is the same press.
  listen(["keydown"], (event) => ((event as KeyboardEvent).repeat ? held() || key.begunHeld : key.down(held())))
  listen(["touchstart", "mousedown"], () => held() || finger.begunHeld)
  listen(["keypress"], () => held() || key.begunHeld)
  // A click with no pointer behind it is a key's, a screen reader's or a script's.
  listen(["click", "dblclick"], (event) => held() || ((event as MouseEvent).detail === 0 ? key : finger).begunHeld)
  listen(["pointerup", "pointercancel"], () => {
    finger.up()
    return false
  })
  listen(["keyup"], () => {
    key.up()
    return false
  })
  return {
    begin() {
      const hold = Symbol("hold")
      holds.add(hold)
      return () => void holds.delete(hold)
    },
    end: () => holds.clear(),
  }
}
