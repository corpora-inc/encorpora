// The court: three woodland birds whose names begin with the letters on their
// cards. J is a jay, Q a quail with its topknot, K a kingfisher in a crown.
// Each wears its suit's colour as a scarf. Drawn in a box 100 across, middle at 0, 0.

import { deepInk, drawSuit, type G, INK, litInk } from "./suits.ts"

const ball = (g: G, x: number, y: number, rx: number, ry = rx, turn = 0) => {
  g.beginPath()
  g.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2)
  g.fill()
}

function eye(g: G, x: number, y: number, r: number, ring: string | null): void {
  if (ring) {
    g.fillStyle = ring
    ball(g, x, y, r * 1.5)
  }
  g.fillStyle = "#17120f"
  ball(g, x, y, r)
  g.fillStyle = "#fff"
  ball(g, x - r * 0.35, y - r * 0.4, r * 0.38)
}

function scarf(g: G, suit: number, y: number, rx: number, big: boolean): void {
  g.fillStyle = INK[suit] as string
  g.beginPath()
  g.moveTo(-rx, y - 7)
  g.quadraticCurveTo(0, y + 11, rx, y - 7)
  g.lineTo(rx + 1, y + 6)
  g.quadraticCurveTo(0, y + 26, -rx - 1, y + 6)
  g.closePath()
  g.fill()
  // The tail of it, flying a little.
  g.beginPath()
  g.moveTo(rx - 8, y + 4)
  g.lineTo(rx + 14, y + 24)
  g.lineTo(rx + 1, y + 27)
  g.lineTo(rx - 14, y + 11)
  g.closePath()
  g.fill()
  if (!big) return
  g.strokeStyle = litInk(suit)
  g.lineWidth = 2.4
  g.beginPath()
  g.moveTo(-rx + 2, y - 1)
  g.quadraticCurveTo(0, y + 17, rx - 2, y - 1)
  g.stroke()
}

function jay(g: G, suit: number, big: boolean): void {
  // Back and wing with its blue bars.
  g.fillStyle = "#c79079"
  ball(g, 6, 34, 34, 30)
  g.fillStyle = "#2b2b34"
  g.beginPath()
  g.moveTo(22, 14)
  g.quadraticCurveTo(48, 22, 46, 58)
  g.lineTo(26, 58)
  g.closePath()
  g.fill()
  g.fillStyle = "#4f9ae0"
  for (let i = 0; i < 4; i++) {
    g.beginPath()
    g.moveTo(24 + i * 2, 24 + i * 9)
    g.lineTo(42 + i, 27 + i * 9)
    g.lineTo(42 + i, 32 + i * 9)
    g.lineTo(24 + i * 2, 29 + i * 9)
    g.closePath()
    g.fill()
  }
  // Crest up, streaked.
  g.fillStyle = "#b97c66"
  g.beginPath()
  g.moveTo(-20, -28)
  g.quadraticCurveTo(-6, -56, 22, -52)
  g.quadraticCurveTo(14, -45, 26, -40)
  g.quadraticCurveTo(18, -36, 27, -24)
  g.closePath()
  g.fill()
  g.fillStyle = "#d19c86"
  ball(g, 0, -12, 28, 26)
  if (big) {
    g.strokeStyle = "#6d4134"
    g.lineWidth = 2.6
    g.lineCap = "round"
    for (const x of [-8, 1, 10]) {
      g.beginPath()
      g.moveTo(x, -34)
      g.lineTo(x + 5, -44)
      g.stroke()
    }
  }
  g.fillStyle = "#fbf3ea"
  ball(g, -13, 5, 14, 9, 0.2)
  // The black moustache and beak.
  g.fillStyle = "#231d20"
  g.beginPath()
  g.moveTo(-24, -4)
  g.quadraticCurveTo(-4, -4, -4, 14)
  g.quadraticCurveTo(-18, 12, -24, -4)
  g.fill()
  g.beginPath()
  g.moveTo(-22, -20)
  g.lineTo(-48, -8)
  g.quadraticCurveTo(-36, -1, -22, -4)
  g.closePath()
  g.fill()
  eye(g, -7, -17, 5, "#a9d4f2")
  scarf(g, suit, 16, 27, big)
}

function quail(g: G, suit: number, big: boolean): void {
  g.fillStyle = "#8d6f55"
  ball(g, 6, 38, 37, 31)
  g.fillStyle = "#dcc7a0"
  ball(g, -6, 46, 24, 22)
  if (big) {
    // Scales on the breast.
    g.strokeStyle = "#a9875f"
    g.lineWidth = 2
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < 4; c++) {
        g.beginPath()
        g.arc(-24 + c * 12 + (r % 2) * 6, 36 + r * 9, 6, 0.2, Math.PI - 0.2)
        g.stroke()
      }
  }
  // The topknot leans over the brow.
  g.strokeStyle = "#231a17"
  g.lineWidth = 4
  g.lineCap = "round"
  g.beginPath()
  g.moveTo(2, -34)
  g.quadraticCurveTo(2, -50, -10, -54)
  g.stroke()
  g.fillStyle = "#231a17"
  ball(g, -17, -49, 7, 11, 0.7)
  g.fillStyle = "#7c5c44"
  ball(g, 1, -11, 27, 25)
  // Dark face with a white line round it.
  g.fillStyle = "#fbf5ea"
  ball(g, -7, -5, 21, 20)
  g.fillStyle = "#2d211d"
  ball(g, -9, -4, 17, 16)
  g.fillStyle = "#c98a52"
  ball(g, 6, -26, 18, 8, -0.2)
  g.fillStyle = "#4b4038"
  g.beginPath()
  g.moveTo(-22, -12)
  g.quadraticCurveTo(-39, -8, -36, 4)
  g.quadraticCurveTo(-28, 5, -21, 1)
  g.closePath()
  g.fill()
  eye(g, -8, -10, 5.4, "#e9d6b4")
  // A daisy behind the ear.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    g.fillStyle = "#fffdf4"
    ball(g, 21 + Math.cos(a) * 7, -22 + Math.sin(a) * 7, 5.4)
  }
  g.fillStyle = "#f2b632"
  ball(g, 21, -22, 4.6)
  scarf(g, suit, 18, 28, big)
}

function kingfisher(g: G, suit: number, big: boolean): void {
  g.fillStyle = "#e8812f"
  ball(g, 0, 38, 32, 30)
  g.fillStyle = "#0f7f95"
  g.beginPath()
  g.moveTo(16, 8)
  g.quadraticCurveTo(46, 18, 42, 60)
  g.lineTo(20, 60)
  g.closePath()
  g.fill()
  // The long beak.
  g.fillStyle = "#26282e"
  g.beginPath()
  g.moveTo(-14, -18)
  g.lineTo(-54, -3)
  g.lineTo(-14, 1)
  g.closePath()
  g.fill()
  g.fillStyle = "#e0703a"
  g.beginPath()
  g.moveTo(-14, -6)
  g.lineTo(-50, -2)
  g.lineTo(-14, 2)
  g.closePath()
  g.fill()
  g.fillStyle = "#1592ab"
  ball(g, 5, -11, 27, 25)
  g.fillStyle = "#2cc0d2"
  if (big) for (const [x, y] of [[-2, -28], [8, -30], [17, -25], [2, -22], [13, -20], [22, -16]] as const) ball(g, x, y, 2.4)
  // Orange cheek, white flash behind it.
  g.fillStyle = "#f19a4a"
  ball(g, -4, -1, 15, 8, 0.25)
  g.fillStyle = "#fffaf0"
  ball(g, 18, 2, 10, 6, 0.5)
  ball(g, -9, 11, 12, 6)
  eye(g, -5, -13, 5.4, null)
  // The crown.
  g.fillStyle = "#f3bf32"
  g.beginPath()
  g.moveTo(-13, -31)
  g.lineTo(-17, -53)
  g.lineTo(-5, -43)
  g.lineTo(5, -57)
  g.lineTo(13, -43)
  g.lineTo(26, -51)
  g.lineTo(22, -29)
  g.quadraticCurveTo(4, -38, -13, -31)
  g.fill()
  g.fillStyle = "#c98a12"
  g.beginPath()
  g.moveTo(-13, -31)
  g.quadraticCurveTo(4, -38, 22, -29)
  g.lineTo(22, -25)
  g.quadraticCurveTo(4, -34, -13, -27)
  g.fill()
  scarf(g, suit, 17, 27, big)
}

/** The bird of a court card (10 the jay, 11 the quail, 12 the kingfisher), `size` across, its middle at x, y. */
export function drawBird(g: G, rank: number, suit: number, x: number, y: number, size: number): void {
  g.save()
  g.translate(x, y)
  g.scale(size / 100, size / 100)
  const big = size > 34
  if (rank === 10) jay(g, suit, big)
  else if (rank === 11) quail(g, suit, big)
  else kingfisher(g, suit, big)
  if (size > 60) {
    g.fillStyle = deepInk(suit)
    drawSuit(g, suit, -30, 40, 17)
  }
  g.restore()
}
