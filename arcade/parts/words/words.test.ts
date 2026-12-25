import assert from "node:assert/strict"
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

import { readWords, shown, strings, unsaid } from "./index.ts"

const ARCADE = fileURLToPath(new URL("../..", import.meta.url))
const AMP = join(ARCADE, "..", "amp", "src")

test("the sea creature that children met is found, alone, in many and in a line", () => {
  for (const line of ["PRICK", "PRICKS", "YOU MET PRICK", "WAKE 12 PRICKS"]) assert.deepEqual(unsaid(line).length, 1, line)
  const dir = mkdtempSync(join(tmpdir(), "words-"))
  writeFileSync(join(dir, "waters.ts"), 'export const KINDS = [{ key: "prick", name: "PRICK", many: "PRICKS" }] // "PRICK"\n')
  assert.equal(readWords([dir], { least: 1 }).faults.length, 2)
  // The key, in children's saves, is not shown.
  writeFileSync(join(dir, "waters.ts"), 'export const KINDS = [{ key: "prick", name: "PINCUSHION", many: "PINCUSHIONS" }]\n')
  assert.deepEqual(readWords([dir], { least: 1 }).faults, [])
})

test("what else children met is found", () => {
  for (const line of ["Twink the star", "Next: Gold shower", "I'd like to thank my balls.", "Every row has a back door.", "Puff Puffs", "Bonk harder", "Hands off my stash."]) assert.notDeepEqual(unsaid(line), [], line)
})

test("plain words that hold one are left alone", () => {
  for (const line of ["Prickle, a hedgehog", "A raccoon on the road!", "Peacock paint", "Glass House", "Woodpecker feather", "Compass star", "Pine cones", "Scrap puff", "A tail of a comet", "Shall we?", "He'll sleep well", "Neck and neck", "Kelp Wood", "Assemble the title", "Sixth fruit"]) assert.deepEqual(unsaid(line), [], line)
})

test("a word is allowed by name, with a reason, for as long as it is said", () => {
  const dir = mkdtempSync(join(tmpdir(), "words-"))
  writeFileSync(join(dir, "a.ts"), 'export const F = "Beaver at home"\n')
  assert.equal(readWords([dir], { least: 1 }).faults.length, 1)
  assert.deepEqual(readWords([dir], { least: 1, allow: { beaver: "the animal" } }).faults, [])
  assert.deepEqual(readWords([dir], { least: 1, allow: { beaver: "the animal" }, also: ["The Beavers"] }).faults, [])
  assert.equal(readWords([dir], { least: 1, allow: { beaver: " " } }).faults.length, 1)
  assert.equal(readWords([dir], { least: 1, allow: { beaver: "the animal", bum: "none" } }).faults.length, 1)
  assert.equal(readWords([dir]).faults.length, 2, "and a reader that finds next to nothing says so")
})

test("strings are found among comments, patterns, templates and markup", () => {
  const source = [
    "// it's a comment with \"Quoted\"",
    "const a = 'It\\'s one', b = x / 2 / y",
    "const c = s.replace(/[\"'`/]/g, \"Two\") /* \"No\" */",
    "const d = `Three ${n === 1 ? \"Four\" : `Five ${m}`} six`",
    "return /`/.test(c) ? \"Seven\" : 'Eight'",
  ].join("\n")
  assert.deepEqual(strings(source).map((s) => s.text.replace(/\s+/g, " ")), ["It's one", "Two", "Four", "Five … ", "Three … six", "Seven", "Eight"])
  assert.deepEqual(strings(source).map((s) => s.line), [2, 3, 4, 4, 4, 5, 5])
  assert.ok(strings('const e = <p title="Nine">Don\'t stop {n} now</p>', true).some((s) => s.text === "Don't stop "))
  const said = (code: string, tags = false) => strings(code, tags).map((s) => s.text.trim())
  assert.ok(said("const e = <p>{count} Ten more</p>", true).includes("Ten more"))
  assert.ok(said('const e = <><b>First</b><i a={x} /><i title="Eleven">Last</i></>', true).includes("Eleven"))
  assert.ok(!said("// <p>Twelve</p>\n", true).includes("Twelve"))
  assert.deepEqual(said("if (ok(1)) /[\"a]/.test(s); const p = \"Thirteen\""), ["Thirteen"])
  assert.deepEqual(said(String.raw`const p = "PR\x49CK" + "PR\u0049CK" + "\\u0061ss"`), ["PRICK", "PRICK", String.raw`\u0061ss`])
  assert.deepEqual(said("const p = `PR\\u0049CK`"), ["PRICK"])
})

/** Games whose words are changing in another pull request; each is read here until its own test does it. */
const WAITING: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  wobblejam: {
    boink: "being replaced",
    bong: "being replaced",
    bonk: "being replaced",
    bonko: "being replaced",
    dong: "being replaced",
    poof: "being replaced",
    snatch: "being replaced",
  },
}

test("every game reads its own words", () => {
  for (const id of readdirSync(join(ARCADE, "games"))) {
    const dir = join(ARCADE, "games", id)
    if (!existsSync(join(dir, "game.json")) || id === "hello") continue
    const own = join(dir, "src", "words.test.ts")
    if (existsSync(own)) assert.match(readFileSync(own, "utf8"), /readWords\(/, id)
    else {
      const allow = WAITING[id]
      assert.ok(allow, `${id} has no src/words.test.ts: copy parts/starter/src/words.test.ts`)
      const read = readWords([join(dir, "src"), join(dir, "game.json"), join(dir, "index.html")], { allow })
      // While it changes, a leave may be needless: only the words count.
      assert.deepEqual(read.faults.filter((f) => !f.includes("said nowhere")), [], id)
    }
  }
})

test("the shared words, the sample, and AMP's words around the games", () => {
  const parts = ["seam", "shell", "wardrobe", "turns", "deck", "grid", "save"].map((p) => join(ARCADE, "parts", p))
  assert.deepEqual(readWords([...parts, join(ARCADE, "kit", "src"), join(ARCADE, "games", "hello", "src")], { least: 100 }).faults, [])
  const amp = [join("public-arcade"), join("web", "features", "public-arcade"), join("web", "features", "games"), join("web", "features", "market")].map((p) => join(AMP, p))
  const waiting = WAITING["wobblejam"] ?? {}
  const read = readWords(amp, { least: 150, allow: waiting })
  assert.deepEqual(read.faults.filter((f) => !f.includes("said nowhere")), [])
  assert.ok(shown(...amp).some((s) => s.text.includes("Not now")), "words between tags are read")
})
