// Just enough PNG to read a browser's screenshot: 8-bit greyscale, RGB or
// RGBA, not interlaced. Chromium writes nothing else.

import { inflateSync } from "node:zlib"

export type Image = { readonly width: number; readonly height: number; readonly rgba: Uint8Array }

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const CHANNELS: Record<number, number> = { 0: 1, 2: 3, 4: 2, 6: 4 }

export function decodePng(png: Buffer): Image {
  if (!png.subarray(0, 8).equals(SIGNATURE)) throw new Error("not a PNG")
  let offset = 8
  let width = 0
  let height = 0
  let channels = 0
  const data: Buffer[] = []
  while (offset < png.length) {
    const length = png.readUInt32BE(offset)
    const type = png.toString("latin1", offset + 4, offset + 8)
    const body = png.subarray(offset + 8, offset + 8 + length)
    if (type === "IHDR") {
      width = body.readUInt32BE(0)
      height = body.readUInt32BE(4)
      const depth = body[8]
      const color = body[9] ?? -1
      const interlace = body[12]
      channels = CHANNELS[color] ?? 0
      if (depth !== 8 || channels === 0 || interlace !== 0) {
        throw new Error(`unsupported PNG: depth ${depth}, colour type ${color}, interlace ${interlace}`)
      }
    } else if (type === "IDAT") {
      data.push(body)
    } else if (type === "IEND") {
      break
    }
    offset += 12 + length
  }
  const raw = inflateSync(Buffer.concat(data))
  const stride = width * channels
  const pixels = new Uint8Array(stride * height)
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]
    const line = y * (stride + 1) + 1
    for (let x = 0; x < stride; x++) {
      const value = raw[line + x] ?? 0
      const left = x >= channels ? (pixels[y * stride + x - channels] ?? 0) : 0
      const up = y > 0 ? (pixels[(y - 1) * stride + x] ?? 0) : 0
      const corner = y > 0 && x >= channels ? (pixels[(y - 1) * stride + x - channels] ?? 0) : 0
      let out: number
      if (filter === 0) out = value
      else if (filter === 1) out = value + left
      else if (filter === 2) out = value + up
      else if (filter === 3) out = value + ((left + up) >> 1)
      else if (filter === 4) {
        const p = left + up - corner
        const pa = Math.abs(p - left)
        const pb = Math.abs(p - up)
        const pc = Math.abs(p - corner)
        out = value + (pa <= pb && pa <= pc ? left : pb <= pc ? up : corner)
      } else throw new Error(`bad PNG filter ${filter}`)
      pixels[y * stride + x] = out & 0xff
    }
  }
  const rgba = new Uint8Array(width * height * 4)
  for (let i = 0; i < width * height; i++) {
    const at = i * channels
    const grey = channels <= 2
    rgba[i * 4] = pixels[at] ?? 0
    rgba[i * 4 + 1] = grey ? (pixels[at] ?? 0) : (pixels[at + 1] ?? 0)
    rgba[i * 4 + 2] = grey ? (pixels[at] ?? 0) : (pixels[at + 2] ?? 0)
    rgba[i * 4 + 3] = channels === 4 ? (pixels[at + 3] ?? 255) : channels === 2 ? (pixels[at + 1] ?? 255) : 255
  }
  return { width, height, rgba }
}

/** How many distinct colours, counting up to `enough`. A blank frame has one. */
export function colours(image: Image, enough = 16): number {
  const seen = new Set<number>()
  const { rgba } = image
  for (let i = 0; i < rgba.length; i += 4) {
    seen.add(((rgba[i] ?? 0) << 16) | ((rgba[i + 1] ?? 0) << 8) | (rgba[i + 2] ?? 0))
    if (seen.size >= enough) break
  }
  return seen.size
}

/** The share of pixels that differ between two images of one size. */
export function difference(a: Image, b: Image): number {
  if (a.width !== b.width || a.height !== b.height) return 1
  let changed = 0
  for (let i = 0; i < a.rgba.length; i += 4) {
    if (a.rgba[i] !== b.rgba[i] || a.rgba[i + 1] !== b.rgba[i + 1] || a.rgba[i + 2] !== b.rgba[i + 2]) changed++
  }
  return changed / (a.width * a.height)
}

/** The most of a held frame that may still arrive late, once: a repaint of the last thing drawn, never a fade or a move. */
const TRACE = 0.001

/** What changed between two pictures of one size, and where. */
function changes(a: Image, b: Image): string {
  let [count, left, top, right, bottom] = [0, a.width, a.height, -1, -1]
  for (let i = 0; i < a.rgba.length; i += 4) {
    if (a.rgba[i] === b.rgba[i] && a.rgba[i + 1] === b.rgba[i + 1] && a.rgba[i + 2] === b.rgba[i + 2]) continue
    const x = (i / 4) % a.width
    const y = Math.floor(i / 4 / a.width)
    count++
    left = Math.min(left, x)
    right = Math.max(right, x)
    top = Math.min(top, y)
    bottom = Math.max(bottom, y)
  }
  return `${count} of ${a.width * a.height} pixels, within ${right - left + 1}×${bottom - top + 1} at ${left},${top}`
}

/**
 * Whether a frame that should be still moved, from pictures of it in order:
 * `null` if not, else what moved and where. A slow machine may bring a last
 * trace of the frame after the first picture: that alone is let be, if slight.
 * Every picture from the second on must be the same.
 */
export function movement(pictures: readonly Image[]): string | null {
  const [first, second, ...rest] = pictures
  if (!first || !second) throw new Error("two pictures at least")
  if (difference(first, second) > TRACE) return changes(first, second)
  const other = rest.find((picture) => difference(second, picture) > 0)
  return other ? changes(second, other) : null
}
