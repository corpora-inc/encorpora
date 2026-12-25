// Where everything goes for a frame size. Upright: the HUD in a band across
// the top, the jar under it, the chain of creatures along the bottom. On a
// wide screen: the jar in the middle at full height, the score and goals in a
// column on its left, what comes next, the power and the chain on its right.

import type { Jar } from "../sim/jars.ts"

export type Rect = { x: number; y: number; w: number; h: number }

export type Layout = {
  /** `sizeFor` this screen: the HUD's boxes have it in them. */
  readonly k: number
  readonly mode: "tall" | "wide"
  readonly width: number
  readonly height: number
  /** Pixels per jar unit, and where the jar's (0, 0) (the left of its mouth) sits. */
  readonly scale: number
  readonly ox: number
  readonly oy: number
  readonly menu: Rect
  readonly score: Rect
  readonly goals: Rect
  readonly next: Rect
  readonly power: Rect
  /** The chain of kinds: a row (tall) or a grid of two columns (wide). */
  readonly ladder: Rect
  readonly ladderCols: number
  /** Calls ("Tumble!", "4 in a chain") show here. */
  readonly call: Rect
}

export type Insets = { top: number; right: number; bottom: number; left: number }

/** Above the jar's mouth: room for the dropper and what it holds. */
export const ABOVE = 3.1
/** Below the floor: the jar's base and what it stands on. */
export const BELOW = 0.9
/** The glass on either side. */
export const SIDE = 0.6

const BUTTON = 48
const POWER = 60
const PAD = 10
/** Upright, the glass comes this close to the screen's sides. */
const EDGE = 4
/** Upright, the glass's own margin, in jar units: just its rim. */
const SIDE_TALL = 0.42

/** How much larger than on a phone everything over the jar is drawn: a tablet is held further away. */
export const sizeFor = (width: number, height: number): number => Math.max(1, Math.min(1.6, Math.min(width, height) / 600))

export function layoutFor(width: number, height: number, safe: Insets, jar: Jar): Layout {
  const k = sizeFor(width, height)
  const button = BUTTON * k
  const power = POWER * k
  const unitsW = jar.width + SIDE * 2
  const unitsH = ABOVE + jar.depth + BELOW
  const left = safe.left + PAD
  const right = width - safe.right - PAD
  const top = safe.top + PAD
  const bottom = height - safe.bottom - PAD
  const innerW = right - left
  const innerH = bottom - top
  // Wide when a jar at full height leaves room for two columns beside it.
  const fullScale = innerH / unitsH
  const wideCols = (innerW - unitsW * fullScale) / 2
  if (width > height * 1.08 && wideCols >= Math.max(132, power * 2 + PAD * 2)) {
    const col = Math.min(250 * k, wideCols - PAD)
    const scale = Math.min(fullScale, (innerW - 2 * (col + PAD)) / unitsW)
    const jarW = unitsW * scale
    const ox = left + (innerW - jarW) / 2 + SIDE * scale
    const oy = top + (innerH - unitsH * scale) / 2 + ABOVE * scale
    const lx = left
    const rx = right - col
    const ladderCols = 2
    const cell = Math.min(46 * k, Math.max(30, (innerH - power - PAD * 3) / 6))
    const ladderH = cell * 6
    return {
      mode: "wide",
      k,
      width,
      height,
      scale,
      ox,
      oy,
      menu: { x: lx, y: top, w: button, h: button },
      score: { x: lx, y: top + button + PAD, w: col, h: 64 * k },
      goals: { x: lx, y: top + button + PAD * 2 + 64 * k, w: col, h: Math.max(0, bottom - (top + button + PAD * 2 + 64 * k)) },
      next: { x: rx, y: top, w: power, h: power },
      power: { x: rx + power + PAD, y: top, w: power, h: power },
      ladder: { x: rx, y: Math.min(bottom - ladderH, top + power + PAD * 2), w: Math.min(col, cell * ladderCols), h: ladderH },
      ladderCols,
      call: { x: ox - SIDE * scale, y: oy + scale * 1.6, w: jarW, h: 60 * k },
    }
  }
  // Upright: the jar as big as the screen allows. The HUD is one compact band on
  // top, the chain one row at the foot; the glass runs nearly to the edges.
  const edge = Math.max(safe.left, safe.right) + EDGE
  const tw = width - edge * 2
  const band = power + 4
  const ladderH = Math.min(36 * k, Math.max(26, tw / 12))
  const availH = bottom - top - band - ladderH - PAD
  const tallW = jar.width + SIDE_TALL * 2
  const scale = Math.min(tw / tallW, availH / unitsH)
  const ox = (width - jar.width * scale) / 2
  // What is left over goes mostly under the jar: the parasol stays just below the band.
  const slack = availH - unitsH * scale
  const oy = top + band + slack * 0.3 + ABOVE * scale
  const ladderW = Math.min(innerW, ladderH * 11)
  return {
    mode: "tall",
    k,
    width,
    height,
    scale,
    ox,
    oy,
    menu: { x: left, y: top, w: button, h: button },
    score: { x: left + button + PAD, y: top - 2, w: Math.max(60, innerW - button - power * 2 - PAD * 4), h: 38 * k },
    goals: { x: left + button + PAD, y: top + 38 * k, w: Math.max(60, innerW - button - power * 2 - PAD * 4), h: 20 * k },
    next: { x: right - power * 2 - PAD, y: top, w: power, h: power },
    power: { x: right - power, y: top, w: power, h: power },
    ladder: { x: left + (innerW - ladderW) / 2, y: bottom - ladderH, w: ladderW, h: ladderH },
    ladderCols: 11,
    call: { x: left, y: oy + scale * 1.6, w: innerW, h: 60 * k },
  }
}

/** How the title's dragon flies: about (x, y), this far to each side and up and down, this big. Jar units. */
export type Flight = { readonly x: number; readonly y: number; readonly sway: number; readonly bob: number; readonly size: number }

/** What a dragon of size 1 reaches from its middle, facing either way: horns and wings, tail, feet. */
const REACH = { side: 0.98, up: 0.8, down: 0.44 }

/** Every place the title's dragon comes to, jar units. */
export const reachOf = (f: Flight): { l: number; t: number; r: number; b: number } => ({
  l: f.x - f.sway - f.size * REACH.side,
  t: f.y - f.bob - f.size * REACH.up,
  r: f.x + f.sway + f.size * REACH.side,
  b: f.y + f.bob + f.size * REACH.down,
})

/** Letters drawn wider than here (another machine's font) grow a box by up to this share of its width, half to each side; and a few pixels of air. */
const WIDER = 0.06
const AIR = 5

/** Where the title's dragon has the most room to itself: in the jar, with none of these boxes (pixels, as they are measured) over any of it, nor in letters a little wider. */
export function flightFor(jar: Jar, layout: Layout, boxes: readonly Rect[]): Flight {
  const middle = jar.width / 2
  let l = 0
  let r = jar.width
  let t = 0
  let b = jar.depth * 0.72
  for (const box of boxes) {
    const beside = (box.w * WIDER) / 2 + AIR
    const bl = (box.x - beside - layout.ox) / layout.scale
    const bt = (box.y - AIR - layout.oy) / layout.scale
    const br = (box.x + box.w + beside - layout.ox) / layout.scale
    const bb = (box.y + box.h + AIR - layout.oy) / layout.scale
    if (br <= l || bl >= r || bb <= t || bt >= b) continue
    // Whichever way out of its way costs the least room.
    const ways = [(r - l) * (b - Math.max(t, bb)), (r - l) * (Math.min(b, bt) - t), (r - Math.max(l, br)) * (b - t), (Math.min(r, bl) - l) * (b - t)]
    const best = ways.indexOf(Math.max(...ways))
    if (best === 0) t = bb
    else if (best === 1) b = bt
    else if (best === 2) l = br
    else r = bl
  }
  const w = r - l
  const hgt = b - t
  const size = Math.max(0.5, Math.min(jar.width * 0.4, (w * 0.94) / (REACH.side * 2), (hgt * 0.92) / (REACH.up + REACH.down)))
  const sway = Math.max(0, Math.min(jar.width * 0.13, w / 2 - size * REACH.side))
  const spare = hgt - size * (REACH.up + REACH.down)
  const bob = Math.max(0, Math.min(0.35, spare / 2))
  // Nearer the middle of the jar than the edge of its room, and never out of it.
  const x = Math.max(l + size * REACH.side + sway, Math.min(r - size * REACH.side - sway, middle))
  const top = t + size * REACH.up + bob
  const y = Math.max(top, Math.min(b - size * REACH.down - bob, Math.max(top, jar.depth * 0.34)))
  return { x, y, sway, bob, size }
}
