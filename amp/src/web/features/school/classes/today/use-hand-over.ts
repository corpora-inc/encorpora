import { useRef, useState } from "react";
import { useLocation } from "@tanstack/react-router";
import { studentGrantResource } from "../../../../../schools/contracts";
import type { AuthSession } from "../../../../auth";
import { request } from "../../../../lib/api";
import { AppError } from "../../../../lib/AppError";
import { handingOver, type HandOver } from "../../../../lib/hand-over";
import { useFinishSignIn, type HandOverTo } from "../../join/api";
import type { PracticeFilter } from "../../../practice/curriculum-filter";

const failures: Record<string, string> = {
  learner_cannot_practice:
    "This child needs access before practicing. Open Family to add it.",
  // A renewed sign-in not yet confirmed: nothing is sent until it is.
  session_unconfirmed: "Your sign-in is being checked. Try again in a moment.",
  learner_not_found:
    "That child isn’t in your class now. Refresh and try again.",
};

/** `starting` for a child on their way into their games: no Practice button's
 * own child, so each of those waits disabled and only Play is busy. */
export const playing = (learnerId: string) => `play:${learnerId}`;

/** "Let Fox practice here": starts that child's own session on this device
 * and goes straight to practice; the parent's view returns when they sign
 * out (docs/families.md). `starting` holds the one child it's starting: every
 * other child's button is disabled meanwhile, and a press that gets through
 * begins nothing (lib/hand-over.ts). */
export function useHandOver(session: AuthSession) {
  const finish = useFinishSignIn();
  const location = useLocation();
  const [starting, setStarting] = useState<string | null>(null);
  const [error, setError] = useState("");
  const newest = useRef<HandOver | null>(null);
  const handOver = async (
    learnerId: string,
    filter?: PracticeFilter,
    returnTo?: string,
    to: HandOverTo = "practice",
  ) => {
    setError("");
    let mine: HandOver | undefined;
    // The wave goes off, unless a later start of this screen's has it.
    const stop = () => {
      if (mine && newest.current === mine) setStarting(null);
    };
    try {
      // Practice is starting from this screen until it replaces it: the
      // screen asks nothing more meanwhile (lib/practice-starting.ts).
      const opened = await handingOver(async (turn) => {
        newest.current = mine = turn;
        setStarting(to === "games" ? playing(learnerId) : learnerId);
        const grant = await request(
          `/family/learners/${learnerId}/practice-here`,
          studentGrantResource,
          { token: session.token, body: {}, signal: turn.signal },
        );
        await finish(
          grant,
          turn,
          returnTo ?? location.href,
          filter,
          learnerId,
          undefined,
          to,
        );
      });
      if (!opened) stop();
    } catch (failure) {
      console.error("Practice on this device didn’t start", failure);
      setError(
        (failure instanceof AppError &&
          failure.code &&
          failures[failure.code]) ||
          "Practice didn’t start. Try again in a moment.",
      );
      stop();
    }
  };
  return { starting, error, clearError: () => setError(""), handOver };
}
