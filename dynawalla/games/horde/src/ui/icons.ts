/** The pictures on the arcade's cards: one per light and one per change, drawn in the card's own colour. */
import type { DeckCard, Icon } from "../game/deck.ts"

const S = 'fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"'
const F = 'fill="currentColor"'

const ART: Record<Icon, string> = {
  splinter: `<path ${F} d="M32 4l6 20-6 8-6-8zM12 34l14 4 2 8-8 2zM52 34l-14 4-2 8 8 2z"/><circle ${F} cx="32" cy="54" r="5"/>`,
  halo: `<circle ${S} stroke-dasharray="5 9" cx="32" cy="32" r="22"/><path ${F} d="M10 20l8 12-8 12-6-12zM54 20l6 12-6 12-8-12z"/><circle ${F} cx="32" cy="32" r="7"/>`,
  arc: `<path ${S} d="M8 14l16 10-8 8 20 6-8 8 26 10"/><circle ${F} cx="8" cy="14" r="5"/><circle ${F} cx="36" cy="38" r="4"/><circle ${F} cx="55" cy="56" r="5"/>`,
  pulse: `<circle ${F} cx="32" cy="32" r="6"/><circle ${S} cx="32" cy="32" r="15"/><circle ${S} opacity=".55" cx="32" cy="32" r="26"/>`,
  swarm: `<circle ${F} cx="46" cy="14" r="6"/><circle ${F} cx="52" cy="36" r="5"/><circle ${F} cx="34" cy="50" r="6"/><path ${S} opacity=".6" d="M8 26c10-14 20-14 30-12M10 40c12-8 24-8 34-5M10 54c6-4 10-5 16-4"/>`,
  lance: `<path ${S} stroke-width="8" d="M14 50L54 10"/><path ${S} opacity=".5" d="M6 38L38 6M26 58L58 26"/><circle ${F} cx="12" cy="52" r="7"/>`,
  spore: `<circle ${F} cx="32" cy="36" r="10"/><path ${S} d="M32 20V8M46 26l9-8M50 42l11 3M18 26l-9-8M14 42L3 45M40 50l6 9M24 50l-6 9"/>`,
  comet: `<circle ${F} cx="44" cy="20" r="11"/><path ${S} d="M34 28L10 52M42 34L26 56M30 18L8 32"/>`,
  wake: `<circle ${F} cx="50" cy="16" r="9"/><circle ${F} opacity=".75" cx="36" cy="30" r="7"/><circle ${F} opacity=".5" cx="24" cy="43" r="6"/><circle ${F} opacity=".3" cx="12" cy="54" r="5"/>`,
  splash: `<circle ${F} cx="10" cy="32" r="7"/><path ${F} d="M58 10l-12 9 7 3zM62 32l-14-4v8zM58 54l-12-9 7-3z"/><path ${S} opacity=".6" d="M22 26l14-8M24 32h14M22 38l14 8"/>`,
  chime: `<path ${F} d="M32 8c12 0 16 10 16 20 0 8 4 12 6 16H10c2-4 6-8 6-16C16 18 20 8 32 8z"/><circle ${F} cx="32" cy="52" r="6"/>`,
  stronger: `<path ${F} d="M32 4l7 18 19 2-15 12 5 19-16-11-16 11 5-19L6 24l19-2z"/>`,
  faster: `<path ${F} d="M8 14l20 18L8 50zM32 14l24 18-24 18z"/>`,
  wider: `<circle ${F} cx="32" cy="32" r="7"/><path ${S} d="M32 16V5M26 11l6-6 6 6M32 48v11M26 53l6 6 6-6M16 32H5M11 26l-6 6 6 6M48 32h11M53 26l6 6-6 6"/>`,
  life: `<path ${F} d="M32 56C10 40 4 30 6 20 8 8 24 6 32 18 40 6 56 8 58 20c2 10-4 20-26 36z"/>`,
  fins: `<path ${F} d="M4 44C20 40 26 12 56 8c-6 16-4 30-22 38-10 4-22 4-30-2z"/><path ${S} opacity=".5" d="M8 56h18M34 56h12"/>`,
  pull: `<path ${S} stroke-width="9" d="M14 10v22a18 18 0 0036 0V10"/><path ${S} stroke="#fff" stroke-width="9" d="M14 10v5M50 10v5"/>`,
  luck: `<path ${F} d="M32 32C18 34 8 26 12 16c4-8 16-4 20 16C36 12 48 8 52 16c4 10-6 18-20 16zM32 32c-14 0-22 8-18 18 5 8 16 2 18-18zM32 32c14 0 22 8 18 18-5 8-16 2-18-18z"/>`,
  mend: `<path ${F} d="M25 6h14v19h19v14H39v19H25V39H6V25h19z"/>`,
  shell: `<path ${F} d="M32 6l24 8c0 22-6 36-24 44C14 50 8 36 8 14z"/><path ${S} stroke="#04121c" stroke-width="3" d="M32 12v40M16 20c2 14 6 22 14 30M48 20c-2 14-6 22-14 30"/>`,
  gems: `<path ${F} d="M22 6l14 14-14 22L8 20zM46 26l12 12-12 20-12-20z"/>`,
  rest: `<path ${F} d="M32 56C10 40 4 30 6 20 8 8 24 6 32 18 40 6 56 8 58 20c2 10-4 20-26 36z"/><path ${S} stroke="#04121c" d="M12 32h12l5-10 7 18 5-8h11"/>`,
}

const BADGE: Record<NonNullable<DeckCard["badge"]>, string> = {
  more: `<path ${S} stroke-width="9" d="M32 12v40M12 32h40"/>`,
  stronger: ART.stronger,
  faster: ART.faster,
  wider: ART.wider,
  new: `<path ${F} d="M32 2l7 23 23 7-23 7-7 23-7-23-23-7 23-7z"/>`,
}

const svg = (inner: string, cls: string) => `<svg class="${cls}" viewBox="0 0 64 64" aria-hidden="true">${inner}</svg>`

export function cardArt(card: Pick<DeckCard, "icon" | "badge">): string {
  return svg(ART[card.icon], "hz-art") + (card.badge ? `<i class="hz-badge">${svg(BADGE[card.badge], "")}</i>` : "")
}

export const lightArt = (key: Icon): string => svg(ART[key], "hz-art")

export const MAP_ART = svg(`<path ${S} d="M6 14l16-6 20 8 16-6v40l-16 6-20-8-16 6zM22 8v40M42 16v40"/>`, "hz-art")
export const BOOK_ART = svg(`<path ${S} d="M32 14C24 8 14 8 6 10v42c8-2 18-2 26 4 8-6 18-6 26-4V10c-8-2-18-2-26 4zM32 14v42"/>`, "hz-art")
export const CLOSE_ART = svg(`<path ${S} stroke-width="8" d="M14 14l36 36M50 14L14 50"/>`, "hz-art")
/** A hand with one finger out, its tip at the middle top: it shows how to swim. */
export const HAND_ART = `<svg viewBox="0 0 64 64" width="66" height="66" aria-hidden="true"><path fill="#fff" stroke="#0b3550" stroke-width="3.5" stroke-linejoin="round" d="M20 32V9a5.500 5.500 0 0111 0v17l1-3a5 5 0 019 2l1-1a5 5 0 018 3l1 0a5 5 0 016 5v10c0 12-8 19-19 19-9 0-14-4-18-12L9 37c-3-6 4-10 8-6z"/></svg>`
/** The sealed cache: a chest with a question in its lock. */
export const CACHE_ART = svg(`<path ${F} d="M8 28C8 12 20 8 32 8s24 4 24 20H8z"/><path ${F} opacity=".7" d="M6 32h52v22a4 4 0 01-4 4H10a4 4 0 01-4-4z"/><circle fill="#2a1c04" cx="32" cy="36" r="11"/><path fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" d="M28 33c0-6 9-6 9 0 0 3-5 3-5 6"/><circle ${F} cx="32" cy="43" r="2"/>`, "hz-art")
