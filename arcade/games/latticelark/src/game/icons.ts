// The buttons' icons, as SVG in the text's own colour, so they are sharp at
// any size and change with the scheme by themselves.

import { GLYPHS } from "./glyphs.ts"

const NS = "http://www.w3.org/2000/svg"

/** Drawn on a 24 grid. A path starting with "!" is filled, not stroked. */
const ICONS = {
  menu: ["M4 7h16M4 12h16M4 17h16"],
  close: ["M6 6l12 12M18 6L6 18"],
  play: ["!M8 5.2c0-1 1-1.6 1.9-1.1l10 6.4c.8.5.8 1.6 0 2.1l-10 6.4c-.9.5-1.9-.1-1.9-1.1z"],
  undo: ["M9 5L4 10l5 5", "M4.5 10H14a5.5 5.5 0 0 1 0 11h-3"],
  pencil: ["M4 20l1-4.5L16.2 4.3a2 2 0 0 1 2.8 0l.7.7a2 2 0 0 1 0 2.8L8.5 19z", "M14.2 6.3l3.5 3.5"],
  erase: ["M8.6 19.5L3.9 14.8a2 2 0 0 1 0-2.8l7.6-7.6a2 2 0 0 1 2.8 0l5.3 5.3a2 2 0 0 1 0 2.8l-7 7z", "M8 8l7.6 7.6", "M8.6 19.5H20"],
  bulb: ["M9 17.5h6M10 21h4", "M9 17.5c0-2.2-3-3.6-3-7.5a6 6 0 0 1 12 0c0 3.9-3 5.3-3 7.5", "M12 2v0M4 4.5l.6.6M20 4.5l-.6.6"],
  home: ["M4 11.5L12 4l8 7.5", "M6 10v9.5h12V10", "M10 19.5V14h4v5.5"],
  again: ["M5 12a7 7 0 1 0 2.3-5.2", "M4 4v4.5h4.5"],
  next: ["M9 5l7 7-7 7"],
  back: ["M15 5l-7 7 7 7"],
  lock: ["!M6.5 10.5h11a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19v-7a1.5 1.5 0 0 1 1.5-1.5z", "M8 10.5V8a4 4 0 0 1 8 0v2.5"],
  check: ["M5 12.5l4.5 4.5L19 7.5"],
  clock: ["M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z", "M12 7.5V12l3 2"],
  seed: ["!M12 3c5 4 7 7.5 7 11a7 7 0 0 1-14 0c0-3.5 2-7 7-11z"],
  day: ["M5 6.5h14a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7.5a1 1 0 0 1 1-1z", "M8 4v4M16 4v4", "!M12 10.5l1.1 2.2 2.4.3-1.8 1.7.5 2.4-2.2-1.2-2.2 1.2.5-2.4-1.8-1.7 2.4-.3z"],
  flower: ["!M12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z", "M12 9.2c-3.5-3-2-6.2 0-6.2s3.5 3.2 0 6.2zM12 14.8c-3.5 3-2 6.2 0 6.2s3.5-3.2 0-6.2zM9.2 12c-3-3.5-6.2-2-6.2 0s3.2 3.5 6.2 0zM14.8 12c3-3.5 6.2-2 6.2 0s-3.2 3.5-6.2 0z"],
  bird: ["M4 13c0-5 3.5-8.5 8-8.5 3.5 0 5.5 2 6 4.5l3 1.5-3 1.5c0 5-3.5 8-8 8-3 0-5-1-6.5-3", "M8 13.5c2 2.5 5.5 2 6.5-1.5", "!M14.5 8a1 1 0 1 0 0 2 1 1 0 0 0 0-2z"],
  choose: ["M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"],
  plain: ["M4 4h16v16H4z", "M12 4v16M4 12h16"],
  cross: ["M4 4h16v16H4z", "M7 7l10 10M17 7L7 17"],
  patch: ["M4 4h16v16H4z", "M4 9h5v5h6V9h5M9 14v6M15 4v5"],
  panes: ["M4 4h16v16H4z", "!M7 7h4v4H7zM13 7h4v4h-4zM7 13h4v4H7zM13 13h4v4h-4z"],
  numbers: ["M5 8l2.5-2v11", "M13 9c0-4 6-4 6 0 0 3-6 4.5-6 8h6.5"],
  egg: ["!M12 3c4 0 7 6.5 7 11a7 7 0 0 1-14 0c0-4.5 3-11 7-11z"],
  eye: ["M2.5 12C5 7.5 8.5 5.5 12 5.5s7 2 9.5 6.5c-2.5 4.5-6 6.5-9.5 6.5s-7-2-9.5-6.5z", "!M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"],
  auto: ["M5 20l1-4L15 7l3 3-9 9z", "!M18.5 2.5l.8 1.9 1.9.8-1.9.8-.8 1.9-.8-1.9-1.9-.8 1.9-.8zM6 3l.6 1.4L8 5l-1.4.6L6 7l-.6-1.4L4 5l1.4-.6z"],
} as const
export type IconName = keyof typeof ICONS

function svg(box: string, cls: string): SVGSVGElement {
  const el = document.createElementNS(NS, "svg")
  el.setAttribute("viewBox", box)
  el.setAttribute("class", cls)
  el.setAttribute("aria-hidden", "true")
  return el
}
const stroke = (parent: SVGElement, d: string, filled: boolean) => {
  const p = document.createElementNS(NS, "path")
  p.setAttribute("d", d)
  if (filled) p.setAttribute("class", "solid")
  parent.append(p)
}

export function ic(name: IconName, cls = ""): SVGSVGElement {
  const el = svg("0 0 24 24", `ic ${cls}`)
  for (const d of ICONS[name]) stroke(el, d.startsWith("!") ? d.slice(1) : d, d.startsWith("!"))
  return el
}

/** A numeral, as the board draws it. */
export function numeral(d: number, cls = ""): SVGSVGElement {
  const el = svg("0 0 1 1", `num ${cls}`)
  stroke(el, GLYPHS[d] as string, false)
  return el
}
