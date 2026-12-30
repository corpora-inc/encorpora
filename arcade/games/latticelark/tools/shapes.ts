#!/usr/bin/env node
// Every bird and every visitor on one sheet, in colour and as black shapes,
// drawn in Node; and the pairs whose shapes are most alike.
//
//     node tools/shapes.ts sheet.png

import { writeFileSync } from "node:fs"
import { crc32, deflateSync } from "node:zlib"

import { FakePath2D, Raster } from "./raster.ts"
import { alike, CAST, mask } from "./silhouettes.ts"

const CELL = 150
const COLS = 10
Object.assign(globalThis, { Path2D: FakePath2D })
const rows = Math.ceil(CAST.length / COLS)
const sheet = new Raster(COLS * CELL, rows * CELL * 2)
sheet.fillStyle = "#cfe8d6"
sheet.fillRect(0, 0, sheet.w, sheet.h)
for (const [i, who] of CAST.entries()) {
  const x = (i % COLS) * CELL
  const y = Math.floor(i / COLS) * CELL
  sheet.save()
  sheet.translate(x, y)
  who.draw(sheet as unknown as CanvasRenderingContext2D, CELL)
  sheet.restore()
  const m = mask(who, CELL)
  for (let p = 0; p < m.length; p++) if (m[p]) sheet.px.set([24, 32, 40, 255], ((y + rows * CELL + Math.floor(p / CELL)) * sheet.w + x + (p % CELL)) * 4)
}
const chunk = (type: string, data: Uint8Array) => {
  const body = Buffer.concat([Buffer.from(type), data])
  const out = Buffer.alloc(body.length + 8)
  out.writeUInt32BE(data.length, 0)
  body.copy(out, 4)
  out.writeUInt32BE(crc32(body), body.length + 4)
  return out
}
const head = Buffer.alloc(13)
head.writeUInt32BE(sheet.w, 0)
head.writeUInt32BE(sheet.h, 4)
head.set([8, 6, 0, 0, 0], 8)
const raw = Buffer.alloc(sheet.h * (sheet.w * 4 + 1))
for (let y = 0; y < sheet.h; y++) raw.set(sheet.px.subarray(y * sheet.w * 4, (y + 1) * sheet.w * 4), y * (sheet.w * 4 + 1) + 1)
writeFileSync(process.argv[2] ?? "shapes.png", Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(raw)), chunk("IEND", new Uint8Array())]))
for (const kind of ["bird", "visitor"] as const) for (const [a, b, share] of alike(kind).slice(0, 12)) console.log(`${kind}  ${share.toFixed(2)}  ${a} and ${b}`)
