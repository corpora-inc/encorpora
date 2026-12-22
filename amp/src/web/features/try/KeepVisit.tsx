import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { ownPracticeAllowed } from "../../../learning/starting-point";
import { VISIT_ANSWERS } from "../../../learning/visit-start";
import { selectLearner } from "../../learner-store";
import { track } from "../../lib/analytics";
import { request } from "../../lib/api";
import { AppError } from "../../lib/AppError";
import { withFieldFallback } from "../../lib/batch-capability-fallback";
import {
  invalidateAccount,
  meOptions,
  queryClient,
  refreshMe,
} from "../../lib/query";
import { setHome } from "../../lib/home-place";
import { useSession } from "../../lib/session";
import { Button } from "../../ui/Button";
import { TextField } from "../../ui/TextField";
import { TileChoice } from "../../ui/TileChoice";
import { Toast } from "../../ui/Toast";
import controls from "../../ui/Controls.module.css";
import { YearField } from "../../ui/YearField";
import { OwnYearTiles } from "../onboarding/OwnYearTiles";
import { rememberPlace } from "../onboarding/place-memory";
import { familyToday, usePracticeHere } from "../onboarding/setup/FamilySetup";
import { StepFrame } from "../onboarding/setup/StepFrame";
import { deviceTimeZone } from "../onboarding/starter-api";
import { rememberOpenProblem } from "../practice/open-problem";
import { practiceParams } from "../spaces/identity";
import { clearVisit, heldVisit } from "./visit-store";
import styles from "./Try.module.css";

type Who = "myself" | "parent";
/** Why answers couldn't be kept, in words: each offers the way on. */
const keepRefusals: Record<string, string> = {
  visit_not_kept:
    "These answers can’t be kept on this account. Start without them instead.",
  visit_unavailable:
    "These answers can’t be kept right now. Start without them instead.",
  visit_expired:
    "These answers are more than 14 days old. Start without them instead.",
  visit_invalid: "These answers can’t be kept. Start without them instead.",
};
const ONE_STEP = [{ id: "keep", label: "Your answers" }] as const;
const kept = z.object({
  learnerId: z.string().min(1),
  home: z.string().nullable(),
  answered: z.number().int().min(1),
  next: z.string().nullable().default(null),
});

/**
 * `/start/keep`, "Who answered these?": a new account's first question when
 * this browser holds answers given before signing up (features/try). It
 * stands for "What brings you to AMP?" on this path: the answer makes the
 * same place (the account's own practice, or a family with this child) and
 * sets the same first run, and the answers become that learner's first. A
 * tutor or a teacher adds their setup afterwards: "Add a place" in the
 * place switcher opens `/start`.
 */
export function KeepVisit() {
  const session = useSession();
  const navigate = useNavigate();
  const [visit] = useState(heldVisit);
  const [who, setWho] = useState<Who | null>(null);
  const [ownYear, setOwnYear] = useState<number | null>(null);
  const [childYear, setChildYear] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const practiceHere = usePracticeHere(session, "parent", async () => {
    const fresh = await queryClient.fetchQuery({
      ...meOptions(session),
      staleTime: 0,
    });
    if (!fresh.signedIn || !fresh.familyClass) return "/";
    const today = familyToday(fresh.familyClass);
    setHome(session.accountId, today);
    return today;
  });
  const thisYear = new Date().getFullYear();
  const young = ownYear !== null && !ownPracticeAllowed(ownYear, thisYear);
  const keep = useMutation({
    mutationFn: async (as: Who) => {
      if (!visit) throw new Error("No answers to keep in this browser");
      const answer =
        as === "myself"
          ? { as, timezone: deviceTimeZone(), birthYear: ownYear! }
          : {
              as,
              birthYear: Number(childYear),
              ...(name.trim() ? { name: name.trim() } : {}),
            };
      const send = (added: { next?: string }) =>
        request("/start/keep", kept, {
          token: session.token,
          body: {
            who: answer,
            visit: {
              start: visit.start,
              nonce: visit.nonce,
              entries: visit.entries.map(({ problem, record, mac }) => ({
                problem,
                record,
                mac,
              })),
              ...added,
            },
          },
        });
      const { next } = visit;
      const result = next
        ? await withFieldFallback(
            () => send({ next }),
            ["visit"],
            () => send({}),
          )
        : await send({});
      selectLearner(result.learnerId);
      // Practice opens on the problem the result named.
      if (result.next) rememberOpenProblem(result.learnerId, result.next);
      rememberPlace(session.accountId, as === "myself" ? "me" : "home");
      await refreshMe(session);
      void invalidateAccount(session.accountId);
      // Kept: this browser holds them no longer.
      clearVisit();
      track("visit_carried", {
        answered: Math.min(VISIT_ANSWERS, result.answered),
        as,
      });
      return result;
    },
  });
  const ready =
    who === "myself"
      ? ownYear !== null && !young
      : who === "parent"
        ? /^\d{4}$/.test(childYear)
        : false;
  // Kept, the screen stays busy until practice takes its place.
  const busy = keep.isPending || keep.isSuccess;
  const submit = () => {
    if (!who || !ready || busy) return;
    setError("");
    keep.mutate(who, {
      onSuccess: async (result) => {
        // The adult's own practice opens on its next problem; a child's
        // opens on this device as the family's first-child setup does.
        if (who === "parent")
          try {
            await practiceHere(result.learnerId);
            return;
          } catch (failure) {
            console.error("The child's practice didn't open here", failure);
          }
        await navigate({
          to: "/$",
          params:
            who === "myself"
              ? practiceParams(result.learnerId)
              : { _splat: (result.home ?? "").replace(/^\//, "") },
          replace: true,
        });
      },
      onError: (failure) => {
        console.error("The answers weren't kept", failure);
        setError(
          failure instanceof AppError
            ? (keepRefusals[failure.code ?? ""] ?? failure.message)
            : "That didn’t go through. Check your connection and try again.",
        );
      },
    });
  };
  const startFresh = () => {
    clearVisit();
    void navigate({ to: "/start", replace: true });
  };
  const answered = visit?.entries.length ?? 0;
  return (
    <>
      <StepFrame
        steps={ONE_STEP}
        index={0}
        title="Who answered these?"
        titleId="keep-who"
        lede={
          answered === 1
            ? "The answer stays with them, and practice goes on from it."
            : `The ${answered} answers stay with them, and practice goes on from there.`
        }
        hintLines={2}
        hint={
          young
            ? "Under 13, a parent keeps these. Ask yours to choose “A child”."
            : ""
        }
        next={
          <>
            <Button
              variant="quiet"
              onClick={startFresh}
              disabled={busy}
              data-keep-skip=""
            >
              Start without these answers
            </Button>
            <Button
              variant="primary"
              aria-busy={busy || undefined}
              data-waiting={(!ready && !busy) || undefined}
              disabled={busy || !ready}
              onClick={submit}
              data-keep-visit=""
            >
              Keep these answers
            </Button>
          </>
        }
      >
        <div className={styles.who}>
          <TileChoice
            labelledBy="keep-who"
            tiles={[
              { value: "myself" as const, label: "I did" },
              { value: "parent" as const, label: "A child" },
            ]}
            value={who}
            onChange={(value) => setWho(value)}
            columns={{ narrow: 2, wide: 2 }}
            disabled={busy}
          />
          {who === "myself" && (
            <div className={styles.field} data-keep-own="">
              <p id="keep-own-year" className={styles.nextLabel}>
                What year were you born?
              </p>
              <OwnYearTiles
                value={ownYear}
                onChange={setOwnYear}
                labelledBy="keep-own-year"
                disabled={busy}
              />
            </div>
          )}
          {who === "parent" && (
            <div className={styles.field} data-keep-child="">
              <div className={controls.field}>
                <span aria-hidden="true" className={styles.fieldName}>
                  Birth year
                </span>
                <YearField
                  value={childYear}
                  onChange={setChildYear}
                  label="Birth year"
                  disabled={busy}
                  earlier
                />
              </div>
              <TextField
                label="Name (optional)"
                value={name}
                maxLength={60}
                autoComplete="off"
                onChange={(event) => setName(event.target.value)}
                disabled={busy}
              />
            </div>
          )}
        </div>
      </StepFrame>
      <Toast message={error} onDismiss={() => setError("")} />
    </>
  );
}
