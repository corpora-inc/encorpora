/** The arcade's address (`/learners/<learner>/arcade`). A game's own
 * (`…/arcade/<game>`) is not found while the shelf is empty. */
export const arcadePath = (learnerId: string) =>
  `/learners/${encodeURIComponent(learnerId)}/arcade`;

/** A game on the arcade's shelf. */
export type ArcadeGame = {
  /** AMP's id for the game: in addresses, the ledger and game sessions. */
  readonly id: string;
  /** What a child reads on the shelf. */
  readonly title: string;
};

/** The shelf, in order. Empty until the game kit brings its games
 * (docs/rewards.md, "Games"); the server prices none (`src/rewards/catalog.ts`). */
export const arcadeGames: readonly ArcadeGame[] = Object.freeze([]);

export function shelfGame(id: string): ArcadeGame | undefined {
  return arcadeGames.find((game) => game.id === id);
}

