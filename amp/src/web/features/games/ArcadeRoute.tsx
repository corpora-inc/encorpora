import { ArcadeScreen } from "./ArcadeScreen";

/**
 * `/learners/<learner>/arcade` and `/learners/<learner>/arcade/<game>`: one
 * route (app/router.tsx), so the app's entry carries one. A game's address
 * is not found while the shelf is empty (features/games/loaders.ts), so the
 * route shows the arcade.
 */
export function ArcadeRoute() {
  return <ArcadeScreen />;
}
