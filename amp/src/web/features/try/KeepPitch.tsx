import { Link } from "@tanstack/react-router";
import { track } from "../../lib/analytics";
import { keepOffer, studyOffer } from "./offer-words";
import styles from "./Try.module.css";

/**
 * Sign-up after a finished visit ("Keep your starting point"): the warm-up's
 * answers as the result showed them, one dot each (checked when right), that
 * it is free, and the study as the other way, which keeps the answers too.
 * What an account keeps was the result's to say, one tap ago. `right` is each
 * answer as this browser holds it (`visitPresence`).
 */
export function KeepPitch({ right }: { right: readonly boolean[] }) {
  const count = right.filter(Boolean).length;
  return (
    <div className={styles.keepPitch} data-keep-signup="">
      <p className={styles.keepSet}>
        <span
          className={styles.keepDots}
          role="img"
          aria-label={`${right.length} answers, ${count} right`}
        >
          {right.map((correct, i) => (
            <i key={i} data-right={correct || undefined}>
              {correct && (
                <svg viewBox="0 0 12 12" aria-hidden="true">
                  <path d="M2.5 6.3 5 8.6l4.5-5" />
                </svg>
              )}
            </i>
          ))}
        </span>
        {keepOffer.free}
      </p>
      <Link
        to="/research/pilot"
        className={styles.studyLink}
        onClick={() => track("visit_keep_click", { to: "study" })}
        data-keep-study=""
      >
        {studyOffer.link}
      </Link>
    </div>
  );
}
