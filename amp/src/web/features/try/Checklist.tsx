import styles from "./Try.module.css";

/** What an offer holds, one checked line each: the visit's result and the
 * sign-up after it say it the same way. */
export function Checklist({ items }: { items: readonly string[] }) {
  return (
    <ul className={styles.checklist}>
      {items.map((item) => (
        <li key={item}>
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M3.5 8.4 6.6 11.3 12.5 5" />
          </svg>
          {item}
        </li>
      ))}
    </ul>
  );
}
