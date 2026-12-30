import type { GameManifest } from "../arcade-kit/manifest.ts";
import { BURN_CLASSES } from "../arcade-kit/manifest.ts";
import { MAX_BURN_RATE } from "../arcade-kit/contract.ts";
import type { RewardValues } from "./variables.js";

/**
 * The games the server meters a visit's time for, by id (docs/rewards.md,
 * "Games"). At start the server lists every game on the shelf
 * (`AMP_ARCADE_SHELF`, rewards/shelf.ts) from its manifest as validated
 * then: its kind (a math game spends at `burn.mathGame`, one just for fun at
 * `burn.funGame`) and its burn class (`standard`, `half`, `free`), which
 * scales that rate. The server never takes a game's kind, class or price
 * from the page: an id not listed here is refused (`404 game-not-found`).
 */
export type GameKind = "math" | "fun";

/** A listed game: what the meter and the arcade's endpoints read. */
export type MeteredGame = {
  readonly id: string;
  readonly kind: GameKind;
  /** The manifest's burn class as a factor of the kind's rate. */
  readonly burnFactor: number;
  /** Absent for a game a test lists by id alone. */
  readonly shelved?: {
    readonly manifest: GameManifest;
    /** The content hash of its directory on the shelf. */
    readonly hash: string;
    /** `<id>/<hash>/index.html`, relative to the shelf. */
    readonly entry: string;
  };
};

const ID = /^[a-z][a-z0-9-]{0,63}$/;
const listed = new Map<string, MeteredGame>();

/** Lists a game the server meters. The shelf lists its games once at
 * start; tests list their own by id and kind. */
export function listMeteredGame(
  id: string,
  kind: GameKind,
  extra: Partial<Pick<MeteredGame, "burnFactor" | "shelved">> = {},
): void {
  if (!ID.test(id)) throw new RangeError(`Invalid game id: ${id}`);
  const before = listed.get(id);
  if (before && before.kind !== kind)
    throw new RangeError(`${id} is already listed as a ${before.kind} game`);
  listed.set(id, { id, kind, burnFactor: BURN_CLASSES.standard, ...extra });
}

/** Lists a shelf's game from its validated manifest. */
export function listShelfGame(game: {
  manifest: GameManifest;
  hash: string;
  entry: string;
}): void {
  listMeteredGame(game.manifest.id, game.manifest.math ? "math" : "fun", {
    burnFactor: BURN_CLASSES[game.manifest.burn],
    shelved: game,
  });
}

export function meteredGame(id: string): MeteredGame | undefined {
  return listed.get(id);
}
export function meteredGameKind(id: string): GameKind | undefined {
  return listed.get(id)?.kind;
}

/** Every listed game, in the order listed. */
export function meteredGames(): MeteredGame[] {
  return [...listed.values()];
}

/** The rate a game spends banked seconds at, per second: its kind's
 * variable times its burn class, held within the kit's 0 to 4. */
export function gameRate(game: MeteredGame, values: RewardValues): number {
  const base =
    game.kind === "math" ? values["burn.mathGame"] : values["burn.funGame"];
  return Math.min(MAX_BURN_RATE, Math.max(0, base * game.burnFactor));
}

/** Every game is on until an adult turns it off, one added later too. The
 * choices are stored as made, on or off, so this can change without
 * touching a row. */
export const GAMES_ON_BY_DEFAULT = true;

/** A choice a class's adults made about a game (`amp_reward_game_choices`):
 * on or off for the class, or one child (`personId`) left off it. */
export type GameChoice = {
  readonly classId: string;
  readonly personId: string | null;
  readonly gameId: string;
  readonly allowed: boolean;
  /** When it became this, by the server's clock (ms). */
  readonly since: number;
};

/** What a class's adults chose for a game, for everyone in it. */
export const gameOnInClass = (
  choices: readonly GameChoice[],
  classId: string,
  gameId: string,
): boolean =>
  choices.find(
    (choice) =>
      choice.classId === classId &&
      choice.gameId === gameId &&
      choice.personId === null,
  )?.allowed ?? GAMES_ON_BY_DEFAULT;

/**
 * Whether a learner's adults have this game on for them: it is on in every
 * class that counts for their rewards (`learnerRewardSettings`), and none of
 * those left them off it. The strictest choice holds, as with the dials.
 * `choices`: those classes' choices, for the class or for this learner.
 * Whether a visit already in the game may go on is the store's
 * (`RewardStore`, "Games").
 */
export const gameAllowedFor = (
  learner: {
    readonly classIds: readonly string[];
    readonly choices: readonly GameChoice[];
  },
  gameId: string,
): boolean =>
  listed.has(gameId) &&
  learner.classIds.every((classId) =>
    gameOnInClass(learner.choices, classId, gameId),
  ) &&
  !learner.choices.some(
    (choice) => choice.gameId === gameId && choice.personId !== null,
  );
