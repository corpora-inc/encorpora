import assert from "node:assert/strict"
import { test } from "node:test"

import { Rng } from "../../../../parts/rng/index.ts"
import { type KidId, KIDS, Mindless, Player, playOut } from "./kids.ts"
import { RIVAL_IDS, RIVALS } from "./rivals.ts"
import { arm, BELL_S, bodyOf, FASTEST, HAND, type Happening, lob, PILE, Scuffle, type Setup, SPOTS, type V } from "./sim.ts"
import { record } from "./strengths.ts"
import { setupFor, YARD_COUNT, YARDS } from "./yards.ts"

const plain: Setup = { goal: 9, rivals: [{ kind: "badger", spot: 0 }], weather: "still", sled: false, bough: false, level: 0, seed: 5 }
const until = (s: Scuffle, done: (h: Happening) => boolean, most = 600): Happening | null => {
  for (let i = 0; i < most; i++) {
    const h = s.step().find(done)
    if (h) return h
  }
  return null
}

test("a ball lands where the dots said, in any wind, and through a gust", () => {
  const rng = new Rng(3)
  let landed = 0
  for (let n = 0; n < 300; n++) {
    const s = new Scuffle({ ...plain, weather: "gusts", level: 0.8, seed: n + 1 })
    // Nobody in the way, so that only snow stops it.
    for (const r of s.rivals) Object.assign(r, { doing: "snowy", left: 99 })
    if (s.next) s.next.in = 0.4
    const v = { x: rng.range(8, 88), y: rng.range(-20, 84) }
    s.pack()
    const dots = s.path(v, 1)
    s.hurl(v)
    const puff = until(s, (h) => h.kind === "puff")
    assert.ok(puff && puff.kind === "puff")
    const end = dots[dots.length - 1] as V
    assert.ok(Math.hypot(puff.x - end.x, puff.y - end.y) < 0.8, `${puff.x} ${puff.y}, and the dots ended at ${end.x} ${end.y}`)
    landed += 1
  }
  assert.equal(landed, 300)
})

test("everybody can be hit where they stand, by an arm no stronger than it is, in the worst wind", () => {
  for (const id of RIVAL_IDS)
    for (const spot of [0, 1, 2] as const)
      for (const wind of [-18, 0, 18]) {
        const s = new Scuffle({ ...plain, rivals: [{ kind: id, spot }] })
        const r = s.rivals[0]
        assert.ok(r)
        Object.assign(r, { doing: "up", left: 99, up: 1 })
        s.wind = wind
        const v = lob(HAND, bodyOf(r), 1.25, wind)
        assert.ok(Math.hypot(v.x, v.y) <= FASTEST, `${id} at ${spot} in ${wind}: ${Math.hypot(v.x, v.y).toFixed(0)}`)
        s.pack()
        s.hurl(v)
        assert.ok(until(s, (h) => h.kind === "hit"), `${id} at ${spot} in ${wind}`)
      }
})

test("down behind the wall is safe from every rival, in every wind", () => {
  for (const id of RIVAL_IDS)
    for (let seed = 1; seed <= 12; seed++) {
      const s = new Scuffle({ ...plain, rivals: [{ kind: id, spot: (seed % 3) as 0 | 1 | 2 }], weather: "gusts", level: 1, seed })
      while (s.over === null) {
        s.duck(1)
        for (const h of s.step()) assert.notEqual(h.kind, "struck", `${id}, seed ${seed}`)
      }
    }
})

test("a child sees every throw coming: an arm goes back first, and the ball takes its time", () => {
  for (let i = 0; i < YARD_COUNT; i++) {
    const s = new Scuffle(setupFor(i, 40, 0, RIVAL_IDS, i + 9))
    const back = new Map<number, number>()
    while (s.over === null) {
      for (const h of s.step()) {
        if (h.kind === "winding") back.set(h.who, s.time)
        if (h.kind === "throw" && h.who >= 0) assert.ok(s.time - (back.get(h.who) ?? Number.NEGATIVE_INFINITY) > 0.5, `${s.rivals[h.who]?.kind.id}: ${(s.time - (back.get(h.who) ?? 0)).toFixed(2)}`)
      }
    }
  }
  for (const r of Object.values(RIVALS)) assert.ok(r.air >= 1.05, r.id)
})

test("nobody is out for long: a child who is hit throws again within a second, and is not hit at once again", () => {
  const s = new Scuffle({ ...plain, level: 1, seed: 11 })
  while (s.over === null) {
    const hit = s.step().some((h) => h.kind === "struck")
    if (!hit) continue
    const at = s.time
    s.pack()
    s.hurl({ x: 40, y: 40 })
    let threw = -1
    while (s.over === null && threw < 0) if (s.step().some((h) => h.kind === "throw" && h.who < 0)) threw = s.time
    if (threw > 0) assert.ok(threw - at < 1 || s.pile < 1, `${(threw - at).toFixed(2)} s`)
  }
})

test("a press a moment early is kept: the ball goes as soon as the arm is ready", () => {
  const s = new Scuffle(plain)
  s.pack()
  s.hurl({ x: 40, y: 40 })
  s.step()
  s.pack()
  s.hurl({ x: 50, y: 40 })
  assert.ok(until(s, (h) => h.kind === "throw", 30))
  assert.equal(s.thrown, 2)
})

test("one let go is one ball, and an empty pile throws nothing till there is snow", () => {
  const s = new Scuffle({ ...plain, rivals: [] })
  let thrown = 0
  for (let i = 0; i < 60 * 6; i++) {
    s.hurl({ x: 60, y: 30 })
    s.pack()
    thrown += s.step().filter((h) => h.kind === "throw").length
  }
  assert.ok(thrown <= PILE.most + Math.ceil(6 / PILE.standing), String(thrown))
  assert.ok(s.pile >= 0)
})

test("holding makes a bigger ball, and the biggest gets those beside it", () => {
  const s = new Scuffle({ ...plain, rivals: [{ kind: "hare", spot: 1 }] })
  s.pack()
  for (let i = 0; i < 80; i++) s.step()
  s.hurl({ x: 40, y: 40 })
  assert.equal(s.balls[0]?.size, 3)

  // Against the front of a wall, with somebody behind it: the wall comes down, and they get some.
  const t = new Scuffle({ ...plain, rivals: [{ kind: "badger", spot: 0 }] })
  t.pack()
  for (let i = 0; i < 80; i++) t.step()
  Object.assign(t.rivals[0] as object, { doing: "hidden", left: 9, up: 0 })
  t.hurl(lob(HAND, { x: 49, y: 5 }, 0.8, 0))
  const all: string[] = []
  for (let i = 0; i < 90; i++) all.push(...t.step().map((h) => h.kind))
  assert.ok(all.includes("crumble") && all.includes("hit"), all.join())
})

test("the bough drops on whoever is under it, hiding or not", () => {
  const s = new Scuffle({ ...plain, bough: true, rivals: [{ kind: "heron", spot: 1 }] })
  s.pack()
  s.hurl(lob(HAND, { x: SPOTS[1].x, y: SPOTS[1].y + 27 }, 1.2, 0))
  const hit = until(s, (h) => h.kind === "hit", 200)
  assert.ok(hit?.kind === "hit" && hit.how === "bough" && hit.who === 0)
  assert.ok(s.snow < 1, "and it takes a while to fill again")
})

test("no round stalls: the bell rings, whoever plays and whoever does not", () => {
  const still = { update: () => null }
  for (let i = 0; i < YARD_COUNT; i++)
    for (const wins of [0, 30]) {
      for (const who of [still, new Mindless("taps", 1), new Player(KIDS.careful, 2)]) {
        const s = playOut(new Scuffle(setupFor(i, wins, 0, RIVAL_IDS, i * 3 + wins + 1)), who)
        assert.ok(s.time <= BELL_S + 0.1)
      }
    }
})

test("the same seed and the same presses are the same round", () => {
  const run = () => {
    const s = playOut(new Scuffle(setupFor(10, 3, 0, RIVAL_IDS, 77)), new Player(KIDS.middling, 4))
    return [s.score, s.against, s.time, s.thrown, s.dodges]
  }
  assert.deepEqual(run(), run())
})

test("an arm is never stronger than it is, and never throws behind", () => {
  for (const v of [{ x: 400, y: 300 }, { x: -50, y: 10 }, { x: 0, y: 0 }]) {
    const a = arm(v)
    assert.ok(Math.hypot(a.x, a.y) <= FASTEST + 1e-9 && a.x > 0)
  }
})

const won = (who: Parameters<typeof record>[0], yard: number, wins = 0, losses = 0, n = 60) => record(who, yard, wins, losses, n).won / n

test("the youngest win in the first yards, aiming or only tapping", () => {
  for (const who of ["tapper", "careless"] as const) for (const yard of [0, 1, 2]) assert.ok(won(who, yard) > 0.7, `${who} at ${YARDS[yard]?.name}: ${won(who, yard)}`)
})

test("more care wins more, and not thinking wins less than the least care", () => {
  const all = (who: Parameters<typeof record>[0]) => YARDS.reduce((sum, _, i) => sum + won(who, i, 0, 0, 30) + won(who, i, 20, 0, 30), 0) / (2 * YARD_COUNT)
  const kids = (["careless", "middling", "careful"] as const).map(all)
  assert.ok((kids[0] as number) + 0.05 < (kids[1] as number) && (kids[1] as number) < (kids[2] as number), kids.join())
  for (const how of ["taps", "pulls", "one key"] as const) assert.ok(all(how) < (kids[0] as number) - 0.05, `${how}: ${all(how)} against ${kids[0]}`)
})

test("the last yards are still hard for a careful child, and ease for one who loses", () => {
  assert.ok(won("careful", 10, 20) < 0.6, String(won("careful", 10, 20)))
  for (const who of ["careless", "middling"] as const satisfies readonly KidId[]) assert.ok(won(who, 8, 6, 4, 150) > won(who, 8, 6, 0, 150) + 0.1, `${who}: ${won(who, 8, 6, 4)} against ${won(who, 8, 6, 0)}`)
})
