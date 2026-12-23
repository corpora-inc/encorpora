// Every line an owl may say, held against the table as it is said, over whole
// rounds at every place: what a line claims must be so.

import assert from "node:assert/strict"
import { test } from "node:test"

import { Rng } from "../../../../parts/rng/index.ts"
import { inManner, missed } from "../core/mind.ts"
import { OWLS, PLACES, sittingAt } from "../core/places.ts"
import { childMove, newRound } from "../core/round.ts"
import { DECK, isOwl, playable, powerOf, readMove, type State, topOf } from "../core/rules.ts"
import { type Said, speech } from "./speech.ts"
import { MANNERS, WORDS } from "./words.ts"

type Facts = { readonly line: Said["line"]; readonly owl: number; /** Of the one who speaks, after the move. */ readonly hand: readonly number[]; readonly child: number; readonly card: number | null; readonly named: number | null; readonly before: State; readonly got: number }
const rank = (f: Facts) => (f.card === null ? 0 : DECK.rankOf(f.card))
const suit = (f: Facts) => (f.card === null ? -1 : (f.named ?? DECK.suitOf(f.card)))
const holds = (f: Facts, is: (card: number) => boolean) => f.hand.some(is)
/** What the words of a line claim. The first that matches in each list has to be so; a line may match several. */
const CLAIMS: readonly (readonly [words: RegExp, so: (f: Facts) => boolean])[] = [
  [/\b(moons?|moonlight|night and stars|silver)\b/i, (f) => suit(f) === 0],
  [/\b(acorns?|nutty|nuts|oak|crunch|cup|winter)\b/i, (f) => suit(f) === 1],
  [/\b(feathers?|down it floats|drift|float|soft as down|so light|light as air)\b/i, (f) => suit(f) === 2 || f.line === "last" || f.line === "ball"],
  [/\b(mushrooms?|red|spots|dotty|dots)\b/i, (f) => suit(f) === 3],
  [/\b(little|tiny|small|itty|wee|teeny|fewer|too big|my size)\b/i, (f) => f.line !== "manner" || f.owl !== 0 || rank(f) <= 3],
  [/\b(evens?|two, four|two by two|splits|half|pairs of)\b/i, (f) => rank(f) > 0 && rank(f) % 2 === 0],
  [/\b(odd)\b/i, (f) => !holds(f, (c) => DECK.rankOf(c) % 2 === 1)],
  [/\b(big|heavy|great|thud|bang|clang|weight)\b/i, (f) => f.line !== "manner" || f.owl !== 5 || rank(f) >= 6],
  [/\b(same number|twins?|matching|number for number|like for like|two of a kind|number again|match and match|mirror)\b/i, (f) => rank(f) === DECK.rankOf(topOf(f.before))],
  [/\b(same again|let it stay|why change|no need to change|keep it so|as it was|same will do|stay)\b/i, (f) => suit(f) === f.before.suit],
  [/\b(change, change|something new|new wind|new one|swap|never the same|not that one again|blow it|away with)\b/i, (f) => suit(f) !== f.before.suit],
  [/\b(trick|show|watch this|ta-da|curtain|drum roll|abracadabra|what it does)\b/i, (f) => f.card !== null && powerOf(f.before.table, f.card) !== null],
  [/\b(owl|cousin|any one i like|eyes|wide awake|hoo knew)\b/i, (f) => f.line !== "eight" || rank(f) === 8],
  [/\b(i had one|there it was|missed it|under my wing|it was right here|peeked too late|didn't look)\b/i, (f) => f.line === "missed"],
  [/\b(four)\b/i, (f) => rank(f) <= 6],
]
/** What every line of a list says, whatever its words. */
const LISTS: Partial<Record<Said["line"], (f: Facts) => boolean>> = { last: (f) => f.hand.length === 1, yours: (f) => f.child === 1, gift: (f) => f.got === 2, eight: (f) => rank(f) === 8 }
/** Words that say how many or which: a line with one of them has a claim above, or is listed here as claiming nothing. */
const CLAIMING = /\b(one|two|three|four|five|no|none|not|all|every|only|last|first|odd|even|empty|never|always|same|new)\b/i
const IDLE = new Set(["Five... more...", "Not yet!", "One for me.", "One more.", "Another one.", "This one, please!", "Oh, that one!", "Next time!", "Not for me.", "Not my kind.", "I want another.", "Hmm, not that.", "Later, maybe.", "Something else...", "Not today.", "Moons, always.", "Off we go again!", "This one is nice.", "A matching one!", "Little ones first!", "Big ones first!", "Any one I like!"])

test("every line is true as it is said, over thousands of turns at every place, and no turn has an owl say two things", () => {
  const heard = new Map<string, number>()
  let turns = 0
  for (const place of PLACES.keys())
    for (let seed = 1; seed <= 120; seed++) {
      const sitting = sittingAt(place, seed % 2 ? 0 : 9, PLACES.length, seed)
      const round = newRound(sitting, seed * 31, 0)
      const rng = new Rng(seed)
      let passed: readonly number[] = []
      /** What each owl has said in the turn it is having. */
      let inTurn: string[] = []
      let seat = 0
      while (round.over === null) {
        const before = round.state
        if (before.seat !== seat || before.seat === 0) inTurn = []
        seat = before.seat
        const m = round.mine ? childMove(round, "middling", rng) : round.tick(9, 4)
        if (m === null) continue
        if (round.mine || before.seat === 0) if (!round.moves.includes(m) || before.seat === 0) round.play(m)
        const it = readMove(m)
        const mind = OWLS[sitting.owls[before.seat - 1] ?? -1]?.mind
        const now = missed(before, m) && before.seat !== 0
        const about = { passed: now, overlooked: before.seat !== 0 && it !== null && passed.includes(it.card), own: mind !== undefined && inManner(mind.habit, before, m) }
        passed = now ? playable(before) : []
        const s = round.state
        // "Again" is a turn of its own.
        const ended = !m.startsWith("take")
        // Said every time it may be, whatever the chance.
        for (const said of speech(s, s.happened, about, () => 0)) {
          turns += 1
          const owl = sitting.owls[said.seat - 1] as number
          const f: Facts = { line: said.line, owl, hand: s.hands[said.seat] ?? [], child: s.hands[0]?.length ?? 0, card: it?.card ?? null, named: it?.named ?? null, before, got: s.happened.flatMap((e) => (e.what === "take" && e.gift && e.seat === said.seat ? [e.cards.length] : [])).at(-1) ?? 0 }
          if (said.seat === before.seat && (said.line === "missed" || said.line === "wait" || said.line === "take")) inTurn.push(said.line)
          assert.ok(inTurn.length <= 1, `${inTurn.join(" then ")} in one turn`)
          assert.ok(LISTS[said.line]?.(f) ?? true, `${said.line} at ${PLACES[place]?.name}`)
          for (const line of said.line === "manner" ? (MANNERS[owl] as readonly string[]) : WORDS[said.line]) {
            heard.set(line, (heard.get(line) ?? 0) + 1)
            for (const [words, so] of CLAIMS) if (words.test(line)) assert.ok(so(f), `${OWLS[owl]?.name}, "${line}" at ${PLACES[place]?.name}, over ${it ? `${DECK.suitOf(it.card)}-${DECK.rankOf(it.card)}` : m}, holding ${f.hand.length}`)
          }
        }
        if (ended) inTurn = []
      }
    }
  assert.ok(turns > 5000, String(turns))
  // Nobody is left untried, and nothing that counts or excludes goes without a claim.
  for (const line of MANNERS.flat()) assert.ok(heard.has(line), `never said: ${line}`)
  const listed = new Set<string>(Object.keys(LISTS).flatMap((list) => WORDS[list as keyof typeof WORDS]))
  assert.deepEqual([...heard.keys()].filter((line) => CLAIMING.test(line) && !IDLE.has(line) && !listed.has(line) && !CLAIMS.some(([words]) => words.test(line))), [], "these claim something nobody has checked")
})

test("an owl that holds back says so once and shows it, after a take that says nothing", () => {
  const state = { hands: [[1], [2, 3]], seat: 1 } as unknown as State
  assert.deepEqual(speech(state, [{ what: "take", seat: 1, cards: [3], gift: false, turned: false, open: null }], { passed: true }, () => 0), [])
  assert.deepEqual(speech(state, [{ what: "keep", seat: 1 }], {}, () => 0), [{ seat: 1, line: "wait" }])
  assert.deepEqual(speech(state, [{ what: "lay", seat: 1, card: 4, mates: [], flock: [], named: null }], { overlooked: true, own: true }, () => 0), [{ seat: 1, line: "missed" }])
  assert.ok(isOwl(7))
})

test("no line names a place or its things: an owl says it wherever it visits", () => {
  for (const line of [...MANNERS.flat(), ...Object.values(WORDS).flat()]) assert.doesNotMatch(line, /\b(stump|hedge|jetty|meadow|forge|loft|hives?|cave|snowfield|bandstand|tower|bells?|here at|in the well)\b/i, line)
})
test("a dozen lines for each owl, no two owls with the same", () => {
  const all = MANNERS.flat()
  assert.equal(new Set(all).size, all.length)
  for (const list of MANNERS) assert.ok(list.length >= 12)
})
