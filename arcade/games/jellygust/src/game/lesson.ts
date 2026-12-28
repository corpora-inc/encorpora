// A new thing in the garden, shown before it is met: a small moving picture,
// with no words. Each is painted with what the board is painted with.

import { ease } from "../../../../parts/fx/index.ts"
import type { KiteId } from "../wardrobe.ts"
import { CALM, drawBell, drawClock, drawJelly, drawKite, drawMark, drawMist, drawSleeper, drawSock, drawWay, INK } from "./art.ts"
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
  above: "Here the wind comes from above: it takes the whole column of every jelly you match.",
  drift: "The wind takes the mist along with it.",
  tune: "The bells ask for another jelly after every swap.",
  tip: "After each gust everything falls the other way.",
  seventh: "This is Pip. Three of a kind, like all the others.",
  rise: "Here the kites go home to the sky: clear the jellies over them.",
  cross: "A crosswind takes the row and the column of every jelly you match.",
  gale: "Here the wind blows with every swap.",
  part: "Here the wind blows from the middle to both sides.",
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
      at(g, 10, 100, () => drawWay(g, 40, "right"))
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
      at(g, 72, 8, () => drawWay(g, 40, "right"))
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
    case "above":
    case "cross":
    case "gale": {
      const pop = part(t, 0.4, 0.5)
      const go = ease.inOut(part(t, 0.56, 0.8))
      at(g, 6, 8, () => drawSock(g, 56, twist === "gale" ? 0 : 3 - Math.floor(part(t, 0, 0.34) * 3.99), 4, 1, s))
      if (twist !== "above") at(g, 8, 70, () => drawWay(g, 36, "right"))
      if (twist !== "gale") at(g, 8, twist === "above" ? 90 : 114, () => drawWay(g, 36, "down"))
      const k = 0.62
      for (let y = 0; y < 4; y++) for (let x = 0; x < 5; x++) {
        const matched = y === 2 && x > 0 && x < 4
        const gone = matched || (twist !== "gale" && x > 0 && x < 4) || (twist !== "above" && y === 2)
        const kind = matched ? 2 : [0, 1, 3, 4, 5][(x * 2 + y * 3) % 5] as number
        const [px, py] = [82 + x * 35, 28 + y * 35]
        const small = gone ? k * (1 - pop) : k
        if (small > 0.02) at(g, px, py, () => {
          g.scale(small, small)
          drawJelly(g, kind, r, 0, { ...CALM, t: s, glad: matched && pop > 0 })
        })
        if (gone && go > 0) at(g, twist === "above" ? px : px - (1 - go) * 60, twist === "above" ? py - (1 - go) * 60 : py, () => {
          g.globalAlpha = go
          g.scale(k, k)
          drawJelly(g, (x + y * 2) % 6, r, 0, { ...CALM, t: s })
        })
      }
      break
    }
    case "part": {
      const pop = part(t, 0.36, 0.46)
      const go = ease.inOut(part(t, 0.52, 0.76))
      at(g, mid - 28, 2, () => drawSock(g, 56, 3 - Math.floor(part(t, 0, 0.3) * 3.99), 4, 1, s))
      at(g, 24, 12, () => drawWay(g, 42, "left"))
      at(g, w - 66, 12, () => drawWay(g, 42, "right"))
      for (const side of [-1, 1]) for (const i of [0, 1]) {
        jelly(i === 0 ? 2 : 3, mid + side * (22 + i * 44), h * 0.7, pop)
        if (go > 0) at(g, mid + side * (22 + i * 44) * go, h * 0.7, () => {
          g.globalAlpha = go
          drawJelly(g, i === 0 ? 4 : 0, r, 0, { ...CALM, t: s })
        })
      }
      break
    }
    case "drift": {
      const go = ease.inOut(part(t, 0.5, 0.74))
      at(g, 6, 4, () => drawSock(g, 56, 3 - Math.floor(part(t, 0, 0.46) * 3.99), 4, 1, s))
      at(g, 70, 12, () => drawWay(g, 40, "right"))
      for (const x of [0, 1]) at(g, 60 + (x + go) * 52, h * 0.68, () => drawMist(g, 50, 1, 1, s, x))
      for (const x of [0, 1, 2]) jelly([1, 0, 2][x] as number, 60 + x * 52, h * 0.68)
      break
    }
    case "tune": {
      const now = Math.floor(t * 3.999) % 3
      at(g, mid - 40, h / 2, () => {
        g.rotate(Math.sin(((t * 4) % 1) * 25) * 0.24 * (1 - ((t * 4) % 1)))
        drawBell(g, [2, 3, 0][now] as number, r * 1.7, s)
      })
      for (const y of [-1, 0, 1]) jelly([2, 3, 0][now] as number, mid + 52, h / 2 + y * 48, part((t * 4) % 1, 0.7, 0.95))
      break
    }
    case "tip": {
      // Down, a gust, and then up.
      const [down, up] = [ease.in(part(t, 0.06, 0.26)), ease.in(part(t, 0.56, 0.78))]
      const blown = part(t, 0.32, 0.5)
      at(g, 8, 8, () => drawSock(g, 56, blown > 0 ? 0 : 1, 2, 1, s))
      at(g, 14, 92, () => drawWay(g, 44, t < 0.46 ? "down" : "up", "#ffc53d"))
      for (const x of [0, 1, 2]) at(g, 104 + x * 48, 34 + (h - 68) * (down - up), () => {
        g.transform(1, 0, -Math.sin(blown * Math.PI) * 0.5, 1, 0, 0)
        drawJelly(g, [0, 4, 2][x] as number, r, 0, { ...CALM, t: s })
      })
      break
    }
    case "seventh": {
      const pop = part(t, 0.62, 0.74)
      const come = ease.over(part(t, 0.04, 0.24))
      for (const x of [-1, 0, 1]) at(g, mid + x * 56, h / 2 + (1 - come) * h, () => {
        g.scale(1.2 * (1 - pop), 1.2 * (1 - pop))
        if (pop < 1) drawJelly(g, 6, r, 0, { ...CALM, t: s, glad: t > 0.5 })
      })
      break
    }
    case "rise": {
      const pop = part(t, 0.34, 0.44)
      const up = ease.in(part(t, 0.48, 0.66))
      for (const x of [-1, 0, 1]) jelly(3, mid + x * 48, 34, pop)
      at(g, mid, 90 - 54 * up, () => drawKite(g, kite, r * 1.15, s))
      if (t > 0.7) at(g, mid + 30, 22, () => drawMark(g, "check", 34, INK))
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
