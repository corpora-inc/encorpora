// The deck, drawn: cut paper on cream, one ink edge round everything. Four
// marks of our own that differ in shape before they differ in color, the
// number as a numeral and as that many marks to count, and an owl for the
// eight whose eyes open and take the shape of the suit it names.

import type { Wish } from "../core/deeds.ts"
import type { Habit } from "../core/mind.ts"
import { DECK, isOwl, OWL, type Power } from "../core/rules.ts"
import { RATIO } from "./layout.ts"

export type G = CanvasRenderingContext2D
export const INK = "#1f2438"
export const CREAM = "#fbf1da"
export const SUIT_INK = ["#3b479c", "#95530f", "#0d6e63", "#b02a3c"] as const
export const SERIF = 'Baskerville, "Palatino Linotype", Palatino, "Book Antiqua", "Noto Serif", Georgia, serif'

export const dot = (g: G, x: number, y: number, r: number, fill?: string) => {
  g.beginPath()
  g.arc(x, y, Math.max(0, r), 0, Math.PI * 2)
  if (fill) {
    g.fillStyle = fill
    g.fill()
  }
}
export const oval = (g: G, x: number, y: number, rx: number, ry: number, fill?: string, turn = 0) => {
  g.beginPath()
  g.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), turn, 0, Math.PI * 2)
  if (fill) {
    g.fillStyle = fill
    g.fill()
  }
}
export function slab(g: G, x: number, y: number, w: number, h: number, r: number): void {
  const k = Math.min(r, w / 2, h / 2)
  g.beginPath()
  g.moveTo(x + k, y)
  g.arcTo(x + w, y, x + w, y + h, k)
  g.arcTo(x + w, y + h, x, y + h, k)
  g.arcTo(x, y + h, x, y, k)
  g.arcTo(x, y, x + w, y, k)
  g.closePath()
}

/** A suit's mark round 0, 0, about `r` from the middle to its edge. */
export function drawSuit(g: G, suit: number, r: number, color: string = SUIT_INK[suit] as string, paper = CREAM): void {
  g.save()
  g.scale(r, r)
  g.fillStyle = g.strokeStyle = color
  g.lineCap = g.lineJoin = "round"
  switch (suit) {
    case 0:
      // A crescent, with a star in its lap.
      g.beginPath()
      g.arc(0.05, 0, 0.95, Math.PI * 0.32, Math.PI * 1.68)
      g.quadraticCurveTo(-0.42, 0, 0.56, 0.8)
      g.closePath()
      g.fill()
      g.beginPath()
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4
        const k = i % 2 === 0 ? 0.34 : 0.13
        g.lineTo(0.56 + Math.cos(a) * k, Math.sin(a) * k)
      }
      g.closePath()
      g.fill()
      break
    case 1:
      // An acorn in its cup.
      g.beginPath()
      g.moveTo(-0.66, -0.1)
      g.bezierCurveTo(-0.66, 0.6, -0.2, 0.8, 0, 1)
      g.bezierCurveTo(0.2, 0.8, 0.66, 0.6, 0.66, -0.1)
      g.closePath()
      g.fill()
      g.beginPath()
      g.moveTo(-0.86, -0.22)
      g.bezierCurveTo(-0.8, -0.92, 0.8, -0.92, 0.86, -0.22)
      g.closePath()
      g.fill()
      g.lineWidth = 0.2
      g.beginPath()
      g.moveTo(0, -0.7)
      g.lineTo(0.14, -1)
      g.stroke()
      g.strokeStyle = paper
      g.lineWidth = 0.13
      g.beginPath()
      g.moveTo(-0.8, -0.13)
      g.lineTo(0.8, -0.13)
      g.stroke()
      break
    case 2:
      // A feather: long, split along one edge, on a bare quill.
      g.rotate(0.62)
      g.beginPath()
      g.moveTo(0.14, -1.16)
      g.bezierCurveTo(0.66, -0.66, 0.52, 0.1, 0.14, 0.6)
      g.lineTo(-0.14, 0.6)
      g.lineTo(-0.4, 0.3)
      g.lineTo(-0.17, 0.26)
      g.lineTo(-0.52, -0.1)
      g.lineTo(-0.22, -0.12)
      g.lineTo(-0.54, -0.46)
      g.bezierCurveTo(-0.46, -0.84, -0.2, -1.06, 0.14, -1.16)
      g.closePath()
      g.fill()
      g.lineWidth = 0.15
      g.beginPath()
      g.moveTo(0, 0.5)
      g.quadraticCurveTo(-0.02, 0.9, -0.12, 1.16)
      g.stroke()
      g.strokeStyle = paper
      g.lineWidth = 0.1
      g.beginPath()
      g.moveTo(0.1, -0.76)
      g.quadraticCurveTo(0.08, 0, 0, 0.58)
      g.stroke()
      break
    default:
      // A mushroom, spotted.
      g.beginPath()
      g.moveTo(-0.98, 0.1)
      g.bezierCurveTo(-0.94, -1.2, 0.94, -1.2, 0.98, 0.1)
      g.closePath()
      g.fill()
      g.beginPath()
      g.moveTo(-0.3, 0.2)
      g.lineTo(0.3, 0.2)
      g.bezierCurveTo(0.26, 0.6, 0.42, 0.8, 0.44, 0.94)
      g.lineTo(-0.44, 0.94)
      g.bezierCurveTo(-0.42, 0.8, -0.26, 0.6, -0.3, 0.2)
      g.closePath()
      g.fill()
      dot(g, -0.36, -0.34, 0.19, paper)
      dot(g, 0.24, -0.52, 0.15, paper)
      dot(g, 0.5, -0.12, 0.13, paper)
  }
  g.restore()
}

/** What a number does, as a small picture in an s × s box round 0, 0. */
export function drawPower(g: G, power: Power, s: number, color = INK): void {
  g.save()
  g.scale(s / 24, s / 24)
  g.strokeStyle = g.fillStyle = color
  g.lineWidth = 2.6
  g.lineCap = g.lineJoin = "round"
  switch (power) {
    case "nap":
      // A shut eye, with lashes.
      g.beginPath()
      g.arc(0, -4, 9, 0.35, Math.PI - 0.35)
      g.moveTo(-6.5, 4.4)
      g.lineTo(-8.6, 7.6)
      g.moveTo(0, 6)
      g.lineTo(0, 9.6)
      g.moveTo(6.5, 4.4)
      g.lineTo(8.6, 7.6)
      g.stroke()
      break
    case "gift":
      // A parcel, tied with a bow.
      slab(g, -8, -2.5, 16, 11, 1.5)
      g.stroke()
      g.beginPath()
      g.moveTo(0, -2.5)
      g.lineTo(0, 8.5)
      g.moveTo(0, -3)
      g.bezierCurveTo(-3, -10, -9, -9, -7, -5)
      g.quadraticCurveTo(-5, -3, 0, -3)
      g.bezierCurveTo(3, -10, 9, -9, 7, -5)
      g.quadraticCurveTo(5, -3, 0, -3)
      g.stroke()
      break
    case "wind":
      // A gust: three breaths, two of them curling over.
      g.beginPath()
      g.moveTo(-10, -2)
      g.lineTo(3, -2)
      g.bezierCurveTo(9, -2, 9, -10, 4, -9.4)
      g.quadraticCurveTo(1.4, -9, 1.8, -6.6)
      g.moveTo(-8, 2.6)
      g.lineTo(6, 2.6)
      g.bezierCurveTo(12, 2.6, 11, 10.4, 6.4, 9.6)
      g.quadraticCurveTo(4.2, 9, 4.8, 7)
      g.moveTo(-10, 7)
      g.lineTo(0, 7)
      g.stroke()
      break
    case "echo":
      // Again, and again.
      for (const x of [-7, 0, 7]) {
        g.beginPath()
        g.moveTo(x - 2.6, -6.5)
        g.lineTo(x + 2.6, 0)
        g.lineTo(x - 2.6, 6.5)
        g.stroke()
      }
      break
    case "flock":
      // Three birds, going.
      for (const [x, y, k] of [[-4, 4, 1], [5, -1, 0.8], [-3, -6, 0.65]] as const) {
        g.beginPath()
        g.moveTo(x - 7 * k, y - 3 * k)
        g.quadraticCurveTo(x - 2 * k, y - 4 * k, x, y + 1.5 * k)
        g.quadraticCurveTo(x + 2 * k, y - 4 * k, x + 7 * k, y - 3 * k)
        g.stroke()
      }
      break
  }
  g.restore()
}

/** The rule of a house, as a small picture in an s × s box round 0, 0. */
export function drawHouse(g: G, house: "steps" | "ball" | "light" | "bell", s: number, color = INK): void {
  g.save()
  g.scale(s / 24, s / 24)
  g.strokeStyle = g.fillStyle = color
  g.lineWidth = 2.6
  g.lineCap = g.lineJoin = "round"
  g.beginPath()
  switch (house) {
    case "steps":
      // A stair, going up.
      for (const [x, y] of [[-9, 8], [-3, 8], [-3, 2], [3, 2], [3, -4], [9, -4], [9, -9]] as const) g.lineTo(x, y)
      g.stroke()
      break
    case "ball":
      // A snowball, flying.
      dot(g, 3, -1, 6, "#ffffff")
      g.stroke()
      g.beginPath()
      for (const y of [-5, 0, 5]) {
        g.moveTo(-10, y + 3)
        g.lineTo(-5.4, y + 1.4)
      }
      g.stroke()
      break
    case "light":
      slab(g, -5, -5, 10, 12, 3)
      g.stroke()
      g.beginPath()
      g.arc(0, -6, 4, Math.PI, 0)
      g.stroke()
      dot(g, 0, 1, 2.4, color)
      break
    case "bell":
      g.moveTo(-8, 6)
      g.quadraticCurveTo(-5, 3, -5, -3)
      g.quadraticCurveTo(-4, -9, 0, -9)
      g.quadraticCurveTo(4, -9, 5, -3)
      g.quadraticCurveTo(5, 3, 8, 6)
      g.closePath()
      g.stroke()
      dot(g, 0, 9, 2, color)
      break
  }
  g.restore()
}
/** What an owl is known for, in a z × z box round 0, 0: a sign of its own for each, and none that a card wears. */
export function drawHabit(g: G, habit: Habit, z: number): void {
  g.save()
  g.scale(z / 24, z / 24)
  g.fillStyle = g.strokeStyle = INK
  g.lineWidth = 2
  g.lineCap = g.lineJoin = "round"
  g.textAlign = "center"
  g.textBaseline = "middle"
  const say = (text: string, px: number, x = 0, y = 0.6) => {
    g.font = `900 ${px}px ${SERIF}`
    g.fillText(text, x, y)
  }
  switch (habit.is) {
    case "small":
      say("1", 12, 0, -4.8)
      say("2", 12, -5, 4.8)
      say("3", 12, 5, 4.8)
      break
    case "even":
      say("2", 12, 0, -4.8)
      say("4", 12, -5, 4.8)
      say("6", 12, 5, 4.8)
      break
    case "big":
      say("9", 19)
      break
    case "twin":
      say("5", 12.5, -4.2)
      say("5", 12.5, 4.2)
      break
    case "steady":
      // The same, and the same.
      for (const x of [-4.4, 4.4]) dot(g, x, 0, 3.4, "#3b479c")
      break
    case "restless":
      // One thing, and then another.
      dot(g, -4.6, 0, 3.4, "#3b479c")
      g.beginPath()
      for (const [x, y] of [[4.6, -4], [8.6, 3.4], [0.6, 3.4]] as const) g.lineTo(x, y)
      g.closePath()
      g.fillStyle = "#b02a3c"
      g.fill()
      break
    case "show":
      // A star with its points out.
      g.beginPath()
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8 - Math.PI / 2
        const r = i % 2 === 0 ? 8.6 : 3.6
        g.lineTo(Math.cos(a) * r, Math.sin(a) * r)
      }
      g.closePath()
      g.fillStyle = "#e8a81c"
      g.fill()
      g.lineWidth = 1.4
      g.stroke()
      break
    case "suit":
      drawSuit(g, habit.suit, 7.6)
      break
    case "plain":
      break
  }
  g.restore()
}
/** What a wish is drawn from: the suit to match now, the suit the lantern is on, and the suits laid toward it. */
export type Along = { readonly suit: number; readonly lit: number; readonly laid: readonly number[] }
/** Between the cards of a wish, in shares of one's width. */
const WISH_GAP = 0.16
/** The next card of "a new suit" is this much wider: three marks stand on it, large enough to tell apart. */
const NEXT_WIDE = 1.9
const isNew = (wish: Wish): boolean => wish.is === "run" && wish.kind.is === "restless"
/** How wide a wish is drawn, its cards `w` wide. */
export const wishWide = (wish: Wish, w: number): number => (wish.is === "wake" ? w * 2.1 : (wish.n + (isNew(wish) ? NEXT_WIDE - 1 : 0)) * w + (wish.n - 1) * w * WISH_GAP)
/** How wide a mark on the next card is, for the test: the smallest a child has to read. */
export const nextMark = (wish: Wish, w: number): number => w * (isNew(wish) ? 0.29 : 0.36) * 2
/**
 * The suits on each card of a wish: what to lay, as it stands now. For the same
 * suit, the one on the pile. For a new one, any of the three that are not on the
 * pile; and on the cards after it all four, since any may come.
 */
export function wishSuits(wish: Wish, { suit, lit, laid }: Along): readonly (readonly number[])[] {
  return Array.from({ length: wish.n }, (_, i) => {
    if (wish.is === "each") return [i]
    if (i < laid.length) return [laid[i] as number]
    if (wish.is === "lit") return [Math.max(0, lit)]
    if (wish.is !== "run") return [wish.suit]
    if (wish.kind.is === "suit") return [wish.kind.suit]
    if (wish.kind.is === "steady") return [suit]
    return [0, 1, 2, 3].filter((x) => i > laid.length || x !== suit)
  })
}
/** Where one, three or four marks stand on a small card, in shares of its width. */
const FEW: Readonly<Record<number, readonly (readonly [x: number, y: number])[]>> = { 1: [[0, 0]], 3: [[-0.6, 0.06], [0, -0.06], [0.6, 0.06]], 4: [[-0.24, -0.3], [0.24, -0.3], [-0.24, 0.26], [0.24, 0.26]] }
/**
 * What an owl wishes for, round 0, 0: the cards themselves, in a row, each with
 * its suit, and gold once it is laid. A string runs behind those that must follow
 * one another; a light stands over those the lantern must be on; and the eight has
 * the suit to call in its eyes.
 */
export function drawWish(g: G, wish: Wish, w: number, along: Along): void {
  const h = w * RATIO
  if (wish.is === "wake") {
    // The face of the eight, close to: two wide eyes with the suit in them.
    const done = along.laid.length > 0
    g.beginPath()
    g.moveTo(-w * 1.05, -h * 0.5)
    g.quadraticCurveTo(0, -h * 0.28, w * 1.05, -h * 0.5)
    g.bezierCurveTo(w * 1.12, h * 0.36, w * 0.6, h * 0.5, 0, h * 0.5)
    g.bezierCurveTo(-w * 0.6, h * 0.5, -w * 1.12, h * 0.36, -w * 1.05, -h * 0.5)
    g.closePath()
    g.fillStyle = "#6a4a86"
    g.fill()
    g.strokeStyle = INK
    g.lineWidth = 1.6
    g.stroke()
    for (const side of [-1, 1]) {
      dot(g, side * w * 0.5, -h * 0.02, w * 0.46, done ? "#ffd046" : "#ffffff")
      g.stroke()
      g.save()
      g.translate(side * w * 0.5, -h * 0.02)
      drawSuit(g, wish.suit, w * 0.31, SUIT_INK[wish.suit], done ? "#ffd046" : "#ffffff")
      g.restore()
    }
    g.beginPath()
    g.moveTo(-w * 0.12, h * 0.24)
    g.lineTo(w * 0.12, h * 0.24)
    g.lineTo(0, h * 0.42)
    g.closePath()
    g.fillStyle = "#e88a2a"
    g.fill()
    return
  }
  const wide = wishWide(wish, w)
  if (wish.is === "run") {
    g.beginPath()
    g.moveTo(-wide / 2, 0)
    g.lineTo(wide / 2, 0)
    g.strokeStyle = INK
    g.lineWidth = 3
    g.stroke()
  }
  let x = -wide / 2
  wishSuits(wish, along).forEach((suits, i) => {
    // The wide one: the next to lay, or the last of them once all are down.
    const cw = isNew(wish) && i === Math.min(along.laid.length, wish.n - 1) ? w * NEXT_WIDE : w
    const middle = x + cw / 2
    x += cw + w * WISH_GAP
    const done = wish.is === "each" ? along.laid.includes(i) : i < along.laid.length
    g.save()
    g.translate(middle, 0)
    slab(g, -cw / 2, -h / 2, cw, h, w * 0.16)
    g.fillStyle = done ? "#ffd046" : "#ffffff"
    g.fill()
    g.strokeStyle = INK
    g.lineWidth = 1.6
    g.stroke()
    if (wish.is === "lit") {
      dot(g, 0, -h * 0.3, w * 0.13, "#ffb52e")
      g.lineWidth = 1
      g.stroke()
      g.translate(0, h * 0.12)
    }
    const places = FEW[suits.length] ?? []
    for (const [k, [px, py]] of places.entries()) {
      const suit = suits[k] as number
      g.save()
      g.translate(px * w, py * w)
      // The next card is what to look at; those after it wait, fainter.
      if (suits.length === 4) g.globalAlpha *= 0.45
      drawSuit(g, suit, w * (suits.length === 1 ? 0.36 : suits.length === 3 ? 0.29 : 0.21), SUIT_INK[suit], done ? "#ffd046" : "#ffffff")
      g.restore()
    }
    g.restore()
  })
}

/** The middle and half the size of each, in shares of the width, from the top left. All inside `CORNER` (`layout.ts`). */
export const IN_CORNER = { number: { x: 0.155, y: 0.215, r: 0.13 }, mark: { x: 0.415, y: 0.2, r: 0.115 }, disc: { x: 0.2, y: 0.482, r: 0.115 } } as const

/** Where the marks to count stand, as shares of the room below the number: rows that are quick to see. */
const PIPS: Readonly<Record<number, readonly number[]>> = { 1: [1], 2: [2], 3: [3], 4: [2, 2], 5: [2, 1, 2], 6: [3, 3], 7: [2, 3, 2], 9: [3, 3, 3] }

/** `awake`: how far the owl's eyes are open, 0 to 1; `named`: the suit in them. */
export type Face = { readonly power: Power | null; readonly named: number | null; readonly awake: number }

export function drawFace(g: G, card: number, w: number, { power, named, awake }: Face): void {
  const h = w * RATIO
  const suit = DECK.suitOf(card)
  const rank = DECK.rankOf(card)
  const ink = SUIT_INK[suit] as string
  slab(g, -w / 2, -h / 2, w, h, w * 0.12)
  g.fillStyle = CREAM
  g.fill()
  g.lineWidth = Math.max(1.6, w * 0.026)
  g.strokeStyle = INK
  g.stroke()
  // What says which card it is stands in the corner that always shows: the number and its mark, and under them what it does.
  const at = (b: { readonly x: number; readonly y: number }) => [-w / 2 + b.x * w, -h / 2 + b.y * w] as const
  const px = w * 0.37
  g.font = `900 ${px}px ${SERIF}`
  g.textAlign = "center"
  g.textBaseline = "middle"
  g.fillStyle = isOwl(card) ? INK : ink
  g.fillText(String(rank), ...at(IN_CORNER.number))
  if (isOwl(card)) {
    for (let i = 0; i < 4; i++) {
      g.save()
      const [x, y] = at(IN_CORNER.mark)
      g.translate(x + w * (i % 2 === 0 ? -0.055 : 0.055), y + w * (i < 2 ? -0.06 : 0.06))
      drawSuit(g, i, w * 0.05)
      g.restore()
    }
    drawCardOwl(g, w, named, awake)
    return
  }
  g.save()
  g.translate(...at(IN_CORNER.mark))
  drawSuit(g, suit, w * IN_CORNER.mark.r)
  g.restore()
  if (power) {
    g.save()
    g.translate(...at(IN_CORNER.disc))
    dot(g, 0, 0, w * IN_CORNER.disc.r, "#ffd46e")
    g.lineWidth = Math.max(1, w * 0.018)
    g.strokeStyle = INK
    g.stroke()
    drawPower(g, power, w * IN_CORNER.disc.r * 1.5)
    g.restore()
  }
  const rows = PIPS[rank] ?? [1]
  const top = -h / 2 + w * (power ? 0.6 : 0.46)
  const room = { y: top, h: h / 2 - w * 0.05 - top }
  const r = Math.min(w * 0.12, (room.h / rows.length) * 0.4) * (rank === 1 ? 2.1 : rank === 2 ? 1.5 : 1)
  rows.forEach((n, i) => {
    for (let k = 0; k < n; k++) {
      g.save()
      g.translate((k - (n - 1) / 2) * w * (n === 2 && rank !== 7 ? 0.36 : 0.28), room.y + ((i + 0.5) / rows.length) * room.h)
      drawSuit(g, suit, r)
      g.restore()
    }
  })
}

function drawCardOwl(g: G, w: number, named: number | null, awake: number): void {
  g.save()
  g.translate(0, w * 0.2)
  g.scale(w, w)
  g.lineWidth = 0.022
  g.strokeStyle = INK
  g.lineJoin = "round"
  // Head and tufts in one cut.
  g.beginPath()
  g.moveTo(-0.4, -0.36)
  g.quadraticCurveTo(-0.2, -0.3, 0, -0.26)
  g.quadraticCurveTo(0.2, -0.3, 0.4, -0.36)
  g.bezierCurveTo(0.44, 0.1, 0.4, 0.42, 0, 0.42)
  g.bezierCurveTo(-0.4, 0.42, -0.44, 0.1, -0.4, -0.36)
  g.closePath()
  g.fillStyle = "#6a4a86"
  g.fill()
  g.stroke()
  for (const side of [-1, 1]) {
    dot(g, side * 0.18, -0.02, 0.175, "#f0d9a6")
    g.stroke()
    if (awake > 0.05) {
      g.save()
      g.translate(side * 0.18, -0.02)
      g.scale(1, awake)
      dot(g, 0, 0, 0.14, "#ffd046")
      if (named === null) dot(g, 0, 0, 0.07, INK)
      else drawSuit(g, named, 0.105, SUIT_INK[named], "#ffd046")
      g.restore()
    } else {
      g.beginPath()
      g.arc(side * 0.18, -0.05, 0.1, 0.4, Math.PI - 0.4)
      g.stroke()
    }
  }
  g.beginPath()
  g.moveTo(-0.055, 0.1)
  g.lineTo(0.055, 0.1)
  g.lineTo(0, 0.22)
  g.closePath()
  g.fillStyle = "#e88a2a"
  g.fill()
  g.stroke()
  g.restore()
}

// ─── The backs ───────────────────────────────────────────────────────────────

const BACKS: Readonly<Record<string, readonly [ground: string, line: string]>> = {
  rings: ["#6b3f2a", "#d9a066"],
  moss: ["#2f5d3a", "#a9cf7a"],
  berries: ["#7c1f3f", "#f3a7a0"],
  rain: ["#2b4c74", "#a7d3ea"],
  scales: ["#59412c", "#e0b878"],
  web: ["#2c2c40", "#dcdcec"],
  waves: ["#125a63", "#8fe0d0"],
  stars: ["#2a2560", "#ffe08a"],
  eyes: ["#3b2350", "#ffcf4a"],
  gold: ["#8a6212", "#ffe9a8"],
}
export function drawBack(g: G, id: string, w: number): void {
  const h = w * RATIO
  const [ground, line] = BACKS[id] ?? (BACKS["rings"] as readonly [string, string])
  slab(g, -w / 2, -h / 2, w, h, w * 0.12)
  g.fillStyle = CREAM
  g.fill()
  g.lineWidth = Math.max(1.4, w * 0.026)
  g.strokeStyle = INK
  g.stroke()
  g.save()
  slab(g, -w * 0.42, -h / 2 + w * 0.08, w * 0.84, h - w * 0.16, w * 0.07)
  g.fillStyle = ground
  g.fill()
  g.clip()
  g.strokeStyle = g.fillStyle = line
  g.lineWidth = Math.max(1, w * 0.03)
  const each = (nx: number, ny: number, draw: (i: number, j: number) => void) => {
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        g.save()
        g.translate(((i + 0.5) / nx - 0.5) * w * 0.84, ((j + 0.5) / ny - 0.5) * (h - w * 0.16))
        draw(i, j)
        g.restore()
      }
  }
  switch (id) {
    case "moss":
      each(4, 6, (i, j) => dot(g, (j % 2) * w * 0.1 - w * 0.05, 0, w * (0.05 + ((i + j) % 3) * 0.018), line))
      break
    case "berries":
      each(3, 4, (_, j) => {
        for (const [x, y] of [[0, 0], [0.07, 0.06], [-0.06, 0.07]] as const) dot(g, (x + (j % 2) * 0.1 - 0.05) * w, y * w, w * 0.045, line)
      })
      break
    case "rain":
      each(5, 6, (i, j) => {
        g.beginPath()
        g.moveTo(w * 0.03, -w * (0.05 + ((i * 3 + j) % 3) * 0.02))
        g.lineTo(-w * 0.02, w * 0.05)
        g.stroke()
      })
      break
    case "scales":
      each(4, 7, (_, j) => {
        g.beginPath()
        g.arc((j % 2) * w * 0.1 - w * 0.05, -w * 0.06, w * 0.12, 0, Math.PI)
        g.stroke()
      })
      break
    case "web":
      for (let i = 0; i < 8; i++) {
        g.beginPath()
        g.moveTo(0, 0)
        g.lineTo(Math.cos((i * Math.PI) / 4) * h, Math.sin((i * Math.PI) / 4) * h)
        g.stroke()
      }
      for (const r of [0.14, 0.27, 0.42, 0.6]) {
        g.beginPath()
        for (let i = 0; i <= 8; i++) g.lineTo(Math.cos((i * Math.PI) / 4) * r * w, Math.sin((i * Math.PI) / 4) * r * w)
        g.stroke()
      }
      break
    case "waves":
      each(1, 8, (_, j) => {
        g.beginPath()
        for (let k = -8; k <= 8; k++) g.lineTo((k / 16) * w, Math.sin(k * 0.8 + j * 1.6) * w * 0.035)
        g.stroke()
      })
      break
    case "stars":
      each(3, 5, (i, j) => {
        g.rotate(i + j)
        g.beginPath()
        for (let k = 0; k < 8; k++) g.lineTo(Math.cos((k * Math.PI) / 4) * w * (k % 2 ? 0.022 : 0.075), Math.sin((k * Math.PI) / 4) * w * (k % 2 ? 0.022 : 0.075))
        g.fill()
      })
      break
    case "eyes":
      each(2, 4, (i, j) => {
        dot(g, 0, 0, w * 0.13, line)
        dot(g, w * 0.03 * (i ? -1 : 1), w * 0.02 * (j % 2 ? 1 : -1), w * 0.06, ground)
      })
      break
    case "gold":
      for (const k of [0.36, 0.26, 0.16]) {
        g.beginPath()
        g.moveTo(0, -h * k)
        g.lineTo(w * k, 0)
        g.lineTo(0, h * k)
        g.lineTo(-w * k, 0)
        g.closePath()
        g.stroke()
      }
      dot(g, 0, 0, w * 0.06, line)
      break
    default:
      // A tree, cut across.
      for (const [i, r] of [0.06, 0.15, 0.25, 0.36, 0.49, 0.64].entries()) {
        oval(g, w * 0.03 * (i % 2 ? 1 : -1), 0, r * w, r * w * 1.12)
        g.stroke()
      }
  }
  g.restore()
}

/** Painted once for each look and size, then copied: a table of cards costs one picture each. */
export class CardPrinter {
  private readonly kept = new Map<string, HTMLCanvasElement>()
  clear(): void {
    this.kept.clear()
  }
  print(g: G, key: string, w: number, scale: number, paint: (g: G, w: number) => void): void {
    // To the nearest 4 px: a card that grows on its way is not painted every frame.
    const size = Math.max(16, Math.ceil(w / 4) * 4)
    const name = `${key} ${size} ${scale.toFixed(2)}`
    let c = this.kept.get(name)
    const [cw, ch] = [size + 6, size * RATIO + 6]
    if (!c) {
      if (this.kept.size > 160) this.kept.clear()
      c = document.createElement("canvas")
      c.width = Math.ceil(cw * scale)
      c.height = Math.ceil(ch * scale)
      const to = c.getContext("2d")
      if (!to) throw new Error("eightowl: no canvas for a card")
      to.scale(scale, scale)
      to.translate(cw / 2, ch / 2)
      paint(to, size)
      this.kept.set(name, c)
    }
    const k = w / size
    g.drawImage(c, (-cw / 2) * k, (-ch / 2) * k, cw * k, ch * k)
  }
}
export { OWL }
