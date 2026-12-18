// Deterministic math for the simulation.
//
// Everything the simulation computes uses only + - * / and Math.sqrt, abs,
// min, max, floor and round. Those are exact IEEE-754 double operations in
// every JavaScript engine (sqrt is correctly rounded by the hardware every
// engine uses), and JavaScript never fuses a multiply and an add. Math.sin,
// cos, atan2, exp and pow are not: each engine brings its own library and
// they may differ in the last bit, which is enough to send a replay off a
// cliff a minute later. So the few trig values the simulation needs (track
// building, platform paths) come from the polynomials below.

export const PI = 3.141592653589793
export const TAU = 6.283185307179586

/** sin on [-π/2, π/2], Taylor to x^17: error well under 1e-12. */
function sinCore(x: number): number {
  const x2 = x * x
  let t = 1 / 355687428096000 // 1/17!
  t = t * x2 * -1 + 1 / 1307674368000 // 1/15!
  t = t * x2 * -1 + 1 / 6227020800 // 1/13!
  t = t * x2 * -1 + 1 / 39916800 // 1/11!
  t = t * x2 * -1 + 1 / 362880 // 1/9!
  t = t * x2 * -1 + 1 / 5040 // 1/7!
  t = t * x2 * -1 + 1 / 120 // 1/5!
  t = t * x2 * -1 + 1 / 6 // 1/3!
  t = t * x2 * -1 + 1
  return x * t
}

/** A deterministic sine for any finite angle. */
export function dsin(angle: number): number {
  // Into [-π, π].
  let x = angle - Math.round(angle / TAU) * TAU
  // Into [-π/2, π/2] by sin(π - x) = sin(x).
  if (x > PI / 2) x = PI - x
  else if (x < -PI / 2) x = -PI - x
  return sinCore(x)
}

export function dcos(angle: number): number {
  return dsin(angle + PI / 2)
}

export function dtan(angle: number): number {
  return dsin(angle) / dcos(angle)
}

export const degrees = (d: number) => (d * PI) / 180

export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v)

/**
 * A smooth 0→1→0 ping-pong of period 1 built from a polynomial, used for
 * moving platforms: smoothstep of a triangle wave. Deterministic and easy on
 * a rider (zero speed at each end).
 */
export function pingPong(t: number): number {
  const f = t - Math.floor(t)
  const tri = f < 0.5 ? f * 2 : 2 - f * 2
  return tri * tri * (3 - 2 * tri)
}

/** The derivative of `pingPong` with respect to t. */
export function pingPongRate(t: number): number {
  const f = t - Math.floor(t)
  const tri = f < 0.5 ? f * 2 : 2 - f * 2
  const dtri = f < 0.5 ? 2 : -2
  return 6 * tri * (1 - tri) * dtri
}

/** A small seeded generator for anything decorative that must look the same each visit. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), a | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
