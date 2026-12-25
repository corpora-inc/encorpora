/**
 * Quality tiers. The mid-range tablet is the FLOOR, never the ceiling.
 *
 * ULTRA is allowed to be genuinely absurd — two bloom octaves, chromatic
 * aberration, a persistent bioluminescent stain layer, 1800 simultaneous
 * enemies. LOW keeps every mechanic and every readable signal and drops only
 * ornament, so a child on a cheap tablet plays the same game.
 */

/** `bare` is the arcade's, under `low`: a plain sea floor and fewer pixels, for a machine that draws without a GPU. */
export type TierName = "bare" | "low" | "mid" | "ultra"

export type Tier = {
  name: TierName
  maxEnemies: number
  maxBullets: number
  maxParticles: number
  maxNumbers: number
  maxGems: number
  /** Instances the sprite buffer can hold in one frame. */
  maxInstances: number
  /** 0 = none, 1 = one octave, 2 = two octaves. */
  bloomOctaves: number
  /** Persistent light-stain layer where the horde died. */
  stain: boolean
  /** Chromatic aberration driven by trauma. */
  aberration: boolean
  /** Render scale multiplier applied on top of devicePixelRatio. */
  renderScale: number
  /** Cap on devicePixelRatio. */
  maxDpr: number
  /** Particle count multiplier. */
  particleScale: number
  /**
   * The soft glow discs behind creatures, gems and shock rings. Pure fill: on a
   * GPU that cannot keep up (or drawing in software) they are most of what a
   * crowded frame costs, and the shapes read without them.
   */
  halos: boolean
  /** The arcade's sea floor in one flat wash, for a machine that pays dearly for each pixel. */
  plainFloor?: boolean
  /** Enemy separation neighbour budget per enemy per frame. */
  separationBudget: number
}

const TIERS: Record<TierName, Tier> = {
  bare: {
    name: "bare",
    maxEnemies: 420,
    maxBullets: 420,
    maxParticles: 260,
    maxNumbers: 60,
    maxGems: 420,
    maxInstances: 2600,
    bloomOctaves: 0,
    stain: false,
    aberration: false,
    renderScale: 0.6,
    maxDpr: 1,
    particleScale: 0.2,
    halos: false,
    plainFloor: true,
    separationBudget: 5,
  },
  low: {
    name: "low",
    maxEnemies: 420,
    maxBullets: 420,
    maxParticles: 900,
    maxNumbers: 90,
    maxGems: 420,
    maxInstances: 4200,
    bloomOctaves: 0,
    stain: false,
    aberration: false,
    renderScale: 1,
    maxDpr: 1.25,
    particleScale: 0.42,
    halos: false,
    separationBudget: 5,
  },
  mid: {
    name: "mid",
    maxEnemies: 900,
    maxBullets: 900,
    maxParticles: 2600,
    maxNumbers: 190,
    maxGems: 900,
    maxInstances: 11000,
    bloomOctaves: 1,
    stain: true,
    aberration: true,
    renderScale: 1,
    maxDpr: 1.75,
    particleScale: 1,
    halos: true,
    separationBudget: 8,
  },
  ultra: {
    name: "ultra",
    maxEnemies: 1800,
    maxBullets: 1600,
    maxParticles: 6000,
    maxNumbers: 300,
    maxGems: 1600,
    maxInstances: 24000,
    bloomOctaves: 2,
    stain: true,
    aberration: true,
    renderScale: 1,
    maxDpr: 2,
    particleScale: 1.9,
    halos: true,
    separationBudget: 10,
  },
}

export function tier(name: TierName): Tier {
  return TIERS[name]
}

/** A first guess from the device, before a single frame has been measured. */
export function detectTier(): TierName {
  if (typeof navigator === "undefined") return "mid"
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4
  const cores = navigator.hardwareConcurrency ?? 4
  const coarse = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches
  const px = typeof window !== "undefined" ? window.innerWidth * window.innerHeight : 1e6

  if (mem >= 8 && cores >= 8 && !(coarse && px < 500000)) return "ultra"
  if (mem <= 2 || cores <= 3) return "low"
  return "mid"
}

/** Frames longer than this are long: under about 36 a second. */
const LONG_MS = 28
/** Frames this short or shorter are calm: about 50 a second or better. */
const CALM_MS = 20
/** Long frames, net of the good ones between them, that make a burst. */
const BURST_MS = 500
/** Frames after loading that are never evidence. */
const WARM_FRAMES = 20
/** Calm play before a tier comes back, at first. */
const RECOVER_MS = 20_000
/** A fall this soon after coming back doubles the wait, up to `RECOVER_MAX_MS`. */
const RELAPSE_MS = 15_000
const RECOVER_MAX_MS = 160_000

const ORDER: readonly TierName[] = ["bare", "low", "mid", "ultra"]
/** A frame this long is not a hitch in the picture but a picture that is not moving. */
const STUCK_MS = 120
/** This many of those running, and everything that can go, goes at once. */
const STUCK_FRAMES = 3
/** An opening on the lowest tier: this many frames, of which nearly all must be calm, and it takes the device's own. */
const PROOF_FRAMES = 10
/** The slowest display there is: 30 a second, and a little. A longer gap is never the screen's doing. */
const SLOWEST_DISPLAY_MS = 36
/** A frame done in this much of its time has time to spare. */
const SPARE = 0.7
/** Falls soon after a climb, before the arcade stops climbing. */
const MOST_FALLS = 2

/**
 * A running frame-time judge. It steps down on two kinds of evidence: a slow
 * 90th percentile over 120 frames (the long view, after a few windows of
 * grace), and a burst — about half a second of long frames, net of the good
 * ones between them — which a pack kill on a weak GPU makes in a moment and a
 * 120-frame window would take seconds to see. One hitch during a level-up
 * never costs a child their bloom. It steps back up only after a long calm
 * (20 s, doubling each time a tier that came back falls again soon), and never
 * above the tier it started at.
 */
export class TierGovernor {
  private samples = new Float32Array(120)
  private i = 0
  private filled = 0
  private cooldown = 4
  private seen = 0
  private burst = 0
  private calm = 0
  private recoverMs = RECOVER_MS
  private clock = 0
  private lastUp = Number.NEGATIVE_INFINITY
  current: TierName
  private readonly ceiling: TierName
  private readonly floor: TierName
  private stuck = 0
  private proving: boolean
  private proof: number[] = []
  /** The last few gaps between frames: the shortest is the display's own pace. */
  private readonly gaps = new Float32Array(30)
  private gapAt = 0
  /** Climbs that were soon lost again, and whether the last change was a climb. */
  private falls = 0
  private climbed = false

  /**
   * `floor`: the lowest it may go. `prove`: begin there, and take `current`
   * only once the device has shown it can: a machine that cannot is never asked
   * for minutes of drawing before anyone finds out.
   */
  constructor(current: TierName, floor: TierName = "low", prove = false) {
    this.ceiling = current
    this.floor = floor
    this.proving = prove && current !== floor
    this.current = this.proving ? floor : current
  }

  /**
   * What a frame cost, whatever the display's rate. A screen that shows 30
   * frames a second leaves 33 ms between them however little there is to draw:
   * that gap is the screen's, not the game's. So a frame that came as soon as
   * this display ever gives one, with time to spare in it, costs its work. Any
   * other costs the whole gap.
   */
  private costOf(gapMs: number, workMs: number): number {
    this.gaps[this.gapAt] = gapMs
    this.gapAt = (this.gapAt + 1) % this.gaps.length
    let pace = Number.POSITIVE_INFINITY
    for (const g of this.gaps) if (g > 0 && g < pace) pace = g
    const onTime = pace <= SLOWEST_DISPLAY_MS && gapMs <= pace * 1.3
    return onTime && workMs <= gapMs * SPARE ? Math.min(gapMs, workMs) : gapMs
  }

  /** The first picture is settled: the tier it opened to prove itself on is behind it, or is all it can do. */
  get settled(): boolean {
    return !this.proving
  }

  /**
   * `gapMs`: since the last frame. `workMs`: from its start to the last pixel
   * drawn, where the renderer can say; else the gap.
   * @returns the new tier if it changed, else null.
   */
  sample(gapMs: number, workMs = gapMs): TierName | null {
    this.clock += gapMs
    const dtMs = this.costOf(gapMs, workMs)
    this.stuck = dtMs > STUCK_MS ? this.stuck + 1 : 0
    if (this.floor === "bare" && this.stuck >= STUCK_FRAMES && this.current !== this.floor) {
      this.stuck = 0
      return this.to(this.floor)
    }
    if (this.proving) {
      this.proof.push(dtMs)
      if (this.proof.length < PROOF_FRAMES) return null
      const calm = this.proof.filter((ms) => ms <= LONG_MS).length
      this.proof = []
      if (calm < PROOF_FRAMES - 2) return null
      this.proving = false
      return this.to(this.ceiling)
    }
    if (++this.seen <= WARM_FRAMES) return null

    // The burst: long frames add their time, good ones take back twice theirs.
    this.burst = dtMs > LONG_MS ? this.burst + Math.min(250, dtMs) : Math.max(0, this.burst - 2 * dtMs)
    if (this.burst >= BURST_MS && this.current !== this.floor) return this.step(-1)

    // The calm, for coming back up.
    if (dtMs > LONG_MS) this.calm = 0
    else if (dtMs <= CALM_MS) this.calm += gapMs
    // The arcade: a look that was tried and lost twice is not tried again this
    // visit. A child would see every try.
    const givenUp = this.floor === "bare" && this.falls >= MOST_FALLS
    if (this.calm >= this.recoverMs && this.current !== this.ceiling && !givenUp) return this.step(1)

    // The long view.
    this.samples[this.i] = dtMs
    this.i = (this.i + 1) % this.samples.length
    if (this.filled < this.samples.length) this.filled++
    if (this.filled < this.samples.length) return null
    if (this.cooldown > 0) {
      this.cooldown--
      this.filled = 0
      return null
    }

    // 90th-percentile-ish: how bad are the bad frames, not the average.
    const sorted = Array.prototype.slice.call(this.samples, 0, this.filled).sort((a: number, b: number) => a - b)
    const p90 = sorted[Math.floor(sorted.length * 0.9)] as number
    this.filled = 0

    if (p90 > 26 && this.current === "ultra") return this.step(-1)
    if (p90 > 30 && this.current !== "ultra" && this.current !== this.floor) return this.step(-1)
    return null
  }

  private step(by: -1 | 1): TierName {
    return this.to(ORDER[ORDER.indexOf(this.current) + by] as TierName)
  }

  private to(next: TierName): TierName {
    const by = ORDER.indexOf(next) - ORDER.indexOf(this.current)
    if (by < 0 && this.clock - this.lastUp < RELAPSE_MS) {
      this.recoverMs = Math.min(RECOVER_MAX_MS, this.recoverMs * 2)
      if (this.climbed) this.falls++
      this.climbed = false
    }
    if (by > 0) this.climbed = true
    if (by > 0) this.lastUp = this.clock
    this.current = next
    this.burst = 0
    this.calm = 0
    this.filled = 0
    this.cooldown = 1
    return next
  }
}
