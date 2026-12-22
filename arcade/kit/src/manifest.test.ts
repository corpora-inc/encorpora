import assert from "node:assert/strict"
import { test } from "node:test"

import { DEFAULT_BUDGET, ORIENTATIONS, STAGES, budgetOf, burnRateOf, featuresOf, onPublicShelf, onShelf, parseManifest } from "./manifest.ts"

/** The smallest manifest that is valid. Each test breaks one thing. */
const valid = () => ({
  schema: 1,
  id: "star-catch",
  version: "0.1.0",
  title: "Star Catch",
  pitch: { child: "Catch the falling stars.", adult: "A short catching game." },
  play: "rounds",
  categories: ["action"],
  bands: ["k-2", "3-5"],
  math: false,
  contentNotes: [],
  roundSeconds: 30,
  inputs: { touch: true, mouse: true, keyboard: true },
  saves: false,
  multiplayer: "none",
  stage: "internal",
  orientation: "any",
  problems: [],
  skus: {},
  awards: {},
  events: {},
  media: { image: "media/card.svg" },
  burn: "standard",
  stress: false,
})

const problemsOf = (input: unknown): readonly string[] => {
  const result = parseManifest(input)
  return result.ok ? [] : result.problems
}

test("a complete manifest parses", () => {
  const result = parseManifest(valid())
  assert.equal(result.ok, true)
})

test("every problem is reported, not only the first", () => {
  const broken = { ...valid(), id: "Star Catch", version: "one", title: "" }
  const problems = problemsOf(broken)
  assert.equal(problems.length, 3)
  assert.match(problems.join("\n"), /id/)
  assert.match(problems.join("\n"), /version/)
  assert.match(problems.join("\n"), /title/)
})

test("an unknown field is refused, so a typo cannot pass as a setting", () => {
  assert.match(problemsOf({ ...valid(), multiPlayer: "none" }).join(), /unknown field multiPlayer/)
  assert.match(problemsOf({ ...valid(), pitch: { child: "a", adult: "b", teen: "c" } }).join(), /pitch has an unknown field teen/)
})

test("a missing input needs a written reason", () => {
  const noKeys = { ...valid(), inputs: { touch: true, mouse: true, keyboard: false } }
  assert.match(problemsOf(noKeys).join(), /inputs\.reason/)
  const explained = { ...valid(), inputs: { touch: true, mouse: true, keyboard: false, reason: "Drawing needs a pointer." } }
  assert.deepEqual(problemsOf(explained), [])
})

test("an sku states a price in whole seconds, and nothing else", () => {
  assert.deepEqual(problemsOf({ ...valid(), skus: { magnet: { price: 30 } } }), [])
  assert.match(problemsOf({ ...valid(), skus: { magnet: { price: 0 } } }).join(), /skus\.magnet\.price/)
  assert.match(problemsOf({ ...valid(), skus: { magnet: { price: 2.5 } } }).join(), /skus\.magnet\.price/)
  assert.match(problemsOf({ ...valid(), skus: { magnet: { price: 30, amount: 1 } } }).join(), /unknown field amount/)
  assert.match(problemsOf({ ...valid(), skus: { "Big Magnet": { price: 30 } } }).join(), /skus name/)
})

test("an award states a fixed amount and a repeat rule", () => {
  assert.deepEqual(problemsOf({ ...valid(), awards: { "first-clear": { amount: 20, repeat: "once" } } }), [])
  assert.match(problemsOf({ ...valid(), awards: { "first-clear": { amount: 20 } } }).join(), /repeat/)
  assert.match(problemsOf({ ...valid(), awards: { "first-clear": { amount: 20, repeat: "always" } } }).join(), /repeat/)
  assert.match(problemsOf({ ...valid(), awards: { "first-clear": { amount: 100_000, repeat: "once" } } }).join(), /amount/)
})

test("an event field is a bounded number or one of a list of names: never free text", () => {
  const good = {
    ...valid(),
    events: {
      "level-cleared": {
        level: { type: "integer", min: 1, max: 99 },
        ending: { type: "enum", values: ["won", "time"] },
      },
    },
  }
  assert.deepEqual(problemsOf(good), [])
  assert.match(
    problemsOf({ ...valid(), events: { said: { text: { type: "string" } } } }).join(),
    /events\.said\.text/,
  )
  assert.match(
    problemsOf({ ...valid(), events: { e: { n: { type: "number", min: 5, max: 1 } } } }).join(),
    /min/,
  )
  assert.match(
    problemsOf({ ...valid(), events: { e: { pick: { type: "enum", values: ["Hello there"] } } } }).join(),
    /values/,
  )
})

test("problem reasons come from the fixed list, once each", () => {
  assert.deepEqual(problemsOf({ ...valid(), problems: ["revive", "extend-time"] }), [])
  assert.match(problemsOf({ ...valid(), problems: ["skip-level"] }).join(), /problems/)
  assert.match(problemsOf({ ...valid(), problems: ["revive", "revive"] }).join(), /twice/)
})

test("a size budget may be raised only with a reason, and only so far", () => {
  assert.deepEqual(problemsOf({ ...valid(), budget: { initial: 2_500_000, reason: "Three songs at start." } }), [])
  assert.match(problemsOf({ ...valid(), budget: { initial: 2_500_000 } }).join(), /budget\.reason/)
  assert.match(problemsOf({ ...valid(), budget: { total: 900_000_000, reason: "Big." } }).join(), /budget\.total/)
})

test("media paths stay inside the game's directory", () => {
  assert.match(problemsOf({ ...valid(), media: { image: "../other/card.png" } }).join(), /media\.image/)
  assert.match(problemsOf({ ...valid(), media: { image: "media/card.gif" } }).join(), /media\.image/)
  assert.deepEqual(problemsOf({ ...valid(), media: { image: "media/card.png", clip: "media/clip.webm" } }), [])
})

test("features follow from what the manifest declares", () => {
  const result = parseManifest({
    ...valid(),
    saves: true,
    multiplayer: "optional",
    problems: ["revive"],
    skus: { magnet: { price: 30 } },
    events: { e: { n: { type: "integer", min: 0, max: 9 } } },
  })
  assert.ok(result.ok)
  assert.deepEqual([...featuresOf(result.manifest)].sort(), ["events", "problems", "rooms", "saves", "wallet"])

  const bare = parseManifest(valid())
  assert.ok(bare.ok)
  assert.deepEqual(featuresOf(bare.manifest), [])
})

test("the budget and burn rate fall back to the defaults", () => {
  const bare = parseManifest(valid())
  assert.ok(bare.ok)
  assert.deepEqual(budgetOf(bare.manifest), DEFAULT_BUDGET)
  assert.equal(burnRateOf(bare.manifest), 1)
  const half = parseManifest({ ...valid(), burn: "half", budget: { total: 9_000_000, reason: "Levels." } })
  assert.ok(half.ok)
  assert.equal(burnRateOf(half.manifest), 0.5)
  assert.deepEqual(budgetOf(half.manifest), { initial: DEFAULT_BUDGET.initial, total: 9_000_000 })
})

test("an empty skus, awards or events is written out, and a missing one says exactly what to write", () => {
  for (const field of ["skus", "awards", "events"] as const) {
    const { [field]: _gone, ...rest } = valid()
    const problems = problemsOf(rest)
    assert.equal(problems.length, 1, problems.join())
    assert.match(problems[0] ?? "", new RegExp(`^${field} is missing: write "${field}": \\{\\} if the game`))
  }
})

test("orientation is written out, any, landscape or portrait, and a missing one says what to write", () => {
  for (const orientation of ORIENTATIONS) assert.deepEqual(problemsOf({ ...valid(), orientation }), [])
  assert.match(problemsOf({ ...valid(), orientation: "sideways" }).join(), /orientation must be one of: any, landscape, portrait/)
  assert.match(problemsOf({ ...valid(), orientation: true }).join(), /orientation must be one of/)
  const { orientation: _gone, ...rest } = valid()
  assert.deepEqual(problemsOf(rest), ['orientation is missing: write "orientation": "any" if the game plays either way'])
  const parsed = parseManifest({ ...valid(), orientation: "landscape" })
  assert.equal(parsed.ok && parsed.manifest.orientation, "landscape")
})

test("a shelf carries internal, panel and released games: never the sample or a retired one", () => {
  const shelved = STAGES.filter((stage) => {
    const parsed = parseManifest({ ...valid(), stage })
    assert.equal(parsed.ok, true, stage)
    return parsed.ok && onShelf(parsed.manifest)
  })
  assert.deepEqual(shelved, ["internal", "panel", "released"])
})

test("pilot may be left out, and is true or false when written", () => {
  assert.deepEqual(problemsOf(valid()), [])
  assert.deepEqual(problemsOf({ ...valid(), pilot: true }), [])
  assert.deepEqual(problemsOf({ ...valid(), pilot: 1 }), ["pilot must be true or false"])
})

test("bar and music may be left out, and are true or false when written", () => {
  assert.deepEqual(problemsOf({ ...valid(), music: true }), [])
  assert.deepEqual(problemsOf({ ...valid(), music: 1 }), ["music must be true or false"])
  assert.deepEqual(problemsOf({ ...valid(), bar: true }), [])
  assert.deepEqual(problemsOf({ ...valid(), bar: "yes" }), ["bar must be true or false"])
})

test("a small control is excused by its words, with a reason", () => {
  assert.deepEqual(problemsOf({ ...valid(), smallTargets: [{ label: "Card", reason: "Fanned cards overlap; the top one is whole." }] }), [])
  assert.deepEqual(problemsOf({ ...valid(), smallTargets: [{ label: "Card" }] }), ["smallTargets[0].reason must say why the control is smaller than 44 px"])
  assert.deepEqual(problemsOf({ ...valid(), smallTargets: [{ label: "", reason: "r", px: 3 }] }), [
    "smallTargets[0] has an unknown field px",
    "smallTargets[0].label must be the control's words or aria-label",
  ])
  assert.match(problemsOf({ ...valid(), smallTargets: [] }).join(), /leave it out for none/)
})

test("stress is written out, true or false, and a missing one says what to write", () => {
  assert.deepEqual(problemsOf({ ...valid(), stress: true }), [])
  assert.deepEqual(problemsOf({ ...valid(), stress: false }), [])
  assert.match(problemsOf({ ...valid(), stress: "yes" }).join(), /stress must be true or false/)
  const { stress: _gone, ...rest } = valid()
  assert.deepEqual(problemsOf(rest), ['stress is missing: write "stress": false if the game has no heaviest-load mode'])
})

test("the web gets a game only when it says public and a shelf carries it: never the sample", () => {
  const open = (stage: (typeof STAGES)[number], given?: boolean) => {
    const parsed = parseManifest({ ...valid(), stage, ...(given === undefined ? {} : { public: given }) })
    assert.equal(parsed.ok, true, stage)
    return parsed.ok && onPublicShelf(parsed.manifest)
  }
  assert.deepEqual(STAGES.filter((stage) => open(stage, true)), ["internal", "panel", "released"])
  assert.deepEqual(STAGES.filter((stage) => open(stage)), [], "left out is not public, whatever the stage")
  assert.deepEqual(STAGES.filter((stage) => open(stage, false)), [])
  assert.match(problemsOf({ ...valid(), public: "yes" }).join(), /public must be true or false/)
})
