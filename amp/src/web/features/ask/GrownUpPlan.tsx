import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import type { SignedInMe } from "../../../account/contracts";
import { publicOrigin } from "../../app/route-head";
import { track } from "../../lib/analytics";
import { Button } from "../../ui/Button";
import { useErrorToast } from "../../ui/useErrorToast";
import { takeBackToPay, type HandedDevice } from "../pay/take-back";
import { usePlanPrices, useProgramOnSale } from "../plans/offers";
import { AskFact } from "./AskCard";
import type { AskMoment } from "./rule";
import { askFact, askOffer } from "./words";
import styles from "./Ask.module.css";

type Learner = SignedInMe["family"]["learners"][number];

/** AMP's own address as a person types it ("amp.corpora.inc"). */
const HOME = new URL(publicOrigin).host;

/**
 * The plan in the grown-up view of a family's child's result sheet (rule.ts
 * `grownUpOffer`): an adult asked to see it, so it says the moment's one
 * line (words.ts `askFact`, a parent's) and the bare price from the live
 * offers, the program's invoice price when the family pays with one. Then
 * the way to it on this device: on the parent's device handed to the child,
 * See plans takes the device back to the parent and opens paying over the
 * child's page (`take-back`); on the child's own sign-in, where plans are
 * (`link`; the view's last control sends the adult a link). The price's
 * line is held while the offers load, so nothing moves.
 */
export function GrownUpPlan({
  me,
  learner,
  moment,
  offer,
  handed,
}: {
  me: SignedInMe;
  learner: Learner;
  moment: Exclude<AskMoment, "100" | "workbook">;
  offer: "take-back" | "link";
  /** The parent's device in the child's hands (`take-back`). */
  handed: HandedDevice | null;
}) {
  const prices = usePlanPrices();
  const funds = useProgramOnSale(me);
  const navigate = useNavigate();
  const errors = useErrorToast();
  const [returning, setReturning] = useState(false);
  const waiting = prices.pending || funds.pending;
  const price = waiting
    ? null
    : askOffer("parent", prices.offers, funds.program, true);
  return (
    <section
      className={styles.card}
      data-grown-up-plan={offer}
      aria-label="A plan"
    >
      <AskFact fact={askFact(moment, "parent", learner, funds)} />
      <p
        className={`${styles.offer} ${waiting ? "amp-skeleton" : ""}`}
        aria-busy={waiting || undefined}
        data-ask-offer=""
      >
        {price ?? " "}
      </p>
      {offer === "take-back" && handed ? (
        <div className={styles.actions}>
          <Button
            variant="secondary"
            className={styles.action}
            aria-busy={returning || undefined}
            data-grown-up-plans=""
            onClick={() => {
              if (returning) return;
              setReturning(true);
              void takeBackToPay(handed, learner.id, (to) =>
                navigate({ to: to as never }),
              )
                .then((parent) => {
                  // They went elsewhere meanwhile: this is as it was.
                  if (parent === undefined) return setReturning(false);
                  // The parent's own session by now: theirs to count.
                  track("ask_click", {
                    moment,
                    persona: "parent",
                    to: "pay",
                  });
                })
                .catch((failure: unknown) => {
                  setReturning(false);
                  errors.report(failure, {
                    doing: "open plans",
                    fallback: "That didn’t open. Try again.",
                  });
                });
            }}
          >
            See plans
          </Button>
        </div>
      ) : (
        <p className={styles.offer} data-grown-up-where="">
          Plans are on your own AMP page at {HOME}.
        </p>
      )}
      {errors.toast}
    </section>
  );
}
