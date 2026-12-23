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
  /** The most controls tried on the title, and on all the screens behind it together. */
  title: 8,
  deeper: 10,
} as const

/** What a second finger came down on. `name` is null for the stage. */
export type Second = { readonly name: string | null; readonly locked: boolean }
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
  // The same button, still there or drawn again: a page turned twice, two bought. Meant.
  if (second && !second.locked && second.name !== null && plain(second.name) === plain(label)) return null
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

export async function doubleTaps(tools: {
  readonly open: () => Promise<Session>
  readonly close: (session: Session) => Promise<void>
  /** Rounds begun, problems and spends asked for so far. */
  readonly asked: (session: Session) => Promise<{ readonly begun: number; readonly asked: number }>
}): Promise<Finding> {
  const problems: string[] = []

  /** A fresh child taps through `path`, resting on each screen, the last of it `times` times. Null: a control was not there. */
  const visit = async (path: readonly string[], times: number): Promise<{ outcome: Outcome; controls: Control[] } | null> => {
    const session = await tools.open()
    try {
      const { frame } = session.game
      await sleep(DOUBLE_TAP.settleMs)
      const hands = await handsOn(session, true)
      await frame.evaluate(() => {
        const page = window as unknown as { __presses?: Second[] }
        const presses: Second[] = []
        page.__presses = presses
        window.addEventListener("pointerdown", (event) => {
          const on = event.target instanceof Element ? event.target.closest("button, a[href], input, select, textarea, summary, [role=button], [role=link], [role=tab]") : null
          presses.push({
            name: on ? ((on.getAttribute("aria-label") ?? "").trim() || (on.textContent ?? "").replace(/\s+/g, " ").trim()).slice(0, 80) : null,
            locked: on !== null && (on.matches(":disabled") || on.getAttribute("aria-disabled") === "true"),
          })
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
      const second = times === 2 ? await frame.evaluate(() => (window as unknown as { __presses: Second[] }).__presses.at(-1) ?? null) : null
      problems.push(...session.errors)
      return { outcome: { ...(await tools.asked(session)), screen: controls.map((c) => plain(c.label)).join("|"), second }, controls }
    } finally {
      await tools.close(session)
    }
  }

  let tried = 0
  let lively = 0
  /** Returns what one tap led to. */
  const attempt = async (path: readonly string[]) => {
    const once = await visit(path, 1)
    const twice = once && (await visit(path, 2))
    if (!once || !twice) return null
    tried++
    const label = path.at(-1) as string
    if (judgeDoubleTap(label, once.outcome, twice.outcome) !== null) {
      // Again, before it is said: a title that changes by itself is not a second tap's doing.
      const [one, two] = [await visit(path, 1), await visit(path, 2)]
      const wrong = one && two ? judgeDoubleTap(label, one.outcome, two.outcome) : null
      if (one && one.outcome.screen !== once.outcome.screen) lively++
      else if (wrong !== null) problems.push(path.length > 1 ? `behind "${path[0]}", ${wrong}` : wrong)
    }
    return once
  }

  const title = await visit([], 1)
  const behind: { readonly first: string; readonly labels: string[] }[] = []
  for (const first of toTry(title?.controls ?? [], DOUBLE_TAP.title)) {
    const once = await attempt([first])
    if (once && once.outcome.begun === 0 && once.outcome.screen !== title?.outcome.screen) behind.push({ first, labels: toTry(once.controls, DOUBLE_TAP.deeper) })
  }
  // One from each screen in turn, so that a full page does not take every turn.
  const deeper = Array.from({ length: DOUBLE_TAP.deeper }, (_, i) => behind.flatMap(({ first, labels }) => (labels[i] === undefined ? [] : [[first, labels[i]]]))).flat()
  for (const path of deeper.slice(0, DOUBLE_TAP.deeper)) await attempt(path)

  const unique = [...new Set(problems)]
  return {
    ok: unique.length === 0,
    detail: tried === 0 ? "no control on the title for a finger" : `${tried} control${tried === 1 ? "" : "s"} tapped twice, on the title and one screen deeper${lively > 0 ? `; ${lively} not judged, their screens change by themselves` : ""}`,
    problems: unique,
  }
}
