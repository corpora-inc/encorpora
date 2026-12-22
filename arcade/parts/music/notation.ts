// The three small languages a score is written in. They are strings, so a tune
// reads as a line; a mistake in one throws at once, naming the place.

// ─── Phrases ─────────────────────────────────────────────────────────────────
//
//   "/2 0 1 2:4 | c0 . c2' 4~:2 0+3"
//
//   0 1 -2      a step of the scale: 0 the tonic, below 0 under it
//   c0 c1 c-1   a tone of the chord sounding: c0 its root, c1 the next up
//   0+3         together
//   .           a rest
//   :4          this long, in steps (else the last /n, else 1)
//   !  ?        an accent; a soft note, the first to go when it thins
//   ~           slid into from the note before
//   *           a quick note from the step above first
//   '           an octave up
//   /2          from here on, notes are 2 steps long
//   |           a bar line: checked, not heard

export type Pitch = { readonly of: "scale" | "chord"; readonly n: number; readonly up: number }
export type PhraseNote = { readonly at: number; readonly len: number; readonly pitches: readonly Pitch[]; readonly weight: -1 | 0 | 1; readonly slide: boolean; readonly grace: boolean }
export type Phrase = { readonly notes: readonly PhraseNote[]; readonly length: number; readonly bars: readonly number[] }

const TOKEN = /^((?:c?-?\d+)(?:'*)(?:\+c?-?\d+'*)*|\.)([!?~*]*)(?::(\d+(?:\.\d+)?)(?:\/(\d+))?)?$/
const phrases = new Map<string, Phrase>()

export function phrase(text: string): Phrase {
  const had = phrases.get(text)
  if (had) return had
  const notes: PhraseNote[] = []
  const bars: number[] = []
  let at = 0
  let unit = 1
  for (const token of text.split(/\s+/)) {
    if (token === "") continue
    if (token === "|") {
      bars.push(at)
      continue
    }
    if (/^\/\d+(\.\d+)?$/.test(token)) {
      unit = Number(token.slice(1))
      continue
    }
    const m = TOKEN.exec(token)
    if (!m) throw new Error(`notation: "${token}" in "${text}" is not a note`)
    const [, what, marks = "", whole, part] = m as unknown as [string, string, string, string?, string?]
    const len = whole === undefined ? unit : Number(whole) / Number(part ?? 1)
    if (what !== ".") {
      const pitches = what.split("+").map((p): Pitch => {
        const up = (p.match(/'/g) ?? []).length
        const plain = p.replaceAll("'", "")
        return plain.startsWith("c") ? { of: "chord", n: Number(plain.slice(1)), up } : { of: "scale", n: Number(plain), up }
      })
      notes.push({ at, len, pitches, weight: marks.includes("!") ? 1 : marks.includes("?") ? -1 : 0, slide: marks.includes("~"), grace: marks.includes("*") })
    }
    at += len
  }
  if (at === 0) throw new Error("notation: an empty phrase")
  const made = { notes, length: at, bars }
  phrases.set(text, made)
  return made
}

// ─── Chords ──────────────────────────────────────────────────────────────────
//
//   "0 | 5^7 | 3^9 4sus | % | [0,3,7]/0"
//
//   0  5  -2    a chord on that step of the scale, in thirds (steps 0, 2, 4)
//   ^6 ^7 ^9    with that added
//   sus         the fourth in place of the third
//   o           only the fifth: open
//   [0,3,7]     these steps exactly: the way to write for a scale of five
//   /4          that step in the bass
//   |           the next bar; chords in one bar share it evenly
//   %           the bar before again

export type ChordName = { readonly steps: readonly number[]; readonly bass: number }

const CHORD = /^(?:(-?\d+)(sus|o)?(?:\^([679]))?|\[(-?\d+(?:,-?\d+)*)\])(?:\/(-?\d+))?$/

export function chords(text: string): readonly (readonly ChordName[])[] {
  const out: ChordName[][] = []
  for (const bar of text.split("|")) {
    const items = bar.trim().split(/\s+/)
    if (items.length === 1 && items[0] === "%") {
      const last = out.at(-1)
      if (!last) throw new Error(`notation: "%" with no bar before it in "${text}"`)
      out.push(last)
      continue
    }
    out.push(
      items.map((item) => {
        const m = CHORD.exec(item)
        if (!m) throw new Error(`notation: "${item}" in "${text}" is not a chord`)
        const [, root, kind, added, exact, bass] = m
        let steps: number[]
        if (exact !== undefined) steps = exact.split(",").map(Number)
        else {
          const r = Number(root)
          steps = kind === "sus" ? [r, r + 3, r + 4] : kind === "o" ? [r, r + 4] : [r, r + 2, r + 4]
          if (added === "6") steps.push(r + 5)
          if (added === "7") steps.push(r + 6)
          if (added === "9") steps.push(r + 6, r + 8)
        }
        return { steps, bass: bass === undefined ? (steps[0] as number) : Number(bass) }
      }),
    )
  }
  return out
}

// ─── Plans ───────────────────────────────────────────────────────────────────
//
// What becomes of the motifs: a tune's argument, in one line.
//
//   "call . call+2 reply' | ~call|call%+4 .. call*2"
//
//   call        the motif named "call", as written
//   +2  -1      moved up or down the scale: a sequence
//   ~call       upside down
//   <call       backwards
//   call*2      twice as slow; call*.5 twice as fast
//   call%       only its first half
//   call'       an answer: its last note goes home to the chord's root
//   call?       with ornaments
//   a|b         one or the other, by chance
//   .  ..       a bar's rest; two bars'
//   |           by itself: only for the eye

export type Move = { readonly motif: string; readonly up: number; readonly invert: boolean; readonly back: boolean; readonly stretch: number; readonly head: boolean; readonly answer: boolean; readonly ornament: boolean }
export type PlanItem = { readonly rest: number } | { readonly choices: readonly Move[] }

const MOVE = /^([~<]*)([a-z][a-zA-Z0-9_]*)((?:[+-]\d+|\*\d*\.?\d+|[%'?])*)$/

export function plan(text: string): readonly PlanItem[] {
  return text
    .split(/\s+/)
    .filter((t) => t !== "" && t !== "|")
    .map((token): PlanItem => {
      if (/^\.+$/.test(token)) return { rest: token.length }
      return {
        choices: token.split("|").map((one) => {
          const m = MOVE.exec(one)
          if (!m) throw new Error(`notation: "${one}" in "${text}" is not a move`)
          const [, before = "", motif = "", after = ""] = m
          return {
            motif,
            up: (after.match(/[+-]\d+/g) ?? []).reduce((sum, n) => sum + Number(n), 0),
            invert: before.includes("~"),
            back: before.includes("<"),
            stretch: Number(/\*(\d*\.?\d+)/.exec(after)?.[1] ?? 1),
            head: after.includes("%"),
            answer: after.includes("'"),
            ornament: after.includes("?"),
          }
        }),
      }
    })
}
