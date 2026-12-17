import styles from "./AskMark.module.css";

/** Insights' own mark: a question mark whose dot is a spark, with a smaller
 * spark beside it. Its size is the font size of what holds it. */
export const AskMark = () => (
  <svg
    className={styles.mark}
    viewBox="0 0 24 24"
    aria-hidden="true"
    focusable="false"
  >
    <path
      className={styles.hook}
      d="M7.6 6.6a4.25 4.25 0 1 1 6.5 3.6c-1.4.9-2.25 1.65-2.25 3.1"
    />
    <path
      className={styles.spark}
      d="M11.85 15.6c.45 2.45 1.1 3.1 3.55 3.55-2.45.45-3.1 1.1-3.55 3.55-.45-2.45-1.1-3.1-3.55-3.55 2.45-.45 3.1-1.1 3.55-3.55Z"
    />
    <path
      className={`${styles.spark} ${styles.far}`}
      d="M19.4 9.6c.32 1.8.8 2.28 2.6 2.6-1.8.32-2.28.8-2.6 2.6-.32-1.8-.8-2.28-2.6-2.6 1.8-.32 2.28-.8 2.6-2.6Z"
    />
  </svg>
);
