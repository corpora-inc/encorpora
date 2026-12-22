import type { CSSProperties } from "react";
import type { VisitResultData } from "./api";
import { visitPathways, type PathwayRow } from "./visit-pathways";
import styles from "./VisitPathways.module.css";

/**
 * Where practice starts in each of the five areas of math: one line an area,
 * from easier to harder, with a marker where practice starts, and the skills
 * the warm-up asked there, the right ones checked. The words at the lines'
 * ends are the whole key. No grade names: it is a starting point, never a
 * verdict.
 */
export function VisitPathways({ result }: { result: VisitResultData }) {
  const rows = visitPathways(result);
  return (
    <section
      className={styles.panel}
      aria-labelledby="visit-pathways"
      data-visit-pathways=""
    >
      <div className={styles.head}>
        <h2 id="visit-pathways">Where practice starts</h2>
        <p className={styles.ends} aria-hidden="true">
          <span>Easier</span>
          <span>Harder</span>
        </p>
      </div>
      <ul className={styles.rows}>
        {rows.map((row) => (
          <Pathway key={row.area} row={row} />
        ))}
      </ul>
    </section>
  );
}

function Pathway({ row }: { row: PathwayRow }) {
  const asked = row.skills.length;
  const right = row.skills.filter((skill) => skill.right).length;
  return (
    <li className={styles.row} data-strand={row.area} data-pathway={row.area}>
      {/* The row in words for a screen reader, as real text: a label on a
          list item alone is not read everywhere. */}
      <span className={styles.hidden}>
        {row.at !== null || asked
          ? `${row.title}: starting point set${asked ? `, ${right} of ${asked} ${asked === 1 ? "skill" : "skills"} right` : ""}${row.next ? ", up next" : ""}.`
          : `${row.title}: starts in practice.`}
      </span>
      <span className={styles.title} aria-hidden="true">
        <span className={styles.swatch} />
        {row.title}
      </span>
      <Track row={row} />
      {asked > 0 && (
        <ul className={styles.skills} aria-label={`${row.title}, skills asked`}>
          {row.skills.map((skill) => (
            <li key={skill.title} data-right={skill.right || undefined}>
              <span className={styles.mark}>{skill.right && <Check />}</span>
              {skill.title}
              {/* The check, in words. */}
              <span className={styles.hidden}>
                {skill.right ? ", right" : ", practiced"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

const Check = () => (
  <svg viewBox="0 0 12 12" aria-hidden="true">
    <path d="M2.5 6.3 5 8.6l4.5-5" />
  </svg>
);

/** The line: solid up to where practice starts, dashed on from there. An
 * area no answer reached has no marker, and says practice starts it (or that
 * it is next). */
function Track({ row }: { row: PathwayRow }) {
  if (row.at === null)
    return (
      <span className={styles.track} data-unplaced="" aria-hidden="true">
        <span className={styles.lane}>
          <span className={styles.road} />
          <span className={styles.end} />
        </span>
        {!row.skills.length && (
          <span className={styles.later} data-next={row.next || undefined}>
            {row.next ? "Up next" : "Starts in practice"}
          </span>
        )}
      </span>
    );
  return (
    <span
      className={styles.track}
      aria-hidden="true"
      style={{ "--at": `${(row.at * 100).toFixed(2)}%` } as CSSProperties}
    >
      <span className={styles.lane}>
        <span className={styles.road} />
        <span className={styles.walked} />
        <span className={styles.here} />
        <span className={styles.end} />
      </span>
    </span>
  );
}
