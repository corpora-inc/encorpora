import { useQuery } from "@tanstack/react-query";
import type { SignedInMe } from "../../../account/contracts";
import { meOptions } from "../../lib/query";
import { useSession } from "../../lib/session";
import { buttonClass } from "../../ui/Button";
import { Link } from "@tanstack/react-router";
import { usePlanSheetHref } from "../pay/link";
import { openingPay } from "../pay/opened-from";
import styles from "./AccountSections.module.css";
import { isStudyAccessEnd } from "../../../access-grants/study-end";
import { planTerm } from "../../family-access";

type Learner = SignedInMe["family"]["learners"][number];

const DATE = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

const names = (learners: readonly Learner[]) => {
  const list = learners.map((learner) =>
    learner.adult ? "you" : learner.name,
  );
  return list.length < 2
    ? (list[0] ?? "")
    : `${list.slice(0, -1).join(", ")} and ${list.at(-1)}`;
};

/** The learners a plan is for: the account's own and its children, never a
 * practice profile or a deleted learner without access. */
export function planLearners(me: SignedInMe) {
  return me.family.learners.filter(
    (learner) =>
      !learner.simulation && (!learner.deletedAt || learner.access.length),
  );
}

/** Whether this account manages a plan here: its own family's learners.
 * A parent who is only another family's second parent manages none: a
 * family's purchases are its account holder's, and the server refuses a
 * second parent's (`family_holder_only`, src/billing/stripe/routes.ts), so
 * offering plan management to them would be a button bound to fail. */
export function managesPlan(
  me: SignedInMe,
  onlySecondParent: boolean,
): boolean {
  return !onlySecondParent && planLearners(me).length > 0;
}

/** A learner's active access that lasts longest, or null. */
const longest = (learner: Learner) =>
  learner.access
    .filter((entry) => entry.status === "active")
    .sort((a, b) => a.endsAt.localeCompare(b.endsAt))
    .at(-1) ?? null;

/** The plan's date in words: a card plan renews or, once cancelled, ends. */
const TERM = {
  renews: (day: string) => ` · renews ${day}`,
  ends: (day: string) => ` · ends ${day}, won’t renew`,
  through: (day: string) => ` · through ${day}`,
};

/** The plan in lines of words: who has AMP and through when, and who
 * practices free with how many problems left. Pure, so it is tested. */
export function planLines(learners: readonly Learner[]): string[] {
  const paid = learners.filter((learner) => learner.hasAccess);
  const free = learners.filter((learner) => !learner.hasAccess);
  const lines: string[] = [];
  const byTerm = new Map<string, Learner[]>();
  for (const learner of paid) {
    const access = longest(learner);
    // Study access has no end to show (docs/research-join.md).
    const key = !access
      ? ""
      : isStudyAccessEnd(access.endsAt)
        ? " · study access"
        : TERM[planTerm(learner, access)](DATE.format(new Date(access.endsAt)));
    byTerm.set(key, [...(byTerm.get(key) ?? []), learner]);
  }
  for (const [term, group] of byTerm)
    lines.push(`AMP for ${names(group)}${term}`);
  for (const learner of free) {
    const left = learner.freeAllowance?.problems.remaining;
    lines.push(
      left === undefined
        ? `Free · ${learner.adult ? "you" : learner.name}`
        : `Free · ${left} ${left === 1 ? "problem" : "problems"} left for ${
            learner.adult ? "you" : learner.name
          }`,
    );
  }
  return lines;
}

/**
 * One look at the plan (the IA v2 spec, §3.2): a line per kind of access,
 * and Choose a plan when someone lacks it, which opens "Choose your plan"
 * over the hub this is composed on (features/pay/paths.ts).
 */
export function BillingSummary() {
  const session = useSession();
  const me = useQuery(meOptions(session)).data;
  const account = me?.signedIn ? me : null;
  const learners = account ? planLearners(account) : [];
  const lacking = learners.find((learner) => !learner.hasAccess);
  const sheet = usePlanSheetHref(lacking?.id);
  if (!account)
    return <div className={`amp-skeleton ${styles.summaryReserve}`} />;
  const lines = planLines(learners);
  return (
    <div className={styles.summary} data-billing-summary="">
      {lines.length > 0 ? (
        <ul className={styles.lines}>
          {lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      ) : (
        <p className={styles.lines}>No plan yet.</p>
      )}
      {lacking && sheet && (
        <Link
          to="/$"
          params={{ _splat: sheet.slice(1) }}
          className={buttonClass("primary")}
          data-choose-plan={lacking.id}
          onClick={() => openingPay("settings")}
        >
          Choose a plan
        </Link>
      )}
    </div>
  );
}
