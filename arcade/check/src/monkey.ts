// Random play, seeded: what a small child with a tablet might do. The same
// seed makes the same choices; where a choice is "one of the buttons on
// screen", what is on screen decides which, so two runs match as far as the
// game itself does.

import type { Control } from "./controls.ts"
import type { Point } from "./hands.ts"

export type Act =
  | { readonly do: "tap"; readonly at: Point; readonly holdMs: number; readonly on?: string }
  | { readonly do: "double-tap"; readonly at: Point }
  | { readonly do: "drag"; readonly from: Point; readonly to: Point; readonly ms: number }
  | { readonly do: "key"; readonly key: string; readonly holdMs: number }
  /** What the host does to a game, for a moment, then undoes. */
  | { readonly do: Interruption; readonly ms: number }

export const INTERRUPTIONS = ["pause", "sound-off", "resize", "motion-off"] as const
export type Interruption = (typeof INTERRUPTIONS)[number]

export const KEYS = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "w", "a", "s", "d", "Space", "Enter", "Escape"] as const

/** Seconds between the host's own interruptions. */
const HOST_EVERY = 9

export type Monkey = {
  /** The next thing to do, and how long to wait after it. `elapsed` is in seconds. */
  next(controls: readonly Control[], size: { readonly width: number; readonly height: number }, elapsed: number): { act: Act; restMs: number }
}

export function createMonkey(random: () => number, host: readonly Interruption[] = INTERRUPTIONS): Monkey {
  let hostAt = HOST_EVERY
  let hostTurn = 0
  return {
    next(controls, size, elapsed) {
      // Every act draws the same count of numbers, whatever it turns out to
      // be, so one different screen does not change every choice after it.
      const [kind, pick, a, b, c, d, time, rest] = Array.from({ length: 8 }, random) as [number, number, number, number, number, number, number, number]
      const restMs = 60 + rest * rest * 500
      const what = host[hostTurn % Math.max(1, host.length)]
      if (what && elapsed >= hostAt) {
        hostTurn++
        hostAt = elapsed + HOST_EVERY
        return { act: { do: what, ms: 500 + time * 1_500 }, restMs }
      }
      const at = { x: 2 + a * (size.width - 4), y: 2 + b * (size.height - 4) }
      const usable = controls.filter((control) => !control.disabled && !control.covered)
      const control = usable[Math.floor(pick * usable.length)]
      if (control && kind < 0.42) {
        // Near its middle, not always on it.
        const on = { x: control.press.x + (c - 0.5) * control.hit.width * 0.6, y: control.press.y + (d - 0.5) * control.hit.height * 0.6 }
        return { act: { do: "tap", at: on, holdMs: 30 + time * 90, on: control.label || `<${control.tag}>` }, restMs }
      }
      if (kind < 0.62) return { act: { do: "tap", at, holdMs: 30 + time * 90 }, restMs }
      if (kind < 0.67) return { act: { do: "tap", at, holdMs: 600 + time * 600 }, restMs }
      if (kind < 0.72) return { act: { do: "double-tap", at }, restMs }
      if (kind < 0.8) return { act: { do: "drag", from: at, to: { x: 2 + c * (size.width - 4), y: 2 + d * (size.height - 4) }, ms: 250 + time * 700 }, restMs }
      if (kind < 0.87) {
        // A flick: short, quick and nearly straight.
        const reach = 60 + c * 140
        const angle = (Math.floor(d * 4) * Math.PI) / 2
        const inside = (value: number, most: number) => Math.min(most - 2, Math.max(2, value))
        const to = { x: inside(at.x + Math.cos(angle) * reach, size.width), y: inside(at.y + Math.sin(angle) * reach, size.height) }
        return { act: { do: "drag", from: at, to, ms: 60 + time * 90 }, restMs }
      }
      return { act: { do: "key", key: KEYS[Math.floor(pick * KEYS.length)] as string, holdMs: time < 0.6 ? 50 : 200 + time * 500 }, restMs }
    },
  }
}
