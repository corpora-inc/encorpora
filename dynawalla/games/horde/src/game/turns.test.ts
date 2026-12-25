// One press does one thing, and the farewell stands alone. The real game, with
// a page that says which button has the focus.
import assert from "node:assert/strict"
import { test } from "node:test"
import { Input } from "../core/input.ts"
import { freshDeep } from "./deep.ts"
import { headless, inside } from "./headless.ts"

const settle = () => new Promise((r) => setTimeout(r, 0))

function fallen() {
  const h = headless({ offers: true })
  const g = inside(h)
  g.ui.onStart()
  g.runT = 100
  g.kills = 40
  g.invuln = 0
  g.hurt(1e6)
  g.step(1 / 60)
  assert.equal(g.mode, "over")
  return { h, g }
}

test("Enter on RISE AGAIN is RISE AGAIN: the page's button takes it, and the run is not thrown away", async () => {
  const { h, g } = fallen()
  g.focused = () => true
  g.input.presses.add("enter")
  g.wallT += 1; g.ui.onRevive()
  g.wallT += 1; g.keyboard()
  assert.deepEqual(h.rounds, ["begin"], "Enter also dived again")
  await settle()
  g.endMoment(g.moment.id)
  assert.equal(g.mode, "play")
  assert.equal(g.kills, 40)
  assert.equal(g.build.stats.hp, g.build.stats.maxHp)
})

test("no key dives again while the host's problem is up", () => {
  const { h, g } = fallen()
  h.answer = { outcome: "declined", secondsAdded: 0 }
  g.wallT += 1; g.ui.onRevive()
  g.focused = () => false
  g.input.presses.add(" ")
  g.wallT += 1; g.keyboard()
  g.wallT += 1; g.ui.onRestart()
  assert.deepEqual(h.rounds, ["begin"])
})

test("with no button in focus, Enter dives", () => {
  const { h, g } = fallen()
  g.focused = () => false
  g.input.presses.add("enter")
  g.wallT += 1; g.keyboard()
  assert.deepEqual(h.rounds, ["begin", 40, "begin"])
})

test("time up: a level earned by the last gems never deals cards over the farewell", () => {
  const h = headless()
  const g = inside(h)
  g.ui.onStart()
  g.runT = 60
  g.levels.earned()
  for (let i = 0; i < 40; i++) g.dropGem(g.px + 60, g.py, 9)
  h.clock = { remaining: 0, grace: true }
  h.emit("clock", h.clock)
  for (let i = 0; i < 400 && g.mode !== "over"; i++) { g.lastT = 0; g.tick(16.7) }
  assert.equal(g.mode, "over")
  assert.equal(h.told.last("showCards"), undefined, "cards came up over the farewell")
  assert.equal(h.rounds.length, 2)
})

test("a fall stops the count: the card and the row above it say the same", () => {
  const h = headless()
  const g = inside(h)
  g.ui.onStart()
  g.runT = 100; g.invuln = 0
  for (let i = 0; i < 60; i++) g.spawnAt(g.px + 20 + i, g.py, 0, 0)
  g.build.stats.hp = 0.01
  g.shock(g.px, g.py, 400, 999, 0.3, 1, 1, 1, 1, 0)
  for (let i = 0; i < 5; i++) { g.lastT = 0; g.tick(66) }
  assert.equal(g.mode, "over")
  assert.equal(h.rounds.at(-1), g.kills)
})

test("between dives the map still chooses: the next dive goes there, and the one after is offered anew", () => {
  const h = headless()
  const g = inside(h)
  g.progress = { ...g.progress, deep: { ...freshDeep(), cleared: [3, 1, 0, 0, 0, 0] } }
  g.ui.onStart()
  g.runT = 100
  g.invuln = 0
  g.hurt(1e6)
  const kills = g.kills
  g.ui.onChooseWater(1)
  assert.equal(g.mode, "over", "choosing threw the end card away")
  assert.equal(g.kills, kills)
  g.wallT += 1; g.ui.onRestart()
  assert.deepEqual(g.dive.stage, { water: 1, depth: 2 })
})

test("an arrow held to steer does not run round the cards when they come", () => {
  const h = headless()
  const g = inside(h)
  g.ui.onStart()
  const listeners: Record<string, (e: unknown) => void> = {}
  const w = globalThis.window as unknown as { addEventListener: unknown }
  const add = w.addEventListener
  w.addEventListener = (k: string, fn: (e: unknown) => void) => { listeners[k] = fn }
  const input = new Input({ addEventListener() {}, removeEventListener() {} } as unknown as HTMLElement)
  w.addEventListener = add
  const press = (repeat: boolean) => listeners["keydown"]?.({ key: "ArrowRight", repeat, preventDefault() {} })
  press(false)
  assert.equal(input.pressed("arrowright"), true)
  for (let i = 0; i < 9; i++) { press(true); assert.equal(input.pressed("arrowright"), false, "a held key was pressed again") }
  assert.equal(input.held("arrowright"), true, "and it still steers")
})

test("neither a card nor the sealed cache takes a press the moment they appear, or come back", async () => {
  const h = headless({ offers: true })
  const g = inside(h)
  h.answer = { outcome: "shut", secondsAdded: 0 }
  g.ui.onStart()
  g.levelUps = 2
  g.levelUp()
  assert.equal(g.seal, "offer")
  g.ui.onSealOffer()
  g.ui.onPickCard(0)
  assert.equal(g.mode, "levelup")
  assert.equal(g.seal, "offer", "a tap meant for the water opened a problem")
  g.wallT += 1
  g.ui.onSealOffer()
  await settle()
  g.wallT += 1
  g.endMoment(g.moment.id)
  g.ui.onPickCard(0)
  assert.equal(g.mode, "levelup", "the tap that ended the moment took a card")
  g.wallT += 1
  g.ui.onPickCard(0)
  assert.equal(g.mode, "play")
})

test("closing the problem brings the cards back with the same guard", async () => {
  const h = headless({ offers: true })
  const g = inside(h)
  h.answer = { outcome: "declined", secondsAdded: 0 }
  g.ui.onStart()
  g.levelUps = 2
  g.levelUp()
  g.wallT += 1
  g.ui.onSealOffer()
  await settle()
  g.ui.onPickCard(0)
  assert.equal(g.mode, "levelup")
  g.wallT += 1
  g.ui.onPickCard(0)
  assert.equal(g.mode, "play")
})
