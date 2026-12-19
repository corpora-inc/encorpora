import { useParams } from "@tanstack/react-router";
import { ArcadeScreen } from "./ArcadeScreen";
import { gameScreen } from "./game-screen";

/**
 * `/learners/<learner>/arcade` and `/learners/<learner>/arcade/<game>`: one
 * route (app/router.tsx), so the app's entry carries one. The loader read
 * the shelf, or the game and its page's chunk (features/games/loaders.ts).
 */
export function ArcadeRoute() {
  const { gameId } = useParams({ strict: false }) as { gameId?: string };
  const Game = gameId === undefined ? null : gameScreen()?.GameScreen;
  if (gameId !== undefined && Game) return <Game key={gameId} />;
  return <ArcadeScreen />;
}
