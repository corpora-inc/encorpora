import { VISIT_ANSWERS } from "../../../learning/visit-start";
import { Button } from "../../ui/Button";
import { PageHeader } from "../../ui/PageHeader";
import type { VisitResultData } from "./api";
import { Checklist } from "./Checklist";
import { keepOffer, studyOffer } from "./offer-words";
import { VisitPathways } from "./VisitPathways";
import styles from "./Try.module.css";

/**
 * A visit's result. First what is true of this learner, in one sentence: the
 * skill practice starts with. Then the two ways to keep it, both in the first
 * view at every size: a free account (the one filled button), where practice
 * picks up here, and the AMP study, which gives full AMP free and keeps the
 * answers the same way ("Who answered these?" after joining). Then where
 * practice starts in each area, with no grade names (a starting point, never
 * a verdict), and what the study holds. Nothing is kept before either.
 */
export function VisitResult({
  result,
  failed,
  retry,
  keep,
  study,
}: {
  /** Null while it loads: the pathways hold their box. */
  result: VisitResultData | null;
  /** It didn't load: the way to try again, and the offers still stand. */
  failed: boolean;
  retry: () => void;
  keep: () => void;
  study: () => void;
}) {
  return (
    <div className={styles.body} data-visit-result="">
      <div className={styles.set}>
        <PageHeader title="Your starting point is set." />
        {/* It holds its lines while the result loads: the buttons under it
            never move. */}
        <p className={styles.starts} data-visit-starts="">
          {result || failed ? (
            result?.upNext ? (
              <>
                After {result.answered} answers, practice starts with{" "}
                <strong>{result.upNext}</strong>.
              </>
            ) : (
              `Set by ${result?.answered ?? VISIT_ANSWERS} answers. Practice climbs from here.`
            )
          ) : (
            <span
              className={`${styles.startsPending} amp-skeleton`}
              aria-hidden="true"
            />
          )}
        </p>
      </div>
      <div className={styles.ways}>
        <div className={styles.way} data-visit-offer="account">
          <Button
            variant="primary"
            className={styles.go}
            onClick={keep}
            aria-describedby="visit-free"
            data-visit-keep=""
          >
            {keepOffer.action}
          </Button>
          <p id="visit-free">{keepOffer.free}</p>
        </div>
        <div className={styles.way} data-visit-offer="study">
          <Button
            variant="secondary"
            className={styles.go}
            onClick={study}
            aria-describedby="visit-study-short"
            data-visit-study=""
          >
            {studyOffer.action}
          </Button>
          <p id="visit-study-short">{studyOffer.short}</p>
        </div>
      </div>
      {result ? (
        <VisitPathways result={result} />
      ) : failed ? (
        <p className={styles.hint} data-visit-result-failed="">
          Your result didn’t load.{" "}
          <Button variant="quiet" onClick={retry}>
            Try again
          </Button>
        </p>
      ) : (
        <div
          className={`${styles.levelsPending} amp-skeleton`}
          aria-hidden="true"
          data-levels-pending=""
        />
      )}
      {/* It comes with the pathways, below them: nothing it pushes down has
          painted yet. */}
      {(result || failed) && (
        <section
          className={styles.study}
          aria-labelledby="visit-study"
          data-visit-study-card=""
        >
          <div className={styles.studyWords}>
            <p className={styles.eyebrow}>{studyOffer.eyebrow}</p>
            <h2 id="visit-study">{studyOffer.title}</h2>
            <p className={styles.lede}>{studyOffer.lede}</p>
          </div>
          <Checklist items={studyOffer.items} />
          <p className={styles.note}>{studyOffer.note}</p>
          <Button variant="secondary" className={styles.go} onClick={study}>
            {studyOffer.action}
          </Button>
        </section>
      )}
    </div>
  );
}
