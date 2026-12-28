// The yards: sky, hill, walls, what stands behind them, and the child's fort.
// Everything is placed in the simulation's own measure (a hundred across, up
// is up) through a `View`, so what is drawn is what is hit.

import type { PieceId } from "../core/fort.ts"
import { RIDGE_Y, type Scuffle, SPOTS, WALL, wallOf } from "../core/sim.ts"
import { blob, type G, INK, oval } from "./creatures.ts"

/** Yard to screen: `k` pixels to one of its measures, its (0, 0) at `x`, `y`. */
export type View = { readonly k: number; readonly x: number; readonly y: number; readonly w: number; readonly h: number }
/** Draw in the yard's own measure at a place in it: up is -y. */
export function at(g: G, v: View, x: number, y: number, draw: () => void, scale = 1): void {
  g.save()
  g.translate(v.x + x * v.k, v.y - y * v.k)
  g.scale(v.k * scale, v.k * scale)
  draw()
  g.restore()
}

type Light = { readonly top: string; readonly low: string; readonly far: string; readonly mid: string; readonly snow: string; readonly side: string }
const DAY: Light = { top: "#7fb4e6", low: "#dff0fb", far: "#b7d3ec", mid: "#cfe2f3", snow: "#f4f9ff", side: "#c3d8ef" }
const DUSK: Light = { top: "#2b2f66", low: "#c87fa0", far: "#5d5f9c", mid: "#7b7fb8", snow: "#c5cdee", side: "#8f9ad0" }
/** Each yard's own sky by day. */
const SKY: readonly (readonly [string, string])[] = [["#7fb4e6", "#e6f3fb"], ["#9cc3e0", "#f6ecd9"], ["#86bfd8", "#f9e3cf"], ["#6ea6e0", "#d9ecfb"], ["#8fb6e8", "#eef6ff"], ["#8aa4d8", "#ffe0c2"], ["#7cc0cf", "#e3f5ea"], ["#79aee0", "#d4f0f2"], ["#7ba7c4", "#dfeee6"], ["#93b7e8", "#fbe9d2"], ["#7c93b8", "#cfdbe8"], ["#8da0d0", "#f3d9d5"], ["#84b8e2", "#fdeedd"], ["#7fa6dc", "#ffe2ea"], ["#7ba7c4", "#dfeee6"], ["#8cc0dc", "#fff0d6"]]
export const lightOf = (yard: number, dusk: boolean): Light => (dusk ? DUSK : { ...DAY, top: SKY[yard]?.[0] ?? DAY.top, low: SKY[yard]?.[1] ?? DAY.low })

const hill = (g: G, v: View, color: string, base: number, up: number, wide: number, from: number): void => {
  g.beginPath()
  g.moveTo(0, v.h)
  const y = (x: number) => v.y - (base + Math.sin(x / wide + from) * up + Math.sin(x / wide / 2.3 + from * 2) * up * 0.6) * v.k
  for (let i = 0; i <= 24; i++) {
    const px = (v.w * i) / 24
    g.lineTo(px, y((px - v.x) / v.k))
  }
  g.lineTo(v.w, v.h)
  g.closePath()
  g.fillStyle = color
  g.fill()
}
const snowcap = (g: G, x: number, y: number, w: number, h = 1.6): void => blob(g, "#f7fbff", () => {
  g.moveTo(x - w, y + h * 0.4)
  g.quadraticCurveTo(x - w * 0.9, y - h, x, y - h)
  g.quadraticCurveTo(x + w * 0.9, y - h, x + w, y + h * 0.4)
  g.quadraticCurveTo(x + w * 0.5, y + h, x, y + h * 0.3)
  g.quadraticCurveTo(x - w * 0.5, y + h, x - w, y + h * 0.4)
}, 0.5)
const post = (g: G, color: string, x: number, y: number, w: number, h: number): void => blob(g, color, () => g.rect(x - w / 2, y - h, w, h), 0.5)
const pine = (g: G, x: number, y: number, s: number, dark: string, light: string): void => {
  post(g, "#6d4630", x, y, s * 0.18, s * 0.3)
  for (const [k, w] of [[0.2, 0.46], [0.48, 0.36], [0.74, 0.25]] as const) {
    blob(g, dark, () => {
      g.moveTo(x - s * w, y - s * k)
      g.lineTo(x + s * w, y - s * k)
      g.lineTo(x, y - s * (k + 0.42))
      g.closePath()
    }, 0.5)
    blob(g, light, () => {
      g.moveTo(x - s * w * 0.55, y - s * (k + 0.19))
      g.lineTo(x + s * w * 0.55, y - s * (k + 0.19))
      g.lineTo(x, y - s * (k + 0.42))
      g.closePath()
    }, 0)
  }
}
const house = (g: G, x: number, y: number, s: number, wall: string, roof: string, lit: boolean): void => {
  post(g, "#8a5c48", x + s * 0.25, y - s * 0.62, s * 0.14, s * 0.3)
  blob(g, wall, () => g.rect(x - s * 0.42, y - s * 0.5, s * 0.84, s * 0.5), 0.5)
  blob(g, roof, () => {
    g.moveTo(x - s * 0.56, y - s * 0.46)
    g.lineTo(x, y - s * 0.92)
    g.lineTo(x + s * 0.56, y - s * 0.46)
    g.closePath()
  }, 0.5)
  blob(g, "#f7fbff", () => {
    g.moveTo(x - s * 0.34, y - s * 0.64)
    g.lineTo(x, y - s * 0.95)
    g.lineTo(x + s * 0.34, y - s * 0.64)
    g.quadraticCurveTo(x + s * 0.1, y - s * 0.7, x, y - s * 0.62)
    g.quadraticCurveTo(x - s * 0.15, y - s * 0.72, x - s * 0.34, y - s * 0.64)
  }, 0.4)
  blob(g, lit ? "#ffd46b" : "#6f86a8", () => g.rect(x - s * 0.26, y - s * 0.36, s * 0.2, s * 0.2), 0.4)
  blob(g, "#7a4b3a", () => g.rect(x + s * 0.08, y - s * 0.36, s * 0.2, s * 0.36), 0.4)
}

/** What a yard is known by. Drawn behind the hill, about the middle. */
function landmark(g: G, v: View, yard: number, t: number, dusk: boolean, wind: number): void {
  const put = (x: number, y: number, draw: () => void, s = 1) => at(g, v, x, y, draw, s)
  const dark = dusk ? "#2c4a5c" : "#3f7a63"
  const pale = dusk ? "#7f93bd" : "#dbeef2"
  switch (yard) {
    case 0:
      put(40, 11, () => {
        for (let i = -4; i <= 4; i++) if (i !== 0) {
          post(g, "#e9d9bd", i * 4.4, 0, 2.2, 10)
          snowcap(g, i * 4.4, -10, 1.5, 1.1)
        }
        blob(g, "#e9d9bd", () => g.rect(-19, -7, 15.6, 1.4), 0.4)
        blob(g, "#e9d9bd", () => g.rect(3.4, -7, 15.6, 1.4), 0.4)
        g.beginPath()
        g.arc(0, -9, 5.4, Math.PI, 0)
        g.strokeStyle = INK
        g.lineWidth = 2.4
        g.stroke()
        g.strokeStyle = "#2f7a55"
        g.lineWidth = 1.5
        g.stroke()
      })
      return
    case 1:
      put(34, 12, () => {
        house(g, -4, 0, 20, "#e8b98a", "#a8524a", dusk)
        house(g, 16, 1, 16, "#a9c3a0", "#5b6a94", dusk)
        for (const x of [30, 33.4, 36.8]) {
          blob(g, "#f4f4ee", () => g.roundRect(x - 1.2, -5, 2.4, 5, 0.8), 0.4)
          blob(g, "#c94f4f", () => g.rect(x - 0.8, -5.8, 1.6, 1), 0.3)
        }
      })
      return
    case 2:
      for (const [x, s] of [[30, 1], [47, 1.25]] as const) put(x, 11, () => {
        post(g, "#7a5334", 0, 0, 2, 10)
        blob(g, dusk ? "#6f7ab0" : "#e6eef6", () => {
          oval(g, 0, -14, 8, 6.6)
        }, 0.6)
        for (const [px, py] of [[-4, -13], [0, -16.4], [3.6, -12], [-0.6, -11]] as const) blob(g, "#d9b53c", () => {
          g.moveTo(px, py - 2)
          g.quadraticCurveTo(px + 1.8, py + 1.4, px, py + 1.5)
          g.quadraticCurveTo(px - 1.8, py + 1.4, px, py - 2)
        }, 0.4)
      }, s)
      return
    case 3:
      put(36, 14, () => {
        blob(g, "#d9c3a0", () => {
          g.moveTo(-5.6, 0)
          g.lineTo(-3.4, -19)
          g.lineTo(3.4, -19)
          g.lineTo(5.6, 0)
          g.closePath()
        }, 0.6)
        blob(g, "#a8524a", () => {
          g.moveTo(-4.2, -18.6)
          g.quadraticCurveTo(0, -26, 4.2, -18.6)
          g.closePath()
        }, 0.6)
        g.save()
        g.translate(0, -18.4)
        g.rotate(t * wind * 0.09)
        for (let i = 0; i < 4; i++) {
          g.rotate(Math.PI / 2)
          blob(g, "#f7fbff", () => g.rect(0.4, 1.4, 3, 11), 0.5)
        }
        blob(g, "#7a4b3a", () => g.arc(0, 0, 1.2, 0, 7), 0.4)
        g.restore()
      })
      return
    case 4:
      for (const [x, c] of [[24, "#d2553f"], [37, "#4b6fae"], [50, "#e8b23c"]] as const) put(x, 13, () => {
        post(g, "#e9d9bd", 0, 0, 0.9, 13)
        const s = Math.sin(t * 3 + x) * 0.8
        blob(g, c, () => {
          g.moveTo(0.3, -13)
          g.quadraticCurveTo(3, -12.4 + s, 6, -10.6)
          g.lineTo(0.3, -8)
          g.closePath()
        }, 0.5)
      })
      return
    case 5:
      put(38, 10, () => {
        house(g, -14, 0, 18, "#c9a0b0", "#7a4b6a", true)
        house(g, 14, 0, 18, "#a0b4d0", "#48558c", true)
        // A string of lanterns across the square.
        g.beginPath()
        g.moveTo(-14, -15)
        g.quadraticCurveTo(0, -8, 14, -15)
        g.strokeStyle = INK
        g.lineWidth = 0.6
        g.stroke()
        for (const [i, x] of [-10, -5, 0, 5, 10].entries()) blob(g, ["#ffb35a", "#ff7d6b", "#ffd46b", "#8fd0c0", "#ffb35a"][i] as string, () => oval(g, x, -11 - (x * x) / 34 + 1.6, 1.6, 2), 0.5)
      })
      return
    case 6:
      put(38, 9, () => {
        for (const [x, w, hh] of [[-12, 10, 11], [6, 12, 14]] as const) blob(g, dark, () => {
          g.moveTo(x - w, 0)
          g.quadraticCurveTo(x - w - 1.5, -hh, x, -hh)
          g.quadraticCurveTo(x + w + 1.5, -hh, x + w, 0)
          g.closePath()
        }, 0.6)
        snowcap(g, -12, -10.4, 8, 2)
        snowcap(g, 6, -13.4, 9.6, 2.2)
        // Somebody's front door.
        blob(g, "#22344a", () => {
          g.moveTo(2.8, 0)
          g.lineTo(2.8, -3.2)
          g.quadraticCurveTo(6, -7, 9.2, -3.2)
          g.lineTo(9.2, 0)
          g.closePath()
        }, 0.5)
      })
      return
    case 7:
      put(40, 9, () => {
        blob(g, dusk ? "#8aa0d8" : "#bfe6f2", () => oval(g, 0, 0, 25, 6), 0.6)
        for (const [x, y] of [[-12, -1], [2, 1.6], [9, -2]] as const) {
          g.beginPath()
          g.moveTo(x, y)
          g.lineTo(x + 6, y - 0.8)
          g.strokeStyle = "#ffffff"
          g.lineWidth = 0.7
          g.stroke()
        }
        blob(g, "#a8524a", () => {
          g.moveTo(-8, -6)
          g.quadraticCurveTo(0, -1.4, 8, -6)
          g.lineTo(6, -2)
          g.lineTo(-6, -2)
          g.closePath()
        }, 0.5)
        snowcap(g, 0, -4.6, 6, 1.3)
      })
      return
    case 8:
      for (const [x, s] of [[22, 20], [35, 30], [48, 23], [57, 34]] as const) put(x, 10, () => pine(g, 0, 0, s, dark, pale))
      return
    case 9:
      for (const [x, s] of [[27, 1], [44, 1.3]] as const) put(x, 11, () => {
        blob(g, "#d9b56a", () => {
          g.moveTo(-6, 0)
          g.quadraticCurveTo(-7, -10, 0, -11)
          g.quadraticCurveTo(7, -10, 6, 0)
          g.closePath()
        }, 0.6)
        snowcap(g, 0, -9.4, 5, 2.4)
      }, s)
      return
    case 10:
      put(38, 12, () => {
        for (const [x, w, hh] of [[-15, 13, 26], [4, 17, 36], [22, 12, 24]] as const) {
          blob(g, dusk ? "#4a4f86" : "#8296b8", () => {
            g.moveTo(x - w, 0)
            g.lineTo(x - w * 0.2, -hh)
            g.lineTo(x + w * 0.2, -hh * 0.82)
            g.lineTo(x + w, 0)
            g.closePath()
          }, 0.6)
          blob(g, "#f7fbff", () => {
            g.moveTo(x - w * 0.5, -hh * 0.62)
            g.lineTo(x - w * 0.2, -hh)
            g.lineTo(x + w * 0.2, -hh * 0.82)
            g.lineTo(x + w * 0.46, -hh * 0.55)
            g.lineTo(x + w * 0.1, -hh * 0.66)
            g.lineTo(x - w * 0.12, -hh * 0.54)
            g.closePath()
          }, 0.4)
        }
      })
      return
    case 12:
      // Two made by somebody, side by side.
      for (const [x, s, c] of [[32, 1.1, "#d5324a"], [44, 0.85, "#4b6fae"]] as const) put(x, 11, () => {
        blob(g, "#f7fbff", () => oval(g, 0, -5, 6, 5.4), 0.6)
        blob(g, "#f7fbff", () => oval(g, 0, -13, 4.2, 4), 0.6)
        blob(g, c, () => g.roundRect(-3.8, -10.6, 7.6, 2, 1), 0.5)
        blob(g, "#f0862f", () => {
          g.moveTo(0, -13)
          g.lineTo(5, -12.2)
          g.lineTo(0, -11.6)
          g.closePath()
        }, 0.4)
        for (const ex of [-1.5, 1.5]) blob(g, INK, () => g.arc(ex, -14.4, 0.5, 0, 7), 0)
      }, s)
      return
    case 13:
      put(38, 11, () => {
        // A frozen fountain, open like a flower.
        blob(g, "#7e97bd", () => g.roundRect(-11, -4, 22, 4, 1), 0.6)
        for (const a of [-0.9, -0.45, 0, 0.45, 0.9]) blob(g, "#bfe6f6", () => {
          const x = Math.sin(a) * 17
          const y = -4 - Math.cos(a) * 19
          g.moveTo(-1.4, -4)
          g.quadraticCurveTo(x * 0.2, y, x, y)
          g.quadraticCurveTo(x * 0.5, y * 0.7, 1.4, -4)
          g.closePath()
        }, 0.5)
      })
      return
    case 14:
      for (const [i, x] of [27, 38, 49].entries()) put(x, 11, () => {
        post(g, "#4a3a4e", 0, 0, 1.1, 14 + i * 2)
        lantern(g, 0, -13 - i * 2, t + i)
      })
      return
    case 15:
      put(38, 11, () => {
        // A signpost that points every way.
        post(g, "#8a5c48", 0, 0, 1.6, 22)
        for (const [i, c] of ["#e8b23c", "#8fc4ea", "#d2553f"].entries()) {
          const s = i % 2 ? -1 : 1
          const y = -19 + i * 5.4
          blob(g, c, () => {
            g.moveTo(-3 * s, y - 2)
            g.lineTo(9 * s, y - 2)
            g.lineTo(12 * s, y)
            g.lineTo(9 * s, y + 2)
            g.lineTo(-3 * s, y + 2)
            g.closePath()
          }, 0.5)
        }
      })
      return
    default:
      put(37, 9, () => {
        blob(g, dusk ? "#7b7fb8" : "#d6e4f3", () => {
          g.moveTo(-20, 0)
          g.quadraticCurveTo(-13, -23, 0, -23)
          g.quadraticCurveTo(13, -23, 20, 0)
          g.closePath()
        }, 0.6)
        post(g, "#8a5c48", 8, -17.6, 2.6, 6)
        const puff = (t * 0.35) % 1
        g.save()
        g.globalAlpha *= 1 - puff
        blob(g, "#ffffff", () => g.arc(8 + puff * 3, -25 - puff * 7, 1.4 + puff * 1.6, 0, 7), 0)
        g.restore()
        blob(g, "#2f7a55", () => g.arc(-1, -6.4, 6.2, 0, 7), 0.7)
        blob(g, "#ffd46b", () => g.arc(-1, -8, 1.6, 0, 7), 0.4)
        blob(g, "#e8b23c", () => g.arc(3, -5.4, 0.7, 0, 7), 0.3)
      })
  }
}

/** Sky, sun or moon, far hills and the yard's landmark. `through`: 0 to 1, how far the round is: the sun goes down with it. */
export function drawBehind(g: G, v: View, p: { readonly yard: number; readonly dusk: boolean; readonly t: number; readonly wind: number; readonly through: number; readonly sled: boolean }): void {
  const c = lightOf(p.yard, p.dusk)
  const sky = g.createLinearGradient(0, 0, 0, v.y)
  sky.addColorStop(0, c.top)
  sky.addColorStop(1, c.low)
  g.fillStyle = sky
  g.fillRect(0, 0, v.w, v.h)
  // The sun, or the moon, over the yard and down: when it is down the bell rings.
  const sx = v.x + (18 + p.through * 62) * v.k
  const sy = v.y - (66 - p.through * p.through * 34) * v.k
  g.beginPath()
  g.arc(sx, Math.max(sy, 20), 5.4 * v.k, 0, 7)
  g.fillStyle = p.dusk ? "#fdf3d0" : "#fff1b8"
  g.fill()
  if (p.dusk) {
    for (let i = 0; i < 16; i++) {
      const x = ((i * 137) % 100) / 100
      const y = ((i * 61) % 100) / 100
      g.beginPath()
      g.arc(x * v.w, y * v.y * 0.5, 0.9 + (Math.sin(p.t * 2 + i * 3) + 1) * 0.5, 0, 7)
      g.fillStyle = "#fdf3d0"
      g.fill()
    }
  }
  if (p.sled) {
    // The hill the sled runs along, behind the others, with snow on its top.
    g.fillStyle = c.far
    g.fillRect(0, v.y - (RIDGE_Y - 3) * v.k, v.w, RIDGE_Y * v.k)
    g.beginPath()
    g.moveTo(0, v.y - RIDGE_Y * v.k)
    g.lineTo(v.w, v.y - RIDGE_Y * v.k)
    g.lineTo(v.w, v.y - (RIDGE_Y - 5) * v.k)
    g.quadraticCurveTo(v.w * 0.5, v.y - (RIDGE_Y - 9) * v.k, 0, v.y - (RIDGE_Y - 5) * v.k)
    g.closePath()
    g.fillStyle = c.snow
    g.fill()
    g.strokeStyle = c.side
    g.lineWidth = 0.8 * v.k
    g.stroke()
  }
  hill(g, v, c.far, 27, 4, 15, p.yard * 1.7)
  hill(g, v, c.mid, 14, 2.5, 21, p.yard * 2.9 + 1)
  landmark(g, v, p.yard, p.t, p.dusk, p.wind)
}

/** The ground: the lawn, the bank, the top of the hill. */
export function drawGround(g: G, v: View, light: Light): void {
  const X = (x: number) => v.x + x * v.k
  const Y = (y: number) => v.y - y * v.k
  g.beginPath()
  g.moveTo(0, Y(0))
  g.lineTo(X(63), Y(0))
  g.quadraticCurveTo(X(66), Y(0.5), X(66.6), Y(7))
  g.quadraticCurveTo(X(67), Y(9), X(69), Y(9))
  g.lineTo(X(80), Y(9))
  g.quadraticCurveTo(X(82.6), Y(9.6), X(83), Y(18))
  g.quadraticCurveTo(X(83.4), Y(21), X(86), Y(21))
  g.lineTo(Math.max(v.w, X(104)), Y(21))
  g.lineTo(Math.max(v.w, X(104)), v.h)
  g.lineTo(0, v.h)
  g.closePath()
  g.fillStyle = light.snow
  g.fill()
  g.strokeStyle = light.side
  g.lineWidth = 0.9 * v.k
  g.stroke()
  // The shaded faces of the two banks, and drifts down the front.
  for (const [x, y, w, hh] of [[70, 5, 14, 3], [90, 15, 15, 4], [30, -6, 24, 2], [66, -13, 30, 2.4], [22, -21, 26, 2.2], [80, -28, 26, 2.6], [36, -36, 30, 2.4]] as const) {
    if (Y(y) > v.h + 20) continue
    g.beginPath()
    oval(g, X(x), Y(y), w * v.k, hh * v.k)
    g.fillStyle = light.side
    g.globalAlpha = 0.5
    g.fill()
    g.globalAlpha = 1
  }
  // Small firs in front, where a tall frame has room.
  for (const [x, y, s] of [[88, -30, 17], [97, -36, 13], [2, -38, 15]] as const) if (Y(y) < v.h + 6 && Y(y) > Y(-20)) at(g, v, x, y, () => pine(g, 0, 0, s, "#3f7a63", light.snow))
}

/** A wall of snow blocks. `share` of it still stands. */
export function drawWall(g: G, w: number, h: number, light: Light): void {
  blob(g, light.snow, () => g.roundRect(-w / 2 - 1.6, -h, w + 3.2, h, 1.4))
  g.strokeStyle = light.side
  g.lineWidth = 0.7
  for (let y = 3; y < h - 1; y += 3) {
    g.beginPath()
    g.moveTo(-w / 2 - 1, -y)
    g.lineTo(w / 2 + 1, -y)
    g.stroke()
    g.beginPath()
    g.moveTo((y % 2) * 1.6 - 0.8, -y)
    g.lineTo((y % 2) * 1.6 - 0.8, -Math.min(h - 1, y + 3))
    g.stroke()
  }
}
export function drawRivalWall(g: G, v: View, s: Scuffle, i: number, light: Light, dusk: boolean, t: number): void {
  const r = s.rivals[i]
  if (!r) return
  const b = wallOf(r)
  at(g, v, b.x + b.w / 2, b.y, () => {
    drawWall(g, b.w, b.h, light)
    if (dusk) lantern(g, 0, -b.h, t + i)
  })
}
export function lantern(g: G, x: number, y: number, t: number): void {
  const glow = g.createRadialGradient(x, y - 2, 0, x, y - 2, 11)
  glow.addColorStop(0, "rgba(255,205,110,0.75)")
  glow.addColorStop(1, "rgba(255,205,110,0)")
  g.fillStyle = glow
  g.fillRect(x - 11, y - 13, 22, 22)
  blob(g, "#ffd46b", () => g.roundRect(x - 1.5, y - 3.6, 3, 3.6, 0.6), 0.6)
  blob(g, "#ff9a3d", () => oval(g, x + Math.sin(t * 6) * 0.15, y - 1.5, 0.5, 1), 0)
}

/** Which way the wind blows and how hard: a striped sock on a pole. `turning`: it is about to change. */
export function drawSock(g: G, wind: number, t: number, turning: boolean): void {
  post(g, "#8a5c48", 0, 0, 1.1, 22)
  const k = Math.max(-1, Math.min(1, wind / 16))
  const s = turning ? Math.sin(t * 22) * 0.35 : Math.sin(t * 5) * 0.06
  g.save()
  g.translate(0, -21)
  // Hanging when it is still; straight out in a gale.
  g.rotate((k >= 0 ? 1 : -1) * (Math.PI / 2 - Math.min(1, Math.abs(k) * 1.5) * (Math.PI / 2 - 0.1)) + s)
  g.scale(k >= 0 ? 1 : -1, 1)
  for (let i = 0; i < 4; i++) blob(g, i % 2 ? "#f7fbff" : "#e2542f", () => {
    g.moveTo(i * 3.4, -2.4 + i * 0.4)
    g.lineTo(i * 3.4 + 3.4, -2 + i * 0.4)
    g.lineTo(i * 3.4 + 3.4, 2 - i * 0.4)
    g.lineTo(i * 3.4, 2.4 - i * 0.4)
    g.closePath()
  }, 0.5)
  g.restore()
}

/** The bough over the bank: full of snow, or shaken bare. */
export function drawBough(g: G, v: View, full: number, heap: number | null): void {
  const s = SPOTS[1]
  at(g, v, s.x, s.y, () => {
    post(g, "#6d4630", 9.6, 0, 3, 40)
    g.beginPath()
    g.moveTo(9, -31)
    g.quadraticCurveTo(3, -29, -5, -26)
    g.strokeStyle = INK
    g.lineWidth = 2.8
    g.lineCap = "round"
    g.stroke()
    g.strokeStyle = "#6d4630"
    g.lineWidth = 1.6
    g.stroke()
    for (const [x, y] of [[-5, -25], [-1, -26.4], [3.4, -28]] as const) blob(g, "#3f7a63", () => {
      g.moveTo(x - 3, y - 0.4)
      g.lineTo(x + 2.4, y - 1.6)
      g.lineTo(x - 0.6, y + 3.4)
      g.closePath()
    }, 0.5)
    if (full > 0.15) {
      // A heap ready to fall has a ring of sparkles; one still growing does not.
      snowcap(g, -0.6, -28.6, 6.4 * full, 4 * full)
      if (full >= 1) for (const [x, y] of [[-6, -34], [0, -36], [6, -34.6]] as const) {
        g.beginPath()
        g.moveTo(x - 1, y)
        g.lineTo(x + 1, y)
        g.moveTo(x, y - 1)
        g.lineTo(x, y + 1)
        g.strokeStyle = INK
        g.lineWidth = 0.5
        g.stroke()
      }
    }
  })
  if (heap !== null) at(g, v, s.x, heap, () => blob(g, "#f7fbff", () => oval(g, 0, 0, 6, 3.4)))
}
/** The sled on the ridge, with a parcel or without. */
export function drawSled(g: G, t: number, parcel: boolean): void {
  g.save()
  g.rotate(Math.sin(t * 9) * 0.03)
  for (const y of [-0.4]) {
    g.beginPath()
    g.moveTo(-7, y - 2)
    g.quadraticCurveTo(-8.4, y, -5.4, y)
    g.lineTo(6, y)
    g.strokeStyle = INK
    g.lineWidth = 1
    g.stroke()
  }
  blob(g, "#a8524a", () => g.roundRect(-5.6, -3.2, 11.4, 1.8, 0.6), 0.6)
  if (parcel) {
    blob(g, "#e8b23c", () => g.roundRect(-4, -9.6, 8, 6.4, 0.6))
    blob(g, "#2f7a55", () => g.rect(-0.8, -9.6, 1.6, 6.4), 0.3)
    for (const s of [-1, 1]) blob(g, "#2f7a55", () => oval(g, s * 1.5, -10.4, 1.5, 0.9, s * -0.5), 0.4)
  }
  g.restore()
}

// ─── The fort ────────────────────────────────────────────────────────────────

const star = (g: G, x: number, y: number, r: number, color: string): void => blob(g, color, () => {
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2
    g.lineTo(x + Math.cos(a) * r * (i % 2 ? 0.45 : 1), y + Math.sin(a) * r * (i % 2 ? 0.45 : 1))
  }
  g.closePath()
}, 0.5)
/** Behind the child, round (0, 0) at the foot of the front wall's middle: reaches from -28 to 3, and up to 52. */
export function drawFort(g: G, built: readonly string[], t: number, wind: number, light: Light): void {
  const has = (id: string) => built.includes(id)
  const up = has("drum") ? 12 : 0
  const top = -30 - up
  const sway = Math.sin(t * 2.2) * 0.5
  if (has("tower")) {
    if (has("spire")) {
      blob(g, "#a8524a", () => {
        g.moveTo(-26, top - 1)
        g.quadraticCurveTo(-19.6, top - 4, -18.4, top - 14)
        g.quadraticCurveTo(-17.2, top - 4, -10.8, top - 1)
        g.closePath()
      })
      if (has("star")) star(g, -18.4, top - 15.4, 2.6 + sway * 0.3, "#ffd34d")
    }
    if (up > 0) {
      blob(g, light.snow, () => g.roundRect(-23.4, top, 10, 14, 1))
      blob(g, INK, () => g.roundRect(-19.4, top + 4, 2, 4.4, 1), 0)
    }
    blob(g, light.snow, () => g.roundRect(-25, -30, 13.2, 30, 1.2))
    g.strokeStyle = light.side
    g.lineWidth = 0.7
    for (let y = -26; y < 0; y += 4) {
      g.beginPath()
      g.moveTo(-24.4, y)
      g.lineTo(-12.4, y)
      g.stroke()
    }
    if (!has("spire")) for (const x of [-23, -18.4, -13.8]) blob(g, light.snow, () => g.rect(x - 1.5 + (up ? (x + 18.4) * -0.25 : 0), top - 2.6, 3, 3), 0.6)
    if (has("window")) {
      blob(g, "#ffd46b", () => {
        g.moveTo(-20.6, -17)
        g.lineTo(-20.6, -21)
        g.quadraticCurveTo(-18.4, -24.4, -16.2, -21)
        g.lineTo(-16.2, -17)
        g.closePath()
      }, 0.7)
      g.beginPath()
      g.moveTo(-18.4, -23)
      g.lineTo(-18.4, -17)
      g.moveTo(-20.6, -20)
      g.lineTo(-16.2, -20)
      g.strokeStyle = INK
      g.lineWidth = 0.5
      g.stroke()
    }
    if (has("wreath")) {
      g.beginPath()
      g.arc(-18.4, -11.6, 2.7, 0, 7)
      g.strokeStyle = INK
      g.lineWidth = 2.4
      g.stroke()
      g.strokeStyle = "#2f7a55"
      g.lineWidth = 1.5
      g.stroke()
      blob(g, "#d5324a", () => oval(g, -18.4, -9, 1.3, 0.8), 0.4)
    }
    if (has("ice")) for (const [x, l] of [[-24, 4], [-21.8, 6], [-15, 5], [-12.8, 3.4]] as const) blob(g, "#a9dcf2", () => {
      g.moveTo(x - 0.8, -29)
      g.lineTo(x + 0.8, -29)
      g.lineTo(x, -29 + l)
      g.closePath()
    }, 0.4)
    if (has("bell")) {
      g.save()
      g.translate(-11.4, -27)
      g.rotate(sway * 0.3)
      blob(g, "#e8b23c", () => {
        g.moveTo(-1.2, 1)
        g.quadraticCurveTo(-1.2, -1.8, 0.8, -1.8)
        g.quadraticCurveTo(2.8, -1.8, 2.8, 1)
        g.lineTo(3.4, 2)
        g.lineTo(-1.8, 2)
        g.closePath()
      }, 0.5)
      g.restore()
    }
    if (has("owlbox")) {
      blob(g, "#8a5c48", () => g.rect(-27.6, -17, 4, 5), 0.5)
      blob(g, INK, () => g.arc(-25.6, -14.6, 1.1, 0, 7), 0)
      blob(g, "#8a6a4a", () => oval(g, -25.4, -18.6 - Math.abs(sway), 1.7, 1.5), 0.5)
      blob(g, "#e2542f", () => oval(g, -24.8, -18.2 - Math.abs(sway), 1, 1), 0)
    }
    if (has("ladder")) {
      g.strokeStyle = INK
      g.lineWidth = 0.8
      g.beginPath()
      for (const x of [-14.6, -11.8]) {
        g.moveTo(x + 2, 0)
        g.lineTo(x, -14)
      }
      for (let y = 2; y < 14; y += 2.6) {
        g.moveTo(-12.6 - y * 0.14, -y)
        g.lineTo(-9.8 - y * 0.14, -y)
      }
      g.stroke()
    }
  }
  if (has("bank")) {
    blob(g, light.snow, () => g.roundRect(-14, -11, 10, 11, 1.2))
    g.strokeStyle = light.side
    g.lineWidth = 0.7
    for (const [y, x] of [[-3.6, -10.4], [-7.2, -7.6]] as const) {
      g.beginPath()
      g.moveTo(-13.4, y)
      g.lineTo(-4.6, y)
      g.moveTo(x, y)
      g.lineTo(x, y + 3.6)
      g.stroke()
    }
    if (has("teeth")) for (const x of [-12.4, -9, -5.6]) blob(g, light.snow, () => g.rect(x - 1.1, -13.4, 2.2, 2.8), 0.6)
    if (has("candles")) for (const x of [-11, -7.4]) {
      blob(g, "#d5324a", () => g.rect(x - 0.5, -15.6, 1, 3), 0.4)
      blob(g, "#ffc93d", () => oval(g, x, -16.8, 0.6, 1.1), 0.3)
    }
    if (has("stocking")) blob(g, "#d5324a", () => {
      g.moveTo(-12.8, -8.6)
      g.lineTo(-10.4, -8.6)
      g.lineTo(-10.2, -5)
      g.quadraticCurveTo(-7.6, -5, -7.8, -3)
      g.lineTo(-12.4, -3)
      g.closePath()
    }, 0.5)
    if (has("lamp")) lantern(g, -5.2, -11, t)
  }
  if (has("slide")) blob(g, "#a9dcf2", () => {
    g.moveTo(-26, 0)
    g.quadraticCurveTo(-31, -1, -34, 0)
    g.quadraticCurveTo(-29, -9, -25, -13)
    g.closePath()
  }, 0.6)
  if (has("flag")) {
    const x = has("tower") ? -23 : -11
    const y = has("tower") ? top - 1 : -8
    post(g, "#8a5c48", x, y, 0.9, 11)
    const k = wind < -2 ? -1 : 1
    blob(g, "#2f8f6b", () => {
      g.moveTo(x, y - 11)
      g.quadraticCurveTo(x + 3 * k, y - 12 + sway, x + 6.4 * k, y - 9.8 + sway)
      g.quadraticCurveTo(x + 3 * k, y - 8.4 + sway, x, y - 6.6)
      g.closePath()
    }, 0.5)
  }
  if (has("vane")) {
    post(g, "#8a5c48", -3.4, 0, 0.8, 21)
    g.save()
    g.translate(-3.4, -21.4)
    g.rotate(t * (wind === 0 ? 0.8 : wind * 0.25))
    for (let i = 0; i < 4; i++) {
      g.rotate(Math.PI / 2)
      blob(g, i % 2 ? "#e8b23c" : "#e2542f", () => {
        g.moveTo(0, 0)
        g.lineTo(3.8, -0.4)
        g.lineTo(2, 2)
        g.closePath()
      }, 0.4)
    }
    g.restore()
  }
}
/** Where to look to see a piece by itself: the middle, and how much round it. */
/** All that a whole fort takes up, from its foot: left, right and top. */
export const FORT = { left: -36, right: 4, top: 61 } as const
export const CLOSE: Readonly<Record<PieceId, readonly [number, number, number]>> = { bank: [-9, -6, 19], flag: [-8, -13, 17], tower: [-18.4, -16, 40], teeth: [-9, -8, 18], lamp: [-7, -9.6, 19], window: [-18.4, -20.6, 17], berries: [0, -5.6, 14], ice: [-18.4, -27, 19], slide: [-27, -7, 24], bell: [-12, -26.6, 15], stocking: [-9.6, -6, 14], vane: [-3.4, -17, 22], arch: [0, -6, 19], owlbox: [-23, -15.6, 16], drum: [-18.4, -30, 38], ladder: [-13.6, -8, 22], candles: [-9, -12, 17], wreath: [-18.4, -11.6, 15], spire: [-18.4, -36, 28], star: [-18.4, -42.6, 19] }
/** On the child's own front wall. */
export function drawFront(g: G, built: readonly string[]): void {
  if (built.includes("arch")) for (const x of [-6, 6]) blob(g, "#f7fbff", () => g.arc(x, -10, 1.9, 0, 7), 0.6)
  if (built.includes("berries")) {
    g.beginPath()
    g.moveTo(-3.4, -7.8)
    g.quadraticCurveTo(0, -4.6, 3.4, -7.8)
    g.strokeStyle = "#2f7a55"
    g.lineWidth = 1.1
    g.stroke()
    for (const [x, y] of [[-2.2, -6.8], [0, -6.1], [2.2, -6.8]] as const) blob(g, "#d5324a", () => g.arc(x, y, 0.8, 0, 7), 0.4)
  }
}
export const FRONT = { x: WALL.x, w: WALL.w, h: WALL.h } as const
