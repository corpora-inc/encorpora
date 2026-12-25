/**
 * Mounting, shared by both hosts. `index.ts` (Dynawalla) and `arcade.ts` each
 * build a `Shell` and call this; neither copies it.
 */
import css from "./style.css?inline"
import type { Host } from "./contract.ts"
import { Game } from "./game/game.ts"
import type { PlayHost } from "./play.ts"
import type { Shell } from "./shell.ts"

let styleTag: HTMLStyleElement | null = null
let mounts = 0

function ensureStyles(): void {
  if (styleTag) return
  styleTag = document.createElement("style")
  styleTag.setAttribute("data-horde", "")
  styleTag.textContent = css
  document.head.appendChild(styleTag)
}

export function mountWith(el: HTMLElement, host: Host, shell: Shell, play: PlayHost | null): { game(): Game | null; unmount(): void } {
  ensureStyles()
  mounts++
  const root = document.createElement("div")
  root.className = "hz-root"
  el.appendChild(root)

  let game: Game | null = null
  try {
    game = new Game(root, host, shell, play)
    // Read-only, for measuring frame rate against what is on screen.
    const live = game
    Object.defineProperty(root, "hordeStats", { value: () => live.stats() })
  } catch (err) {
    // Never fail silently: a black rectangle with no explanation is the worst
    // possible outcome for a child and for whoever has to debug it.
    console.error("[horde] failed to start", err)
    root.innerHTML =
      '<div class="hz-modal hz-open"><div class="hz-big">NO LIGHT</div>' +
      '<div class="hz-tagline">THIS DEVICE CANNOT OPEN THE DEEP</div>' +
      '<div class="hz-hint">DEEPSWARM needs WebGL2. Try another browser, or turn hardware acceleration back on.</div></div>'
  }

  return {
    /** For the tools that look at every screen; play never asks for it. */
    game: () => game,
    unmount() {
      game?.destroy()
      game = null
      root.remove()
      mounts--
      if (mounts <= 0 && styleTag) {
        styleTag.remove()
        styleTag = null
      }
    },
  }
}
