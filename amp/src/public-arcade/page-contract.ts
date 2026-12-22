/**
 * The names a public arcade page (pages.tsx), its stylesheet (arcade.css)
 * and its script (web/arcade-entry.ts) agree on. Constants only.
 */
export const ARCADE = {
  /** `<main>`: which page this is, for its counts. */
  page: "data-arcade-page",
  /** The picture with the way in: its value is the game's id, or
   * `avatar-maker`. */
  start: "data-arcade-start",
  /** …`starting` while the player loads. */
  state: "data-arcade-state",
  /** The line under it: the free amount, or why it did not start. */
  line: "data-arcade-line",
  /** A link that opens AMP's sign-up from a page. */
  join: "data-arcade-join",
  /** A link in "For grown-ups" that an ask leads to as well: its value is
   * the way (asks.ts `Way`), its address the one the player opens. */
  way: "data-arcade-way",
  /** The player's module and stylesheet (meta names), loaded when a visitor
   * reaches for it. */
  playerMeta: "amp-arcade-player",
  playerCssMeta: "amp-arcade-css",
} as const;
