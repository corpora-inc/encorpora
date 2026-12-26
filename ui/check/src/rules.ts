// The rules and the sizes, as data. A product lists its screens and gets every
// rule at every size; nothing here names a product.

export type RuleId =
  | "bar-bottom"
  | "bar-still"
  | "scroll-edge"
  | "keyboard"
  | "overlay-covers"
  | "overlay-scroll"
  | "overlay-focus"
  | "turned"
  | "layout-shift"
  | "touch-target"
  | "field-text"
  | "names"
  | "clipping"
  | "on-a-line"
  | "talk-still"
  | "one-overlay"
  | "edge-accent"
  | "row-target"
  | "type-scale"
  | "loads"
  // Judged on a device only (device.ts): a browser on a desk keeps no part of the screen for itself.
  | "safe-area";

export interface Rule {
  id: RuleId;
  /** What fails it, in one sentence. Printed by `--rules` and kept in the README. */
  fails: string;
}

export const RULES: readonly Rule[] = [
  { id: "loads", fails: "The screen does not show what its entry says is ready, or a step of the entry cannot be done." },
  {
    id: "bar-bottom",
    fails:
      "A bottom bar or composer is not on the bottom edge of the visual viewport, is not held there, or is lost: as loaded, after scrolling every region each way by hand and by finger, when the window's height disagrees with the visual viewport's, and with a keyboard up.",
  },
  {
    id: "bar-still",
    fails:
      "A bottom bar stands over a page that itself scrolls, so a phone's browser moves its own bars under a finger and carries the bar with them; or the bar moves in any frame while the screen's regions scroll. As loaded and in each state.",
  },
  {
    id: "scroll-edge",
    fails:
      "A screen's main scrolling region, or the bar under it, stops short of the edges of its pane (the screen, or up to what stands beside it): the scrollbar stands in the middle of nothing, and the margin does not scroll.",
  },
  {
    id: "keyboard",
    fails:
      "With a keyboard up, a focused field or its submit button is not wholly in the visual viewport, is covered, loses the focus or goes away. Every field is tried, both ways a browser makes room: the whole viewport shrinks, or only the visual viewport does.",
  },
  {
    id: "overlay-covers",
    fails:
      "An open dialog or sheet is not wholly in the visual viewport, or the page behind shows through anywhere between the top and the keyboard or the bottom of the screen.",
  },
  { id: "overlay-scroll", fails: "The page behind an open dialog or sheet scrolls." },
  {
    id: "overlay-focus",
    fails:
      "Opening a dialog or sheet does not move focus into it, Tab leaves it, Escape does not close it, or closing does not return focus to the control that opened it.",
  },
  { id: "turned", fails: "A dialog or sheet, or anything it sits inside, is rotated or skewed by a transform." },
  {
    id: "layout-shift",
    fails: `Content already on the screen moves while the screen loads, when a listed state is entered, or when an overlay opens or closes: a shift score above the threshold.`,
  },
  {
    id: "touch-target",
    fails:
      "A control answers a finger over less than 44 px each way, is covered at its middle, or overlaps another control. A link inside a sentence is not judged for size.",
  },
  { id: "field-text", fails: "The text in a field is smaller than 16 px (a phone zooms the page when such a field is focused)." },
  { id: "names", fails: "A control, dialog or image has no accessible name." },
  {
    id: "clipping",
    fails:
      "The page scrolls sideways, has no device-width viewport, or text or a control is partly cut off: by the edge of the screen, by its own box or by a box around it.",
  },
  {
    id: "on-a-line",
    fails:
      "A button or field with a box of its own rests on a dividing line above or below it, or stands under 4 px from it: the line belongs to the next row, and reads as part of the control.",
  },
  {
    id: "talk-still",
    fails:
      "In a talk, what a person has just said moves while its answer comes, or is drawn out of sight by it: the answer must come into empty space under it.",
  },
  {
    id: "edge-accent",
    fails: "A box with words in it has a colour down one side: a border of 2 px or more on that side alone, a hard inset shadow, or a strip. What is chosen has a ground of its own (a wash), and a word says what it is.",
  },
  { id: "row-target", fails: "A row of a list is one thing to press, and only the words of its link or button can be pressed: the rest of the row does nothing." },
  { id: "type-scale", fails: "Text of a size that is none of the product's steps. Judged where a product lists them (`types`)." },
  { id: "one-overlay", fails: "A sheet is open over another sheet, or over a talk that covers the page. (A dialog that asks one question may stand over a sheet.)" },
];

/** The most a measured window may shift (the sum of Chrome's layout-shift scores, input or not). */
export const SHIFT_LIMIT = 0.005;
/** The least a control must measure each way, in CSS pixels. */
export const TARGET = 44;
/** The least room between a drawn control and a dividing line above or below it, in CSS pixels. */
export const LINE_ROOM = 4;
/** The least text size in a field, in CSS pixels. */
export const FIELD_TEXT = 16;
/** How far an edge may be from where it must be, in CSS pixels. */
export const SLACK = 1;
/** A window lower than this (24rem) with no keyboard up is most often one enlarged to 400%. There a page may let go of
 *  its bottom bars and scroll whole (WCAG 1.4.10); everywhere else a bar that is not held is a fault. */
export const LOW = 384;
/** How many frames a screen is scrolled to its end and back in, its bars measured in each. */
export const GLIDE_FRAMES = 40;
/** How many fields of a screen get the whole keyboard trial, with the page dragged under the keys. The rest are tried
 *  with a keyboard up, both ways, without the drags. */
export const FULL_FIELDS = 4;
/** How much taller than the visual viewport the window is made to say it is, as when a phone browser's bars move. */
export const BROWSER_BARS = 56;

export interface Size {
  /** `360x740`. */
  name: string;
  width: number;
  height: number;
  /** A finger and a phone's or tablet's browser; false is a mouse and a desktop browser. */
  touch: boolean;
  /** The on-screen keyboard's height here; 0 where there is none. */
  keys: number;
  /** What the device keeps for itself at the bottom of the screen (`env(safe-area-inset-bottom)`): the home indicator's height; 0 where there is none. */
  inset: number;
}

// Eight widths, each upright and sideways. The keyboard is about two fifths of
// a phone held upright and over half of one on its side, a third of a tablet
// upright and half of one on its side.
const UPRIGHT: readonly [number, number, "phone" | "tablet" | "desktop"][] = [
  [320, 568, "phone"],
  [360, 740, "phone"],
  [390, 844, "phone"],
  [412, 915, "phone"],
  [768, 1024, "tablet"],
  [820, 1180, "tablet"],
  [1024, 1366, "tablet"],
  [800, 1280, "tablet"],
];

function keys(kind: "phone" | "tablet" | "desktop", height: number, sideways: boolean): number {
  if (kind === "phone") return Math.round(height * (sideways ? 0.55 : 0.4));
  if (kind === "tablet") return Math.round(height * (sideways ? 0.5 : 0.3));
  return 0;
}

/** The sizes that are an iPhone or an iPad with a home indicator, and how much it keeps, upright and sideways. The others have none, so a
 *  page is judged with an inset and without. A bar held above the inset, where it should pad its own controls, stands off the bottom edge:
 *  found on an iPad (20 px) and invisible at an inset of 0. */
const HOME: Record<number, readonly [upright: number, sideways: number]> = { 390: [34, 21], 820: [20, 20], 1024: [20, 20] };

export const SIZES: readonly Size[] = UPRIGHT.flatMap(([w, h, kind]) => {
  // 1280 wide is a desktop with a mouse; turned, it is a tall tablet.
  const wide = w === 800;
  const [upright, sideways] = HOME[w] ?? [0, 0];
  return [
    { name: `${w}x${h}`, width: w, height: h, touch: true, keys: keys(kind, h, false), inset: upright },
    wide
      ? { name: `${h}x${w}`, width: h, height: w, touch: false, keys: 0, inset: 0 }
      : { name: `${h}x${w}`, width: h, height: w, touch: true, keys: keys(kind, w, true), inset: sideways },
  ];
});

/** How long, in ms, what a page asks its server for is held back while an overlay opens: longer than an overlay takes to come in. */
export const HELD_BACK = 500;

/** Pages as they are held, judged only where a screen names them: a Galaxy S26 Ultra in Chrome, its address bar shown and gone (his phone's own
 *  numbers, 2026-12-25). A screen's size is not its page's: what the browser keeps for itself is taken off. */
export const HELD: readonly Size[] = [
  { name: "384x632", width: 384, height: 632, touch: true, keys: 310, inset: 0 },
  { name: "384x688", width: 384, height: 688, touch: true, keys: 310, inset: 0 },
];
/** Every size a list may name. */
export const EVERY_SIZE: readonly Size[] = [...SIZES, ...HELD];

export function sizeNamed(name: string): Size {
  const size = EVERY_SIZE.find((s) => s.name === name);
  if (!size) throw new Error(`no size ${name}: one of ${EVERY_SIZE.map((s) => s.name).join(", ")}`);
  return size;
}
