import {
  divisionLabels,
  formatDay,
  splitYear,
  type DivisionKind,
  type SplitSession,
} from "../../../schools/calendar";
import { shortName } from "../school-year/model";
import styles from "./School.module.css";

const DAY = 86_400_000;
const time = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const MONTHS = "JFMAMJJASOND";

/** The school year as a bar the length of the page, cut into its terms. It
 * shows what "Trimesters" means for these dates, which a word can't. Sessions
 * are drawn to scale, month ticks and all, so an uneven calendar looks uneven. */
export function YearRibbon({
  startsOn,
  endsOn,
  division,
  sessions,
  list = true,
  today,
  labels = false,
}: {
  startsOn: string;
  endsOn: string;
  division: DivisionKind | null;
  /** Actual sessions, when they've been edited away from equal parts. */
  sessions?: readonly SplitSession[];
  /** The terms in words below the bar; off where a screen lists them itself. */
  list?: boolean;
  /** Marks where today falls, when it falls inside the year. */
  today?: string;
  /** Each part's short name inside it (Q1, S2), and the Today line's room
   * kept even when today is outside the year, so the bar never moves. */
  labels?: boolean;
}) {
  const start = time(startsOn);
  const span = Math.max(DAY, time(endsOn) - start + DAY);
  const parts =
    sessions ?? (division ? splitYear(startsOn, endsOn, division) : []);
  const ticks: { label: string; at: number }[] = [];
  const cursor = new Date(start);
  cursor.setUTCDate(1);
  while (cursor.getTime() <= start + span) {
    const at = Math.max(0, (cursor.getTime() - start) / span);
    // A month the year starts late in gets no letter: it would sit on top of
    // the next one.
    const partial =
      cursor.getTime() < start && new Date(start).getUTCDate() > 10;
    // Nor one the year ends at the start of: its letter would hang past the bar.
    if (at < 0.98 && !partial)
      ticks.push({
        label: MONTHS[cursor.getUTCMonth()]!,
        at,
      });
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  const now = today ? (time(today) - start + DAY / 2) / span : -1;
  return (
    <figure
      className={styles.ribbon}
      aria-label={
        parts.length
          ? `${parts.length} ${division ? divisionLabels[division].plural.toLowerCase() : "terms"} from ${formatDay(startsOn)} to ${formatDay(endsOn)}`
          : `School year from ${formatDay(startsOn)} to ${formatDay(endsOn)}`
      }
    >
      {((now > 0 && now < 1) || labels) && (
        <div className={styles.ribbonNow} aria-hidden="true">
          {now > 0 && now < 1 && (
            <span
              style={{
                left: `${now * 100}%`,
                translate: `${-Math.round(now * 100)}% 0`,
              }}
            >
              Today
            </span>
          )}
        </div>
      )}
      <div
        className={styles.ribbonBar}
        data-labelled={labels || undefined}
        aria-hidden="true"
      >
        {now > 0 && now < 1 && (
          <span
            className={styles.ribbonToday}
            style={{ left: `${now * 100}%` }}
          />
        )}
        {parts.length ? (
          parts.map((part, index) => (
            <span
              key={part.name}
              className={styles.ribbonPart}
              data-tone={index % 2 ? "b" : "a"}
              style={{
                width: `${((time(part.endsOn) - time(part.startsOn) + DAY) / span) * 100}%`,
              }}
            >
              {labels && (
                <span className={styles.ribbonLabel}>
                  {shortName(part.name)}
                </span>
              )}
            </span>
          ))
        ) : (
          <span
            className={styles.ribbonPart}
            data-tone="a"
            style={{ width: "100%" }}
          />
        )}
      </div>
      <div className={styles.ribbonTicks} aria-hidden="true">
        {ticks.map((tick) => (
          <span
            key={tick.at}
            style={{ left: `${tick.at * 100}%` }}
            className={styles.ribbonTick}
          >
            {tick.label}
          </span>
        ))}
      </div>
      {list && (
        <ol className={styles.ribbonList}>
          {parts.map((part, index) => (
            <li key={part.name}>
              <span
                className={styles.ribbonSwatch}
                data-tone={index % 2 ? "b" : "a"}
              />
              <span className={styles.ribbonName}>{part.name}</span>
              <span className={styles.ribbonDates}>
                {formatDay(part.startsOn, false)} to{" "}
                {formatDay(part.endsOn, false)}
              </span>
            </li>
          ))}
        </ol>
      )}
    </figure>
  );
}
