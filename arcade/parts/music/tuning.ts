// Pitch by ratio. The math (ratio to cents to hertz, just and Pythagorean
// steps) is beatlounge's (`book/tuning.ts`); here are the temperaments and
// systems it does not have yet, and the thing a fixed tuning cannot do:
// chords that stay pure as the harmony moves (`pureChord`).

import type { BookMode } from "./book/modes.ts"
import { CENTS_PER_OCTAVE, centsFromRatio, equal12, just, pythagorean, type TuningSystem } from "./book/tuning.ts"

export { centsFromRatio, centsToRatio, freqFromCents, PYTHAGOREAN_COMMA, SYNTONIC_COMMA } from "./book/tuning.ts"

/** The steps of one octave (or of `period`, where a system repeats at something else), in cents above the tonic. */
export type Scale = { readonly name: string; readonly cents: readonly number[]; readonly period: number }

export type Ratio = readonly [number, number]

/** A temperament: the cents of each of the twelve semitones. */
export type Temperament = { readonly name: string; readonly semitone: (n: number) => number }

const fromBook = (t: TuningSystem): Temperament => ({ name: t.label, semitone: (n) => t.degreeToCents(n) })
const twelve = (name: string, cents: readonly number[]): Temperament => ({
  name,
  semitone: (n) => (cents[((n % 12) + 12) % 12] as number) + Math.floor(n / 12) * CENTS_PER_OCTAVE,
})
/** Twelve notes made by a chain of fifths, each narrowed by its own amount: `narrow[i]` is the fifth from the i-th note of C G D A E B F# C# G# D# A# F. */
function fifths(name: string, narrow: readonly number[]): Temperament {
  const cents = new Array<number>(12).fill(0)
  let at = 0
  for (let i = 0; i < 11; i++) {
    at += centsFromRatio(3, 2) - (narrow[i] as number)
    cents[((i + 1) * 7) % 12] = ((at % 1200) + 1200) % 1200
  }
  return twelve(name, cents)
}

export const EQUAL = fromBook(equal12)
/** Pure fifths: open, bright, wide thirds (81/64). Melody and power. */
export const PYTHAGOREAN = fromBook(pythagorean)
/** Small whole numbers to the 5: thirds that lock (5/4). Slow chords. */
export const JUST = fromBook(just)

/** Quarter-comma meantone: pure major thirds, fifths narrowed by a quarter of the syntonic comma. Sweet and old; E-flat to G-sharp howls. */
export const MEANTONE: Temperament = (() => {
  const fifth = centsFromRatio(5) / 4
  // E flat to G sharp round the chain: -3 to +8 fifths.
  const cents = new Array<number>(12).fill(0)
  for (let k = -3; k <= 8; k++) cents[((k * 7) % 12 + 12) % 12] = (((k * fifth) % 1200) + 1200) % 1200
  return twelve("Quarter-comma meantone", cents)
})()
const comma = centsFromRatio(531441, 524288)
/** Werckmeister's third: four fifths take a quarter of the comma each. Every key usable, each with a color of its own. */
export const WERCKMEISTER = fifths("Werckmeister III", [comma / 4, comma / 4, comma / 4, 0, 0, comma / 4, 0, 0, 0, 0, 0])
/** Vallotti: six fifths from F to B take a sixth each. Gentler than Werckmeister. */
export const VALLOTTI = fifths("Vallotti", [comma / 6, comma / 6, comma / 6, comma / 6, comma / 6, 0, 0, 0, 0, 0, 0])

/** A mode from the book in a temperament. Its steps must be semitones: a maqam already has its own cents, so give it to `asWritten`. */
export function tuned(mode: BookMode, by: Temperament): Scale {
  const off = mode.cents.find((c) => c % 100 !== 0)
  if (off !== undefined) throw new Error(`tuning: ${mode.id} has a step at ${off} cents, which no temperament of twelve has: use asWritten`)
  return { name: `${mode.name}, ${by.name}`, cents: mode.cents.map((c) => by.semitone(c / 100)), period: 1200 }
}
/** A mode exactly as the book has it: maqam, makam, dastgah. */
export const asWritten = (mode: BookMode): Scale => ({ name: mode.name, cents: mode.cents, period: 1200 })
/** A thaat or raga scale in its shruti: the ratios the book gives each svara. */
export function inShruti(mode: BookMode): Scale {
  if (!mode.just) throw new Error(`tuning: the book has no ratios for ${mode.id}`)
  return { name: `${mode.name}, shruti`, cents: mode.just.map(([n, d]) => centsFromRatio(n, d)), period: 1200 }
}
/** A scale of your own from ratios. `period`: what it repeats at, 2/1 if left out. */
export function ratios(name: string, list: readonly Ratio[], period: Ratio = [2, 1]): Scale {
  const cents = list.map(([n, d]) => centsFromRatio(n, d))
  if (cents[0] !== 0) throw new Error(`tuning: ${name} must start at 1/1`)
  if (cents.some((c, i) => i > 0 && c <= (cents[i - 1] as number))) throw new Error(`tuning: ${name} must go up`)
  return { name, cents, period: centsFromRatio(period[0], period[1]) }
}
/** Harmonics `from` to twice that, less one: the notes of one long string. */
export const harmonics = (from: number): Scale => ratios(`Harmonics ${from} to ${from * 2}`, Array.from({ length: from }, (_, i) => [from + i, from] as const))
/** `n` equal steps to the octave, or some of them. */
export const equalSteps = (n: number, steps: readonly number[] = Array.from({ length: n }, (_, i) => i)): Scale => ({ name: `${n} equal steps`, cents: steps.map((s) => (s * 1200) / n), period: 1200 })
/** The same steps from another of them: a mode of a scale. */
export function rotated(scale: Scale, by: number, name = `${scale.name}, from step ${by}`): Scale {
  const base = stepCents(scale, by)
  return { name, cents: scale.cents.map((_, i) => stepCents(scale, by + i) - base), period: scale.period }
}

/** Cents above the tonic of any step: 0 the tonic, one past the last is the octave, below 0 goes down. */
export function stepCents(scale: Scale, step: number): number {
  const n = scale.cents.length
  return (scale.cents[((step % n) + n) % n] as number) + Math.floor(step / n) * scale.period
}

// ─── Chords that stay pure ───────────────────────────────────────────────────

/** The intervals a chord may be made of, by how high a prime they reach. */
const PURE: Readonly<Record<5 | 7, readonly Ratio[]>> = {
  5: [[1, 1], [16, 15], [9, 8], [6, 5], [5, 4], [4, 3], [45, 32], [3, 2], [8, 5], [5, 3], [16, 9], [9, 5], [15, 8]],
  7: [[1, 1], [16, 15], [9, 8], [7, 6], [6, 5], [5, 4], [9, 7], [4, 3], [7, 5], [3, 2], [8, 5], [5, 3], [7, 4], [16, 9], [9, 5], [15, 8]],
}
const TABLE = { 5: PURE[5].map(([n, d]) => centsFromRatio(n, d)), 7: PURE[7].map(([n, d]) => centsFromRatio(n, d)) }

/**
 * A chord's notes, in cents above the tonic, tuned to each other and not to
 * the scale: each is the nearest pure interval over the root, and then the
 * whole chord is moved so that as many of its notes as can be stay where the
 * scale has them (the middle one of the differences). In C major, D minor's
 * root comes down a comma to 10/9, so that F and A are the F and A already
 * sounding. The scale itself never moves, so the key never drifts.
 *
 * `steps`: the chord as steps of the scale, root first.
 */
export function pureChord(scale: Scale, steps: readonly number[], limit: 5 | 7): number[] {
  const written = steps.map((s) => stepCents(scale, s))
  const root = written[0] as number
  const folded = written.map((c) => c - root - Math.floor((c - root + 20) / 1200) * 1200)
  // Over a major third the ear takes a minor seventh for the seventh harmonic: 4:5:6:7.
  const sweet = limit === 7 && folded.some((c) => Math.abs(c - centsFromRatio(5, 4)) < 25)
  const pure = written.map((c, i) => {
    const within = folded[i] as number
    const octave = c - root - within
    if (sweet && within > 940 && within < 1030) return centsFromRatio(7, 4) + octave
    let best = 0
    for (const t of TABLE[limit]) if (Math.abs(t - within) < Math.abs(best - within)) best = t
    // Nothing pure is near: a scale of another world. Leave the note alone.
    return (Math.abs(best - within) > 36 ? within : best) + octave
  })
  const moved = written.map((c, i) => c - root - (pure[i] as number)).sort((a, b) => a - b)
  const shift = moved[Math.floor((moved.length - 1) / 2)] as number
  return pure.map((p) => root + shift + p)
}

// ─── How smooth ──────────────────────────────────────────────────────────────

/**
 * How rough two tones are together, by Plomp and Levelt's curve in Sethares'
 * form, each with `partials` harmonics falling by `fall`. 0 is smooth. Used to
 * judge a score, never while playing.
 */
export function roughness(freqs: readonly number[], partials = 6, fall = 0.84): number {
  const all: [number, number][] = []
  for (const f of freqs) for (let k = 1; k <= partials; k++) all.push([f * k, fall ** (k - 1)])
  all.sort((a, b) => a[0] - b[0])
  let sum = 0
  for (let i = 0; i < all.length; i++) {
    const [f1, a1] = all[i] as [number, number]
    for (let j = i + 1; j < all.length; j++) {
      const [f2, a2] = all[j] as [number, number]
      const x = (0.24 / (0.0207 * f1 + 18.96)) * (f2 - f1)
      if (x > 4) break
      sum += Math.min(a1, a2) * (Math.exp(-3.51 * x) - Math.exp(-5.75 * x))
    }
  }
  return sum
}
