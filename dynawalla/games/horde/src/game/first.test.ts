// What a child meets first: how to swim, a card that does not take a stray tap,
// and an end card that tells everything once. The real game, headless.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import { freshDeep, joinNews, type News, recordDive } from "./deep.ts"
import { headless, inside, type Insides } from "./headless.ts"
import { freshProgress } from "./progress.ts"

const CSS = readFileSync(fileURLToPath(new URL("../style.css", import.meta.url)), "utf8").replace(/\/\*[\s\S]*?\*\//g, "")

/** Frames of the real loop, `seconds` of them. */
function frames(g: Insides, seconds: number): void {
  for (let i = 0; i < seconds * 60; i++) {
    g.lastT = 0
    g.tick(1000 / 60)
  }
}

test("a child who taps DIVE and waits is not hurt, is not rushed, and is shown a hand that swims", () => {
  const h = headless({ seed: 3, newcomer: true })
  const g = inside(h)
  g.ui.onStart()
  frames(g, 30)
  assert.equal(g.mode, "play")
  assert.equal(g.build.stats.hp, g.build.stats.maxHp)
  assert.ok(g.kills >= 12, "the burst still comes")
  assert.ok(g.E.pool.n <= 4, `${g.E.pool.n} more came while the child was finding out`)
  assert.equal(h.told.last("showCards"), undefined, "cards came before the first stroke")
  assert.notEqual(h.told.last("setTeach")?.[0] ?? null, null)
  // The first stroke: the hand goes, and the dive begins in earnest.
  g.input.stick.x = 1
  g.input.stick.mag = 1
  g.input.update = () => {}
  frames(g, 1)
  assert.equal(h.told.last("setTeach")?.[0], null)
  const at = g.runT
  frames(g, 6)
  if ((g.mode as string) === "levelup") { g.wallT += 1; g.pickCard(0) }
  frames(g, 6)
  assert.ok(g.runT > at)
  assert.ok(g.E.pool.n > 4, "the sea stayed empty")
})

test("a child who has swum gets no second lesson, but a hand when the diver lies still", () => {
  const h = headless({ seed: 3 })
  const g = inside(h)
  g.ui.onStart()
  assert.equal(g.dive.lesson, false)
  g.build.stats.hp = g.build.stats.maxHp = 1e6
  g.levels.take = () => false
  frames(g, 2)
  assert.equal(h.told.last("setTeach")?.[0] ?? null, null)
  frames(g, 2)
  assert.notEqual(h.told.last("setTeach")?.[0] ?? null, null)
})

test("a tap or a key as the diver falls does nothing for a moment: no problem, no new dive; then both work", async () => {
  for (const wait of [0, 0.1, 0.3]) {
    const h = headless({ offers: true })
    const g = inside(h)
    let asked = 0
    g.play.offer = async () => { asked++; return { outcome: "declined", secondsAdded: 0 } }
    g.ui.onStart()
    g.runT = 90
    g.invuln = 0
    g.hurt(1e6)
    g.step(1 / 60)
    assert.equal(h.told.last("setOverReady")?.[0], false)
    g.wallT += wait
    g.ui.onRevive()
    g.ui.onRestart()
    g.focused = () => false
    g.input.presses.add("enter")
    g.keyboard()
    assert.equal(asked, 0, `a tap ${wait} s after the fall asked for a problem`)
    assert.deepEqual(h.rounds, ["begin"])
    g.wallT += 0.5
    g.runDue()
    assert.equal(h.told.last("setOverReady")?.[0], true)
    g.ui.onRevive()
    assert.equal(asked, 1)
    await new Promise((r) => setTimeout(r, 0))
    g.ui.onRestart()
    assert.equal(h.rounds.length, 3)
    assert.equal(h.rounds[2], "begin")
  }
})

test("one creature is one line of news, and it is the best one", () => {
  const { news } = recordDive(freshDeep(), { water: 0, depth: 1, seconds: 100, cleared: true, wish: false, lit: { drifter: 300, darter: 1, queen: 1 } })
  const says = joinNews(news).map((n) => n.says)
  assert.equal(says.filter((s) => s.includes("BOBBLE") && !s.includes("QUEEN")).length, 1)
  assert.ok(says.includes("YOU MET BOBBLE"))
  const later = joinNews([{ kind: "lantern", id: "drifter:2", says: "BOBBLE: LANTERN 2" }, { kind: "lantern", id: "drifter:3", says: "BOBBLE: LANTERN 3" }])
  assert.deepEqual(later.map((n) => n.says), ["BOBBLE: LANTERN 3"])
})

test("everything new is told, once: what one card has no room for is on the next", () => {
  const h = headless()
  const g = inside(h)
  const all: News[] = Array.from({ length: 9 }, (_, i) => ({ kind: "best", id: String(i), says: `NEWS ${i}` }))
  const told: string[] = []
  g.ui.newsRoom = () => 4
  for (const news of [all, [], []]) {
    g.ui.onStart()
    g.mode = "play"
    g.dive = { ...g.dive, card: null, told: new Set() }
    const card = g.tell(news) as News[]
    assert.ok(card.length <= 4)
    assert.deepEqual(g.tell(news), card, "the same card again says the same")
    told.push(...card.map((n) => n.says))
  }
  assert.deepEqual(told, all.map((n) => n.says))
})

test("the line about the dive is true of the dive", () => {
  const line = (change: (g: Insides) => void) => {
    const g = inside(headless({ seed: 4 }))
    g.ui.onStart()
    g.dive = { ...g.dive, wish: { kind: "gems", key: "", goal: 90, says: "GATHER 90 GEMS" } }
    change(g)
    return g.diveLine() as string
  }
  const guardian = (left: number) => (g: Insides) => {
    g.guardianComes(1)
    const i = g.ownGuardian()
    g.E.hp[i] = g.E.maxHp[i] * left
  }
  assert.equal(line(() => {}), "")
  assert.equal(line((g) => (g.dive.gems = 31)), "GATHER 90 GEMS: 31 OF 90")
  assert.equal(line((g) => (g.dive.wished = true)), "WISH GRANTED: GATHER 90 GEMS")
  assert.equal(line(guardian(1)), "QUEEN BOBBLE CAME TO MEET YOU")
  assert.equal(line(guardian(0.9)), "QUEEN BOBBLE SAW YOUR LIGHT")
  assert.equal(line(guardian(0.5)), "QUEEN BOBBLE WAS HALFWAY HOME")
  assert.equal(line(guardian(0.2)), "QUEEN BOBBLE WAS NEARLY HOME")
})

test("the end card says the most awake only when it is another number", () => {
  const g = inside(headless())
  g.progress = freshProgress()
  g.kills = 153
  assert.deepEqual(g.runStats().map((s: { label: string }) => s.label), ["AWAKE", "LEVEL"])
  g.progress = { ...freshProgress(), best: { slain: 400, seconds: 9, level: 3 } }
  assert.equal(g.runStats()[2].value, "400")
})

/* ---------------------------------------------------------- the light scheme */

/** The last colour a rule sets under these selectors. */
function rule(selector: string, property: string): string {
  let found = ""
  for (const m of CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!(m[1] as string).split(",").map((s) => s.trim()).includes(selector)) continue
    const v = new RegExp(`(?:^|;)\\s*${property}:\\s*([^;]+)`).exec(m[2] as string)
    if (v) found = (v[1] as string).trim()
  }
  return found
}
function light(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16)
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 }) as [number, number, number]
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
}
const contrast = (a: string, b: string) => {
  const [x, y] = [light(a), light(b)].sort((p, q) => q - p) as [number, number]
  return (x + 0.05) / (y + 0.05)
}

test("in the light scheme the title keeps its sea, and every mark on a card can be seen", () => {
  const L = '.hz-root[data-hz-scheme="light"] '
  assert.equal(rule(`${L}.hz-modal`, "background"), "", "a veil over every modal is a veil over the title")
  assert.notEqual(rule(`${L}.hz-modal:not(.hz-tapstart)`, "background"), "")
  const paper = "#e8f4fa"
  for (const [sel, prop, least] of [
    [".hz-pic-line", "color", 4.5], [".hz-pips i", "border-color", 3], [".hz-pips i.hz-lit", "background", 3], [".hz-pips i.hz-next", "border-color", 3],
    [".hz-card:not(.hz-sealed) .hz-card-title", "color", 4.5], [".hz-card:not(.hz-sealed) .hz-card-tag", "color", 4.5], [".hz-newsline", "color", 4.5], [".hz-overline", "color", 4.5], [".hz-stat span", "color", 4.5],
  ] as const) {
    const colour = rule(L + sel, prop)
    assert.match(colour, /^#[0-9a-f]{6}$/, `${sel} has no light ${prop}`)
    assert.ok(contrast(colour, paper) >= least, `${sel}: ${contrast(colour, paper).toFixed(1)} to 1`)
  }
})

test("in the light scheme a moment after a problem is dark words on a pale middle", () => {
  const L = '.hz-root[data-hz-scheme="light"] '
  for (const tone of ["open", "sealed", "rise", "dark"]) {
    const c = /rgba\((\d+), (\d+), (\d+)/.exec(rule(`${L}.hz-moment-${tone}`, "--tone-deep"))
    assert.ok(c, tone)
    const middle = `#${c.slice(1, 4).map((v) => Number(v).toString(16).padStart(2, "0")).join("")}`
    for (const part of ["title", "sub", "kicker"]) assert.ok(contrast(rule(`${L}.hz-moment-${part}`, "color"), middle) >= 4.5, `${part} on ${tone}`)
  }
})
