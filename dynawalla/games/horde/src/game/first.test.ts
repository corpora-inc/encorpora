// What a child meets first: how to swim, a card that does not take a stray tap,
// and an end card that tells everything once. The real game, headless.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import { type Deep, freshDeep, joinNews, type News, pagesOf, readDeep, recordDive } from "./deep.ts"
import { headless, inside, type Insides } from "./headless.ts"
import { freshProgress, readProgress } from "./progress.ts"
import { isOpen, KINDS, nextStage, WATERS } from "./waters.ts"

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

type Card = { line: string; news: News[]; more: News[] }
const cardOf = (h: ReturnType<typeof headless>) => h.told.last("showOver")?.[2] as Card

test("a card is about its own dive: that it cleared the depth, the best of what it won in words, and all the rest as pictures", () => {
  // A child's first dives in one visit, as an auditor played them: once a card told of the dive two before.
  const dives = [
    { lit: { drifter: 260, darter: 70, husk: 25, splitter: 21, sporeling: 61, snap: 5, queen: 1 }, cleared: true, wished: true, best: "KELP WOOD IS OPEN" },
    { lit: { drifter: 90, sidle: 80, ribbon: 24, darter: 30, splitter: 5, captain: 1 }, cleared: true, wished: false, best: "SHELLY WANTS TO DIVE" },
    { lit: { drifter: 20, sidle: 9 }, cleared: false, wished: false, best: undefined },
    { lit: { darter: 12, mimsy: 9 }, cleared: false, wished: false, best: "YOU MET BLINK" },
  ]
  for (const room of [1, 4]) {
    const h = headless({ seed: 3 })
    const g = inside(h)
    g.ui.newsRoom = () => room
    const told = new Set<string>()
    for (const [i, d] of dives.entries()) {
      if (i === 0) g.ui.onStart()
      else { g.wallT += 1; g.ui.onRestart() }
      const { stage, water } = g.dive
      Object.assign(g.dive.lit, d.lit)
      Object.assign(g.dive, { cleared: d.cleared, wished: d.wished })
      g.kills = Object.values(d.lit).reduce((a, b) => a + b)
      g.runT = 90
      g.invuln = 0
      g.hurt(1e6)
      const card = cardOf(h)
      if (d.cleared) assert.equal(card.line, `${water.name}, DEPTH ${stage.depth}: CLEARED`)
      else assert.doesNotMatch(card.line, /CLEARED/)
      assert.equal(card.news[0]?.says, d.best, `dive ${i + 1}, room ${room}`)
      assert.ok(card.news.length <= room)
      if (card.news.length < room) assert.equal(card.more.length, 0)
      for (const n of [...card.news, ...card.more]) {
        assert.ok(!told.has(n.says), `${n.says} was told before`)
        told.add(n.says)
        assert.notEqual(n.kind, "depth", "the first line says it")
        // Whoever is met on this card was met in this dive.
        if (n.kind === "creature" || n.kind === "guardian") assert.ok(n.id in d.lit, n.says)
      }
    }
    for (const key of ["BOBBLE", "ZIP", "PUFFER", "SPRIG", "SPRIGLET", "SNAP", "QUEEN BOBBLE", "SIDLE", "RIBBON", "CAPTAIN SIDLE", "BLINK"]) assert.ok(told.has(`YOU MET ${key}`), key)
  }
})

test("a save from the game before this one: the same water next, dots where something is new, and a changed water says so once", async () => {
  // How that game chose the next dive.
  const before = (cleared: number[], tries: number) => {
    const order: number[] = []
    for (let round = 0; round < 60 && order.length < WATERS.length; round++)
      for (let w = Math.min(round, WATERS.length - 1); w >= 0; w--) if (!order.includes(w) && isOpen(cleared, w) && (cleared[w] ?? 0) < round - w + 1) order.push(w)
    return order[Math.floor(tries / 2) % order.length]
  }
  let a = 5
  const rng = () => { a = (a * 48271) % 2147483647; return a / 2147483647 }
  for (let k = 0; k < 400; k++) {
    const cleared = WATERS.map(() => 0)
    for (let n = Math.floor(rng() * 40); n > 0; n--) { const w = Math.floor(rng() * WATERS.length); if (isOpen(cleared, w)) cleared[w] = (cleared[w] as number) + 1 }
    const tries = Math.floor(rng() * 12)
    const deep = readDeep({ cleared, tries })
    assert.equal(nextStage(deep.cleared, deep.tries).water, before(cleared, tries), `${cleared} after ${tries}`)
  }

  const lit = Object.fromEntries(KINDS.map((k) => [k.key, k.guards ? 6 : 700]))
  const old = { v: 1, runs: 40, slain: 20_000, best: { slain: 900, seconds: 300, level: 14 }, start: null, deep: { v: 1, cleared: [5, 3, 2, 1, 0, 0, 0], lit, wishes: 20, diver: "nib", trail: "coral", picks: 3, short: 0, tries: 0 } }
  const progress = readProgress(old)
  const deep = progress.deep as Deep
  const now = pagesOf(deep)
  assert.ok(now.hats > 0 && deep.seen.hats === 0, "hats it already owns are new to it")
  assert.ok(now.map > deep.seen.map, "the reef has changed")
  assert.equal(deep.seen.divers, 4 + 5, "four divers and five trails were known")
  assert.ok(now.divers > deep.seen.divers, "and there are trails it has not seen")
  assert.equal(now.book, deep.seen.book)

  const h = headless({ progress })
  const g = inside(h)
  g.progress = progress
  g.ui.onPage("divers")
  assert.equal(h.kept().deep?.seen.hats, now.hats, "kept: the dot does not come back")
  assert.equal(readProgress(JSON.parse(JSON.stringify(h.kept()))).deep?.seen.hats, now.hats)
  g.water = 0
  g.ui.onStart()
  assert.equal(h.told.last("say")?.[1], "SUNNY REEF HAS A CURRENT NOW")
  g.invuln = 0
  g.hurt(1e6)
  g.wallT += 1
  g.water = 0
  g.ui.onRestart()
  assert.doesNotMatch(String(h.told.last("say")?.[1]), /NOW/)
})

test("the hand pulls to a gem, and never into a crowd", () => {
  const g = inside(headless({ seed: 3 }))
  g.ui.onStart()
  g.E.pool.reset()
  g.dropGem(g.px + 200, g.py, 1)
  assert.equal(Math.round(g.clearWay(0) * 100), 0)
  for (let k = 0; k < 12; k++) g.spawnAt(g.px + 160 + k * 4, g.py + (k - 6) * 6, 0, 0)
  assert.ok(Math.abs(g.clearWay(0)) >= Math.PI / 4 - 0.01)
  assert.ok(Math.abs(g.clearWay(0)) <= Math.PI / 2 + 0.01, "no further from the gem than it must be")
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
  assert.equal(line(() => {}), "SUNNY REEF, DEPTH 1")
  assert.equal(line((g) => Object.assign(g.dive, { cleared: true, wished: true })), "SUNNY REEF, DEPTH 1: CLEARED")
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

test("what is read in play is 14 px or more at every width, and keys are named only where there are keys", () => {
  const A = '.hz-root[data-hz-host="arcade"] '
  const least = (size: string) => Number.parseFloat((/^(?:clamp|max)\(([\d.]+px)/.exec(size)?.[1] ?? size))
  for (const sel of [".hz-weps", ".hz-where", ".hz-wish", ".hz-chip", ".hz-lifetext", ".hz-sub", ".hz-stat span", ".hz-newsline"]) assert.ok(least(rule(A + sel, "font-size")) >= 14, `${sel}: ${rule(A + sel, "font-size")}`)
  assert.match(CSS, /\.hz-tapstart \.hz-hint \{ display: none;/)
  assert.match(CSS, /@media \(hover: hover\) and \(pointer: fine\) and \(min-height: 441px\) \{ [^{}]*\.hz-hint \{ display: block; \}/)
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
