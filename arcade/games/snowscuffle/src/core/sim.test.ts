import assert from "node:assert/strict"
import { test } from "node:test"

import { Rng } from "../../../../parts/rng/index.ts"
import { BEATS, type Kid, type KidId, KIDS, MINDLESS, Mindless, OTHERS, Player, playOut } from "./kids.ts"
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
    for (const r of s.rivals) Object.assign(r, { doing: "hidden", left: 99, up: 0 })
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

test("the dots stop at a full bough, where the ball will, and at one that fills while the ball is in the air", () => {
  const over = (snow: number) => {
    const s = new Scuffle({ ...plain, bough: true, rivals: [{ kind: "mole", spot: 2 }] })
    for (const r of s.rivals) Object.assign(r, { doing: "hidden", left: 99, up: 0 })
    s.snow = snow
    s.pack()
    // The lob at the hilltop: the bough hangs in its way.
    const v = lob(HAND, { x: SPOTS[2].x, y: SPOTS[2].y + 10 }, 1.3, 0)
    const dots = s.path(v, 1)
    s.hurl(v)
    const end = until(s, (h) => h.kind === "bough" || h.kind === "puff") as { kind: string; x: number; y: number }
    const last = dots[dots.length - 1] as V
    assert.ok(Math.hypot(end.x - last.x, end.y - last.y) < 1.2, `${snow}: ${end.kind} at ${end.x.toFixed(1)} ${end.y.toFixed(1)}, dots to ${last.x.toFixed(1)} ${last.y.toFixed(1)}`)
    return end.kind
  }
  assert.equal(over(1), "bough")
  assert.equal(over(0.97), "bough")
  assert.equal(over(0.2), "puff")
})

test("a ball that opens comes down in the three places its dots showed", () => {
  const s = new Scuffle({ ...plain, split: true, rivals: [] })
  s.pack()
  for (let i = 0; i < 45; i++) s.step()
  const v = { x: 45, y: 42 }
  const ends = s.paths(v, 2).slice(1).map((w) => w[w.length - 1] as V)
  assert.equal(ends.length, 3)
  s.hurl(v)
  const puffs: V[] = []
  for (let i = 0; i < 200; i++) for (const h of s.step()) if (h.kind === "puff") puffs.push(h)
  assert.equal(puffs.length, 3)
  for (const e of ends) assert.ok(puffs.some((p) => Math.hypot(p.x - e.x, p.y - e.y) < 1.2))
})

test("let go with no snow: nothing flies, then or later; an early one keeps the wind of its dots", () => {
  const s = new Scuffle({ ...plain, rivals: [], weather: "gusts", level: 1 })
  s.pile = 0.5
  s.pack()
  s.hurl({ x: 40, y: 40 })
  for (let i = 0; i < 240; i++) assert.ok(!s.step().some((h) => h.kind === "throw"))
  s.pile = PILE.most
  s.pack()
  s.hurl({ x: 40, y: 40 })
  const { wind } = s
  s.pack()
  s.hurl({ x: 60, y: 40 })
  s.wind = -wind
  while (s.balls.length < 2) s.step()
  assert.equal(s.balls[1]?.wind, wind)
})

/** Duck once, by one tap, so long after a ball leaves over there; count what lands. */
function taps(kind: (typeof RIVAL_IDS)[number], level: number, after: number, held = 0, ducks = true) {
  let [thrown, struck] = [0, 0]
  for (let seed = 1; seed <= 8; seed++) {
    const s = new Scuffle({ ...plain, goal: 99, rivals: [{ kind, spot: (seed % 3) as 0 | 1 | 2 }], level, seed })
    let due = -1
    let hold = 0
    while (s.over === null) {
      if (due >= 0) {
        due -= 1 / 60
        if (due < 0) {
          s.duck()
          hold = held
        }
      }
      if (hold > 0) {
        hold -= 1 / 60
        s.stay()
      }
      for (const h of s.step()) {
        if (h.kind === "throw" && h.who >= 0) {
          thrown += 1
          if (ducks && due < 0) due = after
        }
        if (h.kind === "struck") struck += 1
      }
    }
  }
  return { thrown, struck }
}
test("a child who taps the wall once when a ball leaves over there is not hit by it, by anybody, at any level; held, the same; and has a second to do it", () => {
  for (const kind of RIVAL_IDS)
    for (const level of [0, 0.5, 1]) {
      for (const after of [0.1, 0.5, 0.95]) for (const held of [0, 3]) {
        const { thrown, struck } = taps(kind, level, after, held)
        assert.ok(thrown > 20, `${kind}: ${thrown}`)
        assert.equal(struck, 0, `${kind} at ${level}, ${after} s after, held ${held}: ${struck} of ${thrown}`)
      }
      const still = taps(kind, level, 0, 0, false)
      assert.ok(still.struck > still.thrown * 0.3, `${kind}: ${still.struck} of ${still.thrown} hit one who does nothing`)
    }
})
test("a child who is down already is not thrown at while the arm can wait; and nobody hides for ever", () => {
  const s = new Scuffle({ ...plain, level: 0.5 })
  until(s, (h) => h.kind === "winding", 900)
  s.duck()
  let up = 0
  let thrown = -1
  for (let i = 0; i < 60 * 6 && thrown < 0; i++) {
    if (!s.ducking) s.duck()
    if (s.up > 0.6) up += 1
    if (s.step().some((h) => h.kind === "throw")) thrown = s.up
  }
  assert.ok(up > 0, "up for a breath")
  assert.ok(thrown > 0.5, `thrown at a child who is up: ${thrown}`)
})
test("with nothing coming, a held duck does not last for ever", () => {
  const s = new Scuffle({ ...plain, rivals: [] })
  s.duck()
  let down = 0
  for (let i = 0; i < 300; i++) {
    s.stay()
    s.step()
    if (s.ducking) down += 1
  }
  assert.ok(down < 60 * 2.2, String(down / 60))
})

test("a hidden friend is safe from a small ball; a hit gives its snow back, and a miss does not", () => {
  const s = new Scuffle(plain)
  const r = s.rivals[0] as (typeof s.rivals)[number]
  Object.assign(r, { doing: "hidden", left: 99, up: 0 })
  s.pile = 2
  s.pack()
  s.hurl(lob(HAND, { x: 58, y: 3 }, 2.4, 0))
  assert.equal(until(s, (h) => h.kind === "hit" || h.kind === "puff")?.kind, "puff")
  assert.ok(s.pile < 2.3)
  const t = new Scuffle(plain)
  Object.assign(t.rivals[0] as object, { doing: "up", left: 99, up: 1 })
  t.pile = 2
  t.pack()
  t.hurl(lob(HAND, bodyOf(t.rivals[0] as (typeof s.rivals)[number]), 1.2, 0))
  assert.ok(until(t, (h) => h.kind === "hit"))
  assert.ok(t.pile >= 2)
})

test("an aim that passes close goes to them; one that is far off is left alone", () => {
  const s = new Scuffle(plain)
  const r = s.rivals[0] as (typeof s.rivals)[number]
  Object.assign(r, { doing: "up", left: 99, up: 1 })
  const b = bodyOf(r)
  const close = lob(HAND, { x: b.x + b.r + 4, y: b.y }, 1.2, 0)
  assert.notDeepEqual(s.bend(close, 6), arm(close))
  s.pack()
  s.hurl(s.bend(close, 6))
  assert.ok(until(s, (h) => h.kind === "hit"))
  const far = lob(HAND, { x: 95, y: 40 }, 1.2, 0)
  assert.deepEqual(s.bend(far, 6), arm(far))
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

  // Against the front of a wall, with somebody behind it: the wall comes down, and now they can be reached.
  const t = new Scuffle({ ...plain, rivals: [{ kind: "badger", spot: 0 }] })
  t.pack()
  for (let i = 0; i < 80; i++) t.step()
  Object.assign(t.rivals[0] as object, { doing: "hidden", left: 9, up: 0 })
  t.hurl(lob(HAND, { x: 49, y: 5 }, 0.8, 0))
  const all: string[] = []
  for (let i = 0; i < 90; i++) all.push(...t.step().map((h) => h.kind))
  assert.ok(all.includes("crumble") && !all.includes("hit"), all.join())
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
  // Every other yard, new and with its wins in; `fair.test.ts` tries them all.
  const some = [...YARDS.keys()].filter((i) => i % 2)
  const all = (who: Parameters<typeof record>[0]) => some.reduce((sum, i) => sum + won(who, i, 0, 0, 30) + won(who, i, 20, 0, 30), 0) / (2 * some.length)
  const kids = (["careless", "middling", "careful"] as const).map(all)
  assert.ok((kids[0] as number) + 0.03 < (kids[1] as number) && (kids[1] as number) <= (kids[2] as number), kids.join())
  for (const how of MINDLESS) assert.ok(all(how) < (kids[0] as number) - 0.25, `${how}: ${all(how)} against ${kids[0]}`)
})

test("not looking does not win: at any pace, in every yard, it does worse than the least care", () => {
  for (const i of YARDS.keys()) {
    const least = won("careless", i, 0, 0, 40)
    // A pace of its own for each yard and hand: `fair.test.ts` tries them all where they do best.
    for (const [n, how] of MINDLESS.entries()) {
      const blind = record(how, i, 0, 0, 40, BEATS[(i + n) % BEATS.length]).won / 40
      assert.ok(blind < least, `${YARDS[i]?.name}, ${how}: ${blind} against ${least}`)
    }
  }
})

test("the climb is gentle: no yard is much harder or easier than those round it", () => {
  // By the children who can lose a yard they are new to: whoever looks and ducks is ahead in all of them.
  const mean = YARDS.map((_, i) => (won("careless", i, 0, 0, 60) + won("tapper", i, 0, 0, 60) + playing(OTHERS.wild, i, 0, 60).won) / 3)
  const said = mean.map((m) => m.toFixed(2)).join(" ")
  for (let i = 1; i < mean.length; i++) assert.ok(Math.abs((mean[i] as number) - (mean[i - 1] as number)) < 0.2, `${YARDS[i]?.name}: ${said}`)
  assert.ok((mean[YARD_COUNT - 1] as number) < 0.75 && Math.max(...mean.slice(-4)) < Math.min(...mean.slice(0, 4)), said)
})

/** Rounds won, and rows filled, as shares. */
function playing(kid: Kid, yard: number, wins: number, n: number) {
  const out = { won: 0, full: 0 }
  for (let k = 1; k <= n; k++) {
    const s = playOut(new Scuffle(setupFor(yard, wins, 0, RIVAL_IDS, k * 7919 + yard)), new Player(kid, k * 31 + 5))
    out.won += s.over === 1 ? 1 / n : 0
    out.full += s.full ? 1 / n : 0
  }
  return out
}
test("the last yards are still hard for a careful child, and ease for one who loses", () => {
  // Being ahead at the bell is not the hard part for one who looks and ducks: a full row is.
  for (const yard of [10, 11, 12, 13, 14, 15]) {
    const { full } = playing(KIDS.careful, yard, 20, 40)
    assert.ok(full < 0.85, `${YARDS[yard]?.name}: ${full}`)
  }
  for (const who of ["careless", "tapper"] as const satisfies readonly KidId[]) {
    const [eased, not] = [won(who, 11, 12, 4, 100), won(who, 11, 12, 0, 100)]
    assert.ok(eased > Math.min(0.96, not + 0.1), `${who}: ${eased} against ${not}`)
  }
})

test("at 320 wide a finger may be a tap's wander off, any way, and an aim still finds a friend who stands", async () => {
  const { fromPull, pullFor } = await import("../game/aim.ts")
  const most = pullFor(320, 568)
  const k = most / FASTEST
  for (const spot of [0, 1, 2] as const)
    for (const [ex, ey] of [[13, 0], [-13, 0], [0, 13], [0, -13]] as const) {
      const s = new Scuffle({ ...plain, rivals: [{ kind: "hare", spot }] })
      const r = s.rivals[0] as (typeof s.rivals)[number]
      Object.assign(r, { doing: "up", left: 99, up: 1 })
      const v = lob(HAND, bodyOf(r), 1.25, 0)
      s.pack()
      s.hurl(s.bend(fromPull(-v.x * k + ex, v.y * k + ey, most, false), 9))
      assert.ok(until(s, (h) => h.kind === "hit"), `spot ${spot}, ${ex} ${ey} px off`)
    }
})
