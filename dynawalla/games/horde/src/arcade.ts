/**
 * DEEPSWARM, mounted for the arcade: the same game, in the mode `play.ts`
 * describes. `arcade/games/deepswarm` adapts the arcade kit to `PlayHost` and
 * calls this.
 *
 * Nothing here imports `packs/shared/game-chrome`'s index: the arcade frame
 * has no help button to open a manual from, takes its insets from the host's
 * settings, and may not ship the `env()` probe that module carries.
 */
import type { Host } from "./contract.ts"
import { mountWith } from "./mount.ts"
import type { PlayHost } from "./play.ts"
import type { Insets, Shell } from "./shell.ts"
import { applySafeVars } from "./ui/layout.ts"

export type { Host } from "./contract.ts"
export type { OfferReason, Offered, PlayClock, PlayEvents, PlayHost, PlayReport, PlaySettings, RunEnding, Scheme } from "./play.ts"
export { freshProgress, mergeProgress, readProgress, type Progress } from "./game/progress.ts"

/** Under the XP hairline: the arcade's host floats nothing over the frame. */
export const ARCADE_CHROME_TOP = 14

const same = (a: Insets, b: Insets) => a.top === b.top && a.right === b.right && a.bottom === b.bottom && a.left === b.left

export type Mounted = {
  unmount(): void
  /** For the tools that look at every screen: the game itself, and other insets to lay it out in. */
  game(): object | null
  place(insets: Insets): void
}

export function mountInArcade(el: HTMLElement, host: Host, play: PlayHost): Mounted {
  let insets = play.settings.insets
  const watchers = new Set<(insets: Insets) => void>()
  // Registered before the game's own listener, so the game reads the new
  // insets when it re-lays itself out on the same event.
  const off = play.on("settings", (settings) => {
    if (same(settings.insets, insets)) return
    insets = settings.insets
    for (const fn of [...watchers]) fn(insets)
  })
  const shell: Shell = {
    insets: {
      current: () => ({ ...insets }),
      watch(fn) {
        watchers.add(fn)
        return () => {
          watchers.delete(fn)
        }
      },
    },
    publish: applySafeVars,
    chromeTop: ARCADE_CHROME_TOP,
    instructions: null,
  }
  const handle = mountWith(el, host, shell, play)
  return {
    game: handle.game,
    place(next) {
      insets = next
      for (const fn of [...watchers]) fn(insets)
      window.dispatchEvent(new Event("resize"))
    },
    unmount() {
      off()
      handle.unmount()
    },
  }
}
