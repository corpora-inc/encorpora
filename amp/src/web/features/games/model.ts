import staged from "../../../games/staged.json";
import type { StartGame } from "../../../games/contract";
import { shelf, shelfGame, type ShelfGame } from "../../../games/shelf";
import { practicePath } from "../spaces/identity";
import { returnTarget } from "../../lib/return-to";

/** The arcade (`/learners/<learner>/arcade`) and a game in play under it
 * (`…/arcade/<game>`): each screen has its own address. */
export const arcadePath = (learnerId: string) =>
  `/learners/${encodeURIComponent(learnerId)}/arcade`;
export const gamePath = (learnerId: string, gameId: string) =>
  `${arcadePath(learnerId)}/${encodeURIComponent(gameId)}`;

/** Where the player document lives (scripts/build-games.ts). */
export const playerPath: string = staged.player.path;

const stagedGames: Record<
  string,
  { packId: string; entry: string; capabilities: string[] } | undefined
> = staged.games;

/** A shelf game with its staged pack: what the player is told to start. */
export function startGameFor(game: ShelfGame): StartGame | null {
  const built = stagedGames[game.id];
  if (!built) return null;
  return {
    id: game.id,
    packId: built.packId,
    entry: built.entry,
    capabilities: built.capabilities,
    title: game.title,
  };
}

/** The shelf's games that are staged, in shelf order. */
export const arcadeGames = shelf.filter((game) => startGameFor(game));
export { shelfGame };

/** History state the arcade hands a game: where practice was, so time's up
 * returns there with the learner's place. Kept in the history entry, so a
 * refresh keeps it. */
export const PRACTICE_FROM = "ampArcadePractice";

/**
 * Where "Return to practice" goes: the practice screen the arcade was
 * opened from (its focus included), when that was this learner's practice;
 * otherwise their mixed practice.
 */
export function practiceReturn(opener: unknown, learnerId: string): string {
  const from = returnTarget(opener);
  const own = `/practice/${encodeURIComponent(learnerId)}`;
  return from && (from === own || from.startsWith(`${own}/`))
    ? from
    : practicePath(learnerId);
}

/** The practice return a history entry carries (`PRACTICE_FROM`). */
export function carriedPractice(state: unknown): string | undefined {
  const value =
    state && typeof state === "object"
      ? (state as Record<string, unknown>)[PRACTICE_FROM]
      : undefined;
  return typeof value === "string" ? value : undefined;
}
