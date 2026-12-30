// Systems beatlounge's corpus does not have yet. Each says where its numbers
// come from. No gamelan, kora or koto is tuned to a table: every maker tunes
// by ear, and each set is its own. These are good places to start.

import { centsFromRatio } from "./book/tuning.ts"
import { equalSteps, type Ratio, ratios, rotated, type Scale } from "./tuning.ts"

// ─── Gamelan ─────────────────────────────────────────────────────────────────

/** Five wide steps, none of them equal: 1/1 8/7 4/3 14/9 16/9. Bill Alves's just slendro for a gender barung ("Pleng", pages.hmc.edu/alves/pleng.html), steps close to 8/7 with two pure fifths. */
export const slendro: Scale = ratios("Slendro, just", [[1, 1], [8, 7], [4, 3], [14, 9], [16, 9]])
/** Seven uneven steps, the harmonics 12:13:14:17:18:19:21: the pelog of Lou Harrison's gamelan Si Betty (as given by Bill Alves, billalves.com/porgitaro/handeltuning.html). Pieces use five of the seven. */
export const pelog: Scale = ratios("Pelog, harmonics 12 to 21", [[1, 1], [13, 12], [7, 6], [17, 12], [3, 2], [19, 12], [7, 4]])
const some = (name: string, scale: Scale, steps: readonly number[]): Scale => ({ name, period: scale.period, cents: steps.map((s) => scale.cents[s] as number) })
/** The five tones 1 2 3 5 6 of `pelog`: calm, with a close second at the bottom. */
export const pelogBem: Scale = some("Pelog bem", pelog, [0, 1, 2, 4, 5])
/** The five tones 7 2 3 5 6, from 2: brighter, no semitone over the tonic. */
export const pelogBarang: Scale = (() => {
  const c = [1, 2, 4, 5, 6].map((s) => pelog.cents[s] as number)
  return { name: "Pelog barang, from 2", period: 1200, cents: c.map((x) => x - (c[0] as number)) }
})()

// ─── Africa ──────────────────────────────────────────────────────────────────

/** Five near-equal steps of 240 cents, as amadinda xylophones of southern Uganda come close to. */
export const fiveEqual: Scale = equalSteps(5)
/** Seven near-equal steps of 171 cents, as Chopi timbila, many balafons and Thai ranats come close to: no major, no minor. */
export const sevenEqual: Scale = equalSteps(7)
/** A mbira's seven in pure ratios with a neutral sixth: a composer's tuning, not a measured one. */
export const mbira: Scale = ratios("Mbira, after harmonics", [[1, 1], [9, 8], [11, 9], [4, 3], [3, 2], [18, 11], [16, 9]])

// ─── East Asia ───────────────────────────────────────────────────────────────

/** The five of China by thirds taken and given (sanfen sunyi): four pure fifths in a row. Gong, shang, jue, zhi, yu. */
export const wusheng: Scale = ratios("Wusheng (gong)", [[1, 1], [9, 8], [81, 64], [3, 2], [27, 16]])
/** The same five from another of them. */
export const zhi: Scale = rotated(wusheng, 3, "Wusheng (zhi)")
export const yu: Scale = rotated(wusheng, 4, "Wusheng (yu)")
export const shang: Scale = rotated(wusheng, 1, "Wusheng (shang)")
/** Koto tunings, by pure fifths: the narrow steps are 256/243. */
export const hirajoshi: Scale = ratios("Hirajoshi", [[1, 1], [9, 8], [32, 27], [3, 2], [128, 81]])
export const miyakoBushi: Scale = ratios("Miyako-bushi", [[1, 1], [256, 243], [4, 3], [3, 2], [128, 81]])
export const inSen: Scale = ratios("In-sen", [[1, 1], [256, 243], [4, 3], [3, 2], [16, 9]])
export const yo: Scale = ratios("Yo", [[1, 1], [9, 8], [4, 3], [3, 2], [27, 16]])
/** Okinawa: wide thirds and close seconds, bright as sand. */
export const ryukyu: Scale = ratios("Ryukyu", [[1, 1], [81, 64], [4, 3], [3, 2], [243, 128]])

// ─── Old Greece, and one string ──────────────────────────────────────────────

/** Archytas' diatonic: 28/27, 8/7, 9/8. A Phrygian with a step so narrow it aches. */
export const archytas: Scale = ratios("Archytas' diatonic", [[1, 1], [28, 27], [32, 27], [4, 3], [3, 2], [14, 9], [16, 9]])
/** Ptolemy's even diatonic: harmonics 9 to 12 twice. Neutral, open, near a maqam. */
export const ptolemyEven: Scale = ratios("Ptolemy's even diatonic", [[1, 1], [12, 11], [6, 5], [4, 3], [3, 2], [18, 11], [9, 5]])
/** The sevens: thirds of 7/6, sevenths of 7/4. Low, warm, fierce when loud. */
export const septimal: Scale = ratios("Septimal minor", [[1, 1], [9, 8], [7, 6], [4, 3], [3, 2], [14, 9], [7, 4]])
/** Harmonics 8 to 16: the scale a horn or a singing pipe has. */
export const overtone: Scale = ratios("Overtone", ([8, 9, 10, 11, 12, 13, 14, 15] as const).map((n): Ratio => [n, 8]))
/** Bohlen and Pierce's: 3/1 in place of the octave, chords 3:5:7. Nothing on Earth sounds like it. */
export const bohlenPierce: Scale = ratios("Bohlen-Pierce (lambda)", [[1, 1], [25, 21], [9, 7], [7, 5], [5, 3], [9, 5], [15, 7], [7, 3], [25, 9]], [3, 1])

/** An interval as cents, for a key change by ratio: `shift(9, 8)`. */
export const shift = (n: number, d: number): number => centsFromRatio(n, d)
