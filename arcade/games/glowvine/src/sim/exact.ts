// Sine, cosine, angle and length by sums alone. `Math.sin` and its like may
// differ in the last digit from one kind of machine to another, and a flight
// makes much of a last digit: a recorded run, or a simulated child's hundred
// sessions, must come out the same everywhere. Good to about 1e-15.

const HALF_PI_HIGH = 1.5707963267341256
const HALF_PI_LOW = 6.077100506506192e-11

const sinOf = (x: number): number => {
  const z = x * x
  return x + x * z * (-0.16666666666666632 + z * (0.00833333333332249 + z * (-0.0001984126982985795 + z * (2.7557313707070068e-6 + z * (-2.5050760253406863e-8 + z * 1.58969099521155e-10)))))
}
const cosOf = (x: number): number => {
  const z = x * x
  return 1 - z / 2 + z * z * (0.0416666666666666 + z * (-0.001388888888887411 + z * (2.480158728947673e-5 + z * (-2.7557314351390663e-7 + z * (2.087572321298175e-9 + z * -1.1359647557788195e-11)))))
}

export function sin(x: number): number {
  const n = Math.round(x / 1.5707963267948966)
  const y = x - n * HALF_PI_HIGH - n * HALF_PI_LOW
  const q = ((n % 4) + 4) % 4
  return q === 0 ? sinOf(y) : q === 1 ? cosOf(y) : q === 2 ? -sinOf(y) : -cosOf(y)
}

export const cos = (x: number): number => {
  const n = Math.round(x / 1.5707963267948966)
  const y = x - n * HALF_PI_HIGH - n * HALF_PI_LOW
  const q = ((n % 4) + 4) % 4
  return q === 0 ? cosOf(y) : q === 1 ? -sinOf(y) : q === 2 ? -cosOf(y) : sinOf(y)
}

/** The angle whose tangent is `t`, for `t` from 0 to 1: halved twice, then summed. */
function atanOf(t: number): number {
  let x = t
  for (let i = 0; i < 2; i++) x = x / (1 + Math.sqrt(1 + x * x))
  const z = x * x
  let sum = 0
  for (let k = 23; k >= 1; k -= 2) sum = 1 / k - z * sum
  return 4 * x * sum
}

export function atan2(y: number, x: number): number {
  const ax = Math.abs(x)
  const ay = Math.abs(y)
  if (ax === 0 && ay === 0) return 0
  let a = ay <= ax ? atanOf(ay / ax) : Math.PI / 2 - atanOf(ax / ay)
  if (x < 0) a = Math.PI - a
  return y < 0 ? -a : a
}

export const hypot = (x: number, y: number): number => Math.sqrt(x * x + y * y)
