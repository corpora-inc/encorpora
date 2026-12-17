import { GUARANTEE_SHORT, REFUND_POLICY_URL } from "../billing/guarantee";
import type { PayLearner } from "./context";
import styles from "./Pay.module.css";

/*
 * What a plan adds, above "Card | Education funds" in "Choose your plan":
 * three short lines, the guarantee's with its policy one tap away. True of
 * both ways to pay; no price (each tab has its own). The learner's free
 * problems left ride in the sheet's subtitle (screens.tsx).
 */

const ADDS = [
  "Unlimited practice, counting to precalculus",
  "A new printable workbook every day",
] as const;

/** "63 free problems left", or null without a free allowance. */
export function freeLeft(learner: Pick<PayLearner, "freeAllowance">) {
  const problems = learner.freeAllowance?.problems;
  if (!problems) return null;
  const left = Math.max(0, problems.total - problems.used);
  return left === 0
    ? "No free problems left"
    : `${left} free ${left === 1 ? "problem" : "problems"} left`;
}

export function Pitch() {
  return (
    <div className={styles.pitch} data-pay-pitch="">
      <ul className={styles.adds} aria-label="With a plan">
        {ADDS.map((line) => (
          <li key={line}>
            <Check />
            <span>{line}</span>
          </li>
        ))}
        <li data-pay-guarantee="">
          <Check />
          <span>
            {GUARANTEE_SHORT} guarantee ·{" "}
            <a
              href={REFUND_POLICY_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              Refund policy
            </a>
          </span>
        </li>
      </ul>
    </div>
  );
}

function Check() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  );
}
