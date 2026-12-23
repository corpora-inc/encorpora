// A new thing in the garden, shown before it is met: a small moving picture,
// with no words. Each is painted with what the board is painted with.

import { ease } from "../../../../parts/fx/index.ts"
import type { KiteId } from "../wardrobe.ts"
import { CALM, drawBell, drawClock, drawJelly, drawKite, drawMark, drawMist, drawSleeper, drawSock, INK } from "./art.ts"
import type { Twist } from "./seam.ts"

type G = CanvasRenderingContext2D
export const LESSON = { w: 240, h: 160, seconds: 4.2 } as const
/** What a child who listens is told. */
export const SAID: Readonly<Record<Twist, string>> = {
  gust: "When the windsock is full, the wind takes the whole row of every jelly you match, and others blow in.",
  kite: "Clear the jellies under the kite, and it comes down to the grass.",
  sleeper: "Make a match beside a sleeper to wake it.",
  basket: "Match these jellies to fill the basket.",
  wool: "Thick mist lifts after two matches.",
  bell: "A bell rings for a match of its own jelly beside it.",
  clock: "Only the wind takes a seed clock: match in its row when the windsock is full.",
  dusk: "Dusk spreads after a swap that lifts none of it.",
  float: "Here everything floats up.",
  power: "Four in a line leave a breeze. Match it, and its whole line goes. Two of them may change places.",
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
      const pop = part(t, 0.42, 0.52)
      const go = ease.inOut(part(t, 0.54, 0.76))
      // Three that stand: their three rows go, and three more blow in.
      const k = 0.72
      for (const [j, row] of [[3, 1, 2, 0, 4], [5, 0, 2, 3, 1], [1, 4, 2, 5, 3]].entries()) {
        const y = 60 + j * 38
        for (let i = 0; i < 5; i++) {
          const kind = row[i] as number
          at(g, 74 + i * 38, y, () => {
            g.scale(k * (1 - pop), k * (1 - pop))
            if (pop < 1) drawJelly(g, kind, r, 0, { ...CALM, t: s, glad: pop > 0 })
          })
          // In from beyond the pole.
          if (go > 0 && i - 5 + go * 5 > -0.2) at(g, 74 + (i - 5 + go * 5) * 38, y, () => {
            g.scale(k, k)
            drawJelly(g, (i * 2 + j) % 6, r, 0, { ...CALM, t: s })
          })
        }
      }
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
    case "bell": {
      const pop = part(t, 0.34, 0.44)
      const ring = part(t, 0.44, 0.7)
      for (const y of [-1, 0, 1]) jelly(2, mid + 34, h / 2 + y * 48, pop)
      at(g, mid - 28, h / 2, () => {
        g.rotate(Math.sin(ring * 25) * 0.3 * (1 - ring))
        drawBell(g, 2, r * 1.2, s)
      })
      if (t > 0.7) at(g, mid + 18, h / 2 - 17, () => drawMark(g, "check", 34, INK))
      break
    }
    case "clock": {
      const full = Math.floor(part(t, 0, 0.36) * 3.99)
      at(g, 4, 0, () => drawSock(g, 62, 3 - full, 4, 1, s))
      const pop = part(t, 0.44, 0.52)
      for (const x of [0, 1, 2]) jelly(0, 34 + x * 46, h * 0.72, pop)
      if (t < 0.76) at(g, w - 44, h * 0.72, () => drawClock(g, r * 1.2, s, part(t, 0.52, 0.76)))
      else at(g, w - 62, h * 0.6, () => drawMark(g, "check", 34, INK))
      break
    }
    case "dusk": {
      const [one, two] = [part(t, 0.2, 0.3), part(t, 0.66, 0.76)]
      for (const x of [-1, 0, 1]) {
        // A match away from it, and it spreads; a match on it, and it goes.
        if (x === -1 || t > 0.4) at(g, mid + x * 52, h * 0.7, () => {
          if (x < 1 && two < 1) drawMist(g, 50, 1, 1 - two, s, x, true)
        })
        jelly(5, mid + x * 52, h * 0.7, two)
        jelly(1, mid + x * 52, h * 0.27, one)
      }
      break
    }
    case "float": {
      const pop = part(t, 0.26, 0.36)
      const up = ease.in(part(t, 0.4, 0.62))
      for (const x of [-1, 0, 1]) {
        jelly(3, mid + x * 48, 34, pop)
        jelly((x + 4) % 3, mid + x * 48, h - 38 - (h - 72) * up)
      }
      break
    }
    case "power": {
      const one = part(t, 0.2, 0.3)
      const two = part(t, 0.6, 0.7)
      for (const x of [0, 1, 2, 3]) if (x !== 1) jelly(0, 48 + x * 48, h / 2, one)
      if (two < 1) at(g, 96, h / 2, () => drawJelly(g, 0, r * (1 - two), one > 0 ? 1 : 0, { ...CALM, t: s }))
      if (t > 0.42) for (const x of [0, 2, 3]) jelly(x === 3 ? 4 : 0, 48 + x * 48, h / 2, two)
      if (two > 0 && t < 0.86) {
        g.strokeStyle = "#ffffff"
        g.lineWidth = 22 * (1 - part(t, 0.6, 0.86))
        g.lineCap = "round"
        g.beginPath()
        g.moveTo(20, h / 2)
        g.lineTo(w - 20, h / 2)
        g.stroke()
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
