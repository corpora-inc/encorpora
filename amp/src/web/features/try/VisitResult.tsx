import { VISIT_ANSWERS } from "../../../learning/visit-start";
import { Button } from "../../ui/Button";
import { PageHeader } from "../../ui/PageHeader";
import type { VisitResultData } from "./api";
import { Checklist } from "./Checklist";
import { keepOffer, studyOffer } from "./offer-words";
import { VisitPathways } from "./VisitPathways";
import styles from "./Try.module.css";

/**
 * A visit's result: where practice starts, as pathways with no grade names
 * (a starting point that climbs, never a verdict), then the two ways to keep
 * it. A free account keeps the answers and practice picks up here; the AMP
 * study gives full AMP free, and keeps the answers the same way ("Who
 * answered these?" after joining). Nothing is kept before either.
 */
export function VisitResult({
  result,
  failed,
  retry,
  keep,
  study,
  signIn,
}: {
  /** Null while it loads: the pathways hold their box. */
  result: VisitResultData | null;
  /** It didn't load: the way to try again, and the offers still stand. */
  failed: boolean;
  retry: () => void;
  keep: () => void;
  study: () => void;
  signIn: () => void;
}) {
  return (
    <div className={styles.body} data-visit-result="">
      <PageHeader
        title="Your starting point is set."
        subtitle={`From ${VISIT_ANSWERS} answers. Practice climbs from here.`}
      />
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
      {/* The offers come with the pathways, below them: nothing they push
          down has painted yet. */}
      {(result || failed) && (
        <div className={styles.offers}>
          <section
            className={`${styles.offer} ${styles.keep}`}
            aria-labelledby="visit-keep"
            data-visit-offer="account"
          >
            <h2 id="visit-keep">{keepOffer.title}</h2>
            <Checklist items={keepOffer.items} />
            <div className={styles.offerActions}>
              <Button
                variant="primary"
                className={styles.go}
                onClick={keep}
                data-visit-keep=""
              >
                {keepOffer.action}
              </Button>
              <Button variant="quiet" onClick={signIn} data-visit-sign-in="">
                Sign in
              </Button>
            </div>
          </section>
          <section
            className={`${styles.offer} ${styles.study}`}
            aria-labelledby="visit-study"
            data-visit-offer="study"
          >
            <p className={styles.eyebrow}>{studyOffer.eyebrow}</p>
            <h2 id="visit-study">{studyOffer.title}</h2>
            <p className={styles.lede}>{studyOffer.lede}</p>
            <Checklist items={studyOffer.items} />
            <p className={styles.note}>{studyOffer.note}</p>
            <div className={styles.offerActions}>
              <Button
                variant="secondary"
                className={styles.go}
                onClick={study}
                data-visit-study=""
              >
                {studyOffer.action}
              </Button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
