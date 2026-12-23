// Small pictures for buttons and counters, drawn in code. One unit is the icon's side.

import { icon } from "./dom.ts"
import { drawFruit, FRUIT, type FruitSet } from "./fruit.ts"
import { blossom, hand, roundRect, star } from "./shapes.ts"

type Ctx = CanvasRenderingContext2D

export type IconName =
  | "menu" | "undo" | "hint" | "path" | "puzzle" | "today" | "run" | "jars" | "looks" | "home" | "play" | "again" | "next" | "close" | "lock" | "tick"
  | "clock" | "basket" | "basket-open" | "basket-shut" | "shake" | "blossom" | "blossom-off" | "ladybird" | "you" | "turns" | "them"
  | "classic" | "cones" | "pull" | "wild" | "wide" | "mix" | "lantern" | "ribbon" | "ribbon-gold" | "alone" | "first"

const INK = "currentColor"

const line = (g: Ctx, s: number, w: number, draw: () => void, color?: string) => {
  if (color) g.strokeStyle = color
  g.lineWidth = s * w
  g.lineCap = "round"
  g.lineJoin = "round"
  g.beginPath()
  draw()
  g.stroke()
}

/** The fruit the child is wearing: every small picture with fruit in it shows theirs. */
let plum = FRUIT[0] as FruitSet
export const setIconFruit = (set: FruitSet) => {
  plum = set
}

function dots(g: Ctx, s: number, cols: number, rows: number, lit: readonly number[], other: readonly number[] = []): void {
  roundRect(g, s * 0.06, s * 0.1, s * 0.88, s * 0.8, s * 0.14)
  g.fillStyle = "#5a3a22"
  g.fill()
  const d = Math.min((s * 0.8) / cols, (s * 0.72) / rows)
  const x0 = s / 2 - (d * cols) / 2
  const y0 = s / 2 - (d * rows) / 2
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c
    g.fillStyle = lit.includes(i) ? "#b184ee" : other.includes(i) ? "#ffc93c" : "rgba(255, 226, 180, 0.2)"
    g.beginPath()
    g.arc(x0 + (c + 0.5) * d, y0 + (r + 0.5) * d, d * 0.4, 0, Math.PI * 2)
    g.fill()
  }
}

function basket(g: Ctx, s: number, state: "shut" | "open"): void {
  const y = s * 0.46
  line(g, s, 0.055, () => g.arc(s / 2, y, s * 0.31, Math.PI, 0), "#8a5a2c")
  if (state === "open") {
    const glow = g.createRadialGradient(s / 2, y, 0, s / 2, y, s * 0.5)
    glow.addColorStop(0, "rgba(255, 240, 160, 0.95)")
    glow.addColorStop(1, "rgba(255, 230, 140, 0)")
    g.fillStyle = glow
    g.fillRect(0, 0, s, s)
    drawFruit(g, plum, "mine", s * 0.36, y - s * 0.05, s * 0.3)
    drawFruit(g, plum, "theirs", s * 0.63, y - s * 0.06, s * 0.3)
  }
  g.fillStyle = "#d9a055"
  g.beginPath()
  g.moveTo(s * 0.1, y)
  g.lineTo(s * 0.9, y)
  g.quadraticCurveTo(s * 0.86, s * 0.9, s * 0.72, s * 0.92)
  g.lineTo(s * 0.28, s * 0.92)
  g.quadraticCurveTo(s * 0.14, s * 0.9, s * 0.1, y)
  g.fill()
  line(g, s, 0.028, () => {
    for (let k = 1; k < 4; k++) {
      g.moveTo(s * 0.14, y + k * s * 0.11)
      g.lineTo(s * 0.86, y + k * s * 0.11)
    }
    for (let k = 0; k < 5; k++) {
      g.moveTo(s * (0.24 + k * 0.13), y)
      g.lineTo(s * (0.29 + k * 0.105), s * 0.9)
    }
  }, "rgba(120, 72, 28, 0.6)")
  if (state === "shut") {
    // A checked cloth, tucked in.
    g.fillStyle = "#e8505f"
    g.beginPath()
    g.moveTo(s * 0.08, y + s * 0.02)
    g.quadraticCurveTo(s * 0.5, y - s * 0.2, s * 0.92, y + s * 0.02)
    g.lineTo(s * 0.78, y + s * 0.16)
    g.lineTo(s * 0.62, y + s * 0.05)
    g.lineTo(s * 0.46, y + s * 0.18)
    g.lineTo(s * 0.3, y + s * 0.05)
    g.closePath()
    g.fill()
    g.fillStyle = "rgba(255, 255, 255, 0.75)"
    for (const [x, dy] of [[0.24, -0.03], [0.4, -0.06], [0.56, -0.06], [0.72, -0.03], [0.46, 0.05]] as const) {
      g.beginPath()
      g.arc(s * x, y + s * dy, s * 0.032, 0, Math.PI * 2)
      g.fill()
    }
  } else {
    g.fillStyle = "#e8505f"
    g.beginPath()
    g.moveTo(s * 0.06, y - s * 0.02)
    g.lineTo(s * 0.3, y - s * 0.02)
    g.lineTo(s * 0.16, y + s * 0.24)
    g.closePath()
    g.fill()
  }
}

export function paintIcon(g: Ctx, name: IconName, s: number, color = INK): void {
  g.save()
  const ink = color === INK ? "#43264f" : color
  g.fillStyle = ink
  g.strokeStyle = ink
  switch (name) {
    case "menu":
      line(g, s, 0.1, () => {
        for (const y of [0.28, 0.5, 0.72]) {
          g.moveTo(s * 0.2, s * y)
          g.lineTo(s * 0.8, s * y)
        }
      })
      break
    case "undo":
    case "again": {
      const f = name === "undo" ? 1 : -1
      g.translate(s / 2, s / 2)
      g.scale(f, 1)
      line(g, s, 0.11, () => g.arc(0, s * 0.04, s * 0.28, -2.5, 2.2))
      g.beginPath()
      g.moveTo(-s * 0.4, -s * 0.34)
      g.lineTo(-s * 0.36, s * 0.02)
      g.lineTo(-s * 0.05, -s * 0.16)
      g.closePath()
      g.fill()
      break
    }
    case "hint":
      // A hand that points: nothing that can be won looks like it.
      g.translate(s * 0.42, s * 0.2)
      hand(g, s * 0.68, "#fffdf6", "#4a2a5e")
      break
    case "path":
      line(g, s, 0.07, () => {
        g.moveTo(s * 0.18, s * 0.9)
        g.bezierCurveTo(s * 0.7, s * 0.84, s * 0.1, s * 0.5, s * 0.58, s * 0.44)
      }, "#e6c48a")
      g.fillStyle = "#5fae4c"
      for (const [x, y, r] of [[0.7, 0.26, 0.2], [0.55, 0.32, 0.14], [0.86, 0.34, 0.13], [0.26, 0.5, 0.13]] as const) {
        g.beginPath()
        g.arc(s * x, s * y, s * r, 0, Math.PI * 2)
        g.fill()
      }
      line(g, s, 0.07, () => {
        g.moveTo(s * 0.72, s * 0.44)
        g.lineTo(s * 0.72, s * 0.62)
        g.moveTo(s * 0.26, s * 0.62)
        g.lineTo(s * 0.26, s * 0.72)
      }, "#8a5a35")
      drawFruit(g, plum, "mine", s * 0.66, s * 0.26, s * 0.17)
      drawFruit(g, plum, "mine", s * 0.83, s * 0.36, s * 0.14)
      break
    case "puzzle":
      dots(g, s, 4, 4, [12, 13, 9, 6], [8, 14, 15, 10])
      break
    case "today":
      roundRect(g, s * 0.12, s * 0.18, s * 0.76, s * 0.7, s * 0.13)
      g.fillStyle = "#fffaf0"
      g.fill()
      g.save()
      g.clip()
      g.fillStyle = "#e8505f"
      g.fillRect(0, 0, s, s * 0.36)
      g.restore()
      line(g, s, 0.07, () => {
        for (const x of [0.32, 0.68]) {
          g.moveTo(s * x, s * 0.1)
          g.lineTo(s * x, s * 0.26)
        }
      }, "#7a2f45")
      drawFruit(g, plum, "mine", s * 0.5, s * 0.63, s * 0.4)
      break
    case "run":
      for (const [x, y, k] of [[0.24, 0.68, "mine"], [0.48, 0.56, "theirs"], [0.72, 0.68, "mine"], [0.36, 0.4, "mine"], [0.62, 0.38, "theirs"]] as const) drawFruit(g, plum, k, s * x, s * y, s * 0.32)
      g.fillStyle = "#c98a46"
      roundRect(g, s * 0.06, s * 0.66, s * 0.88, s * 0.24, s * 0.07)
      g.fill()
      line(g, s, 0.03, () => {
        g.moveTo(s * 0.08, s * 0.78)
        g.lineTo(s * 0.92, s * 0.78)
      }, "rgba(90, 50, 20, 0.5)")
      break
    case "jars":
      paintJar(g, s * 0.5, s * 0.53, s * 0.86, "#c2355b")
      break
    case "looks":
      g.translate(s * 0.5, s * 0.5)
      g.rotate(-0.6)
      roundRect(g, -s * 0.07, -s * 0.02, s * 0.14, s * 0.46, s * 0.06)
      g.fillStyle = "#c98a46"
      g.fill()
      roundRect(g, -s * 0.13, -s * 0.12, s * 0.26, s * 0.14, s * 0.04)
      g.fillStyle = "#d8dde6"
      g.fill()
      g.fillStyle = "#b184ee"
      g.beginPath()
      g.moveTo(-s * 0.13, -s * 0.12)
      g.quadraticCurveTo(-s * 0.18, -s * 0.36, 0, -s * 0.48)
      g.quadraticCurveTo(s * 0.18, -s * 0.36, s * 0.13, -s * 0.12)
      g.fill()
      break
    case "home":
      g.beginPath()
      g.moveTo(s * 0.5, s * 0.14)
      g.lineTo(s * 0.9, s * 0.5)
      g.lineTo(s * 0.78, s * 0.5)
      g.lineTo(s * 0.78, s * 0.84)
      g.lineTo(s * 0.58, s * 0.84)
      g.lineTo(s * 0.58, s * 0.6)
      g.lineTo(s * 0.42, s * 0.6)
      g.lineTo(s * 0.42, s * 0.84)
      g.lineTo(s * 0.22, s * 0.84)
      g.lineTo(s * 0.22, s * 0.5)
      g.lineTo(s * 0.1, s * 0.5)
      g.closePath()
      g.fill()
      break
    case "play":
    case "next":
      g.beginPath()
      g.moveTo(s * 0.3, s * 0.18)
      g.quadraticCurveTo(s * 0.26, s * 0.14, s * 0.26, s * 0.24)
      g.lineTo(s * 0.26, s * 0.76)
      g.quadraticCurveTo(s * 0.26, s * 0.88, s * 0.38, s * 0.82)
      g.lineTo(s * 0.82, s * 0.55)
      g.quadraticCurveTo(s * 0.88, s * 0.5, s * 0.82, s * 0.45)
      g.closePath()
      g.fill()
      break
    case "close":
      line(g, s, 0.12, () => {
        g.moveTo(s * 0.26, s * 0.26)
        g.lineTo(s * 0.74, s * 0.74)
        g.moveTo(s * 0.74, s * 0.26)
        g.lineTo(s * 0.26, s * 0.74)
      })
      break
    case "lock":
      line(g, s, 0.1, () => g.arc(s * 0.5, s * 0.42, s * 0.18, Math.PI, 0))
      roundRect(g, s * 0.22, s * 0.42, s * 0.56, s * 0.44, s * 0.1)
      g.fill()
      break
    case "tick":
      line(g, s, 0.14, () => {
        g.moveTo(s * 0.2, s * 0.52)
        g.lineTo(s * 0.42, s * 0.74)
        g.lineTo(s * 0.8, s * 0.28)
      })
      break
    case "clock":
      line(g, s, 0.09, () => g.arc(s / 2, s / 2, s * 0.36, 0, Math.PI * 2))
      line(g, s, 0.09, () => {
        g.moveTo(s * 0.5, s * 0.3)
        g.lineTo(s * 0.5, s * 0.52)
        g.lineTo(s * 0.64, s * 0.6)
      })
      break
    case "basket":
    case "basket-shut":
      basket(g, s, "shut")
      break
    case "basket-open":
      basket(g, s, "open")
      break
    case "shake":
      line(g, s, 0.09, () => {
        g.moveTo(s * 0.06, s * 0.3)
        g.quadraticCurveTo(s * 0.5, s * 0.16, s * 0.94, s * 0.24)
      }, "#a8703f")
      for (const [x, y, turn, tone] of [[0.16, 0.25, -0.9, "#6aa53d"], [0.4, 0.2, -2.1, "#8cc152"], [0.6, 0.19, -0.7, "#6aa53d"], [0.86, 0.23, -2.2, "#8cc152"]] as const) {
        g.save()
        g.translate(s * x, s * y)
        g.rotate(turn)
        g.fillStyle = tone
        g.beginPath()
        g.ellipse(s * 0.09, 0, s * 0.11, s * 0.055, 0, 0, Math.PI * 2)
        g.fill()
        g.restore()
      }
      drawFruit(g, plum, "mine", s * 0.33, s * 0.5, s * 0.38)
      drawFruit(g, plum, "theirs", s * 0.68, s * 0.68, s * 0.38)
      line(g, s, 0.045, () => {
        for (const [x, y, k] of [[0.33, 0.5, 1], [0.68, 0.68, 1]] as const) {
          g.moveTo(s * (x - 0.25), s * (y - 0.1 * k))
          g.quadraticCurveTo(s * (x - 0.3), s * y, s * (x - 0.25), s * (y + 0.1))
          g.moveTo(s * (x + 0.25), s * (y - 0.1 * k))
          g.quadraticCurveTo(s * (x + 0.3), s * y, s * (x + 0.25), s * (y + 0.1))
        }
      }, "#ffc845")
      break
    case "blossom":
      blossom(g, s / 2, s / 2, s * 0.48, "#ff9cc2", "#ffd257")
      break
    case "blossom-off":
      g.globalAlpha = 0.32
      blossom(g, s / 2, s / 2, s * 0.48, ink, "rgba(255, 255, 255, 0.4)")
      break
    case "ladybird":
      line(g, s, 0.05, () => {
        for (const y of [0.4, 0.58, 0.74]) {
          g.moveTo(s * 0.12, s * y)
          g.lineTo(s * 0.88, s * y)
        }
      }, "#2a1a1a")
      g.fillStyle = "#2a1a1a"
      g.beginPath()
      g.arc(s / 2, s * 0.3, s * 0.18, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = "#e23b32"
      g.beginPath()
      g.ellipse(s / 2, s * 0.58, s * 0.32, s * 0.34, 0, 0, Math.PI * 2)
      g.fill()
      line(g, s, 0.05, () => {
        g.moveTo(s / 2, s * 0.25)
        g.lineTo(s / 2, s * 0.92)
      }, "#2a1a1a")
      g.fillStyle = "#2a1a1a"
      for (const [x, y] of [[0.35, 0.5], [0.65, 0.5], [0.37, 0.72], [0.63, 0.72]] as const) {
        g.beginPath()
        g.arc(s * x, s * y, s * 0.06, 0, Math.PI * 2)
        g.fill()
      }
      break
    case "alone":
      // No ladybird: no help.
      g.save()
      g.translate(s * 0.14, s * 0.12)
      paintIcon(g, "ladybird", s * 0.72)
      g.restore()
      for (const [w, tone] of [[0.17, "#fff8ea"], [0.09, "#43264f"]] as const) {
        line(g, s, w, () => {
          g.moveTo(s * 0.12, s * 0.88)
          g.lineTo(s * 0.88, s * 0.12)
        }, tone)
      }
      break
    case "first":
      // Theirs is down before yours.
      drawFruit(g, plum, "theirs", s * 0.33, s * 0.64, s * 0.62)
      g.globalAlpha = 0.45
      drawFruit(g, plum, "mine", s * 0.73, s * 0.3, s * 0.48)
      break
    case "you":
      drawFruit(g, plum, "mine", s / 2, s * 0.53, s * 0.92)
      break
    case "them":
      drawFruit(g, plum, "theirs", s / 2, s * 0.53, s * 0.92)
      break
    case "turns":
      drawFruit(g, plum, "mine", s * 0.32, s * 0.56, s * 0.6)
      drawFruit(g, plum, "theirs", s * 0.7, s * 0.48, s * 0.6)
      break
    case "classic":
      dots(g, s, 4, 3, [8, 9, 10, 11], [4, 5])
      break
    case "wide":
      dots(g, s, 5, 4, [15, 11, 7, 3, 19], [16, 17, 18])
      break
    case "cones":
      drawFruit(g, plum, "cone", s * 0.36, s * 0.54, s * 0.8)
      drawFruit(g, plum, "cone", s * 0.7, s * 0.62, s * 0.62)
      break
    case "pull":
      drawFruit(g, plum, "mine", s * 0.5, s * 0.34, s * 0.62)
      line(g, s, 0.1, () => {
        g.moveTo(s * 0.5, s * 0.66)
        g.lineTo(s * 0.5, s * 0.92)
        g.moveTo(s * 0.34, s * 0.78)
        g.lineTo(s * 0.5, s * 0.93)
        g.lineTo(s * 0.66, s * 0.78)
      }, "#e8505f")
      break
    case "wild":
      drawFruit(g, plum, "wild", s / 2, s * 0.52, s * 0.96)
      break
    case "mix":
      drawFruit(g, plum, "mine", s * 0.3, s * 0.36, s * 0.48)
      drawFruit(g, plum, "wild", s * 0.7, s * 0.36, s * 0.48)
      drawFruit(g, plum, "cone", s * 0.32, s * 0.72, s * 0.48)
      drawFruit(g, plum, "theirs", s * 0.7, s * 0.72, s * 0.48)
      break
    case "lantern": {
      const glow = g.createRadialGradient(s / 2, s * 0.54, 0, s / 2, s * 0.54, s * 0.5)
      glow.addColorStop(0, "rgba(255, 214, 120, 0.9)")
      glow.addColorStop(1, "rgba(255, 200, 100, 0)")
      g.fillStyle = glow
      g.fillRect(0, 0, s, s)
      g.fillStyle = "#ff9e5e"
      g.beginPath()
      g.ellipse(s / 2, s * 0.54, s * 0.27, s * 0.31, 0, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = "rgba(255, 252, 225, 0.75)"
      g.beginPath()
      g.ellipse(s / 2, s * 0.54, s * 0.12, s * 0.25, 0, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = "#6b3f25"
      g.fillRect(s * 0.38, s * 0.18, s * 0.24, s * 0.07)
      g.fillRect(s * 0.38, s * 0.83, s * 0.24, s * 0.07)
      break
    }
    case "ribbon":
    case "ribbon-gold": {
      const gold = name === "ribbon-gold"
      g.fillStyle = gold ? "#b9770e" : "#c9304f"
      for (const k of [-1, 1]) {
        g.beginPath()
        g.moveTo(s * (0.5 + k * 0.04), s * 0.5)
        g.lineTo(s * (0.5 + k * 0.3), s * 0.94)
        g.lineTo(s * (0.5 + k * 0.17), s * 0.86)
        g.lineTo(s * (0.5 + k * 0.08), s * 0.97)
        g.closePath()
        g.fill()
      }
      star(g, s / 2, s * 0.4, s * 0.37, 12, 0.84)
      g.fillStyle = gold ? "#ffcf4a" : "#ef5a73"
      g.fill()
      g.fillStyle = "#fff3dc"
      g.beginPath()
      g.arc(s / 2, s * 0.4, s * 0.2, 0, Math.PI * 2)
      g.fill()
      blossom(g, s / 2, s * 0.4, s * 0.15, gold ? "#e09a1c" : "#ef5a73", gold ? "#fff3dc" : "#ffc845")
      break
    }
  }
  g.restore()
}

/** A jar of jam, `size` tall, its middle at (x, y). */
export function paintJar(g: Ctx, x: number, y: number, size: number, jam: string, full = true, gold = false): void {
  g.save()
  g.translate(x, y)
  g.scale(size, size)
  if (!full) {
    g.globalAlpha = 0.4
  }
  roundRect(g, -0.33, -0.27, 0.66, 0.74, 0.14)
  g.fillStyle = full ? "rgba(255, 255, 255, 0.55)" : "rgba(255, 255, 255, 0.35)"
  g.fill()
  if (full) {
    g.save()
    roundRect(g, -0.28, -0.23, 0.56, 0.65, 0.1)
    g.clip()
    g.fillStyle = jam
    g.beginPath()
    g.moveTo(-0.3, -0.12)
    g.quadraticCurveTo(-0.15, -0.18, 0, -0.12)
    g.quadraticCurveTo(0.15, -0.06, 0.3, -0.13)
    g.lineTo(0.3, 0.5)
    g.lineTo(-0.3, 0.5)
    g.fill()
    g.fillStyle = "rgba(0, 0, 0, 0.16)"
    for (const [px, py, r] of [[-0.14, 0.34, 0.07], [0.12, 0.36, 0.06], [0.18, 0, 0.045], [-0.2, 0, 0.05]] as const) {
      g.beginPath()
      g.arc(px, py, r, 0, Math.PI * 2)
      g.fill()
    }
    g.restore()
    // A paper label with a blossom on it.
    roundRect(g, -0.19, 0.04, 0.38, 0.25, 0.04)
    g.fillStyle = "#fff8e8"
    g.fill()
    blossom(g, 0, 0.165, 0.09, jam, "#ffd257")
  }
  g.strokeStyle = full ? "rgba(255, 255, 255, 0.85)" : "rgba(255, 255, 255, 0.8)"
  g.lineWidth = 0.028
  roundRect(g, -0.33, -0.27, 0.66, 0.74, 0.14)
  g.stroke()
  g.fillStyle = "rgba(255, 255, 255, 0.6)"
  roundRect(g, -0.26, -0.16, 0.05, 0.4, 0.03)
  g.fill()
  // A gingham cap tied with string.
  g.fillStyle = gold ? "#ffd257" : full ? "#fff3e2" : "rgba(255, 255, 255, 0.7)"
  g.beginPath()
  g.moveTo(-0.39, -0.2)
  g.quadraticCurveTo(-0.33, -0.5, 0, -0.5)
  g.quadraticCurveTo(0.33, -0.5, 0.39, -0.2)
  for (let k = 0; k < 6; k++) g.quadraticCurveTo(0.39 - (k + 0.5) * 0.13, -0.13, 0.39 - (k + 1) * 0.13, -0.2)
  g.fill()
  if (full) {
    g.save()
    g.clip()
    g.fillStyle = gold ? "#d9930f" : jam
    g.globalAlpha = 0.55
    for (let k = -4; k <= 4; k++) g.fillRect(k * 0.13 - 0.032, -0.52, 0.064, 0.4)
    for (let k = 0; k < 4; k++) g.fillRect(-0.4, -0.5 + k * 0.12, 0.8, 0.055)
    g.restore()
  }
  g.strokeStyle = full ? "#c98a46" : "rgba(255, 255, 255, 0.5)"
  g.lineWidth = 0.035
  g.beginPath()
  g.moveTo(-0.32, -0.275)
  g.quadraticCurveTo(0, -0.235, 0.32, -0.275)
  g.stroke()
  g.restore()
}

export const ic = (name: IconName, size = 24, color?: string, cls = "icon") => icon(size, (g, s) => paintIcon(g, name, s, color), cls)
