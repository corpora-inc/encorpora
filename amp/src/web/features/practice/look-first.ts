/**
 * A learner's look, before their first screen paints.
 *
 * The look is the server's to say (learning/look.ts: a class's, the
 * learner's own, a grown-up's lock, else where their grade starts), and
 * Colorful's dress is code only a Colorful learner loads. Both used to
 * arrive after the screen: a child on a device new to them (every sign-in
 * on a shared school laptop) saw Calm for a moment, and on any device the
 * dress's shapes and the room it keeps for the points chip landed a frame
 * or more after the colors, moving the topic line. So the router reads both
 * ahead, with the account and the place (app/router.tsx, the root's
 * `beforeLoad`): the practice state into the one cache, and for Colorful
 * the dress and the screens that wear it. The first commit then finds
 * everything in hand and dresses before it paints (look.ts `useLook`).
 *
 * This file is its own chunk: an adult's entry code carries one `import()`.
 */
import { queryClient } from "../../lib/query";
import { canShowColorful } from "./look-ahead";
import type { PracticeState } from "../../../learning/practice-settings";
import { lookHostScreenReady, preloadLookHostScreen } from "./LookHost";
import { dressReady, loadDress } from "./look";
import {
  practiceSettingsOptions,
  type PracticeScope,
} from "./practice-settings";
import { logAhead } from "../../lib/ahead";

/** The points badge's module, once a learner with rewards on brought it. */
let badge: typeof import("../market/practice-ahead") | null = null;

/** Whether everything `lookBeforePaint` brings for these settings is here
 * already, so a move inside the app has nothing to wait for. */
export const lookInHand = (scope: PracticeScope, state: PracticeState) =>
  lookHostScreenReady() &&
  (state.effectiveLook !== "bold" || !canShowColorful() || dressReady()) &&
  (!state.rewards || !!badge?.rewardsInHand(scope));

export async function lookBeforePaint(scope: PracticeScope) {
  const [state] = await Promise.all([
    queryClient.ensureQueryData(practiceSettingsOptions(scope)),
    // A student's screens hold the look through this (LookHost.tsx).
    preloadLookHostScreen(),
  ]);
  // Rewards on: the points badge and the learner's rewards, in hand for
  // the first frame, so the bar never makes room for it later. A failure
  // is logged; practice still paints, and the badge follows.
  const rewards = state.rewards
    ? import("../market/practice-ahead")
        .then((module) => (badge = module).rewardsBeforePaint(scope))
        .catch((error: unknown) =>
          logAhead("The points badge didn’t load ahead", error),
        )
    : null;
  if (state.effectiveLook !== "bold" || !canShowColorful()) {
    await rewards;
    return;
  }
  await Promise.all([loadDress(), rewards]);
  // The moments and the points chip: wanted soon, never waited for.
  // One chain, so a failure to load or to start is logged, never an
  // unhandled rejection (the screen fetches it again when it needs it).
  void import("./celebration/Celebration")
    .then((module) => module.preloadColorful())
    .catch((error: unknown) => logAhead("Colorful didn’t load ahead", error));
}
