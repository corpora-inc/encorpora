/**
 * The games a market visit can buy time for (docs/rewards.md, "Games").
 *
 * Each is a Dynawalla game, built from its own pack source
 * (`dynawalla/games/<dir>`, `npm run build:pack`) and staged under
 * `public/games/` by `scripts/build-games.ts`. AMP never edits a game: it
 * frames the built pack in a sandboxed player (`src/games/player.ts`) and
 * talks to that player through `src/games/contract.ts`.
 *
 * The server prices and meters time for these ids (`src/rewards/catalog.ts`);
 * the arcade lists them in this order. Adding a game is a row here, a build,
 * and its staged files.
 */
export type ShelfGame = {
  /** AMP's id for the game: in addresses, the ledger and game sessions. */
  readonly id: string;
  /** The game's directory under `dynawalla/games/`. */
  readonly dir: string;
  /** The pack's own id (`pack.json`), which its frame is connected as. */
  readonly packId: string;
  /** What a child reads on the shelf. */
  readonly title: string;
  /** One line: what you do. Describes the game, never the player. */
  readonly line: string;
};

export const shelf: readonly ShelfGame[] = Object.freeze(
  (
    [
      {
        id: "math-ninja",
        dir: "slice",
        packId: "dynawalla.slice",
        title: "Math Ninja",
        line: "Slice the fruit that finishes the sum.",
      },
      {
        id: "colossus",
        dir: "colossus",
        packId: "dynawalla.colossus",
        title: "Colossus",
        line: "Knock out the floors that make the keystone’s number.",
      },
      {
        id: "true-draw",
        dir: "truedraw",
        packId: "dynawalla.truedraw",
        title: "The True Draw",
        line: "Keep the true sums. Throw the false ones away.",
      },
    ] satisfies ShelfGame[]
  ).map((game) => Object.freeze(game)),
);

export const shelfIds: readonly string[] = Object.freeze(
  shelf.map((game) => game.id),
);

export function shelfGame(id: string): ShelfGame | undefined {
  return shelf.find((game) => game.id === id);
}
