import { useQueries } from "@tanstack/react-query";
import { useState } from "react";
import type { PilotState } from "../../../../schools/pilot-contracts";
import { useLoggedError } from "../../../feedback";
import { reportError } from "../../../lib/report-error";
import { Button } from "../../../ui/Button";
import { Toast } from "../../../ui/Toast";
import { currentSession, refreshSchool } from "../api";
import { pilotApi, pilotOptions } from "./api";
import { PILOT_DAYS, STUDY_FREE, practiceDate } from "./presentation";

/** Where a school with no license stands on its classes' free days, read
 * from the classes themselves (docs/schools.md, "How a school starts"). */
export type SchoolPractice =
  /** Not known yet, or decided elsewhere (a license, a district's pilot). */
  | { kind: "none" }
  /** Classes whose free days haven't started: one press starts them all.
   * `until`: other classes' days already run, and these join them. */
  | { kind: "start"; classIds: string[]; until: string | null; study?: true }
  | { kind: "active"; until: string }
  /** Free with no date: every class that runs is held by the AMP study
   * (docs/research-join.md, "An educator's class"). */
  | { kind: "study" }
  | { kind: "ending"; until: string }
  | { kind: "ended" };

export function schoolPractice(
  classes: readonly { id: string; pilot: PilotState | undefined }[],
): SchoolPractice {
  if (!classes.length || classes.some(({ pilot }) => !pilot))
    return { kind: "none" };
  const states = classes.map(({ id, pilot }) => ({ id, ...pilot! }));
  // A class the study holds has no date to run to.
  const held = (state: PilotState) =>
    state.study === true &&
    (state.status === "active" || state.status === "grace");
  const running = states
    .filter(
      (state) => !held(state) && state.status === "active" && state.endsAt,
    )
    .sort((a, b) => a.endsAt!.localeCompare(b.endsAt!))[0];
  // A class still to be authorized starts on its own screen, where its
  // teacher accepts the agreement.
  const idle = states.filter(
    (state) =>
      state.status === "ready" &&
      state.eligible &&
      state.authorized &&
      (state.coverage?.students ?? 0) > 0,
  );
  if (idle.length)
    return {
      kind: "start",
      classIds: idle.map((state) => state.id),
      until: running?.endsAt ?? null,
      // Every one of them is the study's to hold: no date to run to.
      ...(idle.every((state) => state.study === true)
        ? { study: true as const }
        : {}),
    };
  if (running) return { kind: "active", until: running.endsAt! };
  const grace = states
    .filter(
      (state) => !held(state) && state.status === "grace" && state.graceEndsAt,
    )
    .sort((a, b) => a.graceEndsAt!.localeCompare(b.graceEndsAt!))[0];
  if (grace) return { kind: "ending", until: grace.graceEndsAt! };
  if (states.some(held)) return { kind: "study" };
  return states.some((state) => state.status === "expired")
    ? { kind: "ended" }
    : { kind: "none" };
}

export function useSchoolPractice(
  classIds: readonly string[],
  /** Only a school with no license or pilot of its own asks its classes. */
  enabled: boolean,
): SchoolPractice {
  const session = currentSession();
  const pilots = useQueries({
    queries: classIds.map((id) => ({
      ...pilotOptions(session, id),
      enabled,
    })),
  });
  return enabled
    ? schoolPractice(
        classIds.map((id, index) => ({ id, pilot: pilots[index]!.data })),
      )
    : { kind: "none" };
}

/** What the free days are, in one line. */
export const practiceWords = (
  practice: Extract<
    SchoolPractice,
    { kind: "start" | "active" | "study" | "ending" }
  >,
) =>
  practice.kind === "study" || (practice.kind === "start" && practice.study)
    ? `${STUDY_FREE}.`
    : practice.kind === "ending"
      ? `The free days are over. Practice goes on until ${practiceDate(practice.until)}, then needs seats.`
      : practice.until
        ? `Free through ${practiceDate(practice.until)}, then practice needs seats.`
        : `Free for ${PILOT_DAYS} days, then practice needs seats.`;

/** Starts the free days in every class that waits for them. */
export function StartSchoolPractice({
  classIds,
}: {
  classIds: readonly string[];
}) {
  const session = currentSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useLoggedError(error);
  const start = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      // One after another: the first opens the school's days, the rest join.
      for (const id of classIds) await pilotApi.activate(session, id);
    } catch (failure) {
      setError(
        reportError(failure, {
          doing: "start practice in every class",
          fallback: "Not every class started. Try again.",
        }),
      );
    } finally {
      await refreshSchool(session);
      setBusy(false);
    }
  };
  return (
    <>
      <Button
        variant="primary"
        aria-busy={busy}
        disabled={busy}
        onClick={() => void start()}
      >
        Start practice
      </Button>
      <Toast message={error} onDismiss={() => setError("")} />
    </>
  );
}
