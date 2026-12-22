import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Button, buttonClass } from "../../ui/Button";
import { TileChoice } from "../../ui/TileChoice";
import { Toast } from "../../ui/Toast";
import { useClaimEnrollment } from "../billing";
import { usePay } from "./context";
import { paymentOf, planTakers } from "./plan-holder";
import { usePayStore } from "./store";
import styles from "./Pay.module.css";

/** The sheet's title while a paid plan waits for its learner. */
export const WHO_IS_IT_FOR = "Who is this plan for?";

/** A plan already paid for that no learner holds yet: the parent says whose
 * it is, once, and it is never a second checkout. A plan can't be moved
 * afterwards, so choosing and giving it are two taps. */
export function WhoIsItFor({ purchaseId }: { purchaseId: string }) {
  const { session, me, learner } = usePay();
  const navigate = useNavigate();
  const claim = useClaimEnrollment(session);
  const paid = usePayStore((state) => state.paid);
  const takers = planTakers(me);
  const [chosen, setChosen] = useState<string | null>(null);
  const taker =
    takers.find((entry) => entry.id === chosen) ??
    (takers.length === 1 ? takers[0] : undefined);
  if (!takers.length)
    return (
      <div className={styles.panel}>
        <p className={styles.text}>
          Your plan is paid. Everyone here already has one, so add the child
          it’s for.
        </p>
        <div className={styles.actions}>
          <Link to="/start/name" className={buttonClass("primary")}>
            Add a child
          </Link>
        </div>
      </div>
    );
  const busy = claim.isPending || claim.isSuccess;
  return (
    <div className={styles.panel} data-pay-who="">
      <Toast
        message={claim.error?.message ?? ""}
        onDismiss={() => claim.reset()}
      />
      <p className={styles.text}>Your plan is paid. Choose who gets it.</p>
      <TileChoice
        label={WHO_IS_IT_FOR}
        columns={{ narrow: 1, wide: 1 }}
        value={taker?.id ?? null}
        disabled={busy}
        onChange={setChosen}
        tiles={takers.map((entry) => ({
          value: entry.id,
          label: entry.adult ? "Your own practice" : entry.name,
        }))}
      />
      <div className={styles.actions}>
        <Button
          variant="primary"
          aria-busy={busy || undefined}
          disabled={busy || !taker}
          onClick={() => {
            if (!taker) return;
            claim.mutate(
              { purchaseId, learnerId: taker.id },
              {
                onSuccess: () => {
                  if (taker.id === learner.id) return paid(session.accountId);
                  // Theirs now: their own confirmation takes this one's place.
                  void navigate({
                    to: paymentOf(me, taker.id) as never,
                    replace: true,
                  });
                },
                onError: (error) =>
                  console.error("The paid plan wasn’t assigned", error),
              },
            );
          }}
        >
          {!taker
            ? "Choose who it’s for"
            : taker.adult
              ? "Use it for your practice"
              : `Use it for ${taker.name}`}
        </Button>
      </div>
    </div>
  );
}
