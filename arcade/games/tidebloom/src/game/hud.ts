// What sits beside the pool in play: the menu, the goals as counters, the
// moves left (or the score), the swell, the pearls, and the hint and undo
// buttons. No clock: the host's bar shows the time left. Upright it is a bar
// over the pool; wide it is a column beside it.

import { SPECIES } from "../core/creatures.ts"
import { type Game, type GoalKind, TIDE } from "../core/game.ts"
import { shellsByLines, twoLine } from "../core/levels.ts"
import { h } from "./dom.ts"
import { ic, type IconName } from "./icons.ts"
import type { Rect } from "./layout.ts"

const GOAL_ICON: Record<GoalKind, IconName> = { free: "friend", bloom: "bud", crust: "crust", kelp: "kelp", score: "score", lines: "lines" }
const GOAL_LABEL: Record<GoalKind, string> = { free: "Friends to free", bloom: "Buds to bloom", crust: "Crusts to clear", kelp: "Kelp to cut", score: "Points", lines: "Lines" }

export type HudActions = { menu: () => void; hint: () => void; undo: () => void }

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
  /** Under the moves in a level: the shells still in reach. */
  private readonly lineRow: HTMLElement
  private readonly lineShells: HTMLElement[]
  private readonly clockNum: HTMLElement
  private chips = new Map<GoalKind, { el: HTMLElement; num: HTMLElement; shown: number }>()
  private shownScore = -1
  private scoreTarget = 0
  private scoreShown = 0

  constructor(actions: HudActions) {
    const menu = h("button", { class: "hud-btn menu-btn", label: "Menu", on: actions.menu }, ic("menu", 26))
    this.movesNum = h("span", { class: "moves-num", text: "0" })
    this.movesLabel = h("span", { class: "moves-label", text: "moves" })
    this.lineShells = [0, 1, 2].map(() => ic("shell", 13))
    this.lineRow = h("span", { class: "moves-shells", attrs: { hidden: "" } }, ...this.lineShells)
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

  place(rect: Rect, wide: boolean): void {
    const s = this.root.style
    s.left = `${Math.round(rect.x)}px`
    s.top = `${Math.round(rect.y)}px`
    s.width = `${Math.round(rect.w)}px`
    s.height = `${Math.round(rect.h)}px`
    this.root.classList.toggle("wide", wide)
    this.root.classList.toggle("tall", !wide)
  }

  show(game: Game): void {
    this.root.hidden = false
    this.goals.replaceChildren()
    this.chips.clear()
    for (const goal of game.goals) {
      const num = h("span", { class: "chip-num" })
      const first = game.mode === "level" && goal.kind === "free" ? firstFriend(game) : undefined
      const el = h("div", { class: `chip ${goal.kind}`, label: GOAL_LABEL[goal.kind] }, ic(GOAL_ICON[goal.kind], 24, "icon chip-icon", first), num)
      this.goals.append(el)
      this.chips.set(goal.kind, { el, num, shown: -1 })
    }
    this.shownScore = -1
    this.scoreShown = game.score
    this.scoreTarget = game.score
    this.update(game, 0)
  }

  /** The time left, when the host does not show it; null hides it. */
  clock(text: string | null): void {
    this.clockEl.hidden = text === null
    if (text !== null && this.clockNum.textContent !== text) this.clockNum.textContent = text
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

  update(game: Game, dt: number, pearls = 0, hintFree = false, teach = false): void {
    // A level: the moves left before a shell slips away, and the shells still in reach. Endless: the score.
    this.lineRow.hidden = true
    this.movesLabel.hidden = false
    if (game.mode !== "endless" && game.budget !== null && !teach) {
      const three = game.budget
      const reach = shellsByLines(three, game.moves + 1, game.tides)
      for (const [i, el] of this.lineShells.entries()) el.classList.toggle("off", i >= reach)
      this.lineRow.hidden = false
      this.lineRow.setAttribute("aria-label", reach === 1 ? "One shell" : `${reach} shells in reach`)
      if (reach > 1) {
        const left = (reach === 3 ? three : twoLine(three)) - game.moves
        this.movesNum.textContent = String(left)
        this.movesLabel.hidden = true
        this.moves.setAttribute("aria-label", `${left} ${left === 1 ? "move" : "moves"} for ${reach} shells`)
        this.moves.classList.toggle("low", left <= 2)
      } else {
        this.movesNum.textContent = String(game.moves)
        this.movesLabel.hidden = true
        this.moves.setAttribute("aria-label", `${game.moves} moves`)
        this.moves.classList.remove("low")
      }
      this.moves.style.visibility = ""
    } else if (game.mode !== "level") {
      this.scoreTarget = game.score
      if (this.scoreShown < this.scoreTarget) this.scoreShown = Math.min(this.scoreTarget, this.scoreShown + Math.max(1, (this.scoreTarget - this.scoreShown) * Math.min(1, dt * 8)))
      else this.scoreShown = this.scoreTarget
      const n = Math.round(this.scoreShown)
      if (n !== this.shownScore) {
        this.shownScore = n
        this.movesNum.textContent = n.toLocaleString()
      }
      this.movesLabel.textContent = game.mode === "daily" ? `${game.moves} moves` : "points"
      this.moves.classList.remove("low")
      this.moves.style.visibility = ""
    } else this.moves.style.visibility = "hidden"
    for (const goal of game.goals) {
      const chip = this.chips.get(goal.kind)
      if (!chip) continue
      const have = Math.min(goal.need, game.progress(goal.kind))
      const shownValue = goal.kind === "score" ? `${have}/${goal.need}` : `${have}/${goal.need}`
      if (have !== chip.shown) {
        chip.shown = have
        chip.num.textContent = shownValue
        chip.el.classList.toggle("done", have >= goal.need)
      }
    }
    this.swellNum.textContent = `×${Math.max(1, game.swell)}`
    this.swell.classList.toggle("live", game.swell >= 1)
    this.swell.classList.toggle("high", game.swell >= 3)
    for (let i = 0; i < this.tideDots.length; i++) (this.tideDots[i] as HTMLElement).classList.toggle("on", game.swell > 0 && i < game.tide)
    this.pearlNum.textContent = String(pearls)
    const canHint = !game.over && (hintFree || pearls >= 1)
    const canUndo = game.canUndo() && pearls >= 1
    this.hintButton.disabled = !canHint
    this.undoButton.disabled = !canUndo
    this.hintCost.hidden = hintFree
  }
}

function firstFriend(game: Game) {
  const b = game.board
  for (let i = 0; i < b.who.length; i++) if ((b.who[i] as number) > 0) return SPECIES[(b.who[i] as number) - 1]
  return undefined
}
