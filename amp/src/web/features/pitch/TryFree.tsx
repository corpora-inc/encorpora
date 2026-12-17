import { useEffect, useState } from "react";
import { track } from "../../lib/analytics";
import { Button } from "../../ui/Button";
import { clearVisit, visitPresence } from "../try/visit-store";
import type { PitchPlace } from "./nav";
import { choosePitchAction, pitchTarget } from "./targets";
import { visitAvailable } from "./visit-available";
import styles from "./TryFree.module.css";

/** Answering before an account (`/try-it`, features/try). */
export const TRY_PLACE: PitchPlace = { to: "/try-it" };

/** Try it free: AMP's one way in for a new visitor, the same on the homepage
 * and on every public page that offers it (the comparisons, `/versus`).
 * It opens a few problems to answer before any account, where this server
 * takes them, and sign-up where it doesn't. A visitor who has answered some
 * picks up where they left off. `go` moves the page: the pitch's own
 * navigation, or the router's. */
export function TryFreeButton({
  variant,
  className,
  go,
}: {
  variant: "primary" | "secondary";
  className?: string;
  go: (place: PitchPlace) => void;
}) {
  // Read once, before the first paint: the label never changes under the
  // reader.
  const [held] = useState(visitPresence);
  useEffect(() => void visitAvailable(), []);
  return (
    <Button
      variant={variant}
      className={className}
      onClick={() => {
        track("try_click");
        choosePitchAction("try");
        void visitAvailable().then((answer) => {
          if (answer.available) return go(TRY_PLACE);
          track("visit_unavailable", { reason: answer.reason });
          // Try needs no program: its place is sign-up, whatever the arrival.
          go(pitchTarget("try", {}));
        });
      }}
      data-try-free={held ? (held.done ? "result" : "resume") : ""}
    >
      {held
        ? held.done
          ? "See your result"
          : "Pick up where you left off"
        : "Try it free"}
    </Button>
  );
}

/** What free means, under the button. A visitor who has answered some
 * reads where those answers are and can start over instead. */
export function FreeNote({
  className,
  go,
}: {
  className?: string;
  go?: (place: PitchPlace) => void;
}) {
  const [held] = useState(visitPresence);
  if (held && go)
    return (
      <p className={className} data-visit-held="">
        {held.answered === 1
          ? "Your answer is saved in this browser. "
          : `Your ${held.answered} answers are saved in this browser. `}
        <button
          type="button"
          className={styles.startOver}
          onClick={() => {
            clearVisit();
            go(TRY_PLACE);
          }}
          data-start-over=""
        >
          Start over
        </button>
      </p>
    );
  return (
    <p className={className}>
      Free assessment, adaptive practice, and personalized, one-of-a-kind
      workbooks. {"No credit card needed."}
    </p>
  );
}
