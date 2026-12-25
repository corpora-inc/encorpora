// A round on screen: the match (the model and its input sources), stepped at
// a fixed rate from the frame clock, its events turned into sound, juice and
// calls, and the camera. The model is stepped only here; drawing reads it.

import type { Goal } from "../goals.ts"
import { goalLeft, goalMet, goalProgress, RoundLog } from "../goals.ts"
import { botsFor, type Lineup } from "../lineup.ts"
import { arenaFor } from "../sim/arenas.ts"
import { Bot, type BotMemory, dashRange, type Intent, rivalSkill } from "../sim/bots.ts"
import { type CastId, RIVALS } from "../sim/cast.ts"
import { HeldInput, type InputSource, Match } from "../sim/match.ts"
import { CHARGE_FULL, createRound, type Critter, DT, type Event, GOLD, IDLE, type Input, inPlay, OUT_TICKS, type RoundConfig, score, STAR, type State, TICK_HZ, winnersOf } from "../sim/sim.ts"
import { JELLIES, type Look } from "./art.ts"
import { tallFor } from "./tall.ts"
import { Fx } from "./fx.ts"
import { words } from "./lines.ts"
import { type Box, kickAfter } from "./place.ts"
import { Renderer } from "./render.ts"
import type { ScoreState, Sound } from "./sound.ts"
import { follow, type Frame, framing, project, screenToWorldDir, TILT, toAxes, type View, zoomRange } from "./view.ts"

export type RoundHooks = {
  /** A word to call out big, over the arena. */
  call(text: string, tone?: "good" | "bad" | "gold"): void
  /** The child splashed out (or was knocked out of Splash Out), with this many jellies lost. */
  splashed(lost: number, gone: boolean): void
  /** The bell: said on screen at once, in these words. */
  ended(text: string): void
  /** One of the round's goals was just met. */
  goal(index: number): void
}

export const quietHooks: RoundHooks = { call: () => {}, splashed: () => {}, ended: () => {}, goal: () => {} }

export type RoundKind = "play" | "attract" | "stress"

/** A round picked up part-way (held.ts). */
export type Resume = { readonly state: State; readonly minds: readonly unknown[]; readonly log: object; readonly met: readonly boolean[] }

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
  /** Hit-stop: the round holds still for a moment when a bonk lands. Then a pin plays slow. */
  private hold = 0
  private slow = 0
  /** Who has the round, from the bell on. */
  private winners: readonly number[] = []
  /** The screen kicked the way a hit went: direction on screen, and how long ago. */
  private kickX = 0
  private kickY = 0
  private kickT = 9
  private kickAmp = 0
  private zoom = 0
  /** What the count-in's goals take of the screen, top and bottom: the arena is shown clear of them, and has it back at "go". */
  room = { top: 0, bottom: 0 }
  /** The bonk button: the child's "You" in the count-in stands clear of it. */
  button: Box | null = null
  private given = 1
  /** The child's splash plays out on screen before the round asks anything. */
  private pendingSplash: { t: number; lost: number; gone: boolean } | null = null
  /** Where the child went over, and when: the camera stays to watch the splash. */
  private splashSpot: { x: number; y: number; at: number } | null = null

  constructor(kind: RoundKind, lineup: Lineup, looks: Look[], hooks: RoundHooks, sound: Sound, calm: () => boolean, resume: Resume | null = null) {
    this.kind = kind
    this.lineup = lineup
    this.looks = looks
    this.hooks = hooks
    this.sound = sound
    this.calm = calm
    const state = resume?.state ?? createRound(lineup.cfg, lineup.seed)
    this.you = new HeldInput()
    this.bots = kind === "play" ? botsFor(lineup) : lineup.seats.map((s) => pilot(s.cast, s.rank, lineup.seed * 13 + s.id * 101))
    const sources: InputSource[] = this.bots.map((b) => b ?? this.you)
    this.match = new Match(state, sources)
    this.log = new RoundLog(state, lineup.child)
    this.goalsMet = lineup.goals.map((_, i) => resume?.met[i] ?? false)
    if (resume) {
      Object.assign(this.log, resume.log)
      this.bots.forEach((b, i) => {
        if (b && resume.minds[i]) b.memory = resume.minds[i] as BotMemory
      })
    }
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
    this.kickT += dt
    if (this.frozen) return
    if (this.pendingSplash) {
      this.pendingSplash.t -= dt
      if (this.pendingSplash.t <= 0 || this.state.phase === "done") {
        const p = this.pendingSplash
        this.pendingSplash = null
        this.hooks.splashed(p.lost, p.gone)
        if (this.frozen) return
      }
    }
    if (this.state.phase === "done") return
    if (this.hold > 0) {
      this.hold = Math.max(0, this.hold - dt)
      return
    }
    this.slow = Math.max(0, this.slow - dt)
    const done = () => this.state.phase === "done"
    this.acc = Math.min(this.acc + dt * (this.slow > 0 ? 0.3 : 1), 0.1)
    while (this.acc >= DT) {
      this.acc -= DT
      this.you.set(this.kind === "play" ? input() : IDLE)
      const events = this.match.tick()
      this.log.add(this.state, events)
      this.react(events)
      if (done() || this.frozen || this.hold > 0) break
    }
    this.intents = this.bots.map((b) => b?.intent() ?? null)
  }

  private react(events: readonly Event[]): void {
    const s = this.state
    const me = this.kind === "play" ? this.child : -1
    const out = s.cs[this.child]
    if (me >= 0 && out?.gone && out.ghost && s.tick - out.goneAt === OUT_TICKS && s.phase === "play") this.hooks.call(words.draw("bubble"), "good")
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
            this.hooks.call(words.draw("go"), "good")
          }
          break
        case "rush":
          if (big) {
            this.sound.rush()
            // A child just out of Splash Out is being told it floats: the bell coming nearer is not its call.
            if (!out?.gone) this.hooks.call(words.draw("rush"), "gold")
          }
          break
        case "end":
          if (big) this.sound.bell()
          this.ring()
          this.hooks.ended(words.draw("bell"))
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
          const involved = mine || hit
          const power = Math.min(1.4, 0.4 + e.pow)
          const seen = involved || this.onScreen(e.x, e.y)
          const calm = this.calm()
          this.renderer.hit(s, this.view, e.a, e.v, e.nx, e.ny, e.pow, e.pinned, e.snatched)
          this.fx.burst("spark", e.x, e.y, 0.9, 10 + Math.round(e.k * 1.5), ["#fff6a8", "#ffffff", "#ffb03a"], 4 * power, 3.5)
          this.fx.ring(e.x, e.y, 0.4, 9 * power, e.pinned ? "#ff6a3d" : "#ffffff", 0.35, 4)
          if (e.pinned) {
            // The moment the game is for: everything stops, a burst, slow motion, the crowd gasps.
            this.fx.pow(e.x, e.y, 1, 1.5, "#ffcf3a", 0.7)
            this.fx.word(words.draw("pin"), e.x, e.y, this.renderer.topOf(e.v) + 1.1, "#ffcf3a", true, 1.3)
            this.fx.ring(e.x, e.y, 0.6, 16, "#ffcf3a", 0.55, 7)
            this.fx.burst("star", e.x, e.y, 1.4, 14, ["#ffcf3a", "#ffffff", "#ff8a3d"], 5, 4)
            this.renderer.pinAt(s, this.arena, e.x, e.y, e.nx, e.ny)
            this.renderer.cheer(e.x, e.y, 1.4, 18)
            if (seen) {
              this.hold = Math.max(this.hold, 0.14)
              if (!calm) {
                this.slow = 0.5
                this.fx.flash = 1
              }
            }
          } else {
            if (involved || e.k >= 4) {
              this.fx.pow(e.x, e.y, 1, e.k >= 6 ? 1.1 : 0.85, "#ffffff", 0.4)
              this.fx.word(words.draw(e.k >= 6 ? "bigBonk" : "bonk"), e.x, e.y, this.renderer.topOf(e.v) + 0.9, "#ffffff", e.k >= 4)
            }
            this.renderer.cheer(e.x, e.y, 0.5 + e.pow * 0.4)
            if (seen) this.hold = Math.max(this.hold, (involved ? 0.06 : 0.035) + 0.04 * e.pow)
          }
          if (mine && e.snatched > 0) this.fx.word(`+${e.snatched}`, e.x, e.y, 1.2, "#9dff8a", false, 0.9)
          if (hit && e.k > 0) this.fx.word(`-${e.k}`, e.x, e.y, 0.6, "#ff9aa8", false, 0.9)
          if (seen && !calm) this.kick(e.nx, e.ny, e.pinned ? 1 : involved ? 0.6 : 0.3)
          this.sound.bonk(e.k, e.pinned, involved ? 1 : near(e.x, e.y))
          // Bonked off another's tray, it is caught all the same.
          const by = s.cs[e.a]
          if (e.star && by) this.caught(by, mine)
          break
        }
        case "clash":
          this.fx.burst("star", e.x, e.y, 1, 6, ["#ffffff", "#ffe14a"], 2.5, 3)
          this.fx.word(words.draw("clash"), e.x, e.y, 2, "#ffffff")
          this.sound.clash()
          break
        case "shrug":
          this.fx.word(words.draw("shrug"), e.x, e.y, 3, "#ffd0d0")
          this.renderer.shake(e.v, 0.3)
          this.sound.shrug()
          break
        case "grab": {
          const c = s.cs[e.c]
          if (!c) break
          if (e.k === STAR) {
            this.caught(c, e.c === me)
            break
          }
          this.sound.grab(c.stack.length, e.c === me, e.k === GOLD)
          if (e.k === GOLD && e.c === me) this.gain("+3", c, false, 0.9)
          break
        }
        case "topple": {
          const c = s.cs[e.c]
          if (!c) break
          this.renderer.shake(e.c, 0.8, "oof")
          this.fx.word(words.draw("topple"), c.x, c.y, 2.8, "#ffe0f0")
          this.sound.topple(e.c === me)
          break
        }
        case "splash": {
          const water = this.arena.edge === "water"
          // The tumble, the splash and the bob in a rubber ring play out in the renderer.
          this.renderer.fall(s, this.arena, e.c, this.looks[e.c] as Look, e.x, e.y, e.lost)
          this.fx.burst("drop", e.x, e.y, 0.2, 8, water ? ["#bfe6ff", "#ffffff"] : ["#ffffff", "#e6eeff"], 2.5, 4)
          this.sound.splash(water, e.c === me)
          if (e.c === me) {
            if (!this.calm()) this.shake = Math.min(1, this.shake + 0.5)
            const gone = s.cs[e.c]?.gone ?? false
            // Let the splash be seen before anything is asked; at once if it ends the round.
            if (s.phase === "done") this.hooks.splashed(e.lost, gone)
            else this.pendingSplash = { t: 1.3, lost: e.lost, gone }
            this.splashSpot = { x: e.x, y: e.y, at: this.time }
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
          this.fx.word(words.draw("stomp"), e.x, e.y, 3.5, "#ff9a8a", true)
          if (!this.calm()) this.shake = Math.min(1, this.shake + 0.7)
          this.sound.stomp()
          break
        case "whomp":
          this.fx.burst("spark", e.x, e.y, 0.6, 6, ["#ffb03a", "#ffffff"], 3, 2)
          this.fx.word(words.draw("whomp"), e.x, e.y, 2, "#ffd0a0")
          this.sound.whomp()
          break
        case "thud":
          this.fx.burst("dust", e.x, e.y, 0.1, 3, ["#ffffff"], 1, 0.4)
          break
        case "gust":
          this.sound.gust(e.phase)
          if (e.phase === 1 && big) this.hooks.call(words.draw("wind"))
          break
        case "flip":
          this.sound.flip()
          break
        case "land":
          if (near(e.x, e.y) > 0.5) this.sound.land()
          if (e.k === STAR) {
            this.fx.burst("star", e.x, e.y, 0.3, 14, ["#ffd84a", "#ffffff"], 3.5, 4)
            this.fx.ring(e.x, e.y, 0.5, 8, "#ffd84a", 0.6, 5)
          }
          break
        case "soon":
          if (big) {
            this.sound.soon(e.kind)
            this.hooks.call(words.draw(e.kind), e.kind === "star" ? "gold" : "good")
          }
          break
        case "happen":
          if (e.kind === "squeeze") this.renderer.cheer(0, 0, 0.6, 99)
          break
        case "hop": {
          const c = s.cs[e.c]
          if (!c) break
          this.fx.burst("drop", c.x, c.y, 0.2, 8, ["#d4fff2", "#ffffff"], 2, 2)
          this.fx.word(words.draw("hop"), c.x, c.y, 2.2, "#d4fff2", false, 0.7)
          this.sound.zip(true)
          break
        }
        case "again": {
          const c = s.cs[e.c]
          if (c) this.fx.word(words.draw("again"), c.x, c.y, 2.6, "#e3d4ff", true, 0.9, true)
          break
        }
        case "block":
          this.fx.burst("spark", e.x, e.y, 1, 12, ["#bfe9ff", "#ffffff"], 4, 3)
          this.fx.pow(e.x, e.y, 1.6, 0.8, "#bfe9ff", 0.4)
          this.fx.word(words.draw("clang"), e.x, e.y, 2, "#bfe9ff", true)
          this.renderer.cheer(e.x, e.y, 0.8)
          if (e.a === me || this.onScreen(e.x, e.y)) this.hold = Math.max(this.hold, 0.08)
          this.sound.clang()
          break
        case "bank":
          this.fx.burst("spark", e.x, e.y, 0.6, 8, ["#ffb03a", "#ffffff"], 3, 2)
          this.fx.word(words.draw("bank"), e.x, e.y, 1.6, "#fff0dc", false, 0.7)
          this.sound.zip(false)
          break
        case "jam":
          this.fx.burst("drop", e.x, e.y, 0.3, 12, ["#e0306e", "#b0174e"], 3, 3)
          this.fx.word(words.draw("jam"), e.x, e.y, 1.4, "#ffb0c8", false, 0.8)
          this.sound.splat()
          break
        case "puff":
          this.fx.ring(e.x, e.y, 0.5, 7, "#d8f3ff", 0.45, 5)
          this.fx.burst("dust", e.x, e.y, 0.8, 12, ["#ffffff", "#d8f3ff"], 4, 0.6)
          this.fx.word(words.draw("puff"), e.x, e.y, 2.4, "#d8f3ff", e.n > 0, 0.8)
          this.sound.puff(e.pow)
          break
        case "angry": {
          const c = s.cs[e.c]
          if (big) this.hooks.call("Big Wob is cross!", "bad")
          if (c) this.fx.burst("dust", c.x, c.y, 0.2, 16, ["#ffffff", "#ffc0b0"], 4, 1)
          if (!this.calm()) this.shake = Math.min(1, this.shake + 0.6)
          this.sound.growl()
          break
        }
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
      if (g.kind === "win" || g.kind === "top3" || g.kind === "dry") continue
      if (goalMet(g, this.state, this.log)) {
        this.goalsMet[i] = true
        this.hooks.goal(i)
      }
    }
  }

  /** The number on each goal's picture, as it stands. */
  numbers(): (number | null)[] {
    return this.goals.map((g) => goalLeft(g, this.state, this.log))
  }

  /** The jelly everyone raced for, on a tray: a burst and a cheer for whoever has it, and its own fanfare for the child. */
  private caught(c: Critter, mine: boolean): void {
    this.fx.ring(c.x, c.y, 0.5, 14, "#ffd84a", 0.6, 6)
    this.fx.burst("star", c.x, c.y, 1.2, mine ? 22 : 10, ["#ffd84a", "#ffffff", "#ffb03a"], 5, 5)
    this.renderer.cheer(c.x, c.y, mine ? 1.3 : 0.7, mine ? 18 : 9)
    if (mine) {
      this.fx.pow(c.x, c.y, 1.6, 1.4, "#ffd84a", 0.7)
      // Under its feet: the number over the tower has just grown, and is what to look at.
      this.fx.word(words.draw("bigGold"), c.x, c.y, -1.1, "#ffd84a", true, 1.3)
      // Only the child's own: a rival's, close by, would read as the child's.
      this.gain("+5", c, true, 1.3)
      this.renderer.shake(c.id, 0.6, "proud")
      this.hold = Math.max(this.hold, 0.09)
    }
    this.sound.bigGold(mine)
  }

  /** What a gold jelly brought, beside the tower, on the side with more room: never over the number it adds to. */
  private gain(text: string, c: { readonly x: number; readonly y: number }, big: boolean, life: number): void {
    const v = this.view
    const side = v && project(v, c.x, c.y)[0] > v.width / 2 ? -1 : 1
    const [dx, dy] = screenToWorldDir(v?.turned ?? false, side, 0)
    this.fx.word(text, c.x + dx * 1.5, c.y + dy * 1.5, 1.1, "#ffd84a", big, life)
  }

  /** How far along each goal is, for the rings round their pictures. */
  progress(): number[] {
    return this.goals.map((g) => goalProgress(g, this.state, this.log))
  }

  /** The bell: whoever has the round hops under a crown, confetti over them; everyone else sits down. */
  private ring(): void {
    const s = this.state
    this.winners = winnersOf(s)
    this.slow = 0
    this.hold = 0
    this.renderer.over = { winners: new Set(this.winners), at: this.time }
    for (const id of this.winners) {
      const c = s.cs[id]
      if (!c || !inPlay(c)) continue
      this.fx.burst("confetti", c.x, c.y, 2, 26, ["#ffd84a", "#ff8fa8", "#7fd1ff", "#9dff8a"], 3, 6)
      this.fx.ring(c.x, c.y, 0.6, 9, "#ffd84a", 0.6, 5)
      this.renderer.cheer(c.x, c.y, 1.4, 99)
    }
  }

  /** The numbers no call may cover: the child's own, and after the bell the winners'. */
  get badges(): readonly Box[] {
    return this.kind === "play" ? this.renderer.badges : []
  }

  // ─── Drawing ───────────────────────────────────────────────────────────────

  private get arena() {
    return arenaFor(this.state.cfg.arena, this.state.cfg.layout ?? 0)
  }

  /** Is a world point on screen now? */
  private onScreen(x: number, y: number): boolean {
    const v = this.view
    if (!v) return true
    const [px, py] = project(v, x, y)
    return px > -20 && px < v.width + 20 && py > -20 && py < v.height + 20
  }

  /** The screen jolts the way a hit went, and settles. */
  private kick(nx: number, ny: number, amount: number): void {
    const [a, b] = toAxes(this.view?.turned ?? false, nx, ny)
    const len = Math.hypot(a, b * TILT) || 1
    this.kickX = a / len
    this.kickY = (b * TILT) / len
    this.kickAmp = kickAfter(this.kickT, this.kickAmp, amount)
    this.kickT = 0
  }

  /** Snap the camera to where it should be (a new round, a new size). */
  snap(frame: Frame): void {
    void frame
    this.camReady = false
    this.view = null
  }

  draw(ctx: CanvasRenderingContext2D, dpr: number, whole: Frame): void {
    const s = this.state
    this.given = s.phase === "count" ? 1 : Math.max(0, this.given - this.lastDt * 2.2)
    const ease = this.given * this.given * (3 - 2 * this.given)
    const frame = ease > 0 ? { ...whole, top: whole.top + this.room.top * ease, bottom: whole.bottom + this.room.bottom * ease } : whole
    const arena = this.arena
    const range = zoomRange(arena, frame)
    const calm = this.calm()
    // The camera follows the child (the title: the middle), and comes in close
    // enough that the child and the critter nearest it fill the screen.
    const focus = this.kind === "attract" ? null : s.cs[this.child]
    let fx = 0
    let fy = 0
    let want = range.scale
    let lift = 0
    let reach = 0
    if (focus) {
      const home = focus.out > 0 && !focus.gone
      const watching = this.splashSpot && this.time - this.splashSpot.at < 1.9 ? this.splashSpot : null
      reach = watching ? 2.6 : 0
      fx = watching ? watching.x : home ? focus.hx * s.shrink : focus.x + focus.vx * 0.25
      fy = watching ? watching.y : home ? focus.hy * s.shrink : focus.y + focus.vy * 0.25
      const points: [number, number][] = [[fx, fy]]
      // The nearest critter, and any winding up at the child: what the child must see.
      let nearest: { x: number; y: number } | null = null
      let best = 9
      for (const c of s.cs) {
        if (c === focus || !inPlay(c)) continue
        const d = Math.hypot(c.x - fx, c.y - fy)
        if (d < best) {
          best = d
          nearest = c
        }
        if (c.charge > 0 && d < dashRange(c, c.charge) + 2.5) points.push([c.x, c.y])
      }
      // After the bell: the child and whoever won.
      const first = s.phase === "done" ? s.cs[this.winners.includes(this.child) ? this.child : (this.winners[0] ?? -1)] : undefined
      if (first && inPlay(first)) {
        points.push([first.x, first.y])
        fx += (first.x - fx) * 0.5
        fy += (first.y - fy) * 0.5
      } else if (nearest) {
        points.push([nearest.x, nearest.y])
        fx += (nearest.x - fx) * 0.3
        fy += (nearest.y - fy) * 0.3
      }
      want = this.kind === "play" ? framing(range, frame, points) : range.scale
      if (!home) lift = tallFor(this.zoom || range.scale, frame.height - frame.top)(score(focus)) * 0.45
    }
    if (calm) want = (range.scale + range.near) / 2
    if (!this.camReady) {
      this.camX = fx
      this.camY = fy
      this.zoom = want
      this.camReady = true
    } else {
      const k = 1 - Math.exp(-this.lastDt * 5)
      this.camX += (fx - this.camX) * k
      this.camY += (fy - this.camY) * k
      // Out quickly when something comes near, in slowly when it is quiet.
      const z = 1 - Math.exp(-this.lastDt * (want < this.zoom ? 3.2 : 1.1))
      this.zoom += (want - this.zoom) * z
    }
    this.zoom = Math.max(range.scale, Math.min(range.near, this.zoom))
    const view = follow(arena, frame, this.zoom, range.turned, this.camX, this.camY, lift, reach)
    this.view = view
    this.fx.top = frame.top
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.fillStyle = "#3f8a3a"
    ctx.fillRect(0, 0, frame.width, frame.height)
    if (!calm) {
      let ox = 0
      let oy = 0
      if (this.shake > 0) {
        const a = this.shake * this.shake * 7
        ox += Math.sin(this.time * 71) * a
        oy += Math.cos(this.time * 53) * a
      }
      if (this.kickT < 0.5) {
        // A kick the way the hit went, ringing out.
        const k = this.kickAmp * 10 * Math.exp(-this.kickT * 9) * Math.cos(this.kickT * 40)
        ox += this.kickX * k
        oy += this.kickY * k
      }
      if (ox !== 0 || oy !== 0) ctx.translate(ox, oy)
    }
    this.renderer.ratio = dpr
    this.renderer.draw(
      ctx,
      {
        state: s,
        arena,
        view,
        looks: this.looks,
        intents: this.intents,
        child: this.child,
        time: this.time,
        dt: this.scenery ? 0 : this.lastDt,
        names: s.phase === "count" && this.kind === "play",
        ceiling: this.kind === "attract" ? frame.top - 50 : frame.top,
        hasChild: this.kind === "play",
        calm,
        floorScale: range.near,
        lean: this.fx.budget < 0.7,
        button: this.button,
      },
      this.fx,
    )
    ctx.setTransform(1, 0, 0, 1, 0, 0)
  }

  /** How the round is going for the child, for a score to follow. */
  tension(): ScoreState {
    const s = this.state
    const me = s.cs[this.child]
    if (s.phase === "count") return "count"
    if (!me) return "calm"
    if (me.gone) return "bubble"
    if (s.rush) return "rush"
    for (const [i, c] of s.cs.entries()) if (c.charge > 6 && inPlay(c) && this.intents[i]?.target === this.child && this.intents[i]?.kind === "hunt" && Math.hypot(c.x - me.x, c.y - me.y) < 5) return "danger"
    const mine = score(me)
    const best = s.cs.reduce((n, c) => (c.team !== me.team ? Math.max(n, score(c)) : n), 0)
    if (s.left < 45 * TICK_HZ && Math.abs(mine - best) <= 3) return "tense"
    return mine > best && mine >= 5 ? "lead" : "calm"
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
export function attractLineup(arena: Lineup["cfg"]["arena"] = "green", seed = 77, friends: readonly CastId[] = []): Lineup {
  // Friends come first: they are the ones who turn up to play on the title.
  const casts = [...friends, ...(["gobbo", "bonko", "fizz", "clank"] as const).filter((c) => !friends.includes(c))].slice(0, 4)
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
