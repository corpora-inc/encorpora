// A simple player. It plays the title's jar, the stress load, and the scripted
// checks that ask how long a run lasts and how far up the chain it gets.
//
//   careful   an older child: looks for a match under the dropper, keeps the
//             pile low, uses a power when the jar is nearly full.
//   clumsy    a young child: half the time drops wherever the finger is,
//             misses by a finger's width, drops quickly, uses powers at random.
//   middling  between the two.
//   scatter   no thought at all: taps here and there, uses a power at once.
//   hasty     scatter, quicker: whole runs in under a minute, for the checks.
//   tower     builds straight up, to end a run: the checks' player, once it has played a while.
//   attract   the title: careful, unhurried, a little loose.
//   stress    careful and quick.

import { cast } from "./cast.ts"
import { type Game, isTrick } from "./game.ts"
import { radiusOf } from "./kinds.ts"
import type { Body } from "./physics.ts"
import { Rng } from "./rng.ts"

export type Style = "careful" | "middling" | "clumsy" | "scatter" | "hasty" | "tower" | "attract" | "stress"

type Profile = { think: readonly [number, number]; noise: number; miss: number; random: number; slide: number }

const PROFILES: Record<Style, Profile> = {
  careful: { think: [0.55, 1.2], noise: 4, miss: 0.18, random: 0, slide: 14 },
  clumsy: { think: [0.25, 0.75], noise: 25, miss: 0.85, random: 0.5, slide: 22 },
  middling: { think: [0.45, 1.1], noise: 14, miss: 0.45, random: 0.2, slide: 16 },
  scatter: { think: [0.3, 0.5], noise: 0, miss: 0, random: 1, slide: 60 },
  hasty: { think: [0.05, 0.3], noise: 0, miss: 0, random: 1, slide: 60 },
  tower: { think: [0.1, 0.25], noise: 0, miss: 0, random: 0, slide: 60 },
  attract: { think: [0.7, 1.3], noise: 14, miss: 0.3, random: 0.08, slide: 6 },
  stress: { think: [0.16, 0.24], noise: 6, miss: 0.1, random: 0, slide: 60 },
}

export class Pilot {
  readonly style: Style
  private readonly rng: Rng
  private readonly p: Profile
  private wait: number
  private goal: number | null = null

  constructor(style: Style, seed: number) {
    this.style = style
    this.rng = new Rng(seed)
    this.p = PROFILES[style]
    this.wait = this.think()
  }

  private think(): number {
    return this.rng.range(this.p.think[0], this.p.think[1])
  }

  /** Each frame: slide the dropper toward its choice, and let go when there. */
  play(game: Game, dt: number): void {
    if (game.over) return
    if (!game.ready) {
      this.goal = null
      return
    }
    if (this.goal === null) {
      this.maybePower(game)
      this.goal = this.choose(game)
    }
    const step = this.p.slide * dt
    const d = this.goal - game.aimX
    game.aim(Math.abs(d) <= step ? this.goal : game.aimX + Math.sign(d) * step)
    this.wait -= dt
    if (this.wait <= 0 && Math.abs(game.aimX - this.goal) < 0.05 + this.p.miss * 0.1) {
      game.drop()
      this.wait = this.think()
      this.goal = null
    }
  }

  /** Whether it would put the held power in the parasol now. */
  wantsPower(game: Game): boolean {
    if (game.armed || game.held === null) return false
    if (isTrick(game.held)) return game.danger > 0.5 && game.trickHelps(game.held)
    if (game.held === "rainbow") return game.danger > 0.35 || this.bestReachable(game) >= 5
    return game.danger > 0.45
  }

  private maybePower(game: Game): void {
    if (game.armed || game.held === null || this.style === "tower") return
    if (this.p.random === 1) {
      game.togglePower()
      return
    }
    if (isTrick(game.held)) {
      if (game.danger > (this.style === "careful" ? 0.5 : 0.25)) game.togglePower()
      return
    }
    if (this.style === "clumsy") {
      if (this.rng.next() < 0.3) game.togglePower()
      return
    }
    const top = topmost(game)
    if (game.held === "rainbow") {
      // A rainbow is worth most on the biggest creature in reach.
      if (top && (game.danger > 0.35 || this.bestReachable(game) >= 5)) game.togglePower()
    } else if (game.danger > 0.45) game.togglePower()
  }

  /** The biggest creature the dropper can land on directly. */
  private bestReachable(game: Game): number {
    let best = -1
    const [lo, hi] = game.aimSpan()
    const r = game.currentRadius()
    for (let x = lo; x <= hi; x += 0.3) {
      const land = cast(game.jar, game.phys.bodies, x, game.dropY(r), r, 0, 1)
      if (land.body && land.body.tier > best) best = land.body.tier
    }
    return best
  }

  /** Where it would let go of what the parasol holds. */
  choose(game: Game): number {
    const [lo, hi] = game.aimSpan()
    if (this.rng.next() < this.p.random) return this.rng.range(lo, hi)
    if (this.style === "tower") return Math.max(lo, Math.min(hi, topmost(game)?.x ?? (lo + hi) / 2))
    const piece = game.current
    const r = game.currentRadius()
    const y0 = game.dropY(r)
    const tier = "tier" in piece ? piece.tier : -1
    const power = "power" in piece ? piece.power : null
    let bestX = (lo + hi) / 2
    let bestScore = -Infinity
    for (let x = lo; x <= hi + 1e-9; x += 0.2) {
      const land = cast(game.jar, game.phys.bodies, x, y0, r, 0, 1)
      let score = land.y * 2
      const hit = land.body
      if (power) {
        if (hit) score += power === "rainbow" ? hit.tier * 30 : (hit.y < 4 ? 60 : 0) + (12 - hit.y) * 6
        else score -= 200
      } else if (hit) {
        if (hit.tier === tier) score += 100 + tier * 12
        else {
          score -= Math.abs(hit.tier - tier) * 3
          if (hit.tier > tier + 2) score -= 8
        }
        score += neighbourMatch(game.phys.bodies, hit, land.x, land.y, r, tier) * 35
      }
      if (land.y - r < game.jar.danger + 2.2) score -= 80
      score += this.rng.range(-this.p.noise, this.p.noise)
      if (score > bestScore) {
        bestScore = score
        bestX = x
      }
    }
    const miss = this.rng.range(-this.p.miss, this.p.miss)
    return Math.max(lo, Math.min(hi, bestX + miss))
  }
}

/** Whether a creature of this kind would sit beside one like it. */
function neighbourMatch(bodies: readonly Body[], hit: Body, x: number, y: number, r: number, tier: number): number {
  let n = 0
  for (const b of bodies) {
    if (b === hit || b.tier !== tier) continue
    const d = Math.hypot(b.x - x, b.y - y)
    if (d < b.r + r + radiusOf(tier) * 0.6) n++
  }
  return Math.min(1, n)
}

function topmost(game: Game): Body | null {
  let top: Body | null = null
  for (const b of game.phys.bodies) if (b.tier >= 0 && (!top || b.y - b.r < top.y - top.r)) top = b
  return top
}
