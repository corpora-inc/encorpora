/**
 * What the game needs from whatever frames it, beyond the `Host` in
 * `contract.ts`: where the safe rectangle is, and whether the host floats its
 * own chrome over the game.
 *
 * DEEPSWARM runs under two hosts. Dynawalla floats a back chevron and a
 * how-to-play button over the top corners, publishes the insets through
 * `packs/shared/game-chrome`, and opens the game's manual from that button.
 * The arcade reserves its own chrome outside the frame, hands the insets over
 * as settings, and has no manual button. `index.ts` builds the Dynawalla shell
 * and `arcade.ts` the arcade's; the game reads only this.
 *
 * It is a seam and not a convenience: the arcade frame may not ship code that
 * reads `env(safe-area-inset-*)` (it is zero in a frame), and the Dynawalla
 * insets module carries an `env()` probe. Keeping that import in `index.ts`
 * keeps the probe out of the arcade's bundle.
 */
import type { Instructions, InstructionsSpec } from "../../../packs/shared/game-chrome/instructions.ts"
import type { Insets } from "../../../packs/shared/game-chrome/insets.ts"

export type { Insets }

export type InsetSource = {
  /** The safe insets now, in CSS pixels. */
  current(): Insets
  /** Called whenever they change. Returns an unsubscribe. */
  watch(fn: (insets: Insets) => void): () => void
}

export type Shell = {
  readonly insets: InsetSource
  /**
   * Write the insets onto `root` as `--dw-safe-*`, zeros included, for the
   * stylesheet. Dynawalla's is the fleet-wide `publishSafeVars`.
   */
  readonly publish: (root: HTMLElement, insets: Insets) => void
  /**
   * How far below the safe top edge the readouts start: clear of whatever the
   * host floats over the top corners. 0 where it floats nothing.
   */
  readonly chromeTop: number
  /** The host's how-to-play sheet, or `null` where the host has no help button. */
  readonly instructions: ((root: HTMLElement, spec: InstructionsSpec) => Instructions) | null
}
