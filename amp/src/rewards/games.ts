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

/**
 * Whether this learner may play this game. The one place an adult's
 * per-game choice will plug in (the arcade's next step): today every listed
 * game is allowed, with no query. The shelf endpoint and a session's move
 * into a game both ask here.
 */
export async function gameAllowedFor(
  _learner: { learnerId: string },
  gameId: string,
): Promise<boolean> {
  return listed.has(gameId);
}
