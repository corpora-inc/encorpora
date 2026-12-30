// Outlines everything uses.

type Ctx = CanvasRenderingContext2D

export function roundRect(g: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const k = Math.max(0, Math.min(r, w / 2, h / 2))
  g.beginPath()
  g.moveTo(x + k, y)
  g.arcTo(x + w, y, x + w, y + h, k)
  g.arcTo(x + w, y + h, x, y + h, k)
  g.arcTo(x, y + h, x, y, k)
  g.arcTo(x, y, x + w, y, k)
  g.closePath()
}

export function star(g: Ctx, x: number, y: number, r: number, points = 5, inner = 0.45, turn = -Math.PI / 2): void {
  g.beginPath()
  for (let i = 0; i < points * 2; i++) {
    const a = turn + (i / (points * 2)) * Math.PI * 2
    const q = i % 2 ? r * inner : r
    g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q)
  }
  g.closePath()
}

/** A five-petalled blossom. */
export function blossom(g: Ctx, x: number, y: number, r: number, petal: string, heart: string, turn = 0): void {
  g.fillStyle = petal
  for (let k = 0; k < 5; k++) {
    const a = turn + (k / 5) * Math.PI * 2 - Math.PI / 2
    g.beginPath()
    g.ellipse(x + Math.cos(a) * r * 0.56, y + Math.sin(a) * r * 0.56, r * 0.46, r * 0.38, a, 0, Math.PI * 2)
    g.fill()
  }
  g.fillStyle = heart
  g.beginPath()
  g.arc(x, y, r * 0.24, 0, Math.PI * 2)
  g.fill()
}

/** A pointing hand, its fingertip at (0, 0) and pointing up. */
export function hand(g: Ctx, s: number, fill: string, ink: string): void {
  g.fillStyle = fill
  g.strokeStyle = ink
  g.lineWidth = s * 0.07
  g.lineJoin = "round"
  g.beginPath()
  g.moveTo(-s * 0.1, s * 0.5)
  g.lineTo(-s * 0.1, 0)
  g.quadraticCurveTo(-s * 0.1, -s * 0.1, 0, -s * 0.1)
  g.quadraticCurveTo(s * 0.1, -s * 0.1, s * 0.1, 0)
  g.lineTo(s * 0.1, s * 0.34)
  g.quadraticCurveTo(s * 0.2, s * 0.26, s * 0.27, s * 0.38)
  g.quadraticCurveTo(s * 0.38, s * 0.31, s * 0.44, s * 0.44)
  g.quadraticCurveTo(s * 0.58, s * 0.4, s * 0.58, s * 0.56)
  g.lineTo(s * 0.55, s * 0.86)
  g.quadraticCurveTo(s * 0.5, s * 1.08, s * 0.28, s * 1.08)
  g.lineTo(s * 0.08, s * 1.08)
  g.quadraticCurveTo(-s * 0.06, s * 1.06, -s * 0.16, s * 0.9)
  g.lineTo(-s * 0.36, s * 0.62)
  g.quadraticCurveTo(-s * 0.32, s * 0.46, -s * 0.1, s * 0.64)
  g.closePath()
  g.fill()
  g.stroke()
}
