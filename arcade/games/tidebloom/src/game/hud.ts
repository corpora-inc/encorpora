// What sits beside the pool in play: the menu, the goals as counters, the
// moves left (or the score), the swell, the pearls, and the hint and undo
// buttons. No clock: the host's bar shows the time left. Upright it is a bar
// over the pool; wide it is a column beside it.

import { friendOf } from "../core/creatures.ts"
import { type Game, type GoalKind, TIDE } from "../core/game.ts"
import { type GoalKey, goalProgress, goalText, type RunGoal } from "../core/goals.ts"
import { atStake } from "../core/levels.ts"
import { h } from "./dom.ts"
import { ic, type IconName } from "./icons.ts"
import type { Rect } from "./layout.ts"

const GOAL_ICON: Record<GoalKind, IconName> = { free: "friend", bloom: "bud", crust: "crust", kelp: "kelp", pearl: "pearl", score: "score", lines: "lines" }
const GOAL_LABEL: Record<GoalKind, string> = { free: "Friends to free", bloom: "Buds to bloom", crust: "Crusts to clear", kelp: "Kelp to cut", pearl: "Pearls to find", score: "Points", lines: "Lines" }

export type HudActions = { menu: () => void; hint: () => void; undo: () => void; goal: (words: string) => void }

export class Hud {
  readonly root: HTMLElement
  private readonly goals: HTMLElement
  private readonly moves: HTMLElement
  private readonly movesNum: HTMLElement
  private readonly movesLabel: HTMLElement
  private readonly swell: HTMLElement
  private readonly swellNum: HTMLElement
  private readonly tideDots: HTMLElement[]
  readonly hintButton: HTMLButtonElement
  readonly undoButton: HTMLButtonElement
  private readonly hintCost: HTMLElement
  private readonly undoCost: HTMLElement
  private readonly pearls: HTMLElement
  private readonly pearlNum: HTMLElement
  private readonly clockEl: HTMLElement
  /**
   * A level: its three shells. The moves left belong to one of them, and stand
   * under it: it tips as they run out, falls, and the next one has its own.
   * The first never goes and has no number: nothing is lost by running out.
   */
  private readonly lineRow: HTMLElement
  private readonly lineShells: { readonly el: HTMLElement; readonly num: HTMLElement }[]
  private readonly clockNum: HTMLElement
  private chips = new Map<GoalKind, { el: HTMLElement; num: HTMLElement; shown: number }>()
  /** Endless: the three run goals. */
  private runGoals: { goal: RunGoal; el: HTMLElement; num: HTMLElement; met: boolean; shown: string }[] = []
  private shownScore = -1
  private scoreTarget = 0
  private scoreShown = 0

  private readonly actions: HudActions

  constructor(actions: HudActions) {
    this.actions = actions
    const menu = h("button", { class: "hud-btn menu-btn", label: "Menu", on: actions.menu }, ic("menu", 26))
    this.movesNum = h("span", { class: "moves-num", text: "0" })
    this.movesLabel = h("span", { class: "moves-label", text: "moves" })
    this.lineShells = [0, 1, 2].map(() => {
      const num = h("span", { class: "line-num" })
      return { el: h("span", { class: "line-shell" }, h("span", { class: "line-pic" }, ic("shell", 24)), num), num }
    })
    this.lineRow = h("span", { class: "moves-shells", attrs: { hidden: "" } }, ...this.lineShells.map((s) => s.el))
    this.moves = h("div", { class: "moves" }, this.movesNum, this.movesLabel, this.lineRow)
    this.goals = h("div", { class: "goals" })
    this.swellNum = h("span", { class: "swell-num", text: "×1" })
    this.tideDots = Array.from({ length: TIDE }, () => h("span", { class: "tide-dot" }))
    this.swell = h("div", { class: "swell", label: "Swell" }, ic("wave", 22), this.swellNum, h("span", { class: "tide-dots" }, ...this.tideDots))
    this.hintCost = h("span", { class: "cost" }, ic("pearl", 14), h("span", { text: "1" }))
    this.undoCost = h("span", { class: "cost" }, ic("pearl", 14), h("span", { text: "1" }))
    this.hintButton = h("button", { class: "hud-btn hint", label: "Hint", on: actions.hint }, ic("hint", 28), this.hintCost)
    this.undoButton = h("button", { class: "hud-btn undo", label: "Undo", on: actions.undo }, ic("undo", 26), this.undoCost)
    this.pearlNum = h("span", { text: "0" })
    this.pearls = h("div", { class: "pearls", label: "Pearls" }, ic("pearl", 20), this.pearlNum)
    this.clockNum = h("span", { text: "" })
    this.clockEl = h("div", { class: "clock", label: "Time left", attrs: { hidden: "" } }, ic("clock", 18), this.clockNum)
    this.root = h(
      "div",
      { class: "hud", attrs: { hidden: "" } },
      h("div", { class: "hud-row" }, menu, this.moves, this.pearls, h("div", { class: "hud-tools" }, this.hintButton, this.undoButton)),
      h("div", { class: "hud-row2" }, this.goals, this.clockEl, this.swell),
    )
  }

  place(rect: Rect, wide: boolean, roomy = false): void {
    const s = this.root.style
    s.left = `${Math.round(rect.x)}px`
    s.top = `${Math.round(rect.y)}px`
    s.width = `${Math.round(rect.w)}px`
    s.height = `${Math.round(rect.h)}px`
    this.root.classList.toggle("wide", wide)
    this.root.classList.toggle("tall", !wide)
    this.root.classList.toggle("roomy", roomy)
    this.fit()
  }

  /** Endless: the run's three goals, and which are met. Call before `show`, and again when one is met. */
  setRunGoals(list: readonly RunGoal[], met: readonly boolean[]): void {
    const same = this.runGoals.length === list.length && this.runGoals.every((r, i) => r.goal === list[i])
    if (same) {
      for (const [i, r] of this.runGoals.entries()) {
        const now = met[i] === true
        if (now && !r.met) {
          r.el.classList.add("done")
          r.el.classList.remove("bump")
          void r.el.offsetWidth
          r.el.classList.add("bump")
        }
        r.met = now
      }
      return
    }
    this.runGoals = list.map((goal, i) => {
      const num = h("span", { class: "chip-num" })
      const el = h("div", { class: `chip run-goal${met[i] ? " done" : ""}`, label: goalText(goal), attrs: { "data-goal": "" } }, ic(RUN_GOAL_ICON[goal.key], 20, "icon chip-icon"), num)
      // It says what it is in words, in the hand that touches it.
      el.addEventListener("click", () => this.actions.goal(goalText(goal)))
      return { goal, el, num, met: met[i] === true, shown: "" }
    })
  }

  show(game: Game): void {
    this.root.hidden = false
    this.goals.replaceChildren()
    this.chips.clear()
    this.run = game
    if (game.mode === "endless") for (const r of this.runGoals) this.goals.append(r.el)
    for (const goal of game.goals) {
      const num = h("span", { class: "chip-num" })
      const first = game.mode === "level" && goal.kind === "free" ? firstFriend(game) : undefined
      const el = h("div", { class: `chip ${goal.kind}`, label: GOAL_LABEL[goal.kind] }, ic(GOAL_ICON[goal.kind], 24, "icon chip-icon", first), num)
      this.goals.append(el)
      this.chips.set(goal.kind, { el, num, shown: -1 })
    }
    this.shownScore = -1
    this.movesNum.dataset["digits"] = ""
    this.brief = false
    this.moves.classList.remove("snug")
    this.movesNum.style.fontSize = ""
    this.scoreShown = game.score
    this.scoreTarget = game.score
    this.update(game, 0)
    this.fit()
  }

  /** The time left, when the host does not show it; null hides it. */
  clock(text: string | null): void {
    const hide = text === null
    if (this.clockEl.hidden !== hide) {
      this.clockEl.hidden = hide
      this.fit()
    }
    if (text !== null && this.clockNum.textContent !== text) this.clockNum.textContent = text
  }

  /** When the bar is crowded (four goals and a clock on a small screen), the swell drops its dots and each endless goal says only what it is after, beside its picture; still crowded, everything draws in. */
  private fit(): void {
    if (this.root.hidden) return
    this.root.classList.remove("tight", "tiny")
    this.fitScore()
    this.sayGoals()
    if (!this.crowded()) return
    this.root.classList.add("tight")
    this.sayGoals()
    if (this.crowded()) this.root.classList.add("tiny")
  }

  /** The score is said short ("123k"): there is no room for all of it. */
  private brief = false
  /** The score as large as its box has room for, whatever the letters: smaller, then in thousands. */
  private fitScore(): void {
    const full = this.movesNum.dataset["digits"]
    if (!full) return
    const n = Math.max(0, this.shownScore)
    const over = () => {
      const s = getComputedStyle(this.moves)
      return this.movesNum.getBoundingClientRect().width > this.moves.clientWidth - Number.parseFloat(s.paddingLeft) - Number.parseFloat(s.paddingRight) + 0.5
    }
    for (const brief of [false, true]) {
      this.brief = brief
      this.movesNum.textContent = brief ? short(n) : full
      this.movesNum.style.fontSize = ""
      this.moves.classList.remove("snug")
      if (!over()) return
      this.moves.classList.add("snug")
      for (let size = Number.parseFloat(getComputedStyle(this.movesNum).fontSize); over() && size > 17; size--) this.movesNum.style.fontSize = `${size - 1}px`
      if (!over()) return
    }
  }

  /** Whether the goals, the clock and the swell need more room than there is. */
  private crowded(): boolean {
    if (this.root.classList.contains("wide")) return this.root.scrollHeight > this.root.clientHeight + 1 || this.crowdedColumn()
    // Measured chip by chip: a row that squeezes its goals overlaps before it scrolls.
    const row = this.goals.parentElement as HTMLElement
    const chips = [...this.goals.children, this.clockEl, this.swell].filter((el) => !(el as HTMLElement).hidden)
    return chips.reduce((w, el) => w + el.getBoundingClientRect().width + 5, -5) > row.clientWidth + 0.5
  }

  /** Wide: whether the column's chips reach down into the tools at its foot. */
  private crowdedColumn(): boolean {
    const tools = this.hintButton.parentElement as HTMLElement
    const top = tools.getBoundingClientRect().top
    let bottom = 0
    for (const el of [this.goals, this.swell, this.clockEl, this.pearls, this.moves]) if (!el.hidden) bottom = Math.max(bottom, el.getBoundingClientRect().bottom)
    return bottom > top - 4
  }

  private run: Game | null = null
  /** The run's goals, as the room allows. */
  private sayGoals(game = this.run): void {
    this.run = game
    if (game?.mode !== "endless") return
    // Crowded, a goal keeps its picture and says only what it is after.
    const tight = this.root.classList.contains("tight")
    for (const r of this.runGoals) {
      const have = Math.min(r.goal.need, goalProgress(game, r.goal.key))
      const text = r.met ? "✓" : !tight ? `${short(have)}/${short(r.goal.need)}` : r.goal.key === "swell" ? `×${r.goal.need}` : short(r.goal.need)
      if (text === r.shown) continue
      r.shown = text
      r.num.textContent = text
    }
  }

  hide(): void {
    this.root.hidden = true
  }

  /** Where friends swim to: the goal chip's picture, or the swell when there is no friend goal. */
  flyTarget(): HTMLElement {
    return (this.chips.get("free")?.el.querySelector(".chip-icon") as HTMLElement | null) ?? this.goals.firstElementChild?.querySelector(".chip-icon") ?? this.moves
  }

  bump(kind: GoalKind): void {
    const chip = this.chips.get(kind)
    if (!chip) return
    chip.el.classList.remove("bump")
    void chip.el.offsetWidth
    chip.el.classList.add("bump")
  }

  /** `flying`: friends freed and still swimming here: counted when they arrive. */
  update(game: Game, dt: number, { pearls, teach, canUndo, undoFree, flying }: { pearls: number; teach: boolean; canUndo: boolean; undoFree: boolean; flying: number } = { pearls: 0, teach: false, canUndo: false, undoFree: false, flying: 0 }): void {
    // A level: its shells, the one at stake with its moves. Endless: the score.
    this.lineRow.hidden = true
    this.movesLabel.hidden = false
    this.movesNum.hidden = false
    if (game.mode !== "endless" && game.budget !== null && !teach) {
      const { shells, left } = atStake(game.budget, game.moves, game.tides)
      for (const [i, { el, num }] of this.lineShells.entries()) {
        const mine = left !== null && i === shells - 1
        el.classList.toggle("off", i >= shells)
        el.classList.toggle("low", mine && left <= 2)
        // Upright till six are left, then over a little with each.
        el.style.setProperty("--tip", mine ? String(Math.max(0, 6 - left) / 6) : "0")
        const text = mine ? String(left) : ""
        if (num.textContent !== text) num.textContent = text
      }
      this.lineRow.hidden = false
      this.movesNum.hidden = true
      this.movesLabel.hidden = true
      this.moves.classList.remove("low")
      this.moves.setAttribute("aria-label", left === null ? "One shell, and it stays" : `${shells} shells: ${left} ${left === 1 ? "move" : "moves"} keep the last of them`)
      this.moves.style.visibility = ""
    } else if (game.mode !== "level") {
      this.scoreTarget = game.score
      if (this.scoreShown < this.scoreTarget) this.scoreShown = Math.min(this.scoreTarget, this.scoreShown + Math.max(1, (this.scoreTarget - this.scoreShown) * Math.min(1, dt * 8)))
      else this.scoreShown = this.scoreTarget
      const n = Math.round(this.scoreShown)
      if (n !== this.shownScore) {
        this.shownScore = n
        const text = n.toLocaleString()
        const longer = text.length !== this.movesNum.dataset["digits"]?.length
        this.movesNum.dataset["digits"] = text
        if (longer) this.fitScore()
        else this.movesNum.textContent = this.brief ? short(n) : text
      }
      this.movesLabel.textContent = game.mode === "daily" ? `${game.moves} moves` : "points"
      this.moves.classList.remove("low")
      this.moves.setAttribute("aria-label", `${this.shownScore} points`)
      this.moves.style.visibility = ""
    } else this.moves.style.visibility = "hidden"
    for (const goal of game.goals) {
      const chip = this.chips.get(goal.kind)
      if (!chip) continue
      const have = Math.min(goal.need, game.progress(goal.kind) - (goal.kind === "free" ? Math.min(flying, game.freed) : 0))
      if (have !== chip.shown) {
        chip.shown = have
        chip.num.textContent = `${have}/${goal.need}`
        chip.el.classList.toggle("done", have >= goal.need)
      }
    }
    this.sayGoals(game)
    this.swellNum.textContent = `×${Math.max(1, game.swell)}`
    this.swell.classList.toggle("live", game.swell >= 1)
    this.swell.classList.toggle("high", game.swell >= 3)
    for (let i = 0; i < this.tideDots.length; i++) (this.tideDots[i] as HTMLElement).classList.toggle("on", game.swell > 0 && i < game.tide)
    const longer = String(pearls).length !== this.pearlNum.textContent?.length
    this.pearlNum.textContent = String(pearls)
    // More pearls leave the score less room.
    if (longer) this.fit()
    const canHint = !game.over && (teach || pearls >= 1)
    this.hintButton.disabled = !canHint
    this.undoButton.disabled = !canUndo
    this.hintCost.hidden = teach
    this.undoCost.hidden = undoFree
  }
}

export const RUN_GOAL_ICON: Record<GoalKey, IconName> = {
  friends: "friend",
  swell: "wave",
  score: "score",
  lines: "lines",
  multi: "multi",
  stars: "star",
  kelp: "kelp",
  barnacles: "crust",
  pearls: "pearl",
}

/** A number for a small chip: 2500 → "2.5k". */
export function short(n: number): string {
  if (n < 1000) return String(n)
  const k = n / 1000
  return `${k >= 10 ? Math.floor(k) : Math.floor(k * 10) / 10}k`
}

function firstFriend(game: Game) {
  const b = game.board
  for (let i = 0; i < b.who.length; i++) if ((b.who[i] as number) > 0) return friendOf((b.who[i] as number) - 1)
  return undefined
}
