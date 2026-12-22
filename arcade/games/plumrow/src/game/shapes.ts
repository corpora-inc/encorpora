// Two outlines everything uses.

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
