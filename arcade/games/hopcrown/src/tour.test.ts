import assert from "node:assert/strict"
import { test } from "node:test"

import { BOTS, type BotId, botRank } from "./core/bots.ts"
import { KINDS, type KindId } from "./core/kinds.ts"
import { beaten, emptySave, markStep, readStep, type SaveData } from "./save.ts"
import { comfort, DRY, nextUp, TRIES } from "./tour.ts"

const played = (s: SaveData, kind: KindId, bot: BotId, how: "w" | "l" | "d") => {
  const first = !beaten(s, bot)
  s.games += 1
  if (how === "w") {
    s.wins += 1
    s.fl[`${kind}:${bot}`] = 1
  }
  s.last = { kind, bot }
  markStep(s, { kind, bot, how, first })
}
const names = (s: SaveData) => {
  const n = nextUp(s)
  return `${n.kind.id}:${n.bot.id}`
}

test("the first game is with the duckling on the Little Pond, and one lost is played again", () => {
  const s = emptySave()
  assert.equal(names(s), "little:dabble")
  played(s, "little", "dabble", "l")
  assert.equal(names(s), "little:dabble")
})

test("whatever happens, nobody but the first duckling is met more than twice running without a win, and what comes next can always be played", () => {
  for (const luck of ["never", "seldom", "often", "always"] as const) {
    const s = emptySave()
    let run = 0
    let before = ""
    for (let g = 0; g < 400; g++) {
      const { kind, bot } = nextUp(s)
      assert.ok(s.wins >= kind.opens || s.games >= kind.or, `${kind.id} is open`)
      assert.ok(botRank(bot.id) < 3 || beaten(s, (BOTS[botRank(bot.id) - 1] as { id: BotId }).id), `${bot.id} has been met`)
      const how = luck === "always" || (luck === "often" && g % 3 !== 0) || (luck === "seldom" && g % 6 === 0) ? "w" : g % 5 === 0 ? "d" : "l"
      run = bot.id === before ? run + 1 : 1
      const gentlest = bot.id === "dabble" && !BOTS.slice(1).some((b) => beaten(s, b.id))
      assert.ok(run <= TRIES || gentlest, `${luck}: ${bot.id} ${run} times, game ${g}`)
      played(s, kind.id, bot.id, how)
      if (how === "w") run = 0
      before = bot.id
    }
    if (luck === "never") assert.ok(new Set(s.been).size >= KINDS.length - 1, "even a child who never wins is shown round")
  }
})

test("after two games lost to the turtle somebody gentler comes, and later the turtle again", () => {
  const s = emptySave()
  for (const b of ["dabble", "dozer", "zizz", "nibble"] as const) s.fl[`classic:${b}`] = 1
  s.been = ["little", "classic"]
  s.wins = 2
  s.games = 5
  played(s, "classic", "mossback", "l")
  assert.equal(names(s), "classic:mossback")
  played(s, "classic", "mossback", "l")
  // The sixth game has opened Crown Dash: that first.
  const next = nextUp(s)
  assert.equal(next.kind.id, "dash")
  assert.ok(botRank(next.bot.id) < botRank("mossback"))
  const met: string[] = []
  for (let g = 0; g < 5; g++) {
    const n = nextUp(s)
    met.push(n.bot.id)
    played(s, n.kind.id, n.bot.id, "w")
  }
  assert.ok(met.includes("mossback"), met.join(" "))
})

test("a pond that opens is where Play goes next, with somebody the child can beat", () => {
  const s = emptySave()
  s.fl = { "little:dabble": 1, "classic:dozer": 1, "classic:zizz": 1 }
  s.been = ["little", "classic"]
  s.trail = ["classic:zizz:wf"]
  s.wins = 3
  s.games = 4
  assert.equal(names(s), "dash:dozer")
  // On the ponds where losing frogs wins, the gentlest.
  s.been = ["little", "classic", "dash", "leaps"]
  s.wins = 10
  assert.equal(names(s), "topsy:dabble")
})

test("the way back is read from the save, and nonsense in it is dropped", () => {
  assert.deepEqual(readStep("classic:zizz:wf"), { kind: "classic", bot: "zizz", how: "w", first: true })
  for (const bad of ["", "classic", "lava:zizz:w", "classic:bob:w", "classic:zizz:x"]) assert.equal(readStep(bad), null)
})

test("after three games without a win the duckling is next, on a pond where he has been beaten, and he eases a step for each", () => {
  const s = emptySave()
  s.fl = { "little:dabble": 1, "classic:dabble": 1, "classic:zizz": 1, "topsy:dabble": 1 }
  s.been = ["little", "classic", "dash", "leaps", "topsy"]
  s.wins = 11
  s.games = 20
  s.trail = ["classic:zizz:l", "little:dozer:l", "classic:nibble:d", "little:dabble:w"]
  assert.equal(DRY, 3)
  const n = nextUp(s)
  assert.equal(n.bot.id, "dabble")
  assert.equal(n.kind.id, "little", "the pond longest away of the two where frogs are kept")
  assert.equal(comfort(s, n.bot), 3)
  assert.equal(comfort(s, BOTS[2] as never), 3, "whoever has been beaten before")
  assert.equal(comfort(s, BOTS[3] as never), 0, "and nobody else")
  s.trail = ["classic:zizz:w", ...s.trail]
  assert.equal(comfort(s, n.bot), 0)
})
