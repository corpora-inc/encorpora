// A new thing in the garden, shown before it is met: a small moving picture,
// with no words. Each is painted with what the board is painted with.

import { ease } from "../../../../parts/fx/index.ts"
import type { KiteId } from "../wardrobe.ts"
import { CALM, drawJelly, drawKite, drawMark, drawMist, drawSleeper, drawSock, INK } from "./art.ts"
import type { Twist } from "./seam.ts"

type G = CanvasRenderingContext2D
export const LESSON = { w: 240, h: 160, seconds: 4.2 } as const
/** What a child who listens is told. */
export const SAID: Readonly<Record<Twist, string>> = {
  gust: "When the windsock is full, the wind blows with your swap, and jellies fall sideways.",
  kite: "Clear the jellies under the kite, and it comes down to the grass.",
  sleeper: "Make a match beside a sleeper to wake it.",
  basket: "Match these jellies to fill the basket.",
  wool: "Thick mist lifts after two matches.",
  deep: "A sleeper under a blanket wakes after two matches beside it.",
}

const part = (t: number, from: number, to: number) => Math.max(0, Math.min(1, (t - from) / (to - from)))
const at = (g: G, x: number, y: number, draw: () => void) => {
  g.save()
  g.translate(x, y)
  draw()
  g.restore()
}
/** `t` from 0 to 1. */
export function paintTwist(g: G, twist: Twist, kite: KiteId, t: number): void {
  const { w, h } = LESSON
  const c = 44
  const r = c * 0.42
  g.fillStyle = "#e2f3c4"
  g.beginPath()
  g.roundRect(0, 0, w, h, 18)
  g.fill()
  const s = t * LESSON.seconds
  const jelly = (kind: number, x: number, y: number, gone = 0, glad = false) => {
    if (gone < 1) at(g, x, y, () => {
      g.scale(1 - gone, 1 - gone)
      drawJelly(g, kind, r, 0, { ...CALM, t: s, glad: glad || gone > 0 })
    })
  }
  const grass = (y: number) => {
    g.fillStyle = "#58a84a"
    for (let x = 6; x < w; x += 13) {
      g.beginPath()
      g.moveTo(x - 6, y)
      g.quadraticCurveTo(x, y - 6, x + Math.sin(s * 2 + x) * 2, y - 15)
      g.quadraticCurveTo(x + 3, y - 6, x + 7, y)
      g.fill()
    }
  }
  const mid = w / 2
  switch (twist) {
    case "gust": {
      const full = Math.floor(part(t, 0, 0.36) * 3.99)
      at(g, 4, 0, () => drawSock(g, 62, 3 - full, 4, 1, s))
      const y = h * 0.7
      const pop = part(t, 0.42, 0.5)
      const go = ease.inOut(part(t, 0.54, 0.74))
      // Three go; the two beside them slide with the wind, and three blow in.
      for (const x of [2, 3, 4]) jelly(2, 22 + x * 49, y, pop)
      jelly(0, 22 + (0 + go * 3) * 49, y)
      jelly(1, 22 + (1 + go * 3) * 49, y)
      for (const [i, k] of [5, 3, 0].entries()) if (go > 0) jelly(k, 22 + (i - 3 + go * 3) * 49, y)
      if (t > 0.4 && t < 0.8) {
        g.strokeStyle = "#ffffff"
        g.lineWidth = 5
        g.lineCap = "round"
        for (let i = 0; i < 4; i++) {
          const x = ((s * 260 + i * 90) % (w + 80)) - 60
          g.beginPath()
          g.moveTo(x, 78 + i * 20)
          g.quadraticCurveTo(x + 24, 70 + i * 20, x + 54, 78 + i * 20)
          g.stroke()
        }
      }
      break
    }
    case "kite": {
      grass(h)
      const pop = part(t, 0.34, 0.44)
      const down = ease.in(part(t, 0.48, 0.66))
      for (const x of [-1, 0, 1]) jelly(1, mid + x * 48, h - 36, pop)
      at(g, mid, h - 36 - 52 * (1 - down) - 4, () => drawKite(g, kite, r * 1.15, s))
      if (t > 0.7) at(g, mid + 34, h - 74, () => drawMark(g, "check", 34, INK))
      break
    }
    case "basket": {
      const pop = part(t, 0.3, 0.42)
      const fly = ease.inOut(part(t, 0.42, 0.7))
      // Once in, they look out over the rim.
      if (fly >= 1) for (const x of [-16, 16]) at(g, w - 40 + x, h - 54, () => {
        g.scale(0.62, 0.62)
        drawJelly(g, 5, r, 0, { ...CALM, t: s + x, glad: true })
      })
      at(g, w - 74, h - 78, () => drawMark(g, "basket", 68, "#a8743a"))
      for (const [i, x] of [34, 82, 130].entries()) at(g, x + (w - 40 - x) * fly, h * 0.42 - Math.sin(fly * Math.PI) * 26 + fly * 34, () => {
        const k = 1 - 0.55 * fly - (fly >= 1 ? 0.45 : 0)
        g.scale(k, k)
        drawJelly(g, 5, r, 0, { ...CALM, t: s + i, glad: pop > 0 })
      })
      break
    }
    case "wool": {
      const [one, two] = [part(t, 0.24, 0.32), part(t, 0.6, 0.7)]
      for (const x of [-1, 0, 1]) at(g, mid + x * 52, h / 2, () => {
        if (two < 1) drawMist(g, 50, one < 1 ? 2 : 1, 1 - two, s, x + 1)
      })
      for (const x of [-1, 0, 1]) {
        jelly(3, mid + x * 52, h / 2, one)
        if (t > 0.42) jelly(0, mid + x * 52, h / 2 - 60 * (1 - ease.in(part(t, 0.42, 0.5))), two)
      }
      break
    }
    default: {
      const deep = twist === "deep"
      const [one, two] = deep ? [part(t, 0.22, 0.3), part(t, 0.56, 0.64)] : [part(t, 0.34, 0.44), 1]
      const up = deep ? part(t, 0.66, 0.9) : part(t, 0.48, 0.8)
      for (const y of [-1, 0, 1]) {
        jelly(4, mid + 34, h / 2 + y * 48, one)
        if (deep && t > 0.38) jelly(2, mid + 34, h / 2 + y * 48, two)
      }
      at(g, mid - 26, h / 2 - ease.out(up) * 30, () => drawSleeper(g, r * 1.1, deep && one < 1 ? 2 : 1, s, up > 0))
    }
  }
}
