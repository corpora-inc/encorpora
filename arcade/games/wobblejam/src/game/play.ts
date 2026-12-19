// A round on screen: the match (the model and its input sources), stepped at
// a fixed rate from the frame clock, its events turned into sound, juice and
// calls, and the camera. The model is stepped only here; drawing reads it.

import type { Goal } from "../goals.ts"
import { RoundLog } from "../goals.ts"
import { botsFor, type Lineup } from "../lineup.ts"
import { ARENAS } from "../sim/arenas.ts"
import { Bot, type Intent, rivalSkill } from "../sim/bots.ts"
import { RIVALS } from "../sim/cast.ts"
import { HeldInput, type InputSource, Match } from "../sim/match.ts"
import { CHARGE_FULL, createRound, DT, type Event, IDLE, type Input, type RoundConfig, type State, TICK_HZ } from "../sim/sim.ts"
import { JELLIES, type Look } from "./art.ts"
import { Fx } from "./fx.ts"
import { Renderer } from "./render.ts"
import type { Sound } from "./sound.ts"
import { follow, type Frame, type View, zoomFor } from "./view.ts"

export type RoundHooks = {
  /** A word to call out big, over the arena. */
  call(text: string, tone?: "good" | "bad" | "gold"): void
  /** The child splashed out (or was knocked out of Splash Out), with this many jellies lost. */
  splashed(lost: number, gone: boolean): void
  /** The bell. */
  ended(): void
  /** One of the round's goals was just met. */
  goal(index: number): void
}

export const quietHooks: RoundHooks = { call: () => {}, splashed: () => {}, ended: () => {}, goal: () => {} }

export type RoundKind = "play" | "attract" | "stress"

export class Round {
  readonly kind: RoundKind
  readonly lineup: Lineup
  readonly match: Match
  readonly bots: (Bot | null)[]
  readonly you: HeldInput
  readonly log: RoundLog
  readonly looks: Look[]
  readonly fx = new Fx()
  readonly renderer = new Renderer()
  readonly goalsMet: boolean[]
  /** No steps while an offer is open, a countdown runs, or the menu is up. */
  frozen = false
  /** The round's state is final and has been kept. */
  banked = false
  /** Drawn behind a still screen: drawn once. */
  scenery = false
  time = 0

  private readonly hooks: RoundHooks
  private readonly sound: Sound
  private readonly calm: () => boolean
  private acc = 0
  private shake = 0
  private camX = 0
  private camY = 0
  private camReady = false
  private view: View | null = null
  private intents: (Intent | null)[] = []
  private lastDt = 1 / 60

  constructor(kind: RoundKind, lineup: Lineup, looks: Look[], hooks: RoundHooks, sound: Sound, calm: () => boolean) {
    this.kind = kind
    this.lineup = lineup
    this.looks = looks
    this.hooks = hooks
    this.sound = sound
    this.calm = calm
    const state = createRound(lineup.cfg, lineup.seed)
    this.you = new HeldInput()
    this.bots = kind === "play" ? botsFor(lineup) : lineup.seats.map((s) => pilot(s.cast, s.rank, lineup.seed * 13 + s.id * 101))
    const sources: InputSource[] = this.bots.map((b) => b ?? this.you)
    this.match = new Match(state, sources)
    this.log = new RoundLog(state, lineup.child)
    this.goalsMet = lineup.goals.map(() => false)
    this.fx.calm = calm()
  }

  get state(): State {
    return this.match.state
  }

  get child(): number {
    return this.lineup.child
  }

  get goals(): readonly Goal[] {
    return this.lineup.goals
  }

  // ─── Stepping ──────────────────────────────────────────────────────────────

  /** Advance by a frame's time: as many fixed ticks as it holds. */
  update(dt: number, input: () => Input): void {
    this.lastDt = dt
    this.time += dt
    this.fx.calm = this.calm()
    this.fx.update(dt)
    this.shake = Math.max(0, this.shake - dt * 2.5)
    if (this.frozen || this.state.phase === "done") return
    const done = () => this.state.phase === "done"
    this.acc = Math.min(this.acc + dt, 0.1)
    while (this.acc >= DT) {
      this.acc -= DT
      this.you.set(this.kind === "play" ? input() : IDLE)
      const events = this.match.tick()
      this.log.add(this.state, events)
      this.react(events)
      if (done() || this.frozen) break
    }
    this.intents = this.bots.map((b) => b?.intent() ?? null)
  }

  private react(events: readonly Event[]): void {
    const s = this.state
    const me = this.kind === "play" ? this.child : -1
    const near = (x: number, y: number) => {
      const c = s.cs[Math.max(0, me)]
      if (!c || me < 0) return 0.4
      return Math.max(0, 1 - Math.hypot(c.x - x, c.y - y) / 12)
    }
    const big = this.kind === "play"
    for (const e of events) {
      switch (e.t) {
        case "count":
          if (big) this.sound.count(e.n)
          break
        case "go":
          if (big) {
            this.sound.count(0)
            this.sound.startMusic()
            this.hooks.call("Go!", "good")
          }
          break
        case "rush":
          if (big) {
            this.sound.rush()
            this.sound.quicken()
            this.hooks.call("Gold rush!", "gold")
          }
          break
        case "end":
          if (big) {
            this.sound.stopMusic()
            this.sound.bell()
          }
          this.hooks.ended()
          break
        case "charge":
          this.sound.charge(e.c === me)
          break
        case "dash": {
          const c = s.cs[e.c]
          if (c) this.fx.burst("dust", c.x, c.y, 0.1, 4, ["#ffffff"], 1.2, 0.6)
          this.sound.dash(e.pow, e.c === me)
          break
        }
        case "bonk": {
          const mine = e.a === me
          const hit = e.v === me
          const power = Math.min(1.4, 0.4 + e.pow)
          this.fx.burst("spark", e.x, e.y, 0.9, 8 + Math.round(e.k * 1.5), ["#fff6a8", "#ffffff", "#ffb03a"], 3.5 * power, 3)
          this.fx.ring(e.x, e.y, 0.4, 9 * power, e.pinned ? "#ff6a3d" : "#ffffff", 0.35, 4)
          this.renderer.shake(e.v, 0.5 + e.pow, "oof")
          this.renderer.shake(e.a, 0.2, "proud")
          if (e.pinned) {
            this.fx.word("PINNED!", e.x, e.y, 2.4, "#ffcf3a", true, 1.1)
            this.fx.ring(e.x, e.y, 0.6, 14, "#ffcf3a", 0.5, 6)
          } else if (mine || hit || e.k >= 4) this.fx.word(e.k >= 6 ? "BONK!!" : "BONK!", e.x, e.y, 2, "#ffffff", e.k >= 4)
          if (mine && e.snatched > 0) this.fx.word(`+${e.snatched}`, e.x, e.y, 1.2, "#9dff8a", false, 0.9)
          if (hit && e.k > 0) this.fx.word(`-${e.k}`, e.x, e.y, 0.6, "#ff9aa8", false, 0.9)
          if ((mine || hit) && !this.calm()) this.shake = Math.min(1, this.shake + (e.pinned ? 0.8 : 0.45))
          this.sound.bonk(e.k, e.pinned, mine || hit ? 1 : near(e.x, e.y))
          break
        }
        case "clash":
          this.fx.burst("star", e.x, e.y, 1, 6, ["#ffffff", "#ffe14a"], 2.5, 3)
          this.fx.word("CLONK!", e.x, e.y, 2, "#ffffff")
          this.sound.clash()
          break
        case "shrug":
          this.fx.word("Hmph!", e.x, e.y, 3, "#ffd0d0")
          this.renderer.shake(e.v, 0.3)
          this.sound.shrug()
          break
        case "grab": {
          const c = s.cs[e.c]
          if (!c) break
          this.sound.grab(c.stack.length, e.c === me, e.k === 9)
          if (e.k === 9 && e.c === me) this.fx.word("+3", c.x, c.y, 3.2, "#ffd84a", false, 0.9)
          break
        }
        case "topple": {
          const c = s.cs[e.c]
          if (!c) break
          this.renderer.shake(e.c, 0.8, "oof")
          this.fx.word("Wobble!", c.x, c.y, 2.8, "#ffe0f0")
          this.sound.topple(e.c === me)
          break
        }
        case "splash": {
          const arena = ARENAS[s.cfg.arena]
          const water = arena.edge === "water"
          this.fx.burst("drop", e.x, e.y, 0.2, 22, water ? ["#bfe6ff", "#ffffff", "#5fb6ff"] : ["#ffffff", "#e6eeff"], 4, 6)
          this.fx.ring(e.x, e.y, 0.5, 6, "#ffffff", 0.6, 3)
          this.fx.word(water ? "SPLASH!" : "WHOOSH!", e.x, e.y, 1.6, "#ffffff", true)
          this.sound.splash(water, e.c === me)
          if (e.c === me) {
            if (!this.calm()) this.shake = Math.min(1, this.shake + 0.5)
            const gone = s.cs[e.c]?.gone ?? false
            this.hooks.splashed(e.lost, gone)
          }
          break
        }
        case "back": {
          const c = s.cs[e.c]
          if (!c) break
          this.renderer.pop(e.c)
          this.fx.burst("star", c.x, c.y, 0.5, 8, ["#ffffff", "#bfe9ff"], 2, 3)
          this.sound.back(e.c === me)
          break
        }
        case "gone": {
          const c = s.cs[e.c]
          if (c && e.c !== me) this.hooks.call(`${RIVALS[c.cast as keyof typeof RIVALS]?.name ?? ""} is out!`)
          break
        }
        case "bump":
          this.fx.ring(e.x, e.y, 0.8, 4, "#ff8fa8", 0.3, 4)
          this.fx.burst("star", e.x, e.y, 1.2, 4, ["#ffffff", "#ff8fa8"], 2, 2)
          this.sound.bump()
          break
        case "stomp":
          this.fx.ring(e.x, e.y, 0.5, 18, "#ff6a5a", 0.4, 7)
          this.fx.burst("dust", e.x, e.y, 0.1, 18, ["#ffffff", "#e9d9c0"], 5, 0.8)
          this.fx.word("STOMP!", e.x, e.y, 3.5, "#ff9a8a", true)
          if (!this.calm()) this.shake = Math.min(1, this.shake + 0.7)
          this.sound.stomp()
          break
        case "whomp":
          this.fx.burst("spark", e.x, e.y, 0.6, 6, ["#ffb03a", "#ffffff"], 3, 2)
          this.fx.word("WHOMP!", e.x, e.y, 2, "#ffd0a0")
          this.sound.whomp()
          break
        case "thud":
          this.fx.burst("dust", e.x, e.y, 0.1, 3, ["#ffffff"], 1, 0.4)
          break
        case "gust":
          this.sound.gust(e.phase)
          if (e.phase === 1 && big) this.hooks.call("Wind!")
          break
        case "flip":
          this.sound.flip()
          break
        case "land":
          if (near(e.x, e.y) > 0.5) this.sound.land()
          break
      }
    }
    // Goals met as they happen.
    if (this.kind === "play") this.checkGoals()
  }

  private checkGoals(): void {
    // Only goals that can be judged mid-round count early; the rest at the bell.
    for (let i = 0; i < this.goals.length; i++) {
      if (this.goalsMet[i]) continue
      const g = this.goals[i] as Goal
      if (g.kind === "win" || g.kind === "top3" || g.kind === "dry" || g.kind === "lead") continue
      if (earlyMet(g, this.state, this.log)) {
        this.goalsMet[i] = true
        this.hooks.goal(i)
      }
    }
  }

  // ─── Drawing ───────────────────────────────────────────────────────────────

  /** Snap the camera to where it should be (a new round, a new size). */
  snap(frame: Frame): void {
    void frame
    this.camReady = false
    this.view = null
  }

  draw(ctx: CanvasRenderingContext2D, dpr: number, frame: Frame): void {
    const s = this.state
    const arena = ARENAS[s.cfg.arena]
    const { scale, turned } = zoomFor(arena, frame)
    // The camera follows the child (the title: the leader), eased.
    const focus = this.kind === "attract" ? null : s.cs[this.child]
    let fx = 0
    let fy = 0
    if (focus) {
      fx = focus.out > 0 && !focus.gone ? focus.hx * s.shrink : focus.x + focus.vx * 0.25
      fy = focus.out > 0 && !focus.gone ? focus.hy * s.shrink : focus.y + focus.vy * 0.25
    }
    if (!this.camReady) {
      this.camX = fx
      this.camY = fy
      this.camReady = true
    } else {
      const k = 1 - Math.exp(-this.lastDt * 5)
      this.camX += (fx - this.camX) * k
      this.camY += (fy - this.camY) * k
    }
    const view = follow(arena, frame, scale, turned, this.camX, this.camY)
    this.view = view
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.fillStyle = "#3f8a3a"
    ctx.fillRect(0, 0, frame.width, frame.height)
    if (this.shake > 0 && !this.calm()) {
      const a = this.shake * this.shake * 7
      ctx.translate(Math.sin(this.time * 71) * a, Math.cos(this.time * 53) * a)
    }
    this.renderer.ratio = dpr
    this.renderer.draw(
      ctx,
      {
        state: s,
        view,
        looks: this.looks,
        intents: this.intents,
        child: this.child,
        time: this.time,
        dt: this.scenery ? 0 : this.lastDt,
        names: s.phase === "count" && this.kind === "play",
        ceiling: this.kind === "attract" ? frame.top - 50 : frame.top,
        hasChild: this.kind === "play",
        calm: this.calm(),
      },
      this.fx,
    )
    ctx.setTransform(1, 0, 0, 1, 0, 0)
  }

  /** The wind-up of the child, 0 to 1, and whether the bonk is cooling down. */
  childCharge(): { t: number; cooling: boolean } {
    const c = this.state.cs[this.child]
    if (!c || this.kind !== "play") return { t: 0, cooling: false }
    return { t: Math.min(1, c.charge / CHARGE_FULL), cooling: c.cool > 0 }
  }

  get secondsLeft(): number {
    return this.state.left / TICK_HZ
  }

  get fraction(): number {
    return Math.max(0, Math.min(1, this.state.left / (this.state.cfg.seconds * TICK_HZ)))
  }

  /** Where a world point is on screen, for the HUD's pointers. */
  get currentView(): View | null {
    return this.view
  }
}

/** A pilot: a bot driving a seat on the title or under stress (the child's seat too). */
function pilot(cast: string, rank: number, seed: number): Bot {
  if (cast === "you") {
    const mind = RIVALS.gobbo.mind
    return new Bot({ mind: { ...mind, aggression: 0.6, greed: 1 }, skill: rivalSkill(2), seed, child: -1, assist: 0 })
  }
  return Bot.forRival(cast as never, Math.max(1, rank), seed, -1, 0)
}

/** A goal judged mid-round (it can only become true). */
function earlyMet(g: Goal, state: State, log: RoundLog): boolean {
  const me = state.cs[log.child]
  if (!me) return false
  switch (g.kind) {
    case "carry":
      return me.st.best >= g.n
    case "bonks":
      return me.st.bonks >= g.n
    case "pins":
      return me.st.pins >= g.n
    case "golds":
      return me.st.golds >= g.n
    case "snatch":
      return me.st.steals >= g.n
    case "rival":
      return state.cs.some((c, i) => c.cast === g.target && (log.bonksOn[i] ?? 0) > 0)
    case "topple":
      return log.toppled >= g.n
    case "splash":
      return log.splashedOn.some((n) => n > 0)
    case "wob":
      return state.cs.some((c, i) => c.cast === "wob" && (log.bonksOn[i] ?? 0) >= g.n)
    default:
      return false
  }
}

/** The fullest round, for the frame-rate check: eight critters with big towers in the factory, no clock. */
export function stressLineup(): Lineup {
  const casts = ["you", "gobbo", "fizz", "bonko", "clank", "zigzag", "gloop", "snoot"] as const
  const cfg: RoundConfig = {
    arena: "factory",
    mode: "scramble",
    seconds: 600,
    critters: casts.map((cast, i) => ({ cast, team: i, perk: null, start: 26 + i * 2 })),
    modifiers: ["rain"],
    endless: true,
  }
  return {
    choice: { mode: "scramble", arena: "factory", perk: null },
    cfg,
    seed: 4242,
    child: 0,
    seats: casts.map((cast, id) => ({ id, cast, rank: 3, friend: id === 0 })),
    goals: [],
    assist: 0,
  }
}

/** The title's round: four rivals in a garden, forever. */
export function attractLineup(arena: Lineup["cfg"]["arena"] = "green", seed = 77): Lineup {
  const casts = ["gobbo", "bonko", "fizz", "clank"] as const
  const cfg: RoundConfig = { arena, mode: "scramble", seconds: 600, critters: casts.map((cast, i) => ({ cast, team: i + 1, perk: null, start: 3 + i })), modifiers: [], endless: true }
  return {
    choice: { mode: "scramble", arena, perk: null },
    cfg,
    seed,
    child: -1,
    seats: casts.map((cast, id) => ({ id, cast, rank: 2, friend: false })),
    goals: [],
    assist: 0,
  }
}

export const jellyColors = JELLIES.map((j) => j.base)
