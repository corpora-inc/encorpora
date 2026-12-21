import assert from "node:assert/strict"
import { readFileSync, readdirSync } from "node:fs"
import { join, resolve } from "node:path"
import { test } from "node:test"

import { KIT_SRC } from "./imports.ts"
import { AMP_CARDS, AMP_RECORD, publicRecord, webpSize } from "./public.ts"

const GAMES = resolve(KIT_SRC, "..", "..", "games")

test("AMP's record is exactly what npm run public writes now", () => {
  const { json, cards } = publicRecord(GAMES)
  assert.equal(readFileSync(AMP_RECORD, "utf8"), json, "run npm run public in arcade/kit")
  assert.deepEqual(readdirSync(AMP_CARDS).sort(), [...cards.keys()].sort(), "run npm run public in arcade/kit")
  for (const [file, bytes] of cards) assert.ok(bytes.equals(readFileSync(join(AMP_CARDS, file))), `${file} differs: run npm run public in arcade/kit`)
})

test("the record holds real games: never the sample, none without its own word", () => {
  const ids = (JSON.parse(publicRecord(GAMES).json) as { games: { id: string }[] }).games.map((game) => game.id)
  assert.ok(ids.length > 0)
  assert.ok(!ids.includes("hello"))
  for (const id of ids) {
    const manifest = JSON.parse(readFileSync(join(GAMES, id, "game.json"), "utf8")) as { public?: boolean; stage: string }
    assert.equal(manifest.public, true, id)
    assert.notEqual(manifest.stage, "sample", id)
  }
})

test("a picture's size is read from its own bytes", () => {
  const head = (chunk: string, write: (bytes: Buffer) => void) => {
    const bytes = Buffer.alloc(32)
    bytes.write("RIFF", 0, "latin1")
    bytes.write("WEBP", 8, "latin1")
    bytes.write(chunk, 12, "latin1")
    write(bytes)
    return bytes
  }
  assert.deepEqual(webpSize(head("VP8X", (b) => { b.writeUIntLE(959, 24, 3); b.writeUIntLE(539, 27, 3) })), { width: 960, height: 540 })
  assert.deepEqual(webpSize(head("VP8 ", (b) => { b.writeUInt16LE(960, 26); b.writeUInt16LE(540, 28) })), { width: 960, height: 540 })
  assert.deepEqual(webpSize(head("VP8L", (b) => b.writeUInt32LE((959 | (539 << 14)) >>> 0, 21))), { width: 960, height: 540 })
  assert.throws(() => webpSize(Buffer.alloc(32)), /not a WebP/)
})
