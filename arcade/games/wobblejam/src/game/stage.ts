// Moments set up on purpose, for the play-through's frame strips and nothing
// else: a bonk, a pin and a splash-out, each about to happen in a real round
// with the real renderer. The round is moved into place and two seats get a
// few seconds of scripted input; then the bots take back their seats.

import { arenaFor } from "../sim/arenas.ts"
import type { InputSource } from "../sim/match.ts"
import { CHARGE_FULL, type Critter, IDLE, type Input, inPlay, STAR, type State } from "../sim/sim.ts"
import type { Round } from "./play.ts"

/** A few ticks of set input, then the seat's own source again. */
class Script implements InputSource {
  private t = 0
  private readonly steps: (t: number) => Input | null
  private readonly after: InputSource
  constructor(steps: (t: number) => Input | null, after: InputSource) {
    this.steps = steps
    this.after = after
  }
  next(state: Readonly<State>, id: number): Input {
    const input = this.steps(this.t++)
    return input ?? this.after.next(state, id)
  }
  save(): unknown {
    return this.after.save()
  }
}

export type Moment = "bonk" | "pin" | "splash" | "gold"

export function stage(r: Round, kind: Moment): void {
  const s = r.state
  const arena = arenaFor(s.cfg.arena, s.cfg.layout ?? 0)
  const me = s.cs[r.child] as Critter
  const rival = s.cs.find((c) => c.id !== r.child && !c.boss && c.team !== me.team && inPlay(c)) as Critter | undefined
  if (!rival || !inPlay(me)) return
  // Everyone else stands aside, far off.
  let k = 0
  for (const c of s.cs) {
    if (c === me || c === rival) continue
    c.x = -arena.w * 0.2
    c.y = (k++ % 2 ? 1 : -1) * arena.d * 0.18
    c.vx = c.vy = 0
    c.dizzy = 200
  }
  s.ps = s.ps.filter((p) => Math.hypot(p.x - me.x, p.y - me.y) > 6)
  const wind = (dir: number, ay = false) => (t: number) =>
    t < CHARGE_FULL ? { x: ay ? 0 : dir, y: ay ? dir : 0, charge: true } : t < CHARGE_FULL + 40 ? { x: ay ? 0 : dir * 0.2, y: ay ? dir * 0.2 : 0, charge: false } : null
  const still = (t: number) => (t < CHARGE_FULL + 50 ? IDLE : null)
  const hand = (id: number, steps: (t: number) => Input | null) => {
    const src = r.match.sources[id] as InputSource
    r.match.sources[id] = new Script(steps, src)
  }
  const place = (c: Critter, x: number, tower: number, fx: number, y = 0, fy = 0) => {
    c.x = x
    c.y = y
    c.vx = c.vy = 0
    c.fx = fx
    c.fy = fy
    c.dizzy = 0
    c.shield = 0
    c.cool = 0
    c.charge = 0
    c.stack = Array.from({ length: tower }, (_, i) => (i * 5 + c.id) % 6)
  }
  if (kind === "gold") {
    // The big gold jelly, about to land on the child's tray.
    place(me, 0, 6, -1)
    place(rival, 4, 3, -1)
    rival.dizzy = 200
    s.ps.push({ id: s.nextId++, k: STAR, x: 0, y: 0, z: 2, vx: 0, vy: 0, vz: 0, from: -1, lock: 0, wash: 0 })
    return
  }
  if (kind === "splash") {
    // The child near the water's edge; a rival winds up behind and bonks it off.
    // Across the short way: off the side of an upright screen, in full view.
    const edge = arena.d / 2
    place(me, 0, 9, 0, edge - 1.4, 1)
    place(rival, 0, 6, 0, edge - 4.6, 1)
    hand(me.id, still)
    hand(rival.id, wind(1, true))
    return
  }
  const wall = arena.w / 2
  const x = kind === "pin" ? -(wall - 3.7) : 2.2
  place(me, x, 4, -1)
  place(rival, kind === "pin" ? -(wall - 0.68) : x - 3.2, kind === "pin" ? 22 : 18, 1)
  rival.dizzy = CHARGE_FULL + 6
  hand(me.id, wind(-1))
  hand(rival.id, still)
}
