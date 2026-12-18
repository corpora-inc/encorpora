import {
  SAFE_PREFIX,
  createInstructions,
  onInsetsChange,
  publishSafeVars,
  safeInsets,
} from "../../../packs/shared/game-chrome/index.ts"
import type { Host } from "./contract.ts"
import { mountWith } from "./mount.ts"
import type { Shell } from "./shell.ts"
import { CHROME_TOP } from "./ui/layout.ts"

export type { Host, Question } from "./contract.ts"
export { createStubHost } from "./stubHost.ts"

/**
 * Dynawalla's frame: insets from the host through `game-chrome`, a back
 * chevron and a how-to-play button floated over the top corners, and the
 * manual behind that button.
 */
const DYNAWALLA: Shell = {
  insets: { current: () => safeInsets(), watch: (fn) => onInsetsChange(fn) },
  publish: (root, insets) => {
    publishSafeVars(root, SAFE_PREFIX, insets)
  },
  chromeTop: CHROME_TOP,
  instructions: createInstructions,
}

/**
 * Mount DEEPSWARM into `el`. The element is sized by the host; the game fills
 * it and never touches anything outside it.
 */
export function mount(el: HTMLElement, host: Host): { unmount(): void } {
  return mountWith(el, host, DYNAWALLA, null)
}
