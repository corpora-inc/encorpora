import { useEffect, useState } from "react";
import { formatClock, spokenClock } from "../../../rewards/clock";
import styles from "./Games.module.css";

/** This device's clock, read again every second while `active`. */
export function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [active]);
  return active ? now : Date.now();
}

/**
 * A calm countdown: the time in fixed-width figures, in a box sized for its
 * longest value, so it never moves what is beside it. A screen reader hears
 * it as a timer (not read aloud every second), labelled in words.
 */
export function Countdown({
  seconds,
  label,
}: {
  seconds: number;
  /** What runs out: "Game time", "Market visit". */
  label: string;
}) {
  return (
    <span className={styles.countdown}>
      <span className={styles.countdownLabel}>{label}</span>
      <span
        className={styles.countdownTime}
        role="timer"
        aria-label={`${label}: ${spokenClock(seconds)}`}
      >
        {formatClock(seconds)}
      </span>
    </span>
  );
}
