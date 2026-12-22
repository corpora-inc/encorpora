// AMP's record of the games anyone may play on the web.
//
//     node arcade/kit/bin/public.ts <games dir>    write amp/src/public-arcade/games.json and cards/
//     npm run public                               the same, for the arcade's own games
//
// AMP's web pages are built from `amp/` alone, before any shelf exists, so a
// page for a game is written from this record: what the game's `game.json`
// says about it, and its picture. A game is in it when it says
// `"public": true` and a shelf carries it (`onPublicShelf`), so the sample
// never is. `public.test.ts` compares the record with the games, so a
// changed title or picture that is not written here fails the kit's test.

import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { extname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { onPublicShelf } from "../src/manifest.ts"
import { KIT_SRC } from "./imports.ts"
import { candidates } from "./shelf.ts"

/** Where AMP keeps the record, and the pictures in it. */
export const AMP_RECORD = resolve(KIT_SRC, "../../../amp/src/public-arcade/games.json")
export const AMP_CARDS = resolve(KIT_SRC, "../../../amp/src/public-arcade/cards")

/** A WebP's width and height, from its first chunk (RFC 9649). */
export function webpSize(bytes: Buffer): { width: number; height: number } {
  if (bytes.toString("latin1", 0, 4) !== "RIFF" || bytes.toString("latin1", 8, 12) !== "WEBP") throw new Error("not a WebP")
  const chunk = bytes.toString("latin1", 12, 16)
  if (chunk === "VP8X") return { width: 1 + bytes.readUIntLE(24, 3), height: 1 + bytes.readUIntLE(27, 3) }
  if (chunk === "VP8L") {
    const bits = bytes.readUInt32LE(21)
    return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >>> 14) & 0x3fff) }
  }
  if (chunk === "VP8 ") return { width: bytes.readUInt16LE(26) & 0x3fff, height: bytes.readUInt16LE(28) & 0x3fff }
  throw new Error(`a WebP that starts with ${JSON.stringify(chunk)}`)
}

/** The record's text, and each picture by file name. */
export function publicRecord(games: string): { json: string; cards: Map<string, Buffer> } {
  const cards = new Map<string, Buffer>()
  const listed = candidates(games)
    .filter(({ manifest }) => onPublicShelf(manifest))
    .map(({ dir, manifest }) => {
      const { id, title, pitch, play, categories, bands, contentNotes, roundSeconds, inputs, orientation, media } = manifest
      if (extname(media.image) !== ".webp") throw new Error(`${id}: a public game's picture is a .webp, not ${media.image}`)
      const bytes = readFileSync(join(dir, media.image))
      const file = `${id}.webp`
      cards.set(file, bytes)
      return { id, title, pitch, play, categories, bands, contentNotes, roundSeconds, inputs, orientation, image: { file, ...webpSize(bytes) } }
    })
  return { json: `${JSON.stringify({ games: listed }, null, 2)}\n`, cards }
}

/** Write the record, and remove a picture whose game is no longer in it. */
export function writeRecord(games: string): readonly string[] {
  const { json, cards } = publicRecord(games)
  mkdirSync(AMP_CARDS, { recursive: true })
  for (const file of readdirSync(AMP_CARDS)) if (!cards.has(file)) rmSync(join(AMP_CARDS, file))
  for (const [file, bytes] of cards) writeFileSync(join(AMP_CARDS, file), bytes)
  writeFileSync(AMP_RECORD, json)
  return [...cards.keys()]
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const games = process.argv[2]
  if (!games || !existsSync(games)) {
    console.error("usage: node arcade/kit/bin/public.ts <games dir>")
    process.exit(2)
  }
  console.log(`amp/src/public-arcade: ${writeRecord(resolve(games)).join(", ")}`)
}
