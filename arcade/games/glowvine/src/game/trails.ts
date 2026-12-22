// A trail as it hangs on the wardrobe's shelf: a curl of what it leaves behind.

import { P } from "./particles.ts"
import { drawShape } from "./render.ts"
import type { Trail } from "./theme.ts"

const KIND = { dust: P.fluff, petal: P.petal, leaf: P.petal, star: P.star, bubble: P.bubble, note: P.note, snow: P.shard, heart: P.heart, spark: P.star, comet: P.star, moon: P.moonlet } as const

export function paintTrail(g: CanvasRenderingContext2D, trail: Trail, glow: readonly string[], cx: number, cy: number, r: number): void {
  const colors = trail.colors ?? glow
  const n = 7
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1)
    const x = cx - r * 0.8 + t * r * 1.6
    const y = cy + Math.sin(t * Math.PI * 1.7) * r * 0.42
    g.globalAlpha = 0.45 + 0.55 * t
    g.fillStyle = colors[i % colors.length] as string
    drawShape(g, KIND[trail.shape], x, y, r * (0.12 + t * 0.12), colors[i % colors.length] as string, t * 5)
  }
  g.globalAlpha = 1
}
