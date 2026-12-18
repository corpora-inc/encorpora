import assert from "node:assert/strict"
import { test } from "node:test"
import { deflateSync } from "node:zlib"

import { colours, decodePng, difference } from "./png.ts"

/** A PNG from rows of RGB pixels, each row with the given filter. */
function encode(rows: number[][][], filter: number): Buffer {
  const height = rows.length
  const width = rows[0]?.length ?? 0
  const chunk = (type: string, body: Buffer) => {
    const head = Buffer.alloc(8)
    head.writeUInt32BE(body.length, 0)
    head.write(type, 4, "latin1")
    return Buffer.concat([head, body, Buffer.alloc(4)])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 2
  const raw: number[] = []
  rows.forEach((row, y) => {
    raw.push(filter)
    const flat = row.flat()
    const above = y > 0 ? (rows[y - 1] ?? []).flat() : flat.map(() => 0)
    flat.forEach((value, x) => {
      const left = x >= 3 ? (flat[x - 3] ?? 0) : 0
      const up = above[x] ?? 0
      const predicted = filter === 1 ? left : filter === 2 ? up : filter === 3 ? (left + up) >> 1 : 0
      raw.push((value - predicted) & 0xff)
    })
  })
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(Buffer.from(raw))),
    chunk("IEND", Buffer.alloc(0)),
  ])
}

const rows = [
  [
    [10, 20, 30],
    [200, 100, 50],
  ],
  [
    [0, 0, 0],
    [255, 255, 255],
  ],
]

test("pixels come back as written, whatever the row filter", () => {
  for (const filter of [0, 1, 2, 3]) {
    const image = decodePng(encode(rows, filter))
    assert.equal(image.width, 2)
    assert.equal(image.height, 2)
    assert.deepEqual([...image.rgba.subarray(4, 8)], [200, 100, 50, 255], `filter ${filter}`)
    assert.deepEqual([...image.rgba.subarray(12, 16)], [255, 255, 255, 255], `filter ${filter}`)
  }
})

test("a blank image has one colour; a drawn one more", () => {
  const blank = decodePng(encode([[[9, 9, 9], [9, 9, 9]]], 0))
  assert.equal(colours(blank), 1)
  assert.equal(colours(decodePng(encode(rows, 0))), 4)
})

test("difference is the share of changed pixels", () => {
  const a = decodePng(encode(rows, 0))
  const b = decodePng(encode([rows[0] ?? [], [[0, 0, 0], [1, 1, 1]]], 0))
  assert.equal(difference(a, a), 0)
  assert.equal(difference(a, b), 0.25)
})
