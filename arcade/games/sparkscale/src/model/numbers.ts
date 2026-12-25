// Numbers a child can read. Pearls grow huge, and that is half the fun, so a
// number is always short and never in scientific notation: 1.2K, 34M, 5.6B,
// 7T, and past the trillions words a child can say and put in order, each a
// thousand times the last: Pond, Lake, Sea, Ocean, World, Sun, Galaxy,
// Universe, and round again with a star and which round it is: Pond ★1 is a
// thousand Universes, Pond ★2 a thousand Universe ★1. More stars is more, at
// a glance, and with as many the word says which. The Dragon Book shows the ladder.

/** Each step up is a thousand times the last. `short` is what a number shows; `long` is the word for the ladder. */
export const NAMES: readonly { readonly short: string; readonly long: string }[] = [
  { short: "", long: "" },
  { short: "K", long: "thousand" },
  { short: "M", long: "million" },
  { short: "B", long: "billion" },
  { short: "T", long: "trillion" },
  { short: " Pond", long: "Pond" },
  { short: " Lake", long: "Lake" },
  { short: " Sea", long: "Sea" },
  { short: " Ocean", long: "Ocean" },
  { short: " World", long: "World" },
  { short: " Sun", long: "Sun" },
  { short: " Galaxy", long: "Galaxy" },
  { short: " Universe", long: "Universe" },
]

/** The step a number is shown at: 0 below a thousand. */
export function stepOf(n: number): number {
  if (!Number.isFinite(n) || n < 1000) return 0
  return Math.floor(Math.log10(n) / 3 + 1e-9)
}

/** The words that come round again past Universe, each round with a star more: Pond ★1 is a thousand Universes. */
const ROUND = NAMES.slice(5)

/** The name of a step: K, M, B, T, Pond … Universe, then Pond ★1 … Universe ★1, Pond ★2 and on. */
export function nameAt(step: number): { readonly short: string; readonly long: string } {
  const named = NAMES[step]
  if (named) return named
  const k = step - 5
  const word = ROUND[k % ROUND.length] as { long: string }
  const stars = `\u00a0★${Math.floor(k / ROUND.length)}`
  return { short: ` ${word.long}${stars}`, long: `${word.long}${stars}` }
}

/**
 * A number short: three digits at most before the name (999, 1.2K, 34.5M,
 * 120 Lake, 408 Pond ★6). Below 10, one decimal when asked for (a rate of 0.6 a second).
 */
export function short(n: number, decimals = false): string {
  if (!Number.isFinite(n)) return n > 0 ? "lots" : "0"
  if (n < 0) return `-${short(-n, decimals)}`
  if (n < 1000) {
    if (decimals && n < 10 && n > 0 && Math.round(n) !== n) return (Math.floor(n * 10) / 10).toFixed(1)
    return String(Math.floor(n))
  }
  const step = stepOf(n)
  let value = n / 1000 ** step
  // Round down, so a price never shows less than it is (a 999.9K price is not "1M").
  const digits = value >= 100 ? 0 : value >= 10 ? 1 : 2
  const scale = 10 ** digits
  value = Math.floor(value * scale + 1e-6) / scale
  let text = value.toFixed(digits)
  if (text.includes(".")) text = text.replace(/0+$/, "").replace(/\.$/, "")
  return `${text}${nameAt(step).short}`
}

/** The name of a number's size ("million", "Lake"), or "" below a thousand. */
export function sizeWord(n: number): string {
  return nameAt(stepOf(n)).long
}

/** Seconds as a child reads them: "40s", "3 min", "2 h 10 min". */
export function duration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds))
  if (s < 60) return `${s}s`
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min`
  const h = Math.floor(m / 60)
  const rest = m % 60
  return rest === 0 ? `${h} h` : `${h} h ${rest} min`
}
