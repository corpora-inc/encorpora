// Instruments, made from how things ring. A voice is computed once per few
// notes of its range, as a short recording made here by arithmetic, and then
// played back at the exact pitch. So a string can have thirty partials with
// two ways of dying each, and a playing note still costs the device four
// nodes; and no recording is shipped.
//
//   `string`   plucked: harp, koto, kora, oud, guitar, a sitar's buzz
//   `struck`   bars, tines, gongs, bells: their own partials, true to the metal or wood
//   `fm`       electric pianos and glassy bells
//   `air`      bowed, blown, sung, or only wind and sea: a sound with breadth and no edge
//   `skin`     drums with a pitch, and the strokes of a hand
//   `shaken`   seeds, sand, jingles
//   `drip`     a drop of water, a bubble
//
// There is no default instrument. Every maker takes the numbers that make it
// this one and no other.

import { Rng } from "../rng/index.ts"

/** The rate voices are computed at: nothing over 15 kHz matters to a tablet's speaker, and it is a third less to compute and keep. */
export const RATE = 32_000

export type Recorded = Float32Array<ArrayBuffer>[]
/** Work in slices: `yield` often, so that a slow device never drops a frame for it. */
export type Making = Generator<undefined, Recorded>

export type Playing = {
  /** Seconds to full. */
  readonly attack?: number
  /** Seconds to nothing once the note is let go. */
  readonly release?: number
  /** Left to ring past the note's length. */
  readonly ring?: boolean
  /** How open it is when struck hard, as a multiple of the note's pitch; softer is darker. Left out: always open. */
  readonly bright?: number
  /** How much goes to the room, and to the echo, 0 to 1. */
  readonly room?: number
  readonly echo?: number
  readonly vibrato?: { readonly rate: number; readonly cents: number; readonly after: number }
  /** Seconds a slid note takes. 0.09 if left out. */
  readonly glide?: number
}
export type Patch = Playing & {
  readonly make: (freq: number, take: number) => Making
  /** Semitones each recording serves; 0: one pitch, `tune`. */
  readonly zone: number
  readonly tune: number
  /** Recordings of each, taken in turn, so that a repeated note is not the same one. */
  readonly takes: number
  readonly loop: boolean
}

const TAU = Math.PI * 2
const seedOf = (freq: number, take: number, salt: number) => new Rng((Math.round(freq * 64) * 7919 + take * 104729 + salt) >>> 0)

// ─── The ringing of a thing ──────────────────────────────────────────────────

type Ring = { readonly hz: number; readonly level: number; /** Seconds to fall 60 dB. */ readonly t60: number; /** Seconds it takes to come up. */ readonly bloom?: number; readonly phase?: number }

/** Adds decaying sines into `out`, each by a two-step recursion: exact pitch, no table, three multiplies a sample. */
function* ring(out: Float32Array, rings: readonly Ring[]): Generator<undefined, void> {
  let work = 0
  for (const r of rings) {
    if (r.hz > RATE * 0.46 || r.level === 0) continue
    // A bloom is one decay less a quicker one.
    for (const [t60, level] of r.bloom ? [[r.t60, r.level], [(r.bloom * r.t60) / (r.bloom + r.t60), -r.level]] : [[r.t60, r.level]]) {
      const w = (TAU * r.hz) / RATE
      const d = 10 ** (-3 / ((t60 as number) * RATE))
      const a = 2 * d * Math.cos(w)
      const b = -d * d
      const phase = r.phase ?? 0
      let y2 = (level as number) * Math.sin(phase - w) / d
      let y1 = (level as number) * Math.sin(phase)
      const n = Math.min(out.length, Math.ceil((t60 as number) * RATE * 1.25))
      out[0] = (out[0] as number) + y1
      for (let i = 1; i < n; i++) {
        const y = a * y1 + b * y2
        y2 = y1
        y1 = y
        out[i] = (out[i] as number) + y
      }
      work += n
      if (work > 24_000) {
        work = 0
        yield
      }
    }
  }
}

/** A puff of noise round `hz`, gone in `ms`: what the thing was struck with. */
function knock(out: Float32Array, rng: Rng, hz: number, ms: number, level: number, q = 0.7): void {
  const n = Math.min(out.length, Math.ceil((ms / 1000) * RATE * 7))
  const w = (TAU * Math.min(hz, RATE * 0.45)) / RATE
  const alpha = Math.sin(w) / (2 * q)
  const a0 = 1 + alpha
  let x1 = 0
  let x2 = 0
  let y1 = 0
  let y2 = 0
  const fall = Math.exp(-1 / ((ms / 1000) * RATE))
  let e = level * 3
  for (let i = 0; i < n; i++) {
    const x = (rng.next() * 2 - 1) * e * Math.min(1, i / 12)
    e *= fall
    const y = (alpha * (x - x2) + 2 * Math.cos(w) * y1 - (1 - alpha) * y2) / a0
    x2 = x1
    x1 = x
    y2 = y1
    y1 = y
    out[i] = (out[i] as number) + y
  }
}

/** Every voice at one loudness, so a score's levels mean the same whatever plays. Low sounds are measured as an ear or a small speaker takes them. */
function finish(channels: Recorded, loop: boolean): Recorded {
  let loudest = 1e-9
  let peak = 1e-9
  const size = Math.round(RATE * 0.05)
  for (const c of channels) {
    let hp = 0
    let before = 0
    let sum = 0
    for (let i = 0; i < c.length; i++) {
      const x = c[i] as number
      hp = 0.965 * (hp + x - before)
      before = x
      sum += hp * hp
      peak = Math.max(peak, Math.abs(x))
      if ((i + 1) % size === 0) {
        loudest = Math.max(loudest, sum / size)
        sum = 0
      }
    }
    loudest = Math.max(loudest, sum / size)
  }
  const gain = Math.min(0.16 / Math.sqrt(loudest), 0.95 / peak)
  for (const c of channels) {
    for (let i = 0; i < c.length; i++) c[i] = (c[i] as number) * gain
    if (loop) continue
    const start = Math.min(c.length, 20)
    for (let i = 0; i < start; i++) c[i] = ((c[i] as number) * i) / start
    const tail = Math.min(c.length, Math.round(RATE * 0.03))
    for (let i = 0; i < tail; i++) c[c.length - 1 - i] = ((c[c.length - 1 - i] as number) * i) / tail
  }
  return channels
}

const seconds = (s: number) => new Float32Array(Math.max(64, Math.ceil(s * RATE)))

/** The wood or gourd behind it: resonances as [hertz, sharpness, how much]. */
export type Body = readonly (readonly [number, number, number])[]
const throughBody = (body: Body, hz: number): number => body.reduce((sum, [f, q, g]) => sum + g / (1 + ((hz / f - f / hz) * q) ** 2), 1)

// ─── Plucked ─────────────────────────────────────────────────────────────────

export type StringSpec = Playing & {
  /** Where it is plucked, as a share of its length: 0.5 round and hollow, 0.1 thin and bright. */
  readonly at: number
  /** What it is plucked with: 0 a soft thumb, 1 a pick. */
  readonly edge: number
  /** Seconds the lowest partial of an A3 rings; higher strings ring less. */
  readonly sustain: number
  /** How much faster the high partials go: 0.1 wire, 1 gut. */
  readonly gut: number
  /** Stiffness: how sharp the high partials run. 0.00005 a harp, 0.0008 a thick wire. */
  readonly stiff: number
  readonly body: Body
  /** The bridge of a sitar or tanpura: the high partials bloom one after another, a slow bright sweep. Seconds. */
  readonly buzz?: number
}
/** A plucked string: each partial with its own strength from where it was plucked, its own pitch from the stiffness, and two decays, as a real string moves in two planes. */
export function string(s: StringSpec): Patch {
  return {
    ...playing(s, { bright: 14, release: 0.18, attack: 0.001 }),
    zone: 4,
    tune: 220,
    takes: 1,
    loop: false,
    *make(freq, take) {
      const rng = seedOf(freq, take, 11)
      const long = s.sustain * (220 / freq) ** 0.55
      const out = seconds(Math.min(4.5, long * 1.1))
      const rings: Ring[] = []
      const count = Math.min(38, Math.floor((RATE * 0.45) / freq))
      for (let n = 1; n <= count; n++) {
        const hz = freq * n * Math.sqrt((1 + s.stiff * n * n) / (1 + s.stiff))
        const level = (Math.abs(Math.sin(Math.PI * n * s.at)) + 0.03) / n ** (1.9 - 0.9 * s.edge) * throughBody(s.body, hz) * (0.85 + rng.next() * 0.3)
        const t60 = long / (1 + s.gut * 0.35 * (n - 1) + 0.02 * s.gut * (n - 1) ** 2)
        const bloom = s.buzz === undefined || n < 3 ? undefined : s.buzz * (0.15 + (n % 9) / 9)
        const phase = rng.range(-0.2, 0.2)
        rings.push({ hz, level: level * 0.7, t60, phase, ...(bloom === undefined ? {} : { bloom }) })
        if (n <= 12) rings.push({ hz: hz * (1 + rng.range(0.0002, 0.0007)), level: level * 0.5, t60: t60 * 0.35, phase })
      }
      yield* ring(out, rings)
      knock(out, rng, Math.min(6000, freq * 7), 2 + 3 * (1 - s.edge), 0.05 + 0.1 * s.edge)
      return finish([out], false)
    },
  }
}

// ─── Struck ──────────────────────────────────────────────────────────────────

export type StruckSpec = Playing & {
  /** What it rings with: [times the note, level, seconds to fall 60 dB]. */
  readonly rings: readonly (readonly [number, number, number])[]
  /** The pitch those seconds are for. Higher ones ring shorter. */
  readonly around: number
  /** The beater: where its noise is (hertz), how long (ms), how much. */
  readonly beater: readonly [number, number, number]
  /** Two of each, tuned this many hertz apart, so that they beat: a gamelan's ombak, a chorus of tines. */
  readonly pair?: number
  /** Each bar's overtones are its own, by up to this many cents: no two were cast alike. */
  readonly rough?: number
  /** Something rattles with it: a balafon's membrane, a mbira's shells. 0 to 1. */
  readonly rattle?: number
  /** Pushed until it warms: adds harmonics, so a low note is heard on a small speaker. 0 to 1. */
  readonly drive?: number
  readonly body?: Body
  /** One pitch only: a block, a bell, a clave. */
  readonly fixed?: number
  readonly zone?: number
}
export function struck(s: StruckSpec): Patch {
  if (s.rings.length < 2) throw new Error("voices: a struck thing needs two partials or more: they are what it is made of")
  return {
    ...playing(s, { release: 0.3, attack: 0.001, ring: true }),
    zone: s.fixed === undefined ? (s.zone ?? 4) : 0,
    tune: s.fixed ?? s.around,
    takes: s.fixed === undefined ? 1 : 3,
    loop: false,
    *make(freq, take) {
      const rng = seedOf(freq, take, 23)
      const shrink = (s.around / freq) ** 0.6
      const long = Math.max(...s.rings.map((r) => r[2])) * shrink
      const out = seconds(Math.min(6, long * 1.05))
      const rings: Ring[] = []
      for (const [i, [ratio, level, t60]] of s.rings.entries()) {
        const off = i === 0 ? 1 : 2 ** ((rng.range(-1, 1) * (s.rough ?? 0)) / 1200)
        const hz = freq * ratio * off
        const loud = level * (i === 0 ? 1 : 0.8 + rng.next() * 0.4) * throughBody(s.body ?? [], hz)
        if (s.pair && i < 3) {
          // Apart by hertz, not by cents, so every bar beats at one speed; the note is between the two.
          rings.push({ hz: hz - s.pair / 2, level: loud * 0.6, t60: t60 * shrink }, { hz: hz + s.pair / 2, level: loud * 0.5, t60: t60 * shrink * 0.9, phase: 0.4 })
        } else rings.push({ hz, level: loud, t60: t60 * shrink })
      }
      yield* ring(out, rings)
      if (s.rattle) {
        // Heard while the thing moves enough to shake it.
        let e = 0
        let n1 = 0
        for (let i = 0; i < out.length; i++) {
          const x = out[i] as number
          e = Math.max(Math.abs(x), e * 0.9985)
          const n = rng.next() * 2 - 1
          out[i] = x + s.rattle * (n - n1) * Math.max(0, x) * e * 1.6
          n1 = n
        }
        yield
      }
      if (s.drive) {
        const k = 1 + 4 * s.drive
        const peak = out.reduce((m, x) => Math.max(m, Math.abs(x)), 1e-9)
        for (let i = 0; i < out.length; i++) {
          const x = (out[i] as number) / peak
          // A little lopsided: even harmonics too, which is what warm means.
          out[i] = Math.tanh(k * x + 0.25 * s.drive) - Math.tanh(0.25 * s.drive)
        }
        yield
      }
      const [hz, ms, level] = s.beater
      knock(out, rng, hz, ms, level)
      return finish([out], false)
    },
  }
}

// ─── FM ──────────────────────────────────────────────────────────────────────

export type FmSpec = Playing & {
  /** Pairs: the carrier and the modulator, as multiples of the note; how far it is bent when struck and what it settles to; level; seconds to fall 60 dB. */
  readonly pairs: readonly { readonly carrier: number; readonly by: number; readonly bent: number; readonly settles: number; readonly level: number; readonly t60: number }[]
}
export function fm(s: FmSpec): Patch {
  return {
    ...playing(s, { release: 0.25, attack: 0.001, ring: true }),
    zone: 4,
    tune: 440,
    takes: 1,
    loop: false,
    *make(freq) {
      const shrink = (440 / freq) ** 0.4
      const out = seconds(Math.min(5, Math.max(...s.pairs.map((p) => p.t60)) * shrink))
      for (const p of s.pairs) {
        const wc = (TAU * freq * p.carrier) / RATE
        const wm = (TAU * freq * p.by) / RATE
        const fall = 10 ** (-3 / (p.t60 * shrink * RATE))
        const calm = Math.exp(-1 / (0.16 * shrink * RATE))
        // High notes are bent less, or they fold over.
        const most = Math.min(1, (RATE * 0.4) / (freq * (p.carrier + p.by * (p.bent + 1))))
        let e = p.level
        let i2 = (p.bent - p.settles) * most
        for (let i = 0; i < out.length; i++) {
          out[i] = (out[i] as number) + e * Math.sin(wc * i + (i2 + p.settles * most) * Math.sin(wm * i))
          e *= fall
          i2 *= calm
          if (i % 12_000 === 11_999) yield
        }
      }
      return finish([out], false)
    },
  }
}

// ─── Air ─────────────────────────────────────────────────────────────────────

/** In place, sliced: an inverse FFT of `re` + i`im`. */
function* unfold(re: Float64Array, im: Float64Array): Generator<undefined, void> {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      const r = re[i] as number
      re[i] = re[j] as number
      re[j] = r
      const m = im[i] as number
      im[i] = im[j] as number
      im[j] = m
    }
  }
  yield
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1
    const stepRe = Math.cos(TAU / size)
    const stepIm = Math.sin(TAU / size)
    for (let start = 0; start < n; start += size) {
      let wr = 1
      let wi = 0
      for (let i = start; i < start + half; i++) {
        const j = i + half
        const a = re[j] as number
        const b = im[j] as number
        const r = a * wr - b * wi
        const m = a * wi + b * wr
        re[j] = (re[i] as number) - r
        im[j] = (im[i] as number) - m
        re[i] = (re[i] as number) + r
        im[i] = (im[i] as number) + m
        const t = wr * stepRe - wi * stepIm
        wi = wr * stepIm + wi * stepRe
        wr = t
      }
    }
    yield
  }
}

export type AirSpec = Playing & {
  /** The strength of each partial. Empty: no note in it, only wind. */
  readonly partials: readonly number[]
  /** How wide each partial is, in cents: 8 one player, 40 a section, 90 a cloud. */
  readonly wide: number
  /** Breath: noise round the note, 0 to 1. */
  readonly breath: number
  /** Where the breath is, in hertz, and how many octaves wide. */
  readonly breathAt: readonly [number, number]
  /** A throat or a box: [hertz, sharpness, how much]. */
  readonly body: Body
  /** How far apart left and right are, 0 to 1. */
  readonly spread: number
}
/**
 * A sound with breadth and no edge: every partial a small band of noise, laid
 * out in the spectrum and turned into a loop with no seam (after Paul Nasca's
 * padsynth). Strings, a choir, a flute, the sea.
 */
export function air(s: AirSpec): Patch {
  return {
    ...playing(s, { attack: 0.4, release: 0.8 }),
    zone: s.partials.length === 0 ? 0 : 6,
    tune: 220,
    takes: 1,
    loop: true,
    *make(freq, take) {
      const rng = seedOf(freq, take, 37)
      // Two seconds before it comes round; four for wind, where the ear would notice.
      const N = s.partials.length === 0 ? 1 << 17 : 1 << 16
      const re = new Float64Array(N)
      const im = new Float64Array(N)
      const half = N / 2
      const amp = new Float64Array(half)
      const bin = RATE / N
      for (const [i, level] of s.partials.entries()) {
        const n = i + 1
        const hz = freq * n
        if (hz > RATE * 0.45) break
        const sigma = Math.max(0.6, (hz * (2 ** (s.wide / 1200) - 1)) / bin / 2)
        const from = Math.max(1, Math.floor(hz / bin - sigma * 4))
        const to = Math.min(half - 1, Math.ceil(hz / bin + sigma * 4))
        const a = (level * throughBody(s.body, hz)) / Math.sqrt(sigma)
        for (let k = from; k <= to; k++) amp[k] = (amp[k] as number) + a * Math.exp(-(((k - hz / bin) / sigma) ** 2) / 2)
      }
      yield
      if (s.breath > 0) {
        const [at, octaves] = s.breathAt
        const power = amp.reduce((sum, a) => sum + a * a, 0) || 1
        let mine = 0
        const shape = new Float64Array(half)
        for (let k = 8; k < half; k++) {
          const o = Math.log2((k * bin) / at) / octaves
          const v = (Math.exp(-o * o * 2) * throughBody(s.body, k * bin)) / Math.sqrt(k)
          shape[k] = v
          mine += v * v
        }
        const g = Math.sqrt(((s.partials.length === 0 ? 1 : s.breath ** 2) * power) / mine)
        for (let k = 8; k < half; k++) amp[k] = Math.hypot(amp[k] as number, (shape[k] as number) * g)
        yield
      }
      for (let k = 1; k < half; k++) {
        const a = amp[k] as number
        if (a < 1e-7) continue
        const p = rng.next() * TAU
        const q = p + (rng.next() - 0.5) * TAU * s.spread
        const [lr, li, rr, ri] = [a * Math.cos(p), a * Math.sin(p), a * Math.cos(q), a * Math.sin(q)]
        // Left in the real part and right in the imaginary: one transform for two channels.
        re[k] = lr - ri
        im[k] = li + rr
        re[N - k] = lr + ri
        im[N - k] = rr - li
        if (k % 16_384 === 0) yield
      }
      yield* unfold(re, im)
      return finish([Float32Array.from(re), Float32Array.from(im)], true)
    },
  }
}

// ─── Skins ───────────────────────────────────────────────────────────────────

export type SkinSpec = Playing & {
  /** Its pitch when struck open, in hertz. */
  readonly tune: number
  /** A plain skin's modes; or a loaded one's, that sing in whole numbers (tabla, mridangam). */
  readonly head: "plain" | "loaded"
  /** Seconds the low mode rings. */
  readonly t60: number
  /** How many semitones it falls as it is struck. */
  readonly drop: number
  /** Where it is struck: 0 the middle (the boom), 1 the edge (the ring). */
  readonly edge: number
  /** The hand or stick: hertz, ms, level. */
  readonly slap: readonly [number, number, number]
}
const PLAIN = [1, 1.594, 2.136, 2.296, 2.653, 2.918, 3.156, 3.501]
const LOADED = [1, 2, 3, 4, 5.02, 6.05]
export function skin(s: SkinSpec): Patch {
  return {
    ...playing(s, { attack: 0.001, release: 0.1, ring: true }),
    zone: 0,
    tune: s.tune,
    takes: 3,
    loop: false,
    *make(freq, take) {
      const rng = seedOf(freq, take, 41)
      const out = seconds(Math.min(2.5, s.t60))
      const modes = s.head === "plain" ? PLAIN : LOADED
      const fallen = 2 ** (s.drop / 12) - 1
      for (const [i, ratio] of modes.entries()) {
        // The middle moves the round mode; the edge moves the others.
        const level = (i === 0 ? 1 - 0.55 * s.edge : (0.12 + 0.75 * s.edge) / (1 + i * 0.55)) * (0.8 + rng.next() * 0.4)
        const t60 = s.t60 / (1 + i * (s.head === "loaded" ? 0.35 : 0.9))
        const fall = 10 ** (-3 / (t60 * RATE))
        let e = level
        let turn = rng.range(0, 0.3)
        let bend = fallen
        const settle = Math.exp(-1 / (0.028 * RATE))
        const w = (TAU * freq * ratio) / RATE
        const n = Math.min(out.length, Math.ceil(t60 * RATE))
        for (let j = 0; j < n; j++) {
          out[j] = (out[j] as number) + e * Math.sin(turn)
          turn += w * (1 + bend)
          bend *= settle
          e *= fall
        }
        yield
      }
      knock(out, rng, s.slap[0] * rng.range(0.92, 1.08), s.slap[1], s.slap[2])
      return finish([out], false)
    },
  }
}

export type ShakenSpec = Playing & {
  /** Where its hiss is, in hertz, and how narrow. */
  readonly at: number
  readonly q: number
  /** Seconds of one stroke. */
  readonly long: number
  /** How many seeds: few click, many hiss. */
  readonly seeds: number
}
/** Seeds in a gourd: a crowd of tiny knocks, thickest in the middle of the stroke. */
export function shaken(s: ShakenSpec): Patch {
  return {
    ...playing(s, { attack: 0.002, release: 0.05, ring: true }),
    zone: 0,
    tune: 440,
    takes: 4,
    loop: false,
    // biome-ignore lint/correctness/useYield: too short to slice
    *make(_freq, take) {
      const rng = seedOf(s.at, take, 53)
      const out = seconds(s.long * 1.6)
      for (let i = 0; i < s.seeds; i++) {
        // Two throws of the dice: the middle is likeliest.
        const at = Math.floor(((rng.next() + rng.next()) / 2) * s.long * RATE)
        knock(out.subarray(Math.min(at, out.length - 64)), rng, s.at * rng.range(0.85, 1.18), 1.5 + rng.next() * 2, 0.2 + rng.next() * 0.5, s.q)
      }
      return finish([out], false)
    },
  }
}

/** A drop: a bubble's note, that rises as it closes. `rise`: semitones. */
export function drip(s: Playing & { readonly t60: number; readonly rise: number; readonly splash: number }): Patch {
  return {
    ...playing(s, { attack: 0.002, release: 0.1, ring: true }),
    zone: 5,
    tune: 880,
    takes: 2,
    loop: false,
    // biome-ignore lint/correctness/useYield: too short to slice
    *make(freq, take) {
      const rng = seedOf(freq, take, 61)
      const out = seconds(s.t60 * 1.1)
      const fall = 10 ** (-3 / (s.t60 * RATE))
      let e = 1
      let turn = 0
      // It comes to the note from below, quickly, and the ear takes the end for its pitch.
      const low = 2 ** (-s.rise / 12)
      for (let i = 0; i < out.length; i++) {
        const t = i / RATE
        turn += ((TAU * freq) / RATE) * (1 - (1 - low) * Math.exp(-t / 0.022))
        out[i] = e * (Math.sin(turn) + 0.12 * Math.sin(2 * turn))
        e *= fall
      }
      knock(out, rng, 3200, 3, s.splash)
      return finish([out], false)
    },
  }
}

/** What a maker's spec says of playing, over the maker's own habits. */
function playing(s: Playing, habits: Playing): Playing {
  const out: Record<string, unknown> = { ...habits }
  for (const key of ["attack", "release", "ring", "bright", "room", "echo", "vibrato", "glide"] as const) if (s[key] !== undefined) out[key] = s[key]
  return out
}

/** Runs a making to its end. */
export function made(work: Making): Recorded {
  for (;;) {
    const r = work.next()
    if (r.done) return r.value
  }
}

/** The recording a note is played from: its pitch, and its name. */
export function zoneOf(p: Patch, freq: number | null): { readonly index: number; readonly hz: number } {
  if (p.zone === 0 || freq === null) return { index: 0, hz: p.zone === 0 ? p.tune : (freq ?? p.tune) }
  const index = Math.round((12 * Math.log2(freq / 440)) / p.zone)
  return { index, hz: 440 * 2 ** ((index * p.zone) / 12) }
}
