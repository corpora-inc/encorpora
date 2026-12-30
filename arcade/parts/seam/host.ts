// The host's events, carried to the game in one place. The document wears the
// settings, so CSS stops every animation while the host holds the game and
// with reduced motion (../shell/shell.css has the rules):
//
//   data-paused   the host holds the game
//   data-calm     reduced motion
//   data-scheme   "light" or "dark"

import type { Arcade, WarningSeconds } from "../../kit/src/index.ts"

export type HostHandlers = {
  /** Sound, motion, colours, the safe area. The document wears them already. */
  readonly settings: () => void
  /** Time is up: keep the game in progress, end the round with its score, show the end card. */
  readonly timeUp: () => void
  /** The save could not be loaded at the start, and has come now: draw again whatever shows it. Left out: `wallet` is called, for the prices. */
  readonly save?: () => void
  /** Points or purchases changed: draw a price again where one shows. */
  readonly wallet?: () => void
  /** Whether a problem can be asked changed: an offer shows only while it can be taken. */
  readonly problems?: () => void
  /** Time ran out and the round may finish: say so. False: it could not be said just now; asked again in a second. */
  readonly grace?: () => boolean
  readonly warning?: (seconds: WarningSeconds) => void
  readonly pause?: () => void
  readonly resume?: () => void
}

export function wearSettings(arcade: Arcade, el: HTMLElement = document.documentElement): void {
  el.toggleAttribute("data-calm", arcade.settings.reducedMotion)
  el.setAttribute("data-scheme", arcade.settings.scheme === "dark" ? "dark" : "light")
}

/** Call it once, when the screens are ready to draw. */
export function wireHost(arcade: Arcade, seam: { timeUp(): void; onLate?: () => void }, handlers: HostHandlers, el: HTMLElement = document.documentElement): void {
  wearSettings(arcade, el)
  seam.onLate = () => (handlers.save ?? handlers.wallet)?.()
  arcade.on("settings", () => {
    wearSettings(arcade, el)
    handlers.settings()
  })
  arcade.on("wallet", () => handlers.wallet?.())
  arcade.on("owned", () => handlers.wallet?.())
  arcade.on("problems", () => handlers.problems?.())
  arcade.on("warning", (seconds) => handlers.warning?.(seconds))
  let told = false
  arcade.on("clock", () => {
    told = arcade.clock.grace && (told || (handlers.grace?.() ?? true))
  })
  arcade.on("pause", () => {
    el.setAttribute("data-paused", "")
    handlers.pause?.()
  })
  arcade.on("resume", () => {
    el.removeAttribute("data-paused")
    handlers.resume?.()
  })
  arcade.on("time-up", () => {
    try {
      handlers.timeUp()
    } finally {
      // Whatever the game forgot: no round stays open, no offer stays up.
      seam.timeUp()
    }
  })
}
