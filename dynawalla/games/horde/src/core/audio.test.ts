// No sound the same three times running: the ways each phrase can go are
// taken in turns that never repeat.
import assert from "node:assert/strict"
import { test } from "node:test"
import { Audio } from "./audio.ts"
import type { ScoreEvent } from "./score.ts"

test("a phrase never goes the same way twice running, and every way is heard", () => {
  const a = new Audio(() => null) as unknown as { turn_(v: string, n: number): number }
  for (const n of [3, 4, 5]) {
    const seen = new Set<number>()
    let last = -1
    for (let i = 0; i < 300; i++) {
      const way = a.turn_(`v${n}`, n)
      assert.ok(way >= 0 && way < n && way !== last)
      seen.add(way)
      last = way
    }
    assert.equal(seen.size, n)
  }
})

test("a score hears every state and action, with sound or without, until it stops listening", () => {
  const a = new Audio(() => null)
  const heard: ScoreEvent[] = []
  const off = a.listen((e) => heard.push(e))
  a.state("danger", 2, 3)
  a.kill(0.9)
  a.hurt(0.25)
  assert.deepEqual(heard[0], { kind: "state", state: "danger", water: 2, depth: 3 })
  assert.deepEqual(heard.slice(1).map((e) => e.kind === "act" && [e.act, e.pitch]), [["wake", 0.9], ["hurt", 0.75]])
  off()
  a.death()
  assert.equal(heard.length, 3)
})

test("with a band, the game makes no sound of its own; without one it still does", async () => {
  let asked = 0
  const said: string[] = []
  const band = { to: (s: string) => said.push(s), set() {}, cue: (c: string) => said.push(c), sound: (n: string) => said.push(n), stop: () => said.push("stop") }
  const a = new Audio(() => { asked++; return null }, band)
  await a.init()
  a.state("calm", 0, 1)
  a.dive()
  a.pickup()
  a.destroy()
  assert.equal(asked, 0)
  assert.deepEqual(said, ["calm", "dive", "gem", "stop"])
  await new Audio(() => { asked++; return null }).init()
  assert.equal(asked, 1)
})
