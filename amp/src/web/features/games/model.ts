import staged from "../../../games/staged.json";
import type { StartGame } from "../../../games/contract";
import { shelf, shelfGame, type ShelfGame } from "../../../games/shelf";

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

// Where practice was before the visit, carried through its screens: the
// market's own (features/market/paths.ts), so practice's badge loads none
// of the games.
export {
  carriedPractice,
  PRACTICE_FROM,
  practiceReturn,
} from "../market/paths";
