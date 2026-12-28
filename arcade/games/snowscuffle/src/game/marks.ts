// The small marks on buttons, and the baubles on the tree.

import { blob, type G, INK, oval } from "./creatures.ts"

export type Mark = "play" | "yards" | "tree" | "looks" | "close" | "menu" | "home" | "again" | "lock" | "parcel" | "check" | "clock" | "ball" | "mitt" | "win" | "round" | "bauble" | "brick" | "shape" | "hat" | "snow"
export function drawMark(g: G, name: Mark, s: number, color: string): void {
  g.scale(s / 24, s / 24)
  g.fillStyle = g.strokeStyle = color
  g.lineWidth = 2.6
  g.lineCap = g.lineJoin = "round"
  const line = (...pts: readonly (readonly [number, number])[]) => {
    g.beginPath()
    for (const [i, [x, y]] of pts.entries()) if (i === 0) g.moveTo(x, y)
    else g.lineTo(x, y)
  }
  switch (name) {
    case "play":
      // A snowball on its way.
      g.beginPath()
      g.arc(16, 9, 5.4, 0, 7)
      g.fill()
      for (const [x, y] of [[8, 13], [4.4, 17], [2.4, 21]] as const) {
        g.beginPath()
        g.arc(x, y, 1.6, 0, 7)
        g.fill()
      }
      break
    case "yards":
      line([2, 19], [8, 10], [12, 15], [16, 7], [22, 19])
      g.closePath()
      g.stroke()
      break
    case "tree":
    case "round":
      line([12, 2], [18, 10], [15, 10], [20, 18], [4, 18], [9, 10], [6, 10])
      g.closePath()
      g.fill()
      line([12, 18], [12, 22])
      g.stroke()
      break
    case "looks":
    case "hat":
      g.beginPath()
      g.arc(12, 13, 7, Math.PI, 0)
      g.closePath()
      g.fill()
      line([4, 17.4], [20, 17.4])
      g.stroke()
      g.beginPath()
      g.arc(12, 4.4, 2.4, 0, 7)
      g.fill()
      break
    case "shape":
      g.beginPath()
      g.arc(12, 8, 4.6, 0, 7)
      g.arc(12, 17, 6, 0, 7)
      g.fill()
      break
    case "close":
      line([6, 6], [18, 18])
      g.stroke()
      line([18, 6], [6, 18])
      g.stroke()
      break
    case "menu":
      for (const y of [6, 12, 18]) {
        line([5, y], [19, y])
        g.stroke()
      }
      break
    case "home":
      g.beginPath()
      g.arc(12, 19, 8.4, Math.PI, 0)
      g.closePath()
      g.stroke()
      line([10, 19], [10, 15], [14, 15], [14, 19])
      g.stroke()
      break
    case "again":
      g.beginPath()
      g.arc(12, 12, 7, -0.6, 4.6)
      g.stroke()
      line([13, 2], [18.5, 7], [12, 9.5])
      g.stroke()
      break
    case "lock":
      g.fillRect(6, 11, 12, 9)
      g.beginPath()
      g.arc(12, 11, 4, Math.PI, 0)
      g.stroke()
      break
    case "parcel":
      g.strokeRect(4, 9, 16, 11)
      line([12, 9], [12, 20])
      g.stroke()
      g.beginPath()
      oval(g, 8.6, 6, 3.4, 2, 0.5)
      g.stroke()
      g.beginPath()
      oval(g, 15.4, 6, 3.4, 2, -0.5)
      g.stroke()
      break
    case "check":
      line([5, 13], [10, 18], [19, 6])
      g.stroke()
      break
    case "clock":
      g.beginPath()
      g.arc(12, 12, 8.5, 0, 7)
      g.stroke()
      line([12, 7], [12, 12], [15.5, 14])
      g.stroke()
      break
    case "ball":
    case "snow":
      g.beginPath()
      g.arc(12, 12, 7.6, 0, 7)
      g.stroke()
      for (const [x, y] of [[9.4, 10], [14, 13.6], [12, 8.4]] as const) {
        g.beginPath()
        g.arc(x, y, 1, 0, 7)
        g.fill()
      }
      break
    case "mitt":
      g.beginPath()
      g.roundRect(7, 3, 10, 14, 5)
      g.fill()
      g.beginPath()
      oval(g, 6, 11, 2.4, 4, 0.5)
      g.fill()
      line([7, 20.4], [17, 20.4])
      g.stroke()
      break
    case "win":
      line([6, 21], [6, 4], [19, 8], [6, 12.6])
      g.stroke()
      break
    case "bauble":
      g.beginPath()
      g.arc(12, 14, 7, 0, 7)
      g.fill()
      g.fillRect(10.2, 3.6, 3.6, 3.6)
      break
    case "brick":
      g.strokeRect(4, 6, 16, 6)
      g.strokeRect(4, 12, 16, 6)
      line([12, 6], [12, 12])
      g.stroke()
  }
}

/** A mitten that shows the way: down, back, and open again. */
export function drawHand(g: G, x: number, y: number, s: number, down: boolean): void {
  g.save()
  g.translate(x, y)
  g.rotate(-0.35)
  g.scale((s / 24) * (down ? 0.9 : 1), (s / 24) * (down ? 0.9 : 1))
  blob(g, "#ffffff", () => g.roundRect(-5, -2, 10, 15, 5), 1.6)
  blob(g, "#ffffff", () => oval(g, -6.4, 5.6, 2.6, 4.2, 0.6), 1.6)
  blob(g, "#e2542f", () => g.roundRect(-5.8, 12.4, 11.6, 5, 1.6), 1.4)
  if (down) {
    g.beginPath()
    g.arc(0, -1, 9, 0, 7)
    g.strokeStyle = INK
    g.lineWidth = 1.6
    g.stroke()
  }
  g.restore()
}

const HUES = ["#d5324a", "#2f8f6b", "#e8b23c", "#4b6fae", "#b8569a", "#e2542f", "#3f9c8f", "#7a5fb0"] as const
/** One bauble for each trick: its picture says what was done. In a 24 by 24 box. */
export function drawBauble(g: G, i: number, id: string, size: number): void {
  g.save()
  g.scale(size / 24, size / 24)
  blob(g, "#e8b23c", () => g.rect(10.4, 1.4, 3.2, 3), 0.7)
  const color = HUES[i % HUES.length] as string
  const kind = Math.floor(i / 4)
  blob(g, color, () => {
    if (kind === 0) g.arc(12, 13.4, 9, 0, 7)
    else if (kind === 1) {
      g.moveTo(12, 3.6)
      g.quadraticCurveTo(22, 11, 12, 23.4)
      g.quadraticCurveTo(2, 11, 12, 3.6)
    } else if (kind === 2) g.roundRect(3.6, 4.6, 16.8, 17.6, 5)
    else {
      for (let k = 0; k < 12; k++) g.lineTo(12 + Math.cos(k * 0.5236) * (k % 2 ? 7.4 : 10), 13.4 + Math.sin(k * 0.5236) * (k % 2 ? 7.4 : 10))
      g.closePath()
    }
  }, 1)
  g.strokeStyle = g.fillStyle = "#fffaf0"
  g.lineWidth = 1.5
  g.lineCap = g.lineJoin = "round"
  // The drop is narrow: its picture is smaller.
  if (kind === 1) {
    g.translate(12, 13.4)
    g.scale(0.64, 0.64)
    g.translate(-12, -13.4)
    g.lineWidth = 2
  }
  const dot = (x: number, y: number, r: number) => {
    g.beginPath()
    g.arc(x, y, r, 0, 7)
    g.fill()
  }
  const line = (...pts: readonly (readonly [number, number])[]) => {
    g.beginPath()
    for (const [k, [x, y]] of pts.entries()) if (k === 0) g.moveTo(x, y)
    else g.lineTo(x, y)
    g.stroke()
  }
  const bow = (x0: number, y0: number, cx: number, cy: number, x1: number, y1: number) => {
    g.beginPath()
    g.moveTo(x0, y0)
    g.quadraticCurveTo(cx, cy, x1, y1)
    g.stroke()
  }
  switch (id) {
    case "first":
      line([9, 19], [9, 8], [16, 10.4], [9, 13])
      break
    case "duck":
    case "ten":
      line([7, 18], [17, 18])
      bow(6, 12, 12, 4, 18, 12)
      if (id === "ten") bow(8, 14.6, 12, 9.6, 16, 14.6)
      break
    case "row":
      for (const x of [6.6, 10.2, 13.8, 17.4]) dot(x, 13.4, 1.4)
      break
    case "big":
      dot(12, 13.4, 5)
      break
    case "far":
      line([6, 18], [13, 9], [18, 18])
      dot(13, 7.6, 1.6)
      break
    case "clash":
      dot(8, 13.4, 2.4)
      dot(16, 13.4, 2.4)
      line([12, 9.6], [12, 17])
      break
    case "bough":
      line([6.4, 9], [17, 9])
      dot(12, 15.4, 2.8)
      break
    case "wind":
      bow(7, 11, 14, 7, 16, 11)
      bow(7, 15.6, 13, 12, 17, 15.6)
      break
    case "parcel":
      g.strokeRect(8, 10, 8, 7.4)
      line([12, 10], [12, 17.4])
      break
    case "wall":
      line([7, 17.6], [17, 17.6])
      line([8, 14], [11, 14])
      line([14.6, 12], [16.6, 9.6])
      break
    case "hide":
      line([14, 9], [14, 18])
      bow(6, 14, 10, 4, 17, 14)
      break
    case "long":
      bow(6, 18, 12, -1, 18, 18)
      break
    case "clean":
      line([8, 13.6], [11, 17], [16.4, 9.4])
      break
    case "back":
      line([7, 9.6], [11, 16.6], [17, 8.6])
      line([13.6, 8.6], [17, 8.6], [17, 12])
      break
    default:
      dot(8.4, 15.6, 2.4)
      dot(15.6, 15.6, 2.4)
      dot(12, 9, 1.4)
  }
  g.restore()
}
