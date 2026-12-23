// The `double-tap` rule: a quick second tap does nothing that one tap would
// not. Each control on the title, and on the screens one tap leads to, is
// tapped once in one fresh session and twice in another, and what came of it
// is compared. A second tap that pressed what the first brought up, or a
// locked control, shows as a round begun, something asked for, or a screen
// gone past.

import { type Control, controlsInFrame } from "./controls.ts"
import type { Finding } from "./files.ts"
import { handsOn } from "./hands.ts"
import { type Session, sleep } from "./stand.ts"

export const DOUBLE_TAP = {
  /** From the first tap lifting to the second coming down: an eager child's. */
  gapMs: 120,
  /** How long a screen has to come up and be read: longer than any guard against a stray tap. */
  settleMs: 1_000,
  /** Lifts further apart than this, on a slow machine, were no double tap: the kit's guard ends at 350. */
  mostMs: 300,
  /** How often a double tap that came out too slow is tried again. */
  tries: 3,
  /** The most controls tried on the title, and on all the screens behind it together. */
  title: 8,
  deeper: 10,
} as const

/** What a second finger came down on. `name` is null for the stage. */
export type Second = {
  readonly name: string | null
  readonly locked: boolean
  /** What the first finger came down on: the very element, or it drawn again in its place on the same screen, under whatever words. */
  readonly same: boolean
}
export type Outcome = {
  /** Rounds begun, problems and spends asked for. */
  readonly asked: number
  readonly begun: number
  /** The names of the controls on screen, numbers left out: they may count on. */
  readonly screen: string
  readonly second: Second | null
}

export const plain = (label: string) => label.replace(/\d[\d.,]*/g, "#").replace(/\s+/g, " ").trim()

/** What is wrong with a control that did `twice` when tapped twice and `once` when tapped once, or null. */
export function judgeDoubleTap(label: string, once: Outcome, twice: Outcome): string | null {
  if (once.asked === twice.asked && once.screen === twice.screen) return null
  const { second } = twice
  // The same button, still there or drawn again: a page turned twice, a switch put back. Meant.
  if (second && !second.locked && second.name !== null && (second.same || plain(second.name) === plain(label))) return null
  // The first tap began play, and the second is the child's first move in it.
  if (once.begun > 0 && second?.name === null) return null
  const on = second?.name == null ? "the stage behind it" : `"${second.name}"${second.locked ? ", which is locked" : ""}`
  const came = twice.asked > once.asked ? `${twice.asked - once.asked} more begun or asked for than one tap does` : "a screen went by unseen"
  return `"${label}" tapped twice: the second tap fell on ${on}, and ${came}`
}

/** The controls of a screen to try: each name once, so a page of levels is one. */
export function toTry(controls: readonly Control[], most: number): string[] {
  const names = new Map<string, string>()
  for (const { label, disabled, covered } of controls) if (label && !disabled && !covered && !names.has(plain(label))) names.set(plain(label), label)
  return [...names.values()].slice(0, most)
}

/**
 * What several sessions of each say together. A finding stands only if every
 * double tap did it, one tap always came out the same, and no double tap came
 * out as one tap did. Otherwise the screen changes by itself: "unsteady".
 */
export function judgeAll(label: string, once: readonly Outcome[], twice: readonly Outcome[]): string | "unsteady" | null {
  const [first] = once
  if (!first) return null
  if (once.some((o) => o.asked !== first.asked || o.screen !== first.screen)) return "unsteady"
  const said = twice.map((t) => judgeDoubleTap(label, first, t))
  if (said.every((s) => s === null)) return null
  return said.includes(null) ? "unsteady" : (said[0] ?? null)
}

type Visit = { readonly outcome: Outcome; readonly controls: Control[] }

export async function doubleTaps(tools: {
  readonly open: () => Promise<Session>
  readonly close: (session: Session) => Promise<void>
  /** Rounds begun, problems and spends asked for so far. */
  readonly asked: (session: Session) => Promise<{ readonly begun: number; readonly asked: number }>
}): Promise<Finding & { partial?: string }> {
  const problems: string[] = []

  /** A fresh child taps through `path`, resting on each screen, the last of it `times` times. Null: a control was not there. */
  const visit = async (path: readonly string[], times: number): Promise<Visit | "slow" | null> => {
    const session = await tools.open()
    try {
      const { frame } = session.game
      await sleep(DOUBLE_TAP.settleMs)
      const hands = await handsOn(session, true)
      await frame.evaluate(() => {
        const presses: Second[] = []
        const lifts: number[] = []
        const CONTROLS = "button, a[href], input, select, textarea, summary, [role=button], [role=link], [role=tab]"
        type Seen = { readonly name: string; readonly box: DOMRect }
        let last: { readonly el: Element; readonly box: DOMRect; readonly others: readonly Seen[] } | null = null
        const others = (but: Element): Seen[] =>
          Array.from(document.querySelectorAll(CONTROLS))
            .filter((el) => el !== but)
            .map((el) => ({ name: el.getAttribute("aria-label") ?? el.textContent ?? "", box: el.getBoundingClientRect() }))
            .filter(({ box }) => box.width > 0 && box.height > 0)
        /** They share half of the larger. */
        const overlap = (a: DOMRect, b: DOMRect) => {
          const across = Math.min(a.right, b.right) - Math.max(a.left, b.left)
          const down = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
          return across > 0 && down > 0 && across * down * 2 >= Math.max(a.width * a.height, b.width * b.height)
        }
        // As the tap guard tells it (`drawnAgain` in the pack SDK's tapzoom.ts).
        const drawnAgain = (on: Element) => {
          if (!last || last.el.isConnected || last.el.tagName !== on.tagName || !overlap(last.box, on.getBoundingClientRect())) return false
          const now = others(on)
          const kept = last.others.filter((was) => now.some((is) => is.name === was.name || overlap(is.box, was.box)))
          return kept.length * 2 > last.others.length
        }
        Object.assign(window, { __presses: presses, __lifts: lifts })
        window.addEventListener("pointerup", (event) => lifts.push(event.timeStamp), true)
        window.addEventListener("pointerdown", (event) => {
          const on = event.target instanceof Element ? event.target.closest(CONTROLS) : null
          presses.push({
            name: on ? ((on.getAttribute("aria-label") ?? "").trim() || (on.textContent ?? "").replace(/\s+/g, " ").trim()).slice(0, 80) : null,
            same: on !== null && (on === last?.el || drawnAgain(on)),
            locked: on !== null && (on.matches(":disabled") || on.getAttribute("aria-disabled") === "true"),
          })
          last = on && { el: on, box: on.getBoundingClientRect(), others: others(on) }
        }, true)
      })
      const look = () => frame.evaluate(controlsInFrame)
      for (const [i, label] of path.entries()) {
        const control = (await look()).find((c) => c.label === label && !c.disabled && !c.covered)
        if (!control) return null
        await hands.tap(control.press)
        if (i === path.length - 1 && times === 2) {
          await sleep(DOUBLE_TAP.gapMs)
          await hands.tap(control.press)
        }
        await sleep(DOUBLE_TAP.settleMs)
      }
      const controls = await look()
      problems.push(...session.errors)
      const { second, apart } = await frame.evaluate(() => {
        const { __presses, __lifts } = window as unknown as { __presses: Second[]; __lifts: number[] }
        return { second: __presses.at(-1) ?? null, apart: (__lifts.at(-1) ?? 0) - (__lifts.at(-2) ?? 0) }
      })
      if (times === 2 && apart > DOUBLE_TAP.mostMs) return "slow"
      return { outcome: { ...(await tools.asked(session)), screen: controls.map((c) => plain(c.label)).join("|"), second: times === 2 ? second : null }, controls }
    } finally {
      await tools.close(session)
    }
  }

  let tried = 0
  let unsteady = 0
  let slow = 0
  const one = async (path: readonly string[]) => {
    const seen = await visit(path, 1)
    return seen === "slow" ? null : seen
  }
  const two = async (path: readonly string[]) => {
    let seen = await visit(path, 2)
    for (let i = 1; seen === "slow" && i < DOUBLE_TAP.tries; i++) seen = await visit(path, 2)
    return seen
  }
  /** Returns what one tap led to. */
  const attempt = async (path: readonly string[]): Promise<Visit | null> => {
    const label = path.at(-1) as string
    const once = await one(path)
    const twice = once && (await two(path))
    if (!once || !twice) return once
    if (twice === "slow") {
      slow++
      return once
    }
    tried++
    if (judgeDoubleTap(label, once.outcome, twice.outcome) === null) return once
    // Twice more of each, before it is said.
    const ones = [once]
    const twos = [twice]
    for (let i = 0; i < 2; i++) {
      const [a, b] = [await one(path), await two(path)]
      if (a) ones.push(a)
      if (b && b !== "slow") twos.push(b)
    }
    const enough = ones.length === 3 && twos.length === 3
    const wrong = enough ? judgeAll(label, ones.map((v) => v.outcome), twos.map((v) => v.outcome)) : "unsteady"
    if (wrong === "unsteady") unsteady++
    else if (wrong !== null) problems.push(path.length > 1 ? `behind "${path[0]}", ${wrong}` : wrong)
    return once
  }

  const title = await one([])
  const behind: { readonly first: string; readonly labels: string[] }[] = []
  for (const first of toTry(title?.controls ?? [], DOUBLE_TAP.title)) {
    const once = await attempt([first])
    if (once && once.outcome.begun === 0 && once.outcome.screen !== title?.outcome.screen) behind.push({ first, labels: toTry(once.controls, DOUBLE_TAP.deeper) })
  }
  // One from each screen in turn, so that a full page does not take every turn.
  const deeper = Array.from({ length: DOUBLE_TAP.deeper }, (_, i) => behind.flatMap(({ first, labels }) => (labels[i] === undefined ? [] : [[first, labels[i]]]))).flat()
  for (const path of deeper.slice(0, DOUBLE_TAP.deeper)) await attempt(path)

  const unique = [...new Set(problems)]
  const notJudged = [
    ...(slow > 0 ? [`${slow} because this machine taps too slowly`] : []),
    ...(unsteady > 0 ? [`${unsteady} because the screens change by themselves`] : []),
  ]
  return {
    ok: unique.length === 0,
    detail: tried + slow === 0 ? "no control on the title for a finger" : `${tried} control${tried === 1 ? "" : "s"} tapped twice, on the title and one screen deeper`,
    problems: unique,
    ...(notJudged.length > 0 ? { partial: `double-tap: controls not judged: ${notJudged.join(", ")}` } : {}),
  }
}
