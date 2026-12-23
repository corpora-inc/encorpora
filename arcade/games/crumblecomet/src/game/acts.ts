// What the baker does with her face when something happens: a dozen ways to
// see a comet fall, a dozen to catch something, a dozen for a long rally.
// Data only; art.ts draws them, and table.ts takes each from a bag, so that
// none comes again before the rest have.

export type Eyes = "open" | "wink" | "shut" | "wide" | "down" | "side" | "cross"
export type Mouth = "smile" | "grin" | "oh" | "puff" | "tongue" | "nibble" | "wave" | "teeth"
export type Extra = "crumbs" | "heart" | "stars" | "note" | "steam" | "swirl"
export type Move = "still" | "hop" | "dip" | "shake" | "lean" | "sway" | "peek"
export type Act = { readonly eyes: Eyes; readonly mouth: Mouth; readonly more: Extra | null; readonly move: Move }
const act = (eyes: Eyes, mouth: Mouth, move: Move, more: Extra | null = null): Act => ({ eyes, mouth, more, move })

/** Her wish went to a comet with no shine. */
export const WISTFUL: Act = act("open", "wave", "lean")
/** A comet fell. She is surprised, or finds it funny; she never minds. */
export const DROPS: readonly Act[] = [
  act("wide", "oh", "still"),
  act("down", "oh", "lean"),
  act("wide", "puff", "peek"),
  act("cross", "wave", "sway", "swirl"),
  act("side", "tongue", "still"),
  act("shut", "teeth", "dip"),
  act("wink", "wave", "lean"),
  act("down", "puff", "dip", "steam"),
  act("side", "oh", "peek"),
  act("shut", "grin", "shake"),
  act("wide", "teeth", "hop"),
  act("cross", "tongue", "shake", "stars"),
]
/** Something landed on the hat. */
export const CATCHES: readonly Act[] = [
  act("shut", "nibble", "still", "crumbs"),
  act("wink", "smile", "hop"),
  act("open", "tongue", "still", "crumbs"),
  act("shut", "puff", "sway"),
  act("wide", "grin", "hop"),
  act("side", "nibble", "lean", "crumbs"),
  act("shut", "grin", "sway", "heart"),
  act("wink", "tongue", "lean"),
  act("down", "nibble", "dip"),
  act("open", "teeth", "shake"),
  act("shut", "smile", "sway", "note"),
  act("cross", "nibble", "still", "crumbs"),
]
/** One rally that went on and on. */
export const RALLIES: readonly Act[] = [
  act("wide", "grin", "hop", "stars"),
  act("shut", "grin", "sway", "note"),
  act("wide", "oh", "shake", "stars"),
  act("wink", "grin", "sway"),
  act("cross", "grin", "sway", "swirl"),
  act("shut", "teeth", "hop"),
  act("side", "grin", "lean", "note"),
  act("wide", "tongue", "hop", "heart"),
  act("open", "grin", "shake", "heart"),
  act("shut", "oh", "sway", "note"),
  act("wink", "teeth", "hop", "stars"),
  act("wide", "puff", "shake", "steam"),
]
