import assert from "node:assert/strict"
import { test } from "node:test"

import { gameWords, readWords } from "../../../parts/words/index.ts"
import { FOLK, SETS } from "./core/pictures.ts"
import { familyName } from "./core/village.ts"

// parts/words/list.ts says what is not said. `allow` takes a word by name with its reason; `also` takes lines put together from parts.
const families = FOLK.map((_, i) => familyName(i))
const pictures = SETS.flatMap((set) => set.a.flatMap((a) => set.b.map((b) => set.say(a, b))))

test("every word a child can read here is fit to read aloud to a class", () => {
  assert.deepEqual(readWords(gameWords(import.meta.url), { also: [...families, ...pictures], allow: { beaver: "the animal, drawn as one: a family on the hill" } }).faults, [])
})
