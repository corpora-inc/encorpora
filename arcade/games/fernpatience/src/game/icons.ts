// The game's own icons, as small SVG drawings in one hand: round ends, one weight.

const NS = "http://www.w3.org/2000/svg"

const SHAPES = {
  menu: '<path d="M5 7.5h14M5 12h14M5 16.5h14"/>',
  undo: '<path d="M9 6 4.6 10.2 9 14.4M5 10.2h8.6a5 5 0 0 1 0 10H9.5"/>',
  hint: '<path d="M8.6 15.4A6.6 6.6 0 1 1 15.4 15.4V17.4H8.6zM9.6 20.6h4.8M12 17v-4.4M9.9 10.6 12 12.8l2.1-2.2"/>',
  play: '<path d="M8 5.4 18.6 12 8 18.6z" fill="currentColor"/>',
  close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  home: '<path d="M4 11.4 12 4.6l8 6.8M6.4 9.8V19h11.2V9.8M10 19v-5h4v5"/>',
  again: '<path d="M18.6 8.4A7.6 7.6 0 1 0 19.6 13M19.4 4.6v4.2h-4.2"/>',
  games: '<rect x="4" y="6.4" width="9" height="13" rx="2" transform="rotate(-9 8.5 13)"/><path d="M13.4 5.2l5 .9a1.8 1.8 0 0 1 1.5 2.1l-1.7 9.2a1.8 1.8 0 0 1-2.1 1.5l-.8-.1"/>',
  deal: '<rect x="4.6" y="5" width="9.4" height="13.4" rx="2"/><path d="M17.6 8v8M21.2 12h-7.4" transform="translate(-1 2)" stroke-width="2.6"/>',
  today: '<rect x="4.4" y="6" width="15.2" height="13.6" rx="2.6"/><path d="M4.6 10.4h14.8M8.6 4v3.4M15.4 4v3.4"/><path d="M12 17.6c-2.6-1.6-1.6-4 0-5 1.6 1 2.6 3.4 0 5z" fill="currentColor" stroke="none"/>',
  book: '<path d="M12 7.200C9.600 5.400 6.600 5.200 4 6v12.400c2.600-.8 5.600-.6 8 1.200 2.400-1.800 5.400-2 8-1.200V6c-2.600-.8-5.600-.6-8 1.200zM12 7.200v12.400"/>',
  style: '<path d="M12 20c-7-3-8-9-6-15 6 0 12 1 13 8 0 4-3 7-7 7zM6.500 5.500C9 10 11 14 12 20"/>',
  lock: '<rect x="5.6" y="10.6" width="12.8" height="9" rx="2.4" fill="currentColor"/><path d="M8.400 10.400V8a3.600 3.600 0 0 1 7.200 0v2.400"/>',
  clock: '<circle cx="12" cy="12" r="7.800"/><path d="M12 7.800V12l3 1.800"/>',
  basket: '<path d="M4.400 10.600h15.200l-1.600 8.800H6zM8 10.400a4 5 0 0 1 8 0M9.200 13.600v3M12 13.600v3M14.800 13.600v3"/>',
  dig: '<path d="M14.200 4.800l5 5M16.700 7.300l-6 6M12.600 15.400 8.600 11.400C6 12.400 4.400 15.600 4.600 19.400c3.800.2 7-1.400 8-4z"/>',
  left: '<path d="M14.600 5.800 8.400 12l6.200 6.200"/>',
  right: '<path d="M9.400 5.800 15.600 12l-6.200 6.200"/>',
  check: '<path d="M5.400 12.600l4.400 4.400 8.800-9.600"/>',
  star: '<path d="M12 4.200l2.300 5 5.400.6-4 3.700 1.100 5.400L12 16.200l-4.800 2.700 1.100-5.400-4-3.700 5.400-.6z" fill="currentColor"/>',
  card: '<rect x="6.400" y="4.400" width="11.200" height="15.200" rx="2.400"/><path d="M12 8.600c2.600 2 2.600 4.600 0 6.800-2.600-2.200-2.600-4.800 0-6.800z" fill="currentColor" stroke="none"/>',
  broom: '<path d="M19.200 4.800 12.600 11.400M10.600 9.800l3.600 3.600M10.200 10.200c-3 .4-4.400 3-6 6.400 1.600 1.400 3 2.200 5.400 3 2.200-1.600 4.400-3.400 4.200-5.800"/>',
} as const

export type IconName = keyof typeof SHAPES

export function ic(name: IconName, size = 24): SVGSVGElement {
  const svg = document.createElementNS(NS, "svg")
  svg.setAttribute("viewBox", "0 0 24 24")
  svg.setAttribute("width", String(size))
  svg.setAttribute("height", String(size))
  svg.setAttribute("class", "ic")
  svg.setAttribute("aria-hidden", "true")
  svg.innerHTML = SHAPES[name]
  return svg
}
