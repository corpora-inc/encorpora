import assert from "node:assert/strict"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

import { gameWords, readWords } from "../../../parts/words/index.ts"

// The game itself is Dynawalla's: its words are read there.
const HORDE = fileURLToPath(new URL("../../../../dynawalla/games/horde/src", import.meta.url))

// parts/words/list.ts says what is not said. `allow` takes a word by name with its reason; `also` takes lines put together from parts.
test("every word a child can read here is fit to read aloud to a class", () => {
  assert.deepEqual(readWords([...gameWords(import.meta.url), HORDE], { least: 500 }).faults, [])
})
