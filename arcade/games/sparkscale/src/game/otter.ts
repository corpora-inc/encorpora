// The otters who work the springs: brown and round, a cream face, a towel on
// the head, little paws that scrub when there is a dragon to wash.

const FUR = "#a8703f"
const FUR_DARK = "#6a4028"
const RIM = "#ffe9cc"
const FACE = "#f2dcc0"
const INK = "#2a1d1a"

export type OtterPose = { f: number; t: number; working: boolean; towel: string; cheer: number }

/** An otter standing with its feet at (x, y), `s` tall. */
export function drawOtter(g: CanvasRenderingContext2D, x: number, y: number, s: number, p: OtterPose): void {
  const f = p.f >= 0 ? 1 : -1
  const t = p.t
  const hop = p.cheer > 0 ? Math.abs(Math.sin(t * 10)) * s * 0.12 * p.cheer : 0
  const bob = Math.sin(t * (p.working ? 9 : 2.4)) * s * (p.working ? 0.03 : 0.015)
  g.save()
  g.translate(x, y)
  g.fillStyle = "rgba(20,10,30,0.2)"
  g.beginPath()
  g.ellipse(0, 0, s * 0.26, s * 0.05, 0, 0, Math.PI * 2)
  g.fill()
  g.translate(0, bob - hop)
  g.scale(f, 1)
  // A pale rim all round, so brown fur shows on a brown deck.
  g.fillStyle = RIM
  const e = Math.max(1, s * 0.035)
  g.beginPath()
  g.ellipse(-s * 0.24, -s * 0.1, s * 0.16 + e, s * 0.06 + e, 0.5, 0, Math.PI * 2)
  g.fill()
  g.beginPath()
  g.ellipse(0, -s * 0.32, s * 0.22 + e, s * 0.3 + e, 0, 0, Math.PI * 2)
  g.fill()
  g.beginPath()
  g.arc(s * 0.02, -s * 0.68, s * 0.17 + e, 0, Math.PI * 2)
  g.fill()
  g.beginPath()
  for (const ex of [-0.11, 0.13]) {
    g.moveTo(s * ex + s * 0.045 + e, -s * 0.8)
    g.arc(s * ex, -s * 0.8, s * 0.045 + e, 0, Math.PI * 2)
  }
  g.fill()
  // Tail.
  g.fillStyle = FUR_DARK
  g.beginPath()
  g.ellipse(-s * 0.24, -s * 0.1, s * 0.16, s * 0.06, 0.5, 0, Math.PI * 2)
  g.fill()
  // Body.
  g.fillStyle = FUR
  g.beginPath()
  g.ellipse(0, -s * 0.32, s * 0.22, s * 0.3, 0, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = FACE
  g.beginPath()
  g.ellipse(s * 0.04, -s * 0.28, s * 0.13, s * 0.2, 0, 0, Math.PI * 2)
  g.fill()
  // Paws: scrubbing in front when at work.
  const scrub = p.working ? Math.sin(t * 14) * s * 0.06 : 0
  g.fillStyle = FUR_DARK
  g.beginPath()
  g.ellipse(s * 0.16 + scrub, -s * 0.36, s * 0.06, s * 0.05, 0, 0, Math.PI * 2)
  g.ellipse(s * 0.12 - scrub, -s * 0.28, s * 0.06, s * 0.05, 0, 0, Math.PI * 2)
  g.fill()
  // Head.
  const hy = -s * 0.68
  g.fillStyle = FUR
  g.beginPath()
  g.arc(s * 0.02, hy, s * 0.17, 0, Math.PI * 2)
  g.fill()
  // Ears.
  g.fillStyle = FUR_DARK
  for (const ex of [-0.11, 0.13]) {
    g.beginPath()
    g.arc(s * ex, hy - s * 0.12, s * 0.045, 0, Math.PI * 2)
    g.fill()
  }
  // Face.
  g.fillStyle = FACE
  g.beginPath()
  g.ellipse(s * 0.07, hy + s * 0.05, s * 0.11, s * 0.08, 0, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = INK
  g.beginPath()
  g.ellipse(s * 0.12, hy + s * 0.01, s * 0.03, s * 0.022, 0, 0, Math.PI * 2)
  g.fill()
  for (const ex of [-0.02, 0.1]) {
    g.beginPath()
    g.arc(s * ex, hy - s * 0.05, s * 0.022, 0, Math.PI * 2)
    g.fill()
  }
  g.strokeStyle = "rgba(42,29,26,0.6)"
  g.lineWidth = s * 0.01
  g.beginPath()
  for (const dy of [0.02, 0.05]) {
    g.moveTo(s * 0.14, hy + s * dy)
    g.lineTo(s * 0.26, hy + s * (dy - 0.01))
  }
  g.stroke()
  // Towel.
  g.fillStyle = p.towel
  g.beginPath()
  g.ellipse(s * 0.0, hy - s * 0.13, s * 0.17, s * 0.06, -0.1, Math.PI, 0)
  g.fill()
  g.fillRect(-s * 0.17, hy - s * 0.14, s * 0.34, s * 0.04)
  g.fillStyle = "rgba(255,255,255,0.55)"
  g.fillRect(-s * 0.15, hy - s * 0.12, s * 0.3, s * 0.012)
  g.restore()
}
