// The harmony sounding: the tonic, the scale and the chord on it, each note in
// exact cents. Everything pitched asks a `Field`: the tune, the bass, and
// every sound the game makes.

import type { ChordName, Pitch } from "./notation.ts"
import { pureChord, type Scale, stepCents } from "./tuning.ts"

export type Field = {
  /** The tonic, in hertz. */
  readonly tonic: number
  readonly scale: Scale
  /** The chord's tones from its root up, within an octave: cents above the tonic, and which step of the scale each is. */
  readonly tones: readonly { readonly cents: number; readonly step: number }[]
  /** The bass, in cents above the tonic. */
  readonly bass: number
}

const mod = (n: number, m: number) => ((n % m) + m) % m

export function field(tonic: number, scale: Scale, chord: ChordName, pure: 5 | 7 | false): Field {
  const written = chord.steps.map((s) => stepCents(scale, s))
  const cents = pure === false ? written : pureChord(scale, chord.steps, pure)
  const root = cents[0] as number
  const tones = chord.steps
    .map((s, i) => ({ step: mod(s, scale.cents.length), cents: root + mod((cents[i] as number) - root, scale.period) }))
    .sort((a, b) => a.cents - b.cents)
  const made = { tonic, scale, tones, bass: 0 }
  return { ...made, bass: centsOf(made, { of: "scale", n: chord.bass, up: 0 }) }
}

/** A written pitch in this harmony, in cents above the tonic: a step of the scale that is in the chord is tuned as the chord has it. */
export function centsOf(f: Field, p: Pitch): number {
  if (p.of === "chord") {
    const n = f.tones.length
    return (f.tones[mod(p.n, n)] as { cents: number }).cents + (Math.floor(p.n / n) + p.up) * f.scale.period
  }
  const plain = stepCents(f.scale, p.n)
  const tone = f.tones.find((t) => t.step === mod(p.n, f.scale.cents.length))
  const at = tone ? tone.cents + Math.round((plain - tone.cents) / f.scale.period) * f.scale.period : plain
  return at + p.up * f.scale.period
}

/** The tone of the chord nearest to `cents`. */
export function nearestTone(f: Field, cents: number, only = f.tones): number {
  let best = Number.POSITIVE_INFINITY
  for (const t of only) {
    const at = t.cents + Math.round((cents - t.cents) / f.scale.period) * f.scale.period
    if (Math.abs(at - cents) < Math.abs(best - cents)) best = at
  }
  return best
}

export const hertz = (f: Field, cents: number): number => f.tonic * 2 ** (cents / 1200)

/**
 * A ladder of notes a sound may climb, within one octave from the tonic up.
 * "smooth" is the chord and the steps of the scale that do not grate on it:
 * none less than 140 cents above one of its tones, or less than 100 below.
 */
export function ladder(f: Field, on: "chord" | "smooth" | "scale"): readonly number[] {
  const { period } = f.scale
  const tones = f.tones.map((t) => mod(t.cents, period))
  const steps = f.scale.cents.map((_, n) => mod(centsOf(f, { of: "scale", n, up: 0 }), period))
  const kept =
    on === "scale"
      ? steps
      : on === "chord"
        ? tones
        : steps.filter((s) => tones.some((t) => Math.abs(t - s) < 1) || tones.every((t) => mod(s - t, period) >= 140 && mod(t - s, period) >= 100))
  return [...new Set(kept.map((c) => Math.round(c * 1e6) / 1e6))].sort((a, b) => a - b)
}
/** The n-th rung, in cents above the tonic; past the top it goes on an octave up. */
export function rung(rungs: readonly number[], n: number, period: number): number {
  return (rungs[mod(n, rungs.length)] as number) + Math.floor(n / rungs.length) * period
}
