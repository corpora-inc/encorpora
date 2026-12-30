import { useState } from "react";
import type { SignedInMe } from "../../../account/contracts";
import { reportError } from "../../lib/report-error";
import { useSession } from "../../lib/session";
import { Link } from "@tanstack/react-router";
import { Button, buttonClass } from "../../ui/Button";
import { stopSharing } from "../research/api";
import {
  placeWords,
  usePlaceShown,
  useRestorePlace,
} from "../research/StudyPlaceCard";
import styles from "./Privacy.module.css";

const DAY = new Intl.DateTimeFormat(undefined, {
  month: "long",
  day: "numeric",
  year: "numeric",
});

/**
 * The AMP study (docs/research-join.md): whether this account shares its
 * learners' practice records, since when, and the way to stop, with one
 * confirmation in place. Taking part is voluntary and can be stopped at any
 * time (45 CFR 46.116(b)(8) where the Common Rule applies). Stopping ends
 * sharing and the free study access that comes with it; a problem already
 * open can still be answered. Agreeing again on /research/pilot restores
 * both while the study has a place free; with every place taken, that page
 * says so. A place that lapsed for want of practice (docs/research-join.md,
 * "Keeping a place") is not a stop: sharing goes on, and one button here
 * takes the place back.
 */
export function ResearchPanel({
  research,
}: {
  research: NonNullable<SignedInMe["research"]>;
}) {
  const session = useSession();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const restoring = useRestorePlace();
  const stop = async () => {
    setBusy(true);
    setError("");
    try {
      await stopSharing(session);
      setConfirming(false);
    } catch (failure) {
      setError(
        reportError(failure, {
          doing: "stop sharing with the study",
          fallback: "Sharing didn’t stop. Try again.",
        }),
      );
    } finally {
      setBusy(false);
    }
  };
  // The place rule's word, while the account shares: held through a day,
  // or lapsed on one with the way back (research/StudyPlaceCard.tsx).
  const place = research.sharing ? research.place : undefined;
  // These words are the notice too, for an account no screen had told.
  const shown = usePlaceShown<HTMLParagraphElement>(
    !!place && "held" in place && place.unseen === true,
  );
  const placeLine = !place
    ? null
    : restoring.full
      ? placeWords.full
      : "lapsed" in place
        ? placeWords.lapsed(place.lapsed)
        : placeWords.held(place.held);
  return (
    <div className={styles.panel} data-research-panel="">
      <p className={styles.prose} data-research-state="">
        {research.sharing
          ? `You share practice records with the AMP study, since ${DAY.format(new Date(research.since))}.`
          : `You stopped sharing with the AMP study on ${DAY.format(new Date(research.stoppedAt ?? research.since))}. Free study access ended then.`}
      </p>
      {placeLine && (
        <p ref={shown} className={styles.prose} data-research-place="">
          {placeLine.fact} {placeLine.more}
        </p>
      )}
      {place && "lapsed" in place && !restoring.full && (
        <div className={styles.actions}>
          <Button
            variant="primary"
            aria-busy={restoring.busy || undefined}
            onClick={() => void restoring.restore()}
            data-research-restore=""
          >
            {placeWords.restore}
          </Button>
        </div>
      )}
      {restoring.error && (
        <p role="alert" className={styles.error}>
          {restoring.error}
        </p>
      )}
      {!research.sharing && (
        <div className={styles.actions}>
          <Link
            to="/research/pilot"
            className={buttonClass("secondary")}
            data-research-rejoin=""
          >
            Join the study again
          </Link>
        </div>
      )}
      {research.sharing && !confirming && (
        <div className={styles.actions}>
          <Button
            variant="secondary"
            className={styles.danger}
            disabled={busy}
            onClick={() => setConfirming(true)}
            data-research-stop=""
          >
            Stop sharing
          </Button>
        </div>
      )}
      {research.sharing && confirming && (
        <div className={styles.confirm} data-research-confirm="">
          <p className={styles.prose}>
            Stop sharing? Free study access ends too. Records shared before
            today stay with the researchers.
          </p>
          <div className={styles.actions}>
            <Button
              variant="secondary"
              className={styles.danger}
              disabled={busy}
              aria-busy={busy || undefined}
              onClick={() => void stop()}
              data-research-stop-confirm=""
            >
              Stop sharing
            </Button>
            <Button
              variant="quiet"
              disabled={busy}
              onClick={() => setConfirming(false)}
            >
              Keep sharing
            </Button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </div>
  );
}
