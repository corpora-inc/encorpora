import { useState } from "react";
import type { SignedInMe } from "../../../account/contracts";
import { reportError } from "../../lib/report-error";
import { useSession } from "../../lib/session";
import { Button } from "../../ui/Button";
import { stopSharing } from "../research/api";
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
 * sharing; it changes nothing about practice today.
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
  return (
    <div className={styles.panel} data-research-panel="">
      <p className={styles.prose} data-research-state="">
        {research.sharing
          ? `You share practice records with the AMP study, since ${DAY.format(new Date(research.since))}.`
          : `You stopped sharing with the AMP study on ${DAY.format(new Date(research.stoppedAt ?? research.since))}.`}
      </p>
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
            Stop now? Records shared before today stay with the researchers.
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
