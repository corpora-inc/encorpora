// Numbers a child can read. Pearls grow huge, and that is half the fun, so a
// number is always short (1.2K, 3.4M) and never in scientific notation. Past
// the trillions the names are the springs' own.

/** Each step up is a thousand times the last. `short` fits a button; `long` is the word. */
export const NAMES: readonly { readonly short: string; readonly long: string }[] = [
  { short: "", long: "" },
  { short: "K", long: "thousand" },
  { short: "M", long: "million" },
  { short: "B", long: "billion" },
  { short: "T", long: "trillion" },
  { short: "Dr", long: "dragillion" },
  { short: "Sp", long: "splashillion" },
  { short: "Bu", long: "bubbillion" },
  { short: "Sc", long: "scalillion" },
  { short: "St", long: "steamillion" },
  { short: "Gy", long: "geysillion" },
  { short: "Pe", long: "pearlillion" },
  { short: "Mo", long: "moonillion" },
  { short: "Sr", long: "starillion" },
  { short: "Ga", long: "galaxillion" },
  { short: "Wo", long: "wowillion" },
  { short: "Bm", long: "boomillion" },
  { short: "Kz", long: "kazillion" },
  { short: "Gz", long: "gazillion" },
  { short: "Ze", long: "zillion-zillion" },
]

/** The step a number is shown at: 0 below a thousand. */
export function stepOf(n: number): number {
  if (!Number.isFinite(n) || n < 1000) return 0
  return Math.min(NAMES.length - 1, Math.floor(Math.log10(n) / 3 + 1e-9))
}

/**
 * A number short: three digits at most before the name (999, 1.2K, 34.5M,
 * 120Dr). Below 10, one decimal when asked for (a rate of 0.6 a second).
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
  // Past the last name the number before it is short too (1.5KZe): still short, never scientific.
  if (step === NAMES.length - 1 && value >= 1000) return `${short(value)}${(NAMES[step] as { short: string }).short}`
  // Round down, so a price never shows less than it is (a 999.9K price is not "1M").
  const digits = value >= 100 ? 0 : value >= 10 ? 1 : 2
  const scale = 10 ** digits
  value = Math.floor(value * scale + 1e-6) / scale
  let text = value.toFixed(digits)
  if (text.includes(".")) text = text.replace(/0+$/, "").replace(/\.$/, "")
  return `${text}${(NAMES[step] as { short: string }).short}`
}

/** The name of a number's size, for the big counter ("million", "splashillion"), or "" below a thousand. */
export function sizeWord(n: number): string {
  return (NAMES[stepOf(n)] as { long: string }).long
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
