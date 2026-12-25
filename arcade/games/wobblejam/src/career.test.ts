// The career: the save read defensively and merged, rounds kept, the quiet
// difficulty, the book, trophies, unlocks, goals, and who plays where.

import assert from "node:assert/strict"
import { test } from "node:test"

import { arenaOpen, assistOf, BOOK_SIZE, bookStamps, hasTrophy, isFriend, modeOpen, rankOf, recordRound, rivalsMet, TROPHIES } from "./career.ts"
import { type Goal, goalMet, goalText, pickGoals, RoundLog } from "./goals.ts"
import { botsFor, buildLineup, dailyPlan, dayKey } from "./lineup.ts"
import { emptySave, mergeSaves, readSave, type SaveData } from "./save.ts"
import { PROFILES } from "../tools/players.ts"
import { ARENA_ORDER } from "./sim/arenas.ts"
import { Bot } from "./sim/bots.ts"
import { RIVAL_ORDER, RIVALS } from "./sim/cast.ts"
import { Match } from "./sim/match.ts"
import { createRound, type RoundConfig, type State, step } from "./sim/sim.ts"
import { suggest } from "./tour.ts"

// ─── The save ────────────────────────────────────────────────────────────────

test("a damaged or foreign save never breaks the game", () => {
  for (const junk of [null, 3, "x", [], { rounds: "many" }, { rivals: { gobbo: 7 }, book: "?", daily: { day: "yesterday", days: [1, "2026-01-01"] } }]) {
    const s = readSave(junk)
    assert.equal(s.v, 2)
    assert.ok(Number.isFinite(s.rounds))
  }
  const s = readSave({ rounds: 5.7, skill: 5000, coat: "<b>", own: ["coat-mint", "coat-mint", 4], nemesis: "nobody", daily: { day: "2026-12-19", best: 12, days: ["2026-12-19", "bad"] } })
  assert.equal(s.rounds, 5)
  assert.equal(s.skill, 1000)
  assert.equal(s.coat, "sunny")
  assert.deepEqual(s.own, ["coat-mint"])
  assert.equal(s.nemesis, "")
  assert.deepEqual(s.daily, { day: "2026-12-19", best: 12, days: ["2026-12-19"] })
})

test("a save survives JSON both ways", () => {
  const s = played(6)
  assert.deepEqual(readSave(JSON.parse(JSON.stringify(s))), s)
})

test("two devices' saves merge to the better of each; this device's choices win", () => {
  const a = emptySave()
  const b = emptySave()
  a.rounds = 5
  b.rounds = 9
  a.stars = 30
  b.stars = 12
  a.book = { gobbo: 0b1 }
  b.book = { gobbo: 0b100, fizz: 0b10 }
  a.own = ["coat-mint"]
  b.own = ["tray-leaf"]
  a.coat = "mint"
  b.coat = "berry"
  a.trophies = 1
  b.trophies = 4
  const m = mergeSaves(a, b)
  assert.equal(m.rounds, 9)
  assert.equal(m.stars, 30)
  assert.deepEqual(m.book, { gobbo: 0b101, fizz: 0b10 })
  assert.deepEqual(m.own.sort(), ["coat-mint", "tray-leaf"])
  assert.equal(m.coat, "mint")
  assert.equal(m.trophies, 5)
  assert.equal(m.skill, b.skill, "the skill of the save that has played more")
})

// ─── Rounds in the career ────────────────────────────────────────────────────

/** A finished round where the child (seat 0) ends with `mine` and the rivals with `theirs`. */
function finished(mode: RoundConfig["mode"], mine: number, theirs: number[], arena: RoundConfig["arena"] = "green"): { state: State; log: RoundLog } {
  const casts = ["gobbo", "fizz", "bonko", "clank", "zigzag"] as const
  const cfg: RoundConfig = {
    arena,
    mode,
    seconds: 60,
    critters: [{ cast: "you", team: 0, perk: null, start: mine }, ...theirs.map((n, i) => ({ cast: casts[i] as (typeof casts)[number], team: mode === "buddies" && i === 0 ? 0 : i + 1, perk: null, start: n }))],
    modifiers: [],
  }
  const state = createRound(cfg, 1)
  state.ps = []
  state.spawnIn = 1e9
  const log = new RoundLog(state, 0)
  // Nobody moves; the bell rings.
  state.left = 1
  state.phase = "play"
  log.add(state, step(state, []))
  return { state, log }
}

function played(rounds: number, win = true): SaveData {
  const save = emptySave()
  for (let i = 0; i < rounds; i++) {
    const { state, log } = finished(i === 0 ? "first" : "scramble", win ? 20 : 2, [5, 6])
    recordRound(save, { mode: i === 0 ? "first" : "scramble", arena: "green", state, log, goals: [], child: 0 })
  }
  return save
}

test("a win: a star, a stamp in the book for each rival beaten there, the first-win trophy", () => {
  const save = emptySave()
  const { state, log } = finished("scramble", 12, [4, 7])
  const news = recordRound(save, { mode: "scramble", arena: "green", state, log, goals: [], child: 0 })
  assert.equal(news.won, true)
  assert.equal(news.place, 1)
  assert.equal(news.stars, 1)
  assert.deepEqual([...news.beaten].sort(), ["fizz", "gobbo"])
  assert.equal(news.stamps.length, 2)
  assert.ok(news.stamps.every((s) => s.gold))
  assert.ok(news.trophies.includes("first-win"))
  assert.equal(bookStamps(save), 2)
  assert.equal(save.wins, 1)
})

test("a loss: no shame, the rival that won is the next rematch", () => {
  const save = emptySave()
  const { state, log } = finished("scramble", 3, [9, 1])
  const news = recordRound(save, { mode: "scramble", arena: "green", state, log, goals: [], child: 0 })
  assert.equal(news.won, false)
  assert.equal(news.place, 2)
  assert.deepEqual(news.beaten, ["fizz"])
  assert.equal(save.nemesis, "gobbo")
  const next = buildLineup(save, { mode: "scramble", arena: "green", perk: null }, 5)
  assert.ok(next.seats.some((s) => s.cast === "gobbo"), "Gobbo is back for a rematch")
})

test("the quiet difficulty: up after wins, down after losses, the first round left out", () => {
  const save = emptySave()
  const start = save.skill
  let r = finished("first", 9, [1])
  recordRound(save, { mode: "first", arena: "green", ...r, goals: [], child: 0 })
  assert.equal(save.skill, start, "the first round says nothing about the child")
  r = finished("scramble", 9, [1, 2])
  recordRound(save, { mode: "scramble", arena: "green", ...r, goals: [], child: 0 })
  assert.ok(save.skill > start)
  const high = save.skill
  r = finished("scramble", 1, [4, 6])
  recordRound(save, { mode: "scramble", arena: "green", ...r, goals: [], child: 0 })
  assert.ok(save.skill < high)
  // The help it turns into: more for a lower skill, below zero for a strong child.
  assert.ok(assistOf({ ...save, skill: 100 }) > assistOf({ ...save, skill: 500 }))
  assert.ok(assistOf({ ...save, skill: 1000 }) < 0)
  assert.ok(assistOf({ ...save, skill: 0 }) <= 1)
})

test("losing over and over makes the round kinder; winning makes it harder", () => {
  const losing = played(12, false)
  const winning = played(12, true)
  assert.ok(assistOf(losing) > 0.6, `help ${assistOf(losing)}`)
  assert.ok(assistOf(winning) < 0.1, `help ${assistOf(winning)}`)
  const kind = buildLineup(losing, { mode: "scramble", arena: "green", perk: null }, 1)
  const hard = buildLineup(winning, { mode: "scramble", arena: "green", perk: null }, 1)
  assert.ok((kind.cfg.favour?.chance ?? 0) > (hard.cfg.favour?.chance ?? 0))
})

test("arenas, modes and rivals open as rounds are played; rivals rank up as they are beaten", () => {
  const save = emptySave()
  assert.deepEqual(ARENA_ORDER.filter((a) => arenaOpen(save, a)), ["green"])
  assert.equal(modeOpen(save, "scramble"), false)
  assert.deepEqual(rivalsMet(save), ["gobbo"])
  const later = played(14)
  assert.deepEqual(ARENA_ORDER.filter((a) => arenaOpen(later, a)), [...ARENA_ORDER])
  assert.ok(modeOpen(later, "boss") && modeOpen(later, "splash"))
  assert.deepEqual(rivalsMet(later), [...RIVAL_ORDER])
  assert.equal(rankOf(later, "gobbo") > 1, true, "Gobbo, beaten every round, got smarter")
})

test("every trophy can be won, and the book has a stamp for each rival in each arena", () => {
  assert.equal(TROPHIES.length, 20)
  assert.equal(new Set(TROPHIES.map((t) => t.id)).size, 20)
  assert.equal(BOOK_SIZE, RIVAL_ORDER.length * ARENA_ORDER.length)
})

// ─── Goals ───────────────────────────────────────────────────────────────────

test("three goals a round, of three kinds, that fit the mode and the arena", () => {
  for (let seed = 1; seed < 60; seed++) {
    for (const [mode, arena] of [
      ["scramble", "green"],
      ["boss", "bloom"],
      ["splash", "pond"],
      ["buddies", "factory"],
    ] as const) {
      const goals = pickGoals({ mode, arena, critters: 5, against: ["gobbo", "fizz"], tier: seed % 5 }, { s: seed })
      assert.equal(goals.length, 3)
      assert.equal(new Set(goals.map((g) => g.kind)).size, 3)
      for (const g of goals) {
        assert.ok(goalText(g, arena).length <= 22, goalText(g, arena))
        if (mode !== "boss") assert.notEqual(g.kind, "wob")
        if (mode === "buddies" || mode === "boss") assert.ok(!["topple", "lead", "top3", "win"].includes(g.kind))
        if (arena === "green") assert.ok(!["splash", "dry"].includes(g.kind))
      }
    }
  }
})

test("a goal is met from what happened in the round", () => {
  const { state, log } = finished("scramble", 14, [3, 3])
  const me = state.cs[0] as State["cs"][0]
  me.st.best = 14
  me.st.bonks = 2
  const yes: Goal[] = [
    { kind: "carry", n: 12 },
    { kind: "bonks", n: 2 },
    { kind: "win", n: 1 },
    { kind: "top3", n: 3 },
  ]
  for (const g of yes) assert.equal(goalMet(g, state, log), true, g.kind)
  assert.equal(goalMet({ kind: "carry", n: 20 }, state, log), false)
  assert.equal(goalMet({ kind: "pins", n: 1 }, state, log), false)
})

// ─── Who plays where ─────────────────────────────────────────────────────────

test("the first round: one gentle rival on the green, and a thumb on the scale", () => {
  const save = emptySave()
  const choice = suggest(save)
  assert.equal(choice.mode, "first")
  const lineup = buildLineup(save, choice, 3)
  assert.equal(lineup.seats.length, 2)
  assert.equal(lineup.seats[1]?.cast, "gobbo")
  assert.equal(lineup.cfg.arena, "green")
  assert.ok((lineup.cfg.favour?.chance ?? 0) >= 0.5)
})

test("the daily challenge is the same for everyone on a day, and needs no network", () => {
  const day = dayKey(new Date(2026, 11, 19))
  assert.equal(day, "2026-12-19")
  assert.deepEqual(dailyPlan(day), dailyPlan(day))
  const days = new Set(Array.from({ length: 14 }, (_, i) => JSON.stringify(dailyPlan(dayKey(new Date(2026, 11, 1 + i))))))
  assert.ok(days.size >= 10, "days differ")
  const save = played(5)
  const a = buildLineup(save, { mode: "daily", arena: "green", perk: null, day }, 1)
  const b = buildLineup(played(20), { mode: "daily", arena: "green", perk: "magnet", day }, 1)
  assert.deepEqual(
    a.seats.map((s) => [s.cast, s.rank]),
    b.seats.map((s) => [s.cast, s.rank]),
  )
  assert.equal(a.cfg.arena, dailyPlan(day).arena)
  assert.deepEqual(a.cfg.modifiers, [dailyPlan(day).modifier])
})

test("Buddies puts two rivals on the child's team; Big Wob gets a head start; Splash Out needs water or clouds", () => {
  const save = played(14)
  const buddies = buildLineup(save, { mode: "buddies", arena: "green", perk: null }, 2)
  assert.equal(buddies.seats.filter((s) => s.friend).length, 3)
  assert.equal(buddies.seats.filter((s) => !s.friend).length, 3)
  const boss = buildLineup(save, { mode: "boss", arena: "bloom", perk: null }, 2)
  const wob = boss.cfg.critters.find((c) => c.cast === "wob")
  assert.ok(wob && (wob.start ?? 0) >= 50)
  const splash = buildLineup(save, { mode: "splash", arena: "green", perk: null }, 2)
  assert.notEqual(splash.cfg.arena, "green")
  assert.equal(splash.cfg.hearts, 3)
})

// ─── Friends, the cup, and saves from before them ────────────────────────────

test("a save from before friends and the cup loads whole, and becomes one that has them", () => {
  const old = {
    v: 1, rounds: 41, wins: 17, stars: 62, skill: 530, streak: 1, bestStreak: 4,
    rivals: { gobbo: { beats: 12, lost: 3, met: 15 } }, book: { gobbo: 0x0f1f, snoot: 0x3 }, trophies: 0b101101,
    arenas: Object.fromEntries(ARENA_ORDER.map((a) => [a, { r: 9, w: 5, best: 31 }])), modes: Object.fromEntries(["scramble", "buddies", "boss", "splash", "daily"].map((m) => [m, { r: 8, w: 3 }])),
    totals: { bonks: 150, pins: 14, golds: 22, steals: 190, splashed: 6, best: 44 },
    daily: { day: "2026-12-20", best: 19, days: ["2026-12-18", "2026-12-20"] },
    mode: "splash", arena: "pond", perk: "magnet", own: ["coat-mint"], gifts: ["topper:candle"], coat: "mint", tray: "shell", topper: "candle", crates: 2, sinceCrate: 1, nemesis: "bonko", seen: 3,
  }
  const s = readSave(JSON.parse(JSON.stringify(old)))
  const { v: _, ...rest } = old
  for (const [k, v] of Object.entries(rest)) assert.deepEqual((s as unknown as Record<string, unknown>)[k], v, k)
  assert.deepEqual([s.v, s.friends, s.duels, s.cup, s.cupTry, s.held], [2, 0, {}, 0, 0, null])
  // Its duels are waiting, and Play comes to one.
  const { choice } = buildLineup(s, suggest(s), 1)
  assert.equal(choice.mode, "duel")
})

function duelEnd(rival: "gobbo" | "wob", mine: number, theirs: number): { state: State; log: RoundLog } {
  const state = createRound({ arena: "green", mode: "scramble", seconds: 60, critters: [{ cast: "you", team: 0, perk: null, start: mine }, { cast: rival, team: 1, perk: null, start: theirs }], modifiers: [] }, 1)
  state.phase = "done"
  return { state, log: new RoundLog(state, 0) }
}

test("a duel won makes a friend, once; a duel lost is only counted, and costs nothing", () => {
  const save = played(40)
  const { skill } = save
  let news = recordRound(save, { mode: "duel", arena: "green", ...duelEnd("gobbo", 3, 9), goals: [], child: 0 })
  assert.equal(news.friend, null)
  assert.deepEqual(save.duels, { gobbo: { t: 1, at: 41 } })
  assert.equal(save.skill, skill, "a duel says nothing about how hard the rounds should be")
  news = recordRound(save, { mode: "duel", arena: "green", ...duelEnd("gobbo", 9, 3), goals: [], child: 0 })
  assert.equal(news.friend, "gobbo")
  assert.ok(news.trophies.includes("friend"))
  assert.equal(recordRound(save, { mode: "duel", arena: "green", ...duelEnd("gobbo", 9, 3), goals: [], child: 0 }).friend, null)
  assert.equal(recordRound(save, { mode: "duel", arena: "bloom", ...duelEnd("wob", 40, 30), goals: [], child: 0 }).friend, "wob")
  assert.equal(save.friends, 0b10000001)
})

test("the cup goes up a rung for a win, stays for a loss, and gives a pennant every third", () => {
  const save = played(60)
  const got: number[] = []
  for (const win of [true, false, true, true, false, false, true, true, true]) {
    const news = recordRound(save, { mode: "cup", arena: "green", ...duelEnd("gobbo", win ? 9 : 2, 5), goals: [], child: 0 })
    if (news.pennant) got.push(news.pennant)
  }
  assert.equal(save.cup, 6)
  assert.equal(save.cupTry, 0)
  assert.deepEqual(got, [1, 2])
})

test("the lesson's tall tower is not a record", () => {
  const save = emptySave()
  const r = finished("first", 45, [1])
  ;(r.state.cs[0] as State["cs"][0]).st.best = 45
  const news = recordRound(save, { mode: "first", arena: "green", ...r, goals: [], child: 0 })
  assert.ok(!news.trophies.includes("tall") && !news.trophies.includes("sky-high"))
  assert.equal(save.totals.best, 0)
})

test("every goal is worth trying for at the fifth tier: the middle child meets each kind in a quarter to nine tenths of its rounds", () => {
  const met: Record<string, [number, number]> = {}
  let all = 0
  const rounds = 96
  for (let i = 0; i < rounds; i++) {
    const save = played(1)
    save.rounds = 40
    save.skill = 500
    const mode = (["scramble", "buddies", "boss", "splash"] as const)[i % 4] as "scramble"
    const lineup = buildLineup(save, { mode, arena: (i % 4 === 3 ? (i % 8 === 3 ? "pond" : "clouds") : ARENA_ORDER[i % 5]) as "green", perk: "sticky" }, i * 71 + 3)
    const p = PROFILES.middle
    const pilot = new Bot({ mind: p.mind, skill: p.skill, seed: i + 5, child: -1, assist: 0, pace: p.pace })
    const match = new Match(createRound(lineup.cfg, lineup.seed), botsFor(lineup).map((b) => b ?? pilot))
    const log = new RoundLog(match.state, 0)
    while (match.state.phase !== "done") log.add(match.state, match.tick())
    let n = 0
    // Every goal this round could have asked for, not only the three it did.
    const ctx = { mode: lineup.cfg.mode, arena: lineup.cfg.arena, critters: lineup.cfg.critters.length, against: lineup.seats.filter((x) => !x.friend && x.cast !== "wob").map((x) => x.cast), tier: 4, star: lineup.cfg.happenings?.some((h) => h.kind === "star") ?? false }
    const could = new Map<string, Goal>()
    for (let s = 1; s <= 24; s++) for (const g of pickGoals(ctx, { s: s * 97 + i })) could.set(`${g.kind}:${g.target ?? ""}`, g)
    for (const g of could.values()) {
      const m = met[g.kind] ?? [0, 0]
      met[g.kind] = m
      m[1] += 1
      if (goalMet(g, match.state, log)) {
        m[0] += 1
      }
    }
    for (const g of lineup.goals) if (goalMet(g, match.state, log)) n += 1
    if (n === 3) all += 1
  }
  for (const [kind, [yes, of]] of Object.entries(met)) {
    // Splashing a rival takes trying to, and the simulated child never does.
    if (kind === "splash") continue
    assert.ok(of >= 12, `${kind} was asked only ${of} times: too few to say`)
    assert.ok(yes >= of * 0.25 && yes <= of * 0.9, `${kind}: ${yes} of ${of}`)
  }
  assert.ok(all < rounds * 0.7, `${all} of ${rounds} rounds met all three`)
})

test("a child already far along hears once that friends and the cup are there; a new child hears it as they open", () => {
  const far = played(80)
  far.seen = 3
  const round = () => finished("scramble", 9, [1, 2])
  const end = (save: SaveData) => recordRound(save, { mode: "scramble", arena: "green", ...round(), goals: [], child: 0 }).opened.map((o) => o.id)
  const first = end(far)
  assert.ok(first.includes("duel-gobbo") && first.includes("cup"), first.join())
  assert.equal(new Set(first).size, first.length)
  assert.ok(!end(far).some((id) => id.startsWith("duel-gobbo") || id === "cup"), "once")
  // Between the two: friends, and the cup when it opens.
  const mid = played(40)
  mid.seen = 3
  const news = end(mid)
  assert.ok(news.includes("duel-gobbo") && !news.includes("cup"))
  // From the start: each just as it opens, and never again.
  const save = emptySave()
  const told: string[] = []
  for (let i = 0; i < 60; i++) told.push(...end(save))
  assert.equal(told.filter((id) => id === "duel-gobbo").length, 1)
  assert.equal(told.filter((id) => id === "cup").length, 1)
})

test("a tie with the other side: no win, a star all the same, and the rounds stay as hard as they were", () => {
  const save = emptySave()
  const lineup = buildLineup({ ...emptySave(), rounds: 8 }, { mode: "buddies", arena: "green", perk: null }, 3)
  const state = createRound(lineup.cfg, 3)
  for (const c of state.cs) c.stack = []
  for (const team of [0, 1]) (state.cs.find((c) => c.team === team) as { stack: number[] }).stack = [0, 1, 2]
  state.phase = "done"
  const news = recordRound(save, { mode: "buddies", arena: "green", state, log: new RoundLog(state, 0), goals: [], child: 0 })
  assert.deepEqual([news.won, news.tied, news.stars, save.stars], [false, true, 1, 1])
  assert.equal(save.skill, emptySave().skill)
})

test("whoever keeps losing gets the whole of the quiet help, whether a bonk of theirs ever landed or not", () => {
  const lose = (bonks: number) => {
    const save = emptySave()
    for (let i = 0; i < 20; i++) {
      const { state, log } = finished("scramble", 0, [4, 6])
      ;(state.cs[0] as { st: { bonks: number } }).st.bonks = bonks
      recordRound(save, { mode: "scramble", arena: "green", state, log, goals: [], child: 0 })
    }
    return assistOf(save)
  }
  assert.deepEqual([lose(2), lose(0)], [1, 1])
})

test("a rank a child has seen stays seen: a rival beaten twelve times shows three pips, and four times two", () => {
  const save = emptySave()
  save.rivals.gobbo = { beats: 12, lost: 0, met: 12 }
  save.rivals.fizz = { beats: 4, lost: 0, met: 4 }
  const back = readSave(JSON.parse(JSON.stringify(save)))
  assert.deepEqual([rankOf(back, "gobbo"), rankOf(back, "fizz")], [3, 2])
})

test("the first round asks for nothing a new child cannot do", () => {
  for (let i = 0; i < 300; i++) {
    const goals = pickGoals({ mode: "first", arena: "green", critters: 2, against: ["gobbo"], tier: 0 }, { s: i * 977 })
    assert.equal(goals.length, 3)
    for (const g of goals) assert.ok(!["topple", "pins", "snatch"].includes(g.kind), `${g.kind} against Gobbo alone`)
  }
})

test("a friend, a rank and a trophy from before the rival had its new name are kept, under the name it has now", () => {
  const save = readSave({ v: 2, rounds: 60, friends: 0b100, trophies: 0b100, rivals: { bonko: { beats: 12, lost: 2, met: 20 } } })
  assert.ok(isFriend(save, "bonko") && hasTrophy(save, "pinner"))
  assert.equal(rankOf(save, "bonko"), 3)
  assert.equal(RIVALS.bonko.name, "Boppo")
  assert.equal(TROPHIES.find((t) => t.id === "pinner")?.name, "Wall squisher")
})
