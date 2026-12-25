// The mark on every button that asks for a problem.
//
// A child who taps "Open the gift" and meets a sum was not asked. So the
// button says it first, the same way in every game: a little card with 2 + 3
// on it, after the game's own picture and words, and the same in the name a
// screen reader says. The mark is one of the few things here with a look of
// its own, because a sign that changes from game to game is not a sign.
//
//     markOffer(h("button", { class: "offer", on: open }, gift, h("span", { text: "Open the gift" })))
//
// The way on that costs nothing never wears it, and stays the main button.

const SVG = "http://www.w3.org/2000/svg"
const INK = "#23305c"
const PLUS = "#c2410c"
const PAPER = "#fffaf0"

/** Width over height. */
export const MARK_RATIO = 42 / 22
/** Its height in CSS px, unless the game sets `--problem-mark`. Under 20 a child cannot read it. */
export const MARK_PX = 24

/** What a screen reader says of a button that asks for a problem. `words`: what the button gives. */
export const problemName = (words: string): string => `${words.trim().replace(/[.!:]+$/, "")}: solve a problem`

/** The mark alone: 2 + 3 on a card of its own, so that it reads on any button, light, dark or grey. */
export function problemMark(): SVGSVGElement {
  const make = (tag: string, attrs: Record<string, string>) => {
    const el = document.createElementNS(SVG, tag)
    for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value)
    return el
  }
  // Drawn, not set in type: the same strokes on every device.
  const stroke = (x: number, color: string, d: string) =>
    make("path", { d, transform: `translate(${x} 4.5)`, fill: "none", stroke: color, "stroke-width": "2.4", "stroke-linecap": "round", "stroke-linejoin": "round" })
  const mark = make("svg", { viewBox: "0 0 42 22", class: "problem-mark", "data-problem-mark": "", "aria-hidden": "true", focusable: "false" }) as SVGSVGElement
  mark.style.cssText = `display:inline-block;vertical-align:middle;flex:none;height:var(--problem-mark,${MARK_PX}px);width:calc(var(--problem-mark,${MARK_PX}px)*${MARK_RATIO.toFixed(3)})`
  mark.append(
    make("rect", { x: "1", y: "1", width: "40", height: "20", rx: "5.5", fill: PAPER, stroke: INK, "stroke-width": "1.6" }),
    stroke(5, INK, "M1.2 4.2C1.4 1.6 3.2.9 4.7.9 6.5.9 7.9 2 7.9 3.9 7.9 6.6 3.4 8.4 1.2 12.1H8.3"),
    stroke(17, PLUS, "M4 2.6V10.6M0 6.6H8"),
    stroke(28.3, INK, "M1.3 1H7.4L4.2 5.1C6.6 5 8 6.4 8 8.4 8 10.8 6.3 12.1 4.4 12.1 2.8 12.1 1.6 11.4 1 10.1"),
  )
  return mark
}

/** Says on a button, in picture and in name, that a problem follows. `words`: its name, when what it shows does not say it. Returns the button. */
export function markOffer<B extends HTMLElement>(button: B, words?: string): B {
  const name = words ?? button.getAttribute("aria-label") ?? button.textContent ?? ""
  if (!name.trim()) throw new Error("an offer with no words: say what it gives")
  button.setAttribute("aria-label", problemName(name))
  button.append(problemMark())
  return button
}
