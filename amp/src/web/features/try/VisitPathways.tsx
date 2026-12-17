import type { CSSProperties } from "react";
import { areas } from "../../../curriculum/areas";
import type { VisitResultData } from "./api";
import { visitPathways, type PathwayRow } from "./visit-pathways";
import styles from "./VisitPathways.module.css";

const pct = (fraction: number) => `${(fraction * 100).toFixed(2)}%`;
const areaTitle = (id: string | null) =>
  areas.find((area) => area.id === id)?.title ?? null;

/**
 * A visit's result as five pathways, one per area of math: the road walked
 * to where practice starts, how sure that is, the steps ahead, and the
 * skills the warm-up asked there, the right ones checked. No grade names:
 * it shows a starting point that climbs, never a verdict. The warm-up's
 * answers head it, one dot each in the area's hue, and what comes next
 * closes it, marked on its own pathway too.
 */
export function VisitPathways({ result }: { result: VisitResultData }) {
  const { rows, answers } = visitPathways(result);
  const right = answers.filter((answer) => answer.correct).length;
  const nextArea = areaTitle(result.upNextArea);
  return (
    <section
      className={styles.panel}
      aria-labelledby="visit-pathways"
      data-visit-pathways=""
    >
      <div className={styles.head}>
        <h2 id="visit-pathways">Your pathways</h2>
        {answers.length > 0 && (
          <span
            className={styles.trail}
            role="img"
            aria-label={`Warm-up: ${answers.length} answers, ${right} right`}
            data-answer-trail={right}
          >
            {answers.map((answer, i) => (
              <i
                key={i}
                data-strand={answer.area ?? undefined}
                data-right={answer.correct || undefined}
              >
                {answer.correct && <Check />}
              </i>
            ))}
          </span>
        )}
      </div>
      <ul className={styles.rows}>
        {rows.map((row) => (
          <Pathway key={row.area} row={row} />
        ))}
      </ul>
      {result.upNext && (
        <p className={styles.upNext} data-up-next="">
          <span className={styles.upNextLabel}>Up next</span>
          <strong>{result.upNext}</strong>
          {nextArea && (
            <span
              className={styles.upNextArea}
              data-strand={result.upNextArea ?? undefined}
            >
              {nextArea}
            </span>
          )}
        </p>
      )}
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
        {row.place || asked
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

/** The road: walked up to the marker, the likely stretch around it, then
 * dashed steps ahead to an open end. An area no answer reached is all road,
 * and says practice starts it (or that it is next). */
function Track({ row }: { row: PathwayRow }) {
  const place = row.place;
  if (!place)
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
      style={
        {
          "--at": pct(place.at),
          "--from": pct(place.from),
          "--to": pct(place.to),
        } as CSSProperties
      }
    >
      <span className={styles.lane}>
        <span className={styles.road} />
        <span className={styles.likely} />
        <span className={styles.walked} />
        {place.ahead.map((x, i) => (
          <i
            key={x}
            className={styles.step}
            style={{ "--x": pct(x) } as CSSProperties}
            data-next={(row.next && i === 0) || undefined}
          />
        ))}
        <span className={styles.here} />
        <span className={styles.end} />
      </span>
    </span>
  );
}
