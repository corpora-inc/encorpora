import { barAskIds, LIMIT_WAYS } from "./asks";

/**
 * What the public arcade's pages and the server say to each other
 * (src/public-arcade/routes.ts). Plain types and names, no validator: the
 * pages load no zod. Nothing here is about a person.
 */

/** Where a page reads which build of each game to play. */
export const SHELF_PATH = "/api/arcade/shelf";
/** Where a page counts what happened on it. */
export const COUNTS_PATH = "/api/arcade/counts";

export type PublicShelf = {
  games: {
    /** The game's `game.json`, as the shelf carries it. */
    manifest: unknown;
    /** The document to frame: the same file a child's arcade plays. */
    entry: string;
  }[];
  /** Whether an account made now earns play with right answers: rewards are
   * offered to every family (`AMP_REWARDS=all`) and start on
   * (rewards/settings.ts). The pages promise it only when it is so. */
  earns: boolean;
};

/** The arcade's address: its shelf here, and each game's page under it. */
export const GAMES_PATH = "/games";
/** The shelf's own page, and the avatar maker's; every other is a game's id. */
export const HUB = "games";
export const AVATAR_MAKER = "avatar-maker";

/**
 * What is counted: a page opened, a game or the avatar maker started, an ask
 * shown, an ask taken. (An account made is counted by its sign-up entry,
 * `arcade`: src/parent-followup/contracts.ts.)
 */
export const COUNTED = ["opened", "started", "asked", "taken"] as const;
export type Counted = (typeof COUNTED)[number];
/** Which ask: the one that pauses play, the one at its end, on keeping an
 * avatar, or to a browser already signed in to AMP; then each line of the
 * game's bar by its own name, and the last screen's other ways, which are
 * only ever taken (asks.ts). A new name needs no migration: the table takes
 * any short one, and the server only these. */
export const ASKS = [
  "halfway",
  "limit",
  "avatar",
  "member",
  ...barAskIds,
  ...LIMIT_WAYS.map(({ ask }) => ask),
] as const;
export type Ask = (typeof ASKS)[number];
export type ArcadeCount = { page: string; what: Counted; ask?: Ask };
