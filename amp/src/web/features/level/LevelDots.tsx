import { FIRST_RESULT_ANSWERS } from "./first-result";
import styles from "./LevelDots.module.css";

/** The first answers as dots: one fills per answer, right or wrong, until
 * the first result. */
export function LevelDots({
  answered,
  large = false,
}: {
  answered: number;
  /** On its own, as on the child's first result. */
  large?: boolean;
}) {
  const filled = Math.min(FIRST_RESULT_ANSWERS, Math.max(0, answered));
  return (
    <span
      className={`${styles.dots} ${large ? styles.large : ""}`}
      role="img"
      aria-label={`${filled} of ${FIRST_RESULT_ANSWERS} answers`}
      data-level-dots={filled}
    >
      {Array.from({ length: FIRST_RESULT_ANSWERS }, (_, i) => (
        <i key={i} data-filled={i < filled || undefined} />
      ))}
    </span>
  );
}

/** Under an answer, while the first answers count: the dots, and the
 * words. A miss says every answer helps; it is never judged. */
export function FindingLevel({
  answered,
  missed,
}: {
  answered: number;
  missed: boolean;
}) {
  return (
    <p className={styles.finding} data-finding-level="">
      <LevelDots answered={answered} />
      <span>
        {missed ? "Every answer helps find your level" : "Finding your level"}
      </span>
    </p>
  );
}
