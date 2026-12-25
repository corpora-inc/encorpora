// The words: many of each, none back until the rest are seen, and what a
// result says is true.

import assert from "node:assert/strict"
import { test } from "node:test"

import { Dealer, isClose, PILES, type Pile, resultLine } from "./lines.ts"

test("a dozen or more of each, short, and all different", () => {
  for (const [name, lines] of Object.entries(PILES)) {
    assert.ok(lines.length >= 12, `${name}: ${lines.length}`)
    assert.equal(new Set(lines).size, lines.length, name)
    for (const l of lines) assert.ok(l.length <= 21, `${name}: "${l}"`)
  }
})

test("a line is not said again until the others have been", () => {
  const d = new Dealer(5)
  for (const pile of Object.keys(PILES) as Pile[]) {
    const n = PILES[pile].length
    let last = ""
    for (let round = 0; round < 4; round++) {
      const said = Array.from({ length: n }, () => d.draw(pile))
      assert.equal(new Set(said).size, n, pile)
      assert.notEqual(said[0], last, pile)
      last = said[n - 1] as string
    }
  }
})

test("a result is close only when it was", () => {
  const base = { won: false, place: 2, of: 2, friend: null }
  assert.equal(resultLine({ ...base, mine: 7, rival: 104 }, "boss").pile, "lost")
  assert.equal(resultLine({ ...base, mine: 95, rival: 104 }, "boss").pile, "close")
  assert.equal(resultLine({ ...base, mine: 12, rival: 40 }, "buddies").pile, "lost")
  assert.equal(resultLine({ ...base, of: 5, mine: 9, rival: 10 }, "scramble").pile, "hair", "one jelly is said only of one jelly")
  assert.equal(resultLine({ ...base, of: 5, mine: 50, rival: 60 }, "scramble").pile, "close")
  assert.equal(resultLine({ ...base, of: 5, mine: 0, rival: 0 }, "splash").pile, "closeSplash", "jellies do not decide Splash Out")
  assert.equal(resultLine({ ...base, of: 5, mine: 9, rival: 30 }, "scramble").place, "2nd")
  assert.equal(resultLine({ ...base, place: 4, of: 5, mine: 0, rival: 0 }, "splash").pile, "lost")
  assert.equal(resultLine({ ...base, won: true, place: 1, mine: 9, rival: 3 }, "splash", true).pile, "wonSplash")
  assert.equal(resultLine({ ...base, won: true, place: 1, mine: 9, rival: 3 }, "splash").pile, "wonFirst", "others were still on")
  for (const mode of ["boss", "buddies"] as const) assert.equal(resultLine({ ...base, mine: 20, rival: 20 }, mode).pile, "tie", `${mode}: a tie is not a jelly short`)
  assert.equal(resultLine({ ...base, of: 5, mine: 20, rival: 20 }, "scramble").pile, "level", "level towers, and somebody else has the round: no tie, and why")
  assert.ok(isClose(3, 5) && !isClose(3, 9))
})

/** What must be so for a line on the card to be true. A line that is not here has not been read. */
type Round = { won: boolean; place: number; of: number; mine: number; rival: number; mode: "scramble" | "buddies" | "boss" | "splash"; alone: boolean }
const CLAIMS: readonly { readonly so: (r: Round) => boolean; readonly lines: readonly string[] }[] = [
  { so: (r) => r.won, lines: ["You won!", "Winner!", "First place!", "You did it!", "You came first!", "First at the bell!", "The win is yours!", "Champion paws!", "Number one!", "You take it!", "A win for you!", "Hooray for you!", "Jelly champ!", "Wobbly winner!", "Best in the bowl!", "On top!", "Tower power!", "What a tower!"] },
  { so: (r) => r.won && r.mode !== "splash" && r.mine > r.rival, lines: ["Top tower!", "Tallest of all!"] },
  { so: (r) => r.won && r.mode === "buddies", lines: ["Your team won!", "Team jam!", "What a team!", "You all won!", "Better together!", "Team tower!", "High paws!", "Team winners!", "Buddies win!", "Jam squad!", "Three cheers!", "Great teamwork!"] },
  { so: (r) => r.won && r.mode === "boss" && r.mine > r.rival, lines: ["Big Wob is beaten!", "You beat the giant!", "Taller than Wob!", "Giant toppled!", "Wob went wobble!", "Too tall for Wob!", "You out-wobbled Wob!", "Wob tips his tray!", "Giant win!", "Down came Wob!", "A giant of a win!", "Wob says wow!"] },
  { so: (r) => r.won && r.mode === "splash" && r.alone, lines: ["Last one on!", "Still standing!", "Nobody left but you!", "Last paws standing!", "You outlasted all!", "All alone up here!", "All in but you!", "One left: you!", "They all fell!", "You stayed on!", "The last of them all!", "Only you!"] },
  { so: (r) => !r.won && r.mode === "scramble" && r.mine === r.rival, lines: ["Bopping decided it!", "Down to the bopping!", "More bopping took it!", "Bopping won it!", "Jelly for jelly!", "Not a jelly in it!", "Just as tall!", "As tall as the top!", "Level with the top!", "As high as first!", "All even at the bell!", "Level at the top!"] },
  { so: (r) => !r.won && (r.mode === "buddies" || r.mode === "boss") && r.mine === r.rival, lines: ["A tie!", "Dead level!", "Same height!", "Even towers!", "All square!", "Just the same!", "Neck and neck!", "Side by side!", "Level at the bell!", "A perfect tie!", "Matched!", "Equal jellies!"] },
  { so: (r) => !r.won && r.mode !== "splash" && r.rival - r.mine === 1, lines: ["Just a jelly short!", "By a whisker!", "One jelly!", "One tiny jelly!", "So, so close!", "By a crumb!", "A single jelly!", "By a wobble!", "Photo finish!", "One jelly in it!", "By a hair!", "That close!"] },
  { so: (r) => !r.won && (r.mode === "splash" ? r.place === 2 : isClose(r.mine, r.rival)), lines: ["So close!", "Nearly!", "So near!", "Almost had it!", "What a finish!", "Ooh, close one!", "Near thing!", "Not far off!", "Very near!", "Right up there!", "Close behind!", "Down to the bell!"] },
  { so: (r) => !r.won && r.place === 2, lines: ["Just one ahead!", "Only one beat you!", "Second to one!", "One place away!", "Next to the top!"] },
  { so: () => true, lines: PILES.lost },
]

test("a title is said only when it is true: every line against every way a round can end", () => {
  const said = new Set<string>()
  for (const mode of ["scramble", "buddies", "boss", "splash"] as const) {
    for (const of of mode === "splash" || mode === "scramble" ? [3, 5, 8] : [2]) {
      for (let place = 1; place <= of; place++) {
        for (const mine of [0, 2, 9, 19, 20, 50, 104]) {
          for (const rival of [0, 1, 3, 10, 20, 21, 60, 104]) {
            for (const alone of mode === "splash" && place === 1 ? [true, false] : [false]) {
              // Only what can happen: outside Splash Out the towers decide the place (level ones by bonks).
              if (mode !== "splash" && (place === 1 ? mine < rival : mine > rival)) continue
              const won = place === 1 && !(mode === "buddies" && mine === rival) && !(mode === "boss" && mine === rival)
              const r: Round = { won, place: won ? 1 : Math.max(2, place), of, mine, rival, mode, alone }
              const { pile, place: badge } = resultLine({ ...r, friend: null }, mode, alone)
              assert.ok(pile)
              for (const line of PILES[pile]) {
                said.add(line)
                const claim = CLAIMS.filter((c) => c.lines.includes(line))
                assert.ok(claim.length > 0, `"${line}" (${pile}) has not been read: add it to CLAIMS`)
                assert.ok(claim.some((c) => c.so(r)), `"${line}" (${pile}) at ${JSON.stringify(r)}`)
                if (won) assert.doesNotMatch(line, /\b(not|nearly|almost|short|lost|next|close)\b/i, `"${line}" to a child who won`)
              }
              if (mode === "splash" || mode === "scramble") assert.match(badge ?? "", new RegExp(`^${r.place}(st|nd|rd|th)$`))
            }
          }
        }
      }
    }
  }
  for (const c of CLAIMS) for (const line of c.lines) assert.ok(said.has(line), `"${line}" is in no pile: take it out of CLAIMS`)
})
