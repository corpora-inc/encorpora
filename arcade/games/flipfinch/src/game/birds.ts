// Every bird in the game, drawn by one hand: a round body, a quick eye, a
// dark line about it. Yours is pale, looks right and has a tuft and a spotted
// breast; theirs are dark and look left, and each rival's are a kind of their own.
// So they are told apart with no color at all, and at any size.

import type { RivalId } from "../core/rivals.ts"

type G = CanvasRenderingContext2D
export type CoatId = "marigold" | "petal" | "mint" | "snow" | "lemon" | "dawn" | "sky" | "berry" | "gilt"
export type Coat = { readonly body: string; readonly wing: string; readonly breast: string; readonly tuft: string }
export const COATS: Readonly<Record<CoatId, Coat>> = {
  marigold: { body: "#ffc15a", wing: "#f29b2f", breast: "#fff1cf", tuft: "#e2562b" },
  petal: { body: "#ffb9bd", wing: "#f28c9a", breast: "#fff0ec", tuft: "#c23b5e" },
  mint: { body: "#b5e8c5", wing: "#7fcf9f", breast: "#f4fbe6", tuft: "#1f8f6a" },
  snow: { body: "#f1f4f6", wing: "#c3d3df", breast: "#ffffff", tuft: "#4f8fc4" },
  lemon: { body: "#f7ea74", wing: "#dcc638", breast: "#fffbdc", tuft: "#5f8f2c" },
  dawn: { body: "#ffc9a0", wing: "#e6a3cf", breast: "#fff3e2", tuft: "#8a57c2" },
  sky: { body: "#a9dcf5", wing: "#6fb5e0", breast: "#fff6e4", tuft: "#e08a1e" },
  berry: { body: "#e3b8ee", wing: "#c086d6", breast: "#fdf0f7", tuft: "#2f8f5b" },
  gilt: { body: "#f6d98a", wing: "#d9ae3e", breast: "#fffaea", tuft: "#b3261e" },
}
/**
 * Their finches: each of the eight brings its own kind. All are dark, look
 * left and wear a pale mark on the face, so that none is ever taken for yours;
 * the tail, the head and the shape of the mark are its own.
 */
type Kind = { readonly body: string; readonly wing: string; readonly breast: string; readonly mark: string; readonly face: "mask" | "cap" | "ring" | "cheek" | "bar" | "hood"; readonly tail: "long" | "stub" | "fan" | "fork" | "stream" | "cock"; readonly head: "bare" | "curl" | "spike" | "comb" | "plume" | "horns"; readonly bill: number; readonly bar: string }
export const KINDS: Readonly<Record<RivalId, Kind>> = {
  pud: { body: "#5b4a12", wing: "#3d310a", breast: "#84701f", mark: "#fbe58a", face: "ring", tail: "stub", head: "curl", bill: 0, bar: "#f6d84c" },
  crumb: { body: "#5c3a22", wing: "#3c2413", breast: "#83583a", mark: "#f0d9b8", face: "cheek", tail: "fork", head: "bare", bill: 0.7, bar: "#e8a566" },
  wicket: { body: "#39424c", wing: "#20262d", breast: "#5b6875", mark: "#ffffff", face: "bar", tail: "stream", head: "bare", bill: 0.9, bar: "#dfe5ea" },
  rosehip: { body: "#5a2320", wing: "#3c1513", breast: "#a13a26", mark: "#ffd9c4", face: "mask", tail: "stub", head: "spike", bill: 0.8, bar: "#ff9a78" },
  bossun: { body: "#1e2a4a", wing: "#121a33", breast: "#35518c", mark: "#eef4ff", face: "hood", tail: "long", head: "bare", bill: 1.1, bar: "#6fb1ff" },
  tansy: { body: "#6a2f1c", wing: "#471c0e", breast: "#8d4a2c", mark: "#ffe2b8", face: "ring", tail: "cock", head: "comb", bill: 0.6, bar: "#ffb27a" },
  quill: { body: "#2f4a57", wing: "#1c303a", breast: "#4d6f7f", mark: "#e6f3f8", face: "cap", tail: "stub", head: "plume", bill: 1.8, bar: "#b7d3e6" },
  soot: { body: "#2c1f3f", wing: "#19102a", breast: "#4a3666", mark: "#e3d2ff", face: "mask", tail: "fan", head: "horns", bill: 1.2, bar: "#c9a4ff" },
}
export const LINE = "#2a1d18"
const PALE = "#f7efe2"

type Flock = { readonly body: string; readonly breast: string; readonly wing: string; readonly beak: string; readonly beakLong: number; readonly neck: number; readonly tail: number; readonly comb: "none" | "tuft" | "comb" | "plume" | "spikes" | "spike" | "cap"; readonly accent: string; readonly round: number }
/** The eight you play against. */
export const FLOCK: Readonly<Record<RivalId, Flock>> = {
  pud: { body: "#f6d84c", breast: "#fff0a8", wing: "#e0b52c", beak: "#ef7d28", beakLong: 0.42, neck: 0, tail: 0.25, comb: "tuft", accent: "#ffd84a", round: 1.05 },
  crumb: { body: "#a8784e", breast: "#ead2b0", wing: "#77502f", beak: "#4a3524", beakLong: 0.26, neck: 0, tail: 0.5, comb: "cap", accent: "#e8a566", round: 0.98 },
  wicket: { body: "#dfe5ea", breast: "#ffffff", wing: "#4a525c", beak: "#2b3036", beakLong: 0.34, neck: 0.05, tail: 1.05, comb: "cap", accent: "#dfe5ea", round: 0.86 },
  rosehip: { body: "#8a6a50", breast: "#e4572e", wing: "#6a4d38", beak: "#3b2b20", beakLong: 0.28, neck: 0, tail: 0.35, comb: "spike", accent: "#ff7a52", round: 1.12 },
  bossun: { body: "#23262f", breast: "#f7f7f2", wing: "#2f5f9e", beak: "#15171c", beakLong: 0.46, neck: 0.05, tail: 1.1, comb: "none", accent: "#6fb1ff", round: 0.94 },
  tansy: { body: "#c4673a", breast: "#e9a068", wing: "#94431f", beak: "#e6b03a", beakLong: 0.3, neck: 0.12, tail: 0.6, comb: "comb", accent: "#ff9d5c", round: 1.12 },
  quill: { body: "#8ea3b5", breast: "#e6edf2", wing: "#5f7689", beak: "#d99a2e", beakLong: 0.95, neck: 0.75, tail: 0.35, comb: "plume", accent: "#b7d3e6", round: 0.8 },
  soot: { body: "#2b2438", breast: "#4a3f60", wing: "#1b1626", beak: "#6b6478", beakLong: 0.58, neck: 0.08, tail: 0.75, comb: "spikes", accent: "#c9a4ff", round: 1.0 },
}

const oval = (g: G, x: number, y: number, rx: number, ry: number, turn = 0) => {
  g.beginPath()
  g.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2)
}
const inked = (g: G, fill: string, width: number, line = LINE) => {
  g.fillStyle = fill
  g.fill()
  g.strokeStyle = line
  g.lineWidth = width
  g.stroke()
}

export type Pose = {
  /** 0 folded, 1 wide open. */
  readonly wing: number
  /** 0 shut beak, 1 singing. */
  readonly sing: number
  /** 1: the eye is shut. */
  readonly blink: number
}
export const STILL: Pose = { wing: 0, sing: 0, blink: 0 }

/** A finch in its niche, about 0, 0, in a circle of `r`: yours in its coat, or one that `who` brought. */
export function drawFinch(g: G, mine: boolean, coat: Coat, who: RivalId, r: number, pose: Pose = STILL): void {
  g.save()
  g.lineJoin = g.lineCap = "round"
  const u = r / 10
  const line = Math.max(1.2, r * 0.085)
  if (mine) drawMine(g, coat, u, line, pose)
  else {
    // Turned about: the two sides face each other.
    g.scale(-1, 1)
    drawTheirs(g, KINDS[who], u, line, pose)
  }
  g.restore()
}
function shape(g: G, u: number, pts: readonly (readonly [number, number])[]): void {
  g.beginPath()
  for (const [x, y] of pts) g.lineTo(x * u, y * u)
  g.closePath()
}
function wing(g: G, u: number, line: number, open: number, fill: string, edge: string, bar: string | null): void {
  g.save()
  g.translate(-3.4 * u, -0.4 * u)
  g.rotate(open * -1.9)
  oval(g, -0.4 * u, 2.2 * u, (2.9 + open * 0.6) * u, (4 + open * 1.6) * u, 0.55)
  inked(g, fill, line * 0.85, edge)
  if (bar) {
    g.strokeStyle = bar
    g.lineWidth = 1.5 * u
    g.beginPath()
    g.moveTo(-2.2 * u, 2.4 * u)
    g.lineTo(1.5 * u, 3.6 * u)
    g.stroke()
  }
  g.restore()
}
function drawMine(g: G, coat: Coat, u: number, line: number, pose: Pose): void {
  shape(g, u, [[-5, 2], [-10, 3.2], [-8.2, 5], [-9, 7], [-3, 6]])
  inked(g, coat.wing, line)
  // The tuft: three feathers.
  for (const [turn, long] of [[-0.75, 4.4], [-0.2, 5.4], [0.35, 4.2]] as const) {
    g.save()
    g.translate(1.6 * u, -6 * u)
    g.rotate(turn)
    oval(g, 0, (-long / 2) * u, 1.25 * u, (long / 2) * u)
    inked(g, coat.tuft, line * 0.8)
    g.restore()
  }
  oval(g, 0, 0.6 * u, 7.6 * u, 7.2 * u)
  inked(g, coat.body, line)
  oval(g, 2.4 * u, 3 * u, 4.4 * u, 4.2 * u, -0.3)
  g.fillStyle = coat.breast
  g.fill()
  g.fillStyle = coat.wing
  for (const [x, y] of [[2.2, 1.6], [4.4, 3], [2.6, 4.4]] as const) {
    oval(g, x * u, y * u, 0.62 * u, 0.62 * u)
    g.fill()
  }
  const open = pose.sing * 1.7
  shape(g, u, [[6.4, -3 - open * 0.4], [10, -1.6 - open], [6.6, -0.9], [9.4, -0.5 + open], [6, 0.4]])
  inked(g, "#ee7b30", line * 0.7)
  eye(g, 4 * u, -2.5 * u, 1.35 * u, pose.blink, LINE)
  wing(g, u, line, pose.wing, coat.wing, LINE, null)
}
const TAILS: Readonly<Record<Kind["tail"], readonly (readonly (readonly [number, number])[])[]>> = {
  long: [[[-5, 0], [-10.6, -7.6], [-7.4, -8.8], [-2, -2]]],
  stub: [[[-6, 1], [-9.8, 0.4], [-9.4, 4], [-5, 5]]],
  fan: [[[-5, 5], [-10.4, 6.4], [-10.8, 2.6], [-9.6, -0.8], [-7.6, -3.6], [-3, -2]]],
  fork: [[[-5, 0], [-10.6, -4.6], [-8.6, -0.6], [-10.8, 2.6], [-5, 4]]],
  stream: [[[-5, 1], [-11.4, -4.4], [-10.8, -6], [-4, -2]], [[-5, 4], [-11.6, 1.6], [-11.4, -0.2], [-5, 1]]],
  cock: [[[-4, 2], [-10.4, -1.6], [-9.8, -5.6], [-7, -8.4], [-5.2, -3.4], [-2, -3]]],
}
function drawTheirs(g: G, k: Kind, u: number, line: number, pose: Pose): void {
  for (const t of TAILS[k.tail]) {
    shape(g, u, t)
    inked(g, k.wing, line, PALE)
  }
  if (k.head === "comb") for (const [x, y] of [[0.4, -6.8], [3, -6.6]] as const) {
    oval(g, x * u, y * u, 1.9 * u, 2 * u)
    inked(g, "#d5302c", line * 0.8, PALE)
  }
  else if (k.head !== "bare") {
    const HEADS = {
      spike: [[[0.6, -5.4], [-1.6, -10.2], [4, -6]]],
      plume: [[[2, -5], [-7.6, -10], [-1.2, -5.4]]],
      horns: [[[-2.6, -5], [-3.8, -9.8], [0.6, -6]], [[1.8, -6], [3, -10], [5.2, -4.8]]],
      curl: [[[0.6, -6], [0.2, -9.4], [3.6, -9.6], [2.6, -6]]],
    } as const
    for (const t of HEADS[k.head]) {
      shape(g, u, t)
      inked(g, k.wing, line * 0.9, PALE)
    }
  }
  oval(g, 0, 0.6 * u, 7.6 * u, 7.2 * u)
  inked(g, k.body, line, PALE)
  oval(g, 2.4 * u, 3.4 * u, 4.2 * u, 3.8 * u, -0.3)
  g.fillStyle = k.breast
  g.fill()
  g.fillStyle = k.mark
  if (k.face === "mask") oval(g, 3.6 * u, -2.4 * u, 3.7 * u, 2.1 * u, 0.12)
  else if (k.face === "ring") oval(g, 3.9 * u, -2.5 * u, 2.6 * u, 2.7 * u)
  else if (k.face === "cheek") oval(g, 3.4 * u, -0.6 * u, 3.2 * u, 2.2 * u)
  else if (k.face === "bar") shape(g, u, [[-3.6, -4.6], [6.6, -4], [7, -1.4], [-4.4, -2.8]])
  else if (k.face === "cap") shape(g, u, [[-3.6, -4.8], [0, -6.2], [4, -5.2], [6.6, -2.6], [4, -1.6]])
  else shape(g, u, [[1.4, -5.6], [5.6, -4.2], [7, -1], [4.6, 2.4], [1.8, 0]])
  g.fill()
  const open = pose.sing * 1.7
  // A duck's is flat and round; a heron's goes on and on.
  if (k.bill === 0) for (const y of [-1.5 - open * 0.7, 0.1 + open * 0.7]) {
    oval(g, 7.6 * u, y * u, 2.9 * u, 1.05 * u)
    inked(g, "#ef9a3c", line * 0.7, PALE)
  }
  else {
    const tip = 6.6 + 3.2 * k.bill
    shape(g, u, [[6.4, -3 - open * 0.4], [tip, -1.4 - open], [6.6, -0.9], [tip - 0.5, -0.5 + open], [6, 0.4]])
    inked(g, k.head === "comb" ? "#f0c04a" : "#d8d0c4", line * 0.7, PALE)
  }
  eye(g, 4 * u, -2.5 * u, 1.35 * u, pose.blink, "#171226")
  wing(g, u, line, pose.wing, k.wing, PALE, k.bar)
}
function eye(g: G, x: number, y: number, r: number, blink: number, color: string): void {
  if (blink > 0.5) {
    g.beginPath()
    g.moveTo(x - r, y)
    g.lineTo(x + r, y)
    g.strokeStyle = color
    g.lineWidth = r * 0.8
    g.stroke()
    return
  }
  oval(g, x, y, r, r * 1.15)
  g.fillStyle = color
  g.fill()
  oval(g, x + r * 0.35, y - r * 0.4, r * 0.38, r * 0.38)
  g.fillStyle = "#ffffff"
  g.fill()
}

export type Mood = "calm" | "think" | "glad" | "low" | "sing"
/** One of the eight, large, looking right at the board and at what it says, in an s × s box. `t`: seconds, for its breath. */
export function drawRival(g: G, id: RivalId, s: number, mood: Mood, t: number): void {
  const f = FLOCK[id]
  const u = s / 100
  const line = Math.max(1.4, s * 0.026)
  const breath = Math.sin(t * 2.1) * 1.1
  const nod = mood === "glad" ? Math.abs(Math.sin(t * 7)) * -5 : mood === "low" ? 4 : mood === "think" ? Math.sin(t * 1.3) * 2 : 0
  g.save()
  g.lineJoin = g.lineCap = "round"
  g.translate(s * 0.46, s * 0.66)
  g.scale(u, u)
  const R = 26 * f.round
  const headY = -R * 0.75 - f.neck * 26 + nod
  const headX = 9
  // Legs: a heron has some.
  g.strokeStyle = LINE
  g.lineWidth = 3
  for (const x of [-5, 7]) {
    g.beginPath()
    g.moveTo(x, R * 0.8)
    g.lineTo(x + 1, 33)
    g.lineTo(x + 7, 33)
    g.stroke()
  }
  // The tail, which wags when it is glad.
  g.save()
  g.translate(-R * 0.7, 0)
  g.rotate(-0.25 - (mood === "glad" ? Math.sin(t * 12) * 0.25 : Math.sin(t * 1.7) * 0.05))
  oval(g, -R * 0.55 * f.tail - 4, 0, R * 0.62 * f.tail + 5, 7)
  inked(g, f.wing, line / u)
  g.restore()
  oval(g, 0, breath * 0.3, R * 1.06, R + breath * 0.5)
  inked(g, f.body, line / u)
  if (f.neck > 0.3) {
    g.beginPath()
    g.moveTo(6, -R * 0.5)
    g.quadraticCurveTo(20, headY * 0.6, headX, headY)
    g.strokeStyle = LINE
    g.lineWidth = 15
    g.stroke()
    g.strokeStyle = f.body
    g.lineWidth = 10
    g.stroke()
  }
  oval(g, 9, 6, R * 0.66, R * 0.68, -0.25)
  g.fillStyle = f.breast
  g.fill()
  crest(g, f, headX, headY, line / u)
  const hr = f.neck > 0.3 ? 12.5 : 17.5
  oval(g, headX, headY, hr * 1.04, hr)
  inked(g, f.body, line / u)
  if (f.comb === "cap") {
    g.beginPath()
    g.ellipse(headX, headY - 1, hr * 0.96, hr * 0.92, 0, Math.PI, 0)
    g.closePath()
    g.fillStyle = f.wing
    g.fill()
  }
  if (f.breast !== f.body && f.neck < 0.3) {
    oval(g, headX + 6, headY + 4, hr * 0.6, hr * 0.52)
    g.fillStyle = f.breast
    g.fill()
  }
  const gape = mood === "sing" || mood === "glad" ? 3.5 + Math.sin(t * 15) * 2.5 : 0
  const bx = headX + hr * 0.82
  const long = 34 * f.beakLong
  if (id === "pud") for (const way of [-1, 1]) {
    oval(g, bx + 5, headY + 1 + way * (2.4 + gape * 0.6), 10, 3.6)
    inked(g, f.beak, (line / u) * 0.7)
  }
  else for (const way of [-1, 1]) {
    g.beginPath()
    g.moveTo(bx, headY - 1 + way * 4.5)
    g.lineTo(bx + long, headY + 1 + way * gape)
    g.lineTo(bx, headY + 1)
    g.closePath()
    inked(g, f.beak, (line / u) * 0.7)
  }
  const shut = mood === "calm" && t % 3.7 < 0.13 ? 1 : 0
  oval(g, headX + 5, headY - 3, 4.6, 4.8)
  g.fillStyle = "#ffffff"
  g.fill()
  // Thinking, it looks at the board; low, at its feet.
  eye(g, headX + 5.8 + (mood === "think" ? Math.sin(t * 2.3) * 1.3 : 0), headY - 3 + (mood === "low" ? 1.6 : 0), 2.7, shut, "#1b1420")
  if (mood === "low" || mood === "think") {
    g.beginPath()
    g.moveTo(headX + 0.5, headY - (mood === "low" ? 8 : 10))
    g.lineTo(headX + 10, headY - (mood === "low" ? 10.5 : 8.5))
    g.strokeStyle = LINE
    g.lineWidth = 2.2
    g.stroke()
  }
  g.save()
  g.translate(-7, 2)
  g.rotate(mood === "glad" ? -0.7 - Math.sin(t * 14) * 0.5 : 0)
  oval(g, -2, 4, 10, 15, 0.7)
  inked(g, f.wing, (line / u) * 0.85)
  g.restore()
  g.restore()
}
function crest(g: G, f: Flock, x: number, y: number, line: number): void {
  const feather = (dx: number, dy: number, turn: number, long: number, wide: number, color: string) => {
    g.save()
    g.translate(x + dx, y + dy)
    g.rotate(turn)
    oval(g, 0, -long / 2, wide, long / 2)
    inked(g, color, line * 0.8)
    g.restore()
  }
  if (f.comb === "tuft") for (const [t, l] of [[-0.5, 12], [0, 15], [0.5, 11]] as const) feather(-2, -13, t, l, 3, f.wing)
  else if (f.comb === "comb") for (const dx of [-7, 0, 7]) feather(dx, -11, dx * 0.03, 14, 5, "#d5302c")
  else if (f.comb === "plume") feather(-7, -7, -1.75, 30, 2.8, "#33424f")
  else if (f.comb === "spike") feather(-4, -10, -0.5, 19, 4, f.body)
  else if (f.comb === "spikes") for (const [dx, t] of [[-11, -1], [-6, -0.6], [0, -0.3]] as const) feather(dx, -10, t, 15, 3.4, f.wing)
}
