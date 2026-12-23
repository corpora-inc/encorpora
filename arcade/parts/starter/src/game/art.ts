// What is drawn. Placeholder shapes, plain on purpose: draw your own world.

export type LampId = "plain" | "moon" | "ember" | "comet"
type Palette = { readonly ground: string; readonly ink: string; readonly unlit: string; readonly lit: string }
export const PALETTE: Readonly<Record<"light" | "dark", Palette>> = {
  light: { ground: "#dfe4e2", ink: "#26303a", unlit: "#b9c3c4", lit: "#ffffff" },
  dark: { ground: "#26303a", ink: "#f2efe6", unlit: "#3d4a57", lit: "#f2efe6" },
}
type G = CanvasRenderingContext2D

const HUE: Readonly<Record<LampId, string | null>> = { plain: null, moon: "#cfd8ff", ember: "#ffb08a", comet: "#b6f0d8" }

/** A lamp round 0, 0. `glow`: 0 to 1. */
export function drawLamp(g: G, id: LampId, r: number, glow: number, p: Palette): void {
  const lit = HUE[id] ?? p.lit
  g.beginPath()
  g.arc(0, 0, r, 0, Math.PI * 2)
  g.fillStyle = p.unlit
  g.fill()
  if (glow > 0.01) {
    g.save()
    g.globalAlpha *= glow
    g.beginPath()
    g.arc(0, 0, r * (0.55 + 0.45 * glow), 0, Math.PI * 2)
    g.fillStyle = lit
    g.fill()
    // Lit is a shape too, not only a color.
    g.strokeStyle = p.ink
    g.lineWidth = r * 0.07
    g.stroke()
    g.restore()
  }
  if (id === "plain") return
  g.beginPath()
  g.arc(-r * 0.3, -r * 0.32, r * 0.14, 0, Math.PI * 2)
  g.fillStyle = lit
  g.fill()
}

export type Mark = "play" | "grid" | "lamp" | "close" | "menu" | "home" | "again" | "star" | "star-off" | "lock" | "box" | "check" | "clock"
/** A small mark in an s × s box. */
export function drawMark(g: G, name: Mark, s: number, color: string): void {
  g.scale(s / 24, s / 24)
  g.fillStyle = g.strokeStyle = color
  g.lineWidth = 2.6
  g.lineCap = g.lineJoin = "round"
  const line = (...pts: readonly (readonly [number, number])[]) => {
    g.beginPath()
    pts.forEach(([x, y], i) => {
      if (i === 0) g.moveTo(x, y)
      else g.lineTo(x, y)
    })
  }
  switch (name) {
    case "play":
      line([7, 4], [20, 12], [7, 20])
      g.closePath()
      g.fill()
      break
    case "grid":
      for (const x of [6, 12, 18]) for (const y of [6, 12, 18]) {
        g.beginPath()
        g.arc(x, y, 2.2, 0, 7)
        g.fill()
      }
      break
    case "lamp":
      g.beginPath()
      g.arc(12, 12, 8, 0, 7)
      g.stroke()
      g.beginPath()
      g.arc(12, 12, 4, 0, 7)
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
      line([4, 12], [12, 4.5], [20, 12])
      g.stroke()
      line([7, 12], [7, 19], [17, 19], [17, 12])
      g.stroke()
      break
    case "again":
      g.beginPath()
      g.arc(12, 12, 7, -0.6, 4.6)
      g.stroke()
      line([13, 2], [18.5, 7], [12, 9.5])
      g.stroke()
      break
    case "star":
    case "star-off":
      g.beginPath()
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5 - Math.PI / 2
        const r = i % 2 === 0 ? 10 : 4.6
        g.lineTo(12 + Math.cos(a) * r, 12.6 + Math.sin(a) * r)
      }
      g.closePath()
      if (name === "star") g.fill()
      else {
        g.lineWidth = 1.6
        g.stroke()
      }
      break
    case "lock":
      g.fillRect(6, 11, 12, 9)
      g.beginPath()
      g.arc(12, 11, 4, Math.PI, 0)
      g.stroke()
      break
    case "box":
      g.strokeRect(4, 8, 16, 12)
      line([12, 8], [12, 20])
      g.stroke()
      line([7, 4], [12, 8], [17, 4])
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
  }
}
