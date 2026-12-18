/** A game's page (GameScreen.tsx) is its own chunk, with the kit's host
 * side: the shelf never downloads it. The route's loader loads it before
 * the page paints, so the route draws it at once, never a blank frame
 * while it arrives. */
type GameScreenModule = typeof import("./GameScreen");
let loaded: GameScreenModule | null = null;
export const loadGameScreen = () =>
  import("./GameScreen").then((module) => (loaded = module));
export const gameScreen = () => loaded;
