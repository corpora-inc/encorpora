// Burr's own finale, that nobody asked for: the cards of a won game lie down on
// the ground, Burr curls up, rolls right over them, and stands up wearing all
// fifty-two on the prickles. A bow, a shake, and they fly.
//
// Plain functions of time, so a pause holds it and a tap ends it.

export const ROLL_SECONDS = 5.4

const START = 0.9
const LEFT = 2.5
const BACK = 3.3
const UP = 3.65
const SHAKE = 4.65

const clamp = (v: number) => Math.max(0, Math.min(1, v))
const smooth = (v: number) => {
  const t = clamp(v)
  return t * t * (3 - 2 * t)
}

export type Ball = { readonly x: number; readonly ground: number; readonly r: number; /** How far it has turned. */ readonly spin: number; /** Whether Burr is still curled up. */ readonly curled: boolean; /** Whether Burr is there yet. */ readonly here: boolean }
export type CardPose = { x: number; y: number; turn: number; scale: number; alpha: number; /** On Burr's back: drawn after the ball. */ caught: boolean }

const radius = (W: number, H: number) => Math.min(W * 0.17, H * 0.14, 120)

function ballX(t: number, W: number, r: number): number {
  if (t < LEFT) return W + r * 1.4 - (W + r * 0.2) * smooth((t - START) / (LEFT - START))
  return r * 1.2 + (W / 2 - r * 1.2) * smooth((t - LEFT) / (BACK - LEFT))
}
/** The turn of a ball that rolls without sliding: against the clock on its way left. */
function spinAt(t: number, W: number, r: number): number {
  const start = W + r * 1.4
  return (ballX(t, W, r) - start) / r
}

export function ballAt(t: number, W: number, H: number): Ball {
  const r = radius(W, H)
  return { x: ballX(t, W, r), ground: H * 0.74, r, spin: spinAt(t, W, r), curled: t < UP, here: t >= START }
}

/** Where on the ground card `i` lies: all of them on the ball's way. */
const lies = (i: number, W: number, r: number) => r * 1.22 + ((W * 0.96 - r * 1.22) * (((i * 23) % 52) + 0.5)) / 52

/** How a card lies there: any way round. */
const tossed = (i: number) => (((i * 37) % 60) / 60 - 0.5) * 2.4

/** When the ball comes to a card: found once a card, by halving. */
export function caughtAt(i: number, W: number, H: number): number {
  const r = radius(W, H)
  const x = lies(i, W, r)
  let a = START
  let b = LEFT
  for (let k = 0; k < 18; k++) {
    const m = (a + b) / 2
    if (ballX(m, W, r) > x) a = m
    else b = m
  }
  return b
}

/** Where card `i` is `t` seconds in, from its pile at (fx, fy). */
export function rollPose(i: number, t: number, when: number, fx: number, fy: number, W: number, H: number): CardPose {
  const ball = ballAt(t, W, H)
  const { r, ground } = ball
  const small = 0.62
  if (t < when) {
    const k = smooth((t - i * 0.006) / 0.7)
    const x = fx + (lies(i, W, r) - fx) * k
    const y = fy + (ground - 5 - (i % 3) * 4 - fy) * k - Math.sin(k * Math.PI) * H * 0.08
    return { x, y, turn: k * tossed(i), scale: 1 - k * (1 - small), alpha: 1, caught: false }
  }
  // Stuck where the ball touched it, and carried round.
  const touch = Math.PI / 2 + (ball.spin - spinAt(when, W, r))
  const deep = r * (0.98 + (i % 3) * 0.1)
  const rx = ball.x + Math.cos(touch) * deep
  const ry = ground - r + Math.sin(touch) * deep
  // Then, Burr up again, a coat of cards: two rows from the tail to the brow.
  const row = i % 2
  const at = Math.PI * (1.0 + (1.1 * (i + 0.5)) / 52)
  const big = r * 1.12 * (row ? 1.16 : 0.92)
  const cx = ball.x + Math.cos(at) * big + r * 0.18
  const cy = ground - r * 0.92 + Math.sin(at) * big
  const up = smooth((t - UP + 0.1) / 0.35)
  let x = rx + (cx - rx) * up
  let y = ry + (cy - ry) * up
  // It is picked up as it lay, and pressed flat in a moment.
  const pressed = smooth((t - when) / 0.14)
  const turnRound = touch + Math.PI / 2 + (tossed(i) - Math.PI) * (1 - pressed)
  const turnUp = at + Math.PI / 2
  let turn = turnRound + Math.atan2(Math.sin(turnUp - turnRound), Math.cos(turnUp - turnRound)) * up
  let alpha = 1
  const go = Math.max(0, t - SHAKE - (i % 9) * 0.02)
  if (go > 0) {
    const v = 1.5 + (i % 5) * 0.35
    x += Math.cos(at) * go * v * W * 0.6
    y += Math.sin(at) * go * v * H * 0.36 + go * go * H * 0.9
    turn += go * (i % 2 ? 9 : -9)
    alpha = clamp(1.25 - go * 2.4)
  }
  return { x, y, turn, scale: small, alpha, caught: true }
}

/** Seconds at which Burr stands up, for the cheer; and at which the shake begins. */
export const STANDS = UP
export const SHAKES = SHAKE
