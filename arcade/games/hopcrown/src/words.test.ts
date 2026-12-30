import assert from "node:assert/strict"
import { test } from "node:test"

import { gameWords, readWords } from "../../../parts/words/index.ts"

// parts/words/list.ts says what is not said. `allow` takes a word by name with its reason; `also` takes lines put together from parts.
test("every word a child can read here is fit to read aloud to a class", () => {
  assert.deepEqual(readWords(gameWords(import.meta.url), { allow: { loser: "a handshake has none: \"One handshake, no loser.\"" } }).faults, [])
})
