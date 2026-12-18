import { useParams } from "@tanstack/react-router";
import { ArcadeScreen } from "./ArcadeScreen";
import { GameScreen } from "./GameScreen";

/**
 * `/learners/<learner>/arcade` and `/learners/<learner>/arcade/<game>`: one
 * route (app/router.tsx), so the app's entry carries one. The arcade, or the
 * game in play.
 */
export function ArcadeRoute() {
  const { gameId } = useParams({ strict: false }) as { gameId?: string };
  return gameId ? <GameScreen /> : <ArcadeScreen />;
}
