import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { book, constant, source } from "./bin/lift.ts"
import * as grooves from "./book/grooves.ts"
import * as modes from "./book/modes.ts"

test("the book is what beatlounge says today", async () => {
  for (const [name, text] of Object.entries(await book()))
    assert.ok(readFileSync(new URL(`./book/${name}`, import.meta.url), "utf8") === text, `book/${name} is out of date: run node arcade/parts/music/bin/lift.ts`)
})

test("every mode and every groove came across, each under its own name", async () => {
  const { modes: from, rhythms } = await source()
  assert.equal(Object.keys(modes).length, from.length)
  assert.equal(Object.keys(grooves).length, rhythms.length)
  for (const m of from) assert.deepEqual((modes as Record<string, modes.BookMode>)[constant(m.id)]?.cents.length, m.degrees.length, m.id)
  assert.deepEqual(grooves.bembe.lanes[0]?.hits.flatMap((h, i) => (h > 0 ? [i] : [])), [0, 2, 4, 5, 7, 9, 11])
})
