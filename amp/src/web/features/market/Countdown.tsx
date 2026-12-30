import { clockText, spokenTime } from "./units";
import styles from "./Visit.module.css";

/** A calm countdown: fixed-width figures in a box sized for its longest
 * value, so it never moves what is beside it. A screen reader hears it as
 * a timer, labelled in words, not read aloud every second. */
export function Countdown({
  seconds,
  label,
}: {
  seconds: number;
  label: string;
}) {
  return (
    <span className={styles.countdown}>
      <span className={styles.countdownLabel}>{label}</span>
      <span
        className={styles.countdownTime}
        role="timer"
        aria-label={`${label}: ${spokenTime(seconds)}`}
      >
        {clockText(seconds)}
      </span>
    </span>
  );
}
