/**
 * The games the server meters a visit's time for, by id, and what kind each
 * is (docs/rewards.md, "Activities"). A math game spends banked time at
 * `burn.mathGame`, one just for fun at `burn.funGame`. The server never
 * takes a game's kind from the page: an id not listed here is refused.
 *
 * Empty until the arcade's game kit lists its games here; the arcade shows
 * an empty shelf until then.
 */
export type GameKind = "math" | "fun";

const ID = /^[a-z][a-z0-9-]{0,63}$/;
const listed = new Map<string, GameKind>();

/** Lists a game the server meters. The kit calls it once per game when its
 * module loads; tests list their own. */
export function listMeteredGame(id: string, kind: GameKind): void {
  if (!ID.test(id)) throw new RangeError(`Invalid game id: ${id}`);
  const before = listed.get(id);
  if (before && before !== kind)
    throw new RangeError(`${id} is already listed as a ${before} game`);
  listed.set(id, kind);
}

export function meteredGameKind(id: string): GameKind | undefined {
  return listed.get(id);
}

/** Every listed game, in the order listed. */
export function meteredGames(): { id: string; kind: GameKind }[] {
  return [...listed].map(([id, kind]) => ({ id, kind }));
}
