import assert from "node:assert/strict"
import { test } from "node:test"

import { PICTURES } from "../core/pictures.ts"
import { SAVE, type SaveData } from "../save.ts"
import { company, GATHERINGS, gathered, progress, Troupe, TROUPE } from "./gather.ts"

const met = (...ids: string[]): SaveData => ({ ...SAVE.empty(), met: Object.fromEntries(ids.map((id) => [id, 1])) })

test("a gathering comes when all it needs have been met, and says how near it is", () => {
  const frogs = GATHERINGS[0] as (typeof GATHERINGS)[number]
  assert.deepEqual(progress(met("frog", "toad"), frogs), [2, 3])
  assert.deepEqual(gathered(met("frog", "toad")), [])
  assert.deepEqual(gathered(met("frog", "toad", "treefrog")).map((g) => g.id), ["frogs"])
  assert.ok(gathered(met(...PICTURES.map((p) => p.id))).some((g) => g.id === "everyone"))
  assert.deepEqual(gathered({ ...SAVE.empty(), wilds: 30, twos: 4 }).map((g) => g.id), ["strangers"])
})

test("every friend a gathering waits for is one that can be met, and no company is too large", () => {
  const all = { ...met(...PICTURES.map((p) => p.id)), friends: Array.from({ length: 14 }, (_, i) => `w${i + 1}x8`) }
  assert.equal(new Set(GATHERINGS.map((g) => g.id)).size, GATHERINGS.length)
  for (const g of GATHERINGS) {
    if (typeof g.needs === "object" && !("strangers" in g.needs)) for (const id of g.needs) assert.ok(PICTURES.some((p) => p.id === id), id)
    const here = company(all, g, 3)
    assert.ok(here.length >= 3 && here.length <= TROUPE, g.id)
    assert.equal(new Set(here).size, here.length)
  }
})

test("they stay in the pond, whatever the frame and wherever the finger", () => {
  for (const { act } of GATHERINGS)
    for (const [w, h] of [[308, 478], [556, 186], [1000, 640]] as const)
      for (const n of [3, 5, 8, 12]) {
        const t = new Troupe(act, n, w, h)
        for (let k = 0; k < 600; k++) {
          if (k % 97 === 0) t.touch((k * 37) % w, (k * 53) % h)
          t.update(1 / 60)
          for (const p of t.places) assert.ok(p.x >= 0 && p.x <= w && p.y >= 0 && p.y <= h && Number.isFinite(p.turn), `${act} ${n} in ${w}x${h}`)
        }
      }
})

test("each does its own thing, never stands still, and answers the finger", () => {
  const seen = new Set<string>()
  for (const act of new Set(GATHERINGS.map((g) => g.act))) {
    const run = (touch: boolean) => {
      const t = new Troupe(act, 5, 320, 480)
      const from = t.places.map((p) => ({ ...p }))
      if (touch) assert.ok(t.touch(40, 60) >= 0)
      let [hops, far] = [0, 0]
      for (let k = 0; k < 90; k++) {
        t.update(1 / 60)
        hops = Math.max(hops, ...t.places.map((p) => p.hop))
        far = Math.max(far, ...t.places.map((p, i) => Math.hypot(p.x - (from[i]?.x ?? 0), p.y - (from[i]?.y ?? 0)) + p.hop * 20))
      }
      return { hops, far, text: t.places.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`).join(" ") }
    }
    const [alone, touched] = [run(false), run(true)]
    assert.ok(alone.far > 3, `${act} stands still`)
    assert.ok(touched.hops > 0.9, `${act} does not leap`)
    if (act !== "sing") assert.notEqual(alone.text, touched.text, `${act} does not answer`)
    seen.add(alone.text)
  }
  assert.equal(seen.size, 9)
})
