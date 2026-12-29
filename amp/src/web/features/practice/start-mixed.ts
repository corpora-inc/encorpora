import { practiceStateSchema } from "../../../learning/practice-settings";
import { AppError } from "../../lib/AppError";
import { request } from "../../lib/api";
import { queryClient } from "../../lib/query";
import { forgetAreaProblem } from "./open-problem";
import {
  HOLD_ATTEMPTS,
  practiceSettingsOptions,
  readForWrite,
  type PracticeScope,
} from "./practice-settings";

/**
 * A child's Practice, pressed by their family, is mixed practice: a skill or
 * a type they were held to before is let go, and a problem left open in an
 * area is not served first. It is done before practice opens, in the child's
 * own session, so the first problem asked for is already a mixed one.
 *
 * Nothing held, nothing saved: a new revision would drop the mixed problem
 * they left open. The read is the one their first screen needs anyway
 * (look-first.ts), and stays in the cache for it. A failure is thrown:
 * practice never opens still held. `check` throws once this hand-over is
 * over (lib/hand-over.ts): nothing is let go for one the parent has left.
 */
export async function startMixed(scope: PracticeScope, check: () => void) {
  for (let attempt = 1; ; attempt++) {
    const settings = await readForWrite(scope);
    check();
    if (!settings.focusSkillId) break;
    try {
      const saved = await request(
        `/learners/${encodeURIComponent(scope.learnerId)}/practice-state`,
        practiceStateSchema,
        {
          token: scope.token,
          body: {
            kind: "focus",
            skillId: null,
            revision: settings.revision,
            requestId: crypto.randomUUID(),
          },
        },
      );
      queryClient.setQueryData(practiceSettingsOptions(scope).queryKey, saved);
      break;
    } catch (error) {
      // Saved elsewhere since it was read: read again, as `hold` does.
      if (
        attempt >= HOLD_ATTEMPTS ||
        !(error instanceof AppError) ||
        error.status !== 409
      )
        throw error;
      check();
      console.warn("Practice changed elsewhere as it started; reading again", {
        attempt,
      });
    }
  }
  check();
  forgetAreaProblem(scope.learnerId);
}
