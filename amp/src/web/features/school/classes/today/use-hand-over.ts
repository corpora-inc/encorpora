import { useState } from "react";
import { useLocation } from "@tanstack/react-router";
import { studentGrantResource } from "../../../../../schools/contracts";
import type { AuthSession } from "../../../../auth";
import { request } from "../../../../lib/api";
import { AppError } from "../../../../lib/AppError";
import { startingPractice } from "../../../../lib/practice-starting";
import { useFinishSignIn } from "../../join/api";
import type { PracticeFilter } from "../../../practice/curriculum-filter";

const failures: Record<string, string> = {
  learner_cannot_practice:
    "This child needs access before practicing. Open Family to add it.",
  // A renewed sign-in not yet confirmed: nothing is sent until it is.
  session_unconfirmed: "Your sign-in is being checked. Try again in a moment.",
  learner_not_found:
    "That child isn’t in your class now. Refresh and try again.",
};

/** "Let Fox practice here": starts that child's own session on this device
 * and goes straight to practice; the parent's view returns when they sign
 * out (docs/families.md). `starting` holds the one child it's starting. */
export function useHandOver(session: AuthSession) {
  const finish = useFinishSignIn();
  const location = useLocation();
  const [starting, setStarting] = useState<string | null>(null);
  const [error, setError] = useState("");
  const handOver = async (
    learnerId: string,
    filter?: PracticeFilter,
    returnTo?: string,
  ) => {
    setError("");
    setStarting(learnerId);
    try {
      // Practice is starting from this screen until it replaces it: the
      // screen asks nothing more meanwhile (lib/practice-starting.ts).
      await startingPractice(async () => {
        const grant = await request(
          `/family/learners/${learnerId}/practice-here`,
          studentGrantResource,
          { token: session.token, body: {} },
        );
        await finish(grant, true, returnTo ?? location.href, filter, learnerId);
      });
    } catch (failure) {
      console.error("Practice on this device didn’t start", failure);
      setError(
        (failure instanceof AppError &&
          failure.code &&
          failures[failure.code]) ||
          "Practice didn’t start. Try again in a moment.",
      );
      setStarting(null);
    }
  };
  return { starting, error, clearError: () => setError(""), handOver };
}
