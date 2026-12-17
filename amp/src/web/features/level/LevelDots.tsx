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

/** A visit's first answers: a warm-up (features/try). */
export const WARM_UP_ANSWERS = 3;

/** Under an answer, while the first answers count: the dots, and the
 * words. A miss says every answer helps; it is never judged. A visit
 * (`warmUp`) says where practice starts, never a level: its first answers
 * are a warm-up, the rest find the start. */
export function FindingLevel({
  answered,
  missed,
  warmUp = false,
}: {
  answered: number;
  missed: boolean;
  warmUp?: boolean;
}) {
  const words = warmUp
    ? answered <= WARM_UP_ANSWERS
      ? "Warm-up"
      : missed
        ? "Every answer helps find the start"
        : "Finding where practice starts"
    : missed
      ? "Every answer helps find your level"
      : "Finding your level";
  return (
    <p className={styles.finding} data-finding-level="">
      <LevelDots answered={answered} />
      <span>{words}</span>
    </p>
  );
}
