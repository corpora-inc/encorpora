import assert from "node:assert/strict"
import { mock, test } from "node:test"

import { createRoomHub } from "../../kit/src/rooms.ts"
import { createPretendSaves, createPretendWallet, grade, sampleProblem, startGhostBots } from "./pretend.ts"

const memory = () => {
  const map = new Map<string, string>()
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  }
}

test("a sample problem grades its own answer and nothing else", () => {
  let seed = 0
  const random = () => {
    seed = (seed * 9301 + 49297) % 233280
    return seed / 233280
  }
  for (let i = 0; i < 50; i++) {
    const problem = sampleProblem(random)
    assert.equal(grade(problem, String(problem.answer)), true, problem.text)
    assert.equal(grade(problem, String(problem.answer + 1)), false)
    assert.equal(grade(problem, ""), false)
    assert.ok(problem.answer >= 0)
  }
})

test("with the award cap reached, every award is refused as capped and nothing is paid or remembered", () => {
  const wallet = createPretendWallet({ storage: memory(), gameId: "g", balance: 10, today: () => "2026-01-01" })
  wallet.setCapped(true)
  assert.deepEqual(wallet.award({ name: "a", seconds: 5, repeat: "once" }), { ok: false, code: "capped" })
  assert.equal(wallet.balance, 10)
  wallet.setCapped(false)
  assert.deepEqual(wallet.award({ name: "a", seconds: 5, repeat: "once" }), { ok: true, balance: 15 })
})

test("the wallet spends only what it has", () => {
  const wallet = createPretendWallet({ storage: memory(), gameId: "g", balance: 40, today: () => "2026-01-01" })
  assert.deepEqual(wallet.spend(30), { ok: true, balance: 10 })
  assert.deepEqual(wallet.spend(30), { ok: false, code: "insufficient" })
})

test("an award keeps its repeat rule: once ever, once a day, once a session", () => {
  const storage = memory()
  let day = "2026-01-01"
  const open = () => createPretendWallet({ storage, gameId: "g", balance: 0, today: () => day })
  const wallet = open()
  assert.deepEqual(wallet.award({ name: "a", seconds: 5, repeat: "once" }), { ok: true, balance: 5 })
  assert.deepEqual(wallet.award({ name: "a", seconds: 5, repeat: "once" }), { ok: false, code: "repeat" })
  assert.deepEqual(wallet.award({ name: "d", seconds: 5, repeat: "daily" }), { ok: true, balance: 10 })
  assert.deepEqual(wallet.award({ name: "d", seconds: 5, repeat: "daily" }), { ok: false, code: "repeat" })
  assert.deepEqual(wallet.award({ name: "s", seconds: 5, repeat: "session" }), { ok: true, balance: 15 })
  assert.deepEqual(wallet.award({ name: "s", seconds: 5, repeat: "session" }), { ok: false, code: "repeat" })

  day = "2026-01-02"
  const later = open()
  assert.deepEqual(later.award({ name: "a", seconds: 5, repeat: "once" }), { ok: false, code: "repeat" })
  assert.equal(later.award({ name: "d", seconds: 5, repeat: "daily" }).ok, true)
  assert.equal(later.award({ name: "s", seconds: 5, repeat: "session" }).ok, true)
})

test("saves refuse a stale revision with the newer save, and another device can be simulated", () => {
  const saves = createPretendSaves({ storage: memory(), gameId: "g" })
  assert.equal(saves.load(), null)
  assert.deepEqual(saves.store({ data: { best: 1 }, base: 0 }), { ok: true, revision: 1 })
  saves.bump()
  assert.deepEqual(saves.store({ data: { best: 2 }, base: 1 }), { ok: false, save: { data: { best: 1 }, revision: 2 } })
  assert.deepEqual(saves.store({ data: { best: 2 }, base: 2 }), { ok: true, revision: 3 })
  saves.clear()
  assert.equal(saves.load(), null)
})

test("bots replay the player's messages, each a second further behind", (t) => {
  mock.timers.enable({ apis: ["setInterval", "Date"], now: 0 })
  t.after(() => mock.timers.reset())
  const hub = createRoomHub()
  const player = hub.join("class", { avatar: null, label: "You" })
  const heard: { from: string; state: readonly number[]; at: number }[] = []
  player.onState((from, state) => heard.push({ from, state, at: Date.now() }))
  const bots = startGhostBots({ hub, scope: "class", count: 2, player })
  t.after(() => bots.stop())

  player.send([5])
  mock.timers.tick(1_000)
  assert.deepEqual(heard.map((h) => [h.from, h.state[0]]), [[bots.links[0]?.self, 5]])
  mock.timers.tick(1_000)
  assert.deepEqual(heard.map((h) => [h.from, h.state[0]]), [[bots.links[0]?.self, 5], [bots.links[1]?.self, 5]])
  // Labels only where the scope shows them.
  assert.equal(bots.links[0]?.members.find((m) => m.id === bots.links[0]?.self)?.label, "Bot 1")
})
