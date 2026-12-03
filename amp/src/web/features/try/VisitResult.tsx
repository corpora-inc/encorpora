import { areas, strandAreas } from "../../../curriculum/areas";
import { areaLevels, dashboardLevel } from "../../../learning/area-levels";
import { VISIT_ANSWERS } from "../../../learning/visit-start";
import { Button } from "../../ui/Button";
import { PageHeader } from "../../ui/PageHeader";
import { AreaRows } from "../learners/AreaRows";
import type { VisitResultData } from "./api";
import styles from "./Try.module.css";

/**
 * A visit's result, from the same pieces a learner's first result reads
 * (features/level): the level by area with grades, as an adult sees it, and
 * what comes next. It says where practice starts, never how the one who
 * answered is doing. Keeping it is a free account; nothing is kept before.
 */
export function VisitResult({
  result,
  keep,
  signIn,
}: {
  /** Null while it loads: the levels hold their box. */
  result: VisitResultData | null;
  keep: () => void;
  signIn: () => void;
}) {
  return (
    <div className={styles.body} data-visit-result="">
      <PageHeader
        title="Here’s where practice starts."
        subtitle={`From ${VISIT_ANSWERS} answers. It sharpens as you go.`}
      />
      <Levels result={result} />
      {result?.upNext && (
        <p className={styles.next} data-up-next="">
          <span className={styles.nextLabel}>Up next</span>
          <strong>{result.upNext}</strong>
        </p>
      )}
      <section className={styles.keep} aria-labelledby="visit-keep">
        <h2 id="visit-keep">Keep this result</h2>
        <p>
          A free account keeps these answers, and practice goes on from here. No
          card needed.
        </p>
        <div className={styles.actions}>
          <Button
            variant="primary"
            className={styles.go}
            onClick={keep}
            data-visit-keep=""
          >
            Create a free account
          </Button>
          <Button variant="quiet" onClick={signIn} data-visit-sign-in="">
            Sign in
          </Button>
        </div>
      </section>
    </div>
  );
}

/** The five areas with grades, as `FirstResult`'s adult view draws them. */
function Levels({ result }: { result: VisitResultData | null }) {
  if (!result)
    return (
      <div
        className={`${styles.levelsPending} amp-skeleton`}
        aria-hidden="true"
        data-levels-pending=""
      />
    );
  const byArea = areaLevels(
    result.frontier.strands,
    (strand) => strandAreas[strand],
  );
  return (
    <AreaRows
      areas={areas.map(({ id, title }) => ({
        area: id,
        title,
        level: byArea[id],
        checked: null,
      }))}
      overall={dashboardLevel(result.frontier.overall)}
      numbers
      label="Level by area"
    />
  );
}
