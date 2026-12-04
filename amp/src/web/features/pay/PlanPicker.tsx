import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { AnnualOffer } from "../../../billing/stripe/purchase-contracts";
import { track } from "../../lib/analytics";
import { chosenPlan } from "../../lib/pending-trial";
import { Segmented } from "../../ui/Segmented";
import { PlanChoice } from "../billing/PlanChoice";
import { usePay } from "./context";
import { fundingOffersOptions, fundingPrograms } from "./api";
import { accountProgramId } from "../plans/offers";
import {
  useLearnerChoice,
  usePayStore,
  type PayInterval,
  type PayMethod,
} from "./store";
import styles from "./Pay.module.css";

/** The plan this learner's flow shows: the one chosen here, else the one
 * chosen on the pitch, else annual. One answer for both methods. */
export function useChosenInterval(): PayInterval {
  const { session, learner } = usePay();
  const choice = useLearnerChoice(session.accountId, learner.id);
  return choice.interval ?? chosenPlan() ?? "year";
}

/**
 * Annual or monthly: the one plan control, the same on both tabs (card and
 * education funds), and the same choice. Prices come only from the offers
 * the server sells for that method.
 */
export function PlanPicker({
  offers,
  extra,
  terms,
  disabled = false,
}: {
  offers: AnnualOffer[];
  extra?: AnnualOffer[];
  terms?: ReactNode;
  disabled?: boolean;
}) {
  const { session, learner } = usePay();
  const choose = usePayStore((state) => state.choose);
  const interval = useChosenInterval();
  const shown =
    offers.find((offer) => offer.interval === interval)?.interval ??
    offers[0]?.interval ??
    interval;
  return (
    <PlanChoice
      offers={offers}
      extra={extra}
      interval={shown}
      disabled={disabled}
      terms={terms}
      onChange={(next) => {
        track("plan_select", { interval: next });
        choose(session.accountId, learner.id, { interval: next });
      }}
    />
  );
}

/** Card | Education funds: two tabs of one screen. Switching is state in
 * the pay store, never a new address or history entry. */
export function MethodTabs() {
  const { session, learner } = usePay();
  const method = useMethod(true);
  const choose = usePayStore((state) => state.choose);
  return (
    <div className={styles.tabs}>
      <Segmented<PayMethod>
        label="How to pay"
        compact
        value={method}
        onChange={(next) => {
          track("pay_method", { method: next });
          choose(session.accountId, learner.id, { method: next });
        }}
        options={[
          { value: "card", label: "Card" },
          { value: "esa", label: "Education funds" },
        ]}
      />
    </div>
  );
}

/** The tab shown: the one chosen, if education funds are on sale; before
 * any choice, Education funds when the account pays with a program that is
 * taking invoices (account/program.ts), else Card. While the programs load,
 * a known program's tab is shown already, so nothing switches under the
 * reader. */
export function methodShown({
  funds,
  chosen,
  program,
  pending,
  selling,
}: {
  funds: boolean;
  chosen?: PayMethod;
  program: string | null;
  pending: boolean;
  /** The programs taking invoices now. */
  selling: readonly string[];
}): PayMethod {
  if (!funds) return "card";
  if (chosen) return chosen;
  return program && (pending || selling.includes(program)) ? "esa" : "card";
}

export function useMethod(funds: boolean): PayMethod {
  const { session, me, learner } = usePay();
  const choice = useLearnerChoice(session.accountId, learner.id);
  const program = accountProgramId(me);
  const offers = useQuery({ ...fundingOffersOptions, enabled: !!program });
  return methodShown({
    funds,
    chosen: choice.method,
    program,
    pending: offers.isPending,
    selling: fundingPrograms(offers.data ?? []).map((entry) => entry.id),
  });
}
