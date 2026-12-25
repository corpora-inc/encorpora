// While the host has a question before the child (a problem, or "spend these
// points?"), nothing in the game answers. It takes the host a moment to put it
// up, and a button pressed in that moment ended the round the answer was for.
//
// Presses are stopped at the window, ahead of the game's own listeners. The
// focus never moves, so there is nothing to give back. What ends a press (a
// finger or a key coming up) goes through: a game that heard it go down must
// hear it come up.

type Target = { addEventListener(type: string, listener: (event: Event) => void, options: { capture: boolean; passive: boolean }): void }

/** What a press begins with, and all that comes of it: a touch is told again as a mouse, after it. */
const BEGINS = ["pointerdown", "keydown"] as const
const FOLLOWS = ["touchstart", "mousedown", "keypress", "click", "dblclick"] as const

export type Hold = {
  /** Nothing answers until the returned function is called, however often. */
  begin(): () => void
  /** Every hold ends now: play is over, or the host is gone. */
  end(): void
}

export function createHold(target: Target | null): Hold {
  const holds = new Set<symbol>()
  /** The press now going on began under a hold: what comes of it is not for the game, though the hold has ended. */
  let begun = false
  const listen = (type: string, run: (event: Event) => boolean) =>
    target?.addEventListener(
      type,
      (event) => {
        if (!run(event)) return
        if (event.cancelable) event.preventDefault()
        event.stopImmediatePropagation()
      },
      { capture: true, passive: false },
    )
  for (const type of BEGINS) {
    listen(type, () => {
      begun = holds.size > 0
      return begun
    })
  }
  for (const type of FOLLOWS) listen(type, () => holds.size > 0 || begun)
  return {
    begin() {
      const hold = Symbol("hold")
      holds.add(hold)
      return () => void holds.delete(hold)
    },
    end: () => holds.clear(),
  }
}
