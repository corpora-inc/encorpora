// Small signs, as SVG on a 24 grid, in the colour of the text beside them.
// Everything here is our own drawing.

import type { FeatId } from "../core/feats.ts"

const L = 'fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"'
const F = 'fill="currentColor"'

const PETALS = (fill: string, heart: string) =>
  `${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="12" cy="6.6" rx="3.7" ry="4.9" fill="${fill}" transform="rotate(${a} 12 12)"/>`).join("")}<circle cx="12" cy="12" r="3.1" fill="${heart}"/>`

const ART = {
  play: `<path ${F} d="M7 4.6c0-1.3 1.4-2 2.5-1.4l11 7.2c1 .7 1 2.2 0 2.9l-11 7.4C8.4 21.4 7 20.7 7 19.4z"/>`,
  next: `<path ${L} d="M5 12h13M12.5 5.5 19 12l-6.5 6.5"/>`,
  left: `<path ${L} d="M15 5l-7 7 7 7"/>`,
  right: `<path ${L} d="M9 5l7 7-7 7"/>`,
  again: `<path ${L} d="M19.5 12a7.5 7.5 0 1 1-2.3-5.4M19.5 3.5v4h-4"/>`,
  home: `<path ${L} d="M4 11.5 12 4.5l8 7M6.5 10v9h11v-9"/>`,
  menu: `<path ${L} d="M5 7h14M5 12h14M5 17h14"/>`,
  close: `<path ${L} d="M6 6l12 12M18 6 6 18"/>`,
  undo: `<path ${L} d="M8.5 5 4 9.5 8.5 14M4.5 9.5H14a5 5 0 0 1 0 10h-3"/>`,
  hint: `<path ${L} d="M9 17.5c0-2-3-3.3-3-7a6 6 0 0 1 12 0c0 3.7-3 5-3 7zM10 21h4"/>`,
  hands: `<path ${L} d="M3 8l4-1.5 5 2 5-2L21 8M3 8v7l2 .5M21 8v7l-2 .5M12 8.5l-3.5 3c1 1.5 2.5 1.5 4 0l5.5 5M5 15.5l4.5 3.8c1 .8 2 .8 3 0L18 16.5"/>`,
  lock: `<path ${F} d="M7 10V8a5 5 0 0 1 10 0v2h.5c.8 0 1.5.7 1.5 1.5v7c0 .8-.7 1.5-1.5 1.5h-11c-.8 0-1.5-.7-1.5-1.5v-7c0-.8.7-1.5 1.5-1.5zm2.4 0h5.2V8a2.6 2.6 0 0 0-5.2 0z"/>`,
  gear: `<path ${L} d="M4 7h7M17 7h3M4 17h3M13 17h7"/><circle cx="14" cy="7" r="2.6" ${L}/><circle cx="10" cy="17" r="2.6" ${L}/>`,
  clock: `<circle cx="12" cy="12" r="8" ${L}/><path ${L} d="M12 7.5V12l3 2"/>`,
  check: `<path ${L} d="M5 12.5l4.5 4.5L19 7.5"/>`,
  flower: PETALS("#ff8fbd", "#ffd84a"),
  "flower-off": `<g opacity="0.32">${PETALS("currentColor", "currentColor")}</g>`,
  rivals: `<path ${F} d="M12 5.5c1.5 0 2.4.3 3 .7A3 3 0 0 1 20.5 8c0 .7-.2 1.3-.5 1.8.6 1 1 2.2 1 3.5 0 3.9-4 6.2-9 6.2s-9-2.3-9-6.2c0-1.3.4-2.5 1-3.5A3 3 0 0 1 9 6.2c.6-.4 1.5-.7 3-.7z"/><circle cx="6.5" cy="8" r="1.3" fill="var(--panel-solid)"/><circle cx="17.5" cy="8" r="1.3" fill="var(--panel-solid)"/><path d="M7.5 13.5c2.5 2 6.5 2 9 0" fill="none" stroke="var(--panel-solid)" stroke-width="1.8" stroke-linecap="round"/>`,
  river: `<path ${L} d="M3 7.5c2.5-2 4.5-2 6 0s4 2 6 0 4-2 6 0M3 13c2.5-2 4.5-2 6 0s4 2 6 0 4-2 6 0M3 18.5c2.5-2 4.5-2 6 0s4 2 6 0 4-2 6 0"/>`,
  puzzle: `<path ${L} d="M5 8h4c-1.3-3.5 5.3-3.5 4 0h5v4c3-1.3 3 5.3 0 4v4H5v-4c3 1.3 3-5.3 0-4z"/>`,
  today: `<circle cx="12" cy="12" r="4" ${F}/><path ${L} d="M12 3v2M12 19v2M3 12h2M19 12h2M5.7 5.7l1.4 1.4M16.9 16.9l1.4 1.4M18.3 5.7l-1.4 1.4M7.1 16.9l-1.4 1.4"/>`,
  crown: `<path ${F} d="M4.5 18.5 3 7.5l5 4L12 4.5l4 7 5-4-1.5 11z"/>`,
  medal: `<path ${L} d="M8 3l2.5 6M16 3l-2.5 6"/><circle cx="12" cy="15" r="6" ${F}/>`,
  bud: `<path d="M12 3c4 4 6.5 7.5 6.5 11a6.5 6.5 0 0 1-13 0C5.5 10.5 8 7 12 3z" fill="#ff9ec4"/><path d="M12 3c-2 4-3 7.5-3 11 0 3 1 5 3 6.5 2-1.5 3-3.5 3-6.5 0-3.5-1-7-3-11z" fill="#ffd3e4"/><path d="M5.5 14.5c1.5 4 4 6 6.5 6s5-2 6.5-6c-1.5 1.5-4 2-6.5 6-2.5-4-5-4.5-6.5-6z" fill="#4fb06f"/>`,
  tide: `<path ${L} d="M12 20V9M7 13.5 12 8.5l5 5M5 4.5h14"/>`,
  little: `<path ${F} d="M12 5a7.5 7 0 1 0 7.3 5.4L12 12z"/>`,
  classic: `<path ${F} d="M8 3.5a5 4.7 0 1 0 4.9 3.7L8 8.3zM16 11a5 4.7 0 1 0 4.9 3.7L16 15.8z"/>`,
  dash: `<path ${F} d="M9.5 16.5 8.5 8l3.8 3L15 6l2.7 5 3.8-3-1 8.5z"/><path ${L} d="M2.5 9h3M2 13h4M9.5 20h11"/>`,
  leaps: `<path ${L} d="M3.5 18C5 7 14 4 19 13M19.5 7.5V13.5h-6"/><circle cx="11" cy="17.5" r="2.3" ${F}/>`,
  topsy: `<path ${L} d="M7.5 4v15M4 15.5 7.5 19 11 15.5M16.5 20V5M13 8.5 16.5 5 20 8.5"/>`,
  boulder: `<path ${F} d="M3.5 18.5c-.8-5 2-11.5 7.5-12 5-.5 9.5 5 9.5 12z"/>`,
  whirl: `<path ${L} d="M18.5 8.5A7.5 7.5 0 1 0 19.4 14M19.5 3.8v5h-5"/><circle cx="12" cy="12.4" r="2.4" ${F}/>`,
  puddle: `<path ${L} d="M12 3.5v9.5M8 9.5l4 4 4-4"/><path ${F} d="M3 17.5c2-2.2 5.500-2.700 9-2.700s7 .5 9 2.700c-1.500 2.600-5 3.500-9 3.500s-7.500-.9-9-3.500z"/>`,
  islets: `<path ${F} d="M3 10.500C2.800 7 4.500 4.500 7 4.500s4 2.500 4 6zM13 10.500c-.2-3.500 1.500-6 4-6s4 2.500 4 6zM3 20c-.2-3.500 1.500-6 4-6s4 2.500 4 6zM13 20c-.2-3.500 1.500-6 4-6s4 2.500 4 6z"/>`,
} as const

export type IconName = keyof typeof ART

export function svg(name: IconName, size = 24, cls = "ic"): SVGSVGElement {
  const holder = document.createElement("template")
  holder.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true" class="${cls}" style="--n:${size}px">${ART[name]}</svg>`
  return holder.content.firstElementChild as SVGSVGElement
}

/** What stands for each feat on its medal. */
export const FEAT_ICONS: Record<FeatId, IconName> = {
  double: "leaps",
  triple: "leaps",
  four: "leaps",
  crown: "crown",
  "three-crowns": "crown",
  "hop-crown": "crown",
  "crown-hop": "crown",
  dry: "rivals",
  crowd: "rivals",
  comeback: "tide",
  "last-frog": "rivals",
  "no-crown": "rivals",
  quick: "dash",
  long: "clock",
  hands: "hands",
  "all-ponds": "classic",
  "own-eyes": "hint",
  "bends-5": "river",
  "bends-12": "river",
  "book-16": "puzzle",
  "book-64": "puzzle",
  "days-7": "today",
  "days-30": "today",
  moonfin: "medal",
}
