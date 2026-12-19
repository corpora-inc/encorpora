// Bits of paper in the world: confetti, sparks, puffs. A fixed pool, no
// allocation while running.

export type ParticleKind = 0 | 1 | 2
/** Confetti: a spinning paper square. */
export const CONFETTI: ParticleKind = 0
/** A spark: a small bright dot that shrinks. */
export const SPARK: ParticleKind = 1
/** A puff: a soft round that grows and fades. */
export const PUFF: ParticleKind = 2

export class Particles {
  readonly max: number
  count = 0
  readonly x: Float32Array
  readonly y: Float32Array
  readonly z: Float32Array
  readonly vx: Float32Array
  readonly vy: Float32Array
  readonly vz: Float32Array
  readonly life: Float32Array
  readonly span: Float32Array
  readonly size: Float32Array
  readonly rot: Float32Array
  readonly spin: Float32Array
  readonly kind: Uint8Array
  readonly color: string[]
  readonly gravity: Float32Array

  constructor(max = 320) {
    this.max = max
    this.x = new Float32Array(max)
    this.y = new Float32Array(max)
    this.z = new Float32Array(max)
    this.vx = new Float32Array(max)
    this.vy = new Float32Array(max)
    this.vz = new Float32Array(max)
    this.life = new Float32Array(max)
    this.span = new Float32Array(max)
    this.size = new Float32Array(max)
    this.rot = new Float32Array(max)
    this.spin = new Float32Array(max)
    this.kind = new Uint8Array(max)
    this.gravity = new Float32Array(max)
    this.color = new Array(max).fill("#fff")
  }

  /** Add one; when full the oldest place is reused. */
  add(kind: ParticleKind, x: number, y: number, z: number, vx: number, vy: number, vz: number, span: number, size: number, color: string, gravity = 9): void {
    let i = this.count
    if (i >= this.max) {
      // Full: replace the one nearest its end.
      let least = 0
      for (let j = 1; j < this.max; j++) if ((this.life[j] as number) < (this.life[least] as number)) least = j
      i = least
    } else this.count += 1
    this.x[i] = x
    this.y[i] = y
    this.z[i] = z
    this.vx[i] = vx
    this.vy[i] = vy
    this.vz[i] = vz
    this.life[i] = span
    this.span[i] = span
    this.size[i] = size
    this.rot[i] = Math.random() * 6.28
    this.spin[i] = (Math.random() - 0.5) * 14
    this.kind[i] = kind
    this.color[i] = color
    this.gravity[i] = gravity
  }

  update(dt: number): void {
    let i = 0
    while (i < this.count) {
      const life = (this.life[i] as number) - dt
      if (life <= 0) {
        this.remove(i)
        continue
      }
      this.life[i] = life
      const k = this.kind[i]
      const drag = k === CONFETTI ? 1 - dt * 1.6 : 1 - dt * 0.6
      this.vx[i] = (this.vx[i] as number) * drag
      this.vz[i] = (this.vz[i] as number) * drag
      this.vy[i] = (this.vy[i] as number) * (k === CONFETTI ? 1 - dt * 2.2 : 1) - (this.gravity[i] as number) * dt
      this.x[i] = (this.x[i] as number) + (this.vx[i] as number) * dt
      this.y[i] = Math.max(0, (this.y[i] as number) + (this.vy[i] as number) * dt)
      this.z[i] = (this.z[i] as number) + (this.vz[i] as number) * dt
      this.rot[i] = (this.rot[i] as number) + (this.spin[i] as number) * dt
      i++
    }
  }

  private remove(i: number): void {
    const last = this.count - 1
    if (i !== last) {
      this.x[i] = this.x[last] as number
      this.y[i] = this.y[last] as number
      this.z[i] = this.z[last] as number
      this.vx[i] = this.vx[last] as number
      this.vy[i] = this.vy[last] as number
      this.vz[i] = this.vz[last] as number
      this.life[i] = this.life[last] as number
      this.span[i] = this.span[last] as number
      this.size[i] = this.size[last] as number
      this.rot[i] = this.rot[last] as number
      this.spin[i] = this.spin[last] as number
      this.kind[i] = this.kind[last] as number
      this.color[i] = this.color[last] as string
      this.gravity[i] = this.gravity[last] as number
    }
    this.count = last
  }

  clear(): void {
    this.count = 0
  }
}
