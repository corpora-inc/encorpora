/** One dive played by a simulated child in the real game, faster than life. For tests and the arcade's tools. */
import { freshDeep, type Deep } from "./deep.ts"
import { headless, inside } from "./headless.ts"
import type { WeaponKey } from "./loadout.ts"
import { CHILDREN, Pilot } from "./pilot.ts"
import { freshProgress } from "./progress.ts"

export type Dived = {
  readonly seconds: number; readonly lit: Record<string, number>; readonly awake: number; readonly level: number
  readonly cleared: boolean; readonly clearedAt: number; readonly lost: boolean; readonly wish: string; readonly wished: boolean; readonly panels: number; readonly panelTimes: number[]
}

const rngOf = (seed: number) => {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), a | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function dive(options: {
  child: keyof typeof CHILDREN; seed: number; water?: number; deep?: Partial<Deep>; start?: WeaponKey | null; slain?: number; cap?: number; w?: number; h?: number; idle?: boolean
}): Dived {
  const slain = options.slain ?? 0
  const h = headless({
    seed: options.seed, ...(options.w ? { w: options.w } : {}), ...(options.h ? { h: options.h } : {}),
    progress: { ...freshProgress(), slain, start: options.start ?? null, deep: { ...freshDeep(), ...options.deep } },
  })
  const g = inside(h)
  g.progress = { ...freshProgress(), slain, start: options.start ?? null, deep: { ...freshDeep(), ...options.deep } }
  g.water = options.water ?? null
  g.ui.onStart()
  if (options.water !== undefined && g.dive.stage.water !== options.water) throw new Error(`water ${options.water} is not open to this child: the dive went to ${g.dive.stage.water}`)
  const child = new Pilot(rngOf(options.seed * 7919 + 3), CHILDREN[options.child])
  const cap = options.cap ?? 420
  const dt = 1 / 60
  const panelTimes: number[] = []
  let clearedAt = 0
  while (g.mode !== "over" && g.runT < cap) {
    if (!options.idle) {
      child.steer(dt, () => g.around(child.care.sees))
      g.input.stick.x = child.x
      g.input.stick.y = -child.y
      g.input.stick.mag = Math.hypot(child.x, child.y)
    }
    g.wallT += dt
    g.fxSpent = 0
    g.step(dt)
    g.flushDeaths()
    g.feel.update(dt)
    if (g.dive.cleared && clearedAt === 0) clearedAt = g.runT
    if (g.levels.take(g.mode)) {
      g.levelUp()
      panelTimes.push(g.runT)
      g.wallT += 2
      if (g.seal === "carry") void g.takeSeal()
      else g.pickCard(child.choose(g.cards))
    }
  }
  const d = g.dive
  return { seconds: g.runT, lit: { ...d.lit }, awake: g.kills, level: g.level, cleared: d.cleared, clearedAt, lost: d.guards > 0 && !d.cleared && g.mode === "over", wish: d.wish.kind, wished: d.wished, panels: panelTimes.length, panelTimes }
}
