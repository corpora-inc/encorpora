// Small marks, cut like the tiles of the wall: a heavy line and square ends.

export type Mark = "play" | "map" | "feather" | "coat" | "lattice" | "garden" | "close" | "menu" | "home" | "again" | "lock" | "basket" | "check" | "clock" | "hint" | "undo" | "new" | "wins"
export function drawMark(g: CanvasRenderingContext2D, name: Mark, s: number, color: string, second = "#e2562b"): void {
  g.scale(s / 24, s / 24)
  g.fillStyle = g.strokeStyle = color
  g.lineWidth = 2.7
  g.lineCap = g.lineJoin = "round"
  const path = (pts: readonly (readonly [number, number])[], close = false) => {
    g.beginPath()
    for (const [x, y] of pts) g.lineTo(x, y)
    if (close) g.closePath()
  }
  const ring = (x: number, y: number, r: number) => {
    g.beginPath()
    g.arc(x, y, r, 0, 7)
  }
  switch (name) {
    case "play":
      path([[7, 4], [20, 12], [7, 20]], true)
      g.fill()
      g.stroke()
      break
    case "map":
      path([[4, 19], [9, 14], [14, 17], [20, 9]])
      g.stroke()
      g.fillStyle = second
      for (const [x, y] of [[4, 19], [9, 14], [14, 17], [20, 7]] as const) {
        ring(x, y, 2.7)
        g.fill()
      }
      break
    case "feather":
      g.beginPath()
      g.moveTo(5, 20)
      g.quadraticCurveTo(5, 7, 19, 3)
      g.quadraticCurveTo(20, 16, 8, 17)
      g.fill()
      g.strokeStyle = second
      g.lineWidth = 1.8
      path([[3.5, 21], [15, 8]])
      g.stroke()
      break
    case "coat":
      g.beginPath()
      g.arc(12, 13, 7.5, 0, 7)
      g.fill()
      g.fillStyle = second
      for (const x of [9, 12, 15]) {
        g.beginPath()
        g.ellipse(x, 4.6, 1.5, 3.2, (x - 12) * 0.12, 0, 7)
        g.fill()
      }
      break
    case "lattice":
      for (const k of [6, 12, 18]) {
        path([[k, 3], [k, 21]])
        g.stroke()
        path([[3, k], [21, k]])
        g.stroke()
      }
      break
    case "garden":
      path([[4, 21], [4, 10], [12, 3], [20, 10], [20, 21]])
      g.stroke()
      g.fillStyle = second
      ring(12, 15, 3.4)
      g.fill()
      break
    case "close":
      path([[6, 6], [18, 18]])
      g.stroke()
      path([[18, 6], [6, 18]])
      g.stroke()
      break
    case "menu":
      for (const y of [6, 12, 18]) {
        path([[5, y], [19, y]])
        g.stroke()
      }
      break
    case "home":
      path([[4, 12], [12, 4.5], [20, 12]])
      g.stroke()
      path([[7, 12], [7, 19], [17, 19], [17, 12]])
      g.stroke()
      break
    case "again":
    case "undo":
      if (name === "undo") {
        g.translate(24, 0)
        g.scale(-1, 1)
      }
      g.beginPath()
      g.arc(12, 13, 6.8, -0.5, name === "again" ? 4.7 : 3)
      g.stroke()
      path([[13.5, 3], [18.4, 9], [11.6, 10.6]])
      g.stroke()
      break
    case "lock":
      g.fillRect(5.5, 11, 13, 9.5)
      g.beginPath()
      g.arc(12, 11, 4, Math.PI, 0)
      g.stroke()
      break
    case "basket":
      path([[4, 11], [20, 11], [17.5, 20.5], [6.5, 20.5]], true)
      g.fill()
      g.beginPath()
      g.arc(12, 11, 6.5, Math.PI, 0)
      g.stroke()
      g.strokeStyle = second
      g.lineWidth = 1.8
      path([[7, 15], [17, 15]])
      g.stroke()
      break
    case "check":
      path([[5, 13], [10, 18], [19, 6]])
      g.stroke()
      break
    case "clock":
      ring(12, 12, 8.5)
      g.stroke()
      path([[12, 7], [12, 12], [15.5, 14]])
      g.stroke()
      break
    case "hint":
      // An egg with light in it.
      g.beginPath()
      g.ellipse(12, 14, 5.4, 6.6, 0, 0, 7)
      g.stroke()
      g.strokeStyle = second
      for (const [a, b, c, d] of [[12, 1.5, 12, 4], [3.5, 5, 5.6, 7], [20.5, 5, 18.4, 7]] as const) {
        path([[a, b], [c, d]])
        g.stroke()
      }
      break
    case "new":
      g.fillStyle = second
      g.beginPath()
      for (let i = 0; i < 16; i++) g.lineTo(12 + Math.cos(i * 0.3927) * (i % 2 === 0 ? 10 : 5.5), 12 + Math.sin(i * 0.3927) * (i % 2 === 0 ? 10 : 5.5))
      g.closePath()
      g.fill()
      break
    case "wins":
      path([[5, 4], [19, 4], [17, 12], [12, 15], [7, 12]], true)
      g.fill()
      path([[12, 15], [12, 20], [7, 20], [17, 20]])
      g.stroke()
      break
  }
}
