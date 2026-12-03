import { Link } from "@tanstack/react-router";
import { studyProof } from "../../../research/study-words";
import { track } from "../../lib/analytics";
import { buttonClass } from "../../ui/Button";
import styles from "./Doors.module.css";

/** `/schools#ways`: the two ways a school or district gets AMP, said plainly.
 * Buying is the easy way, through a quote ("Talk to us" below); the study is
 * free, limited and real work, by application (`/schools/study`). The school
 * ask a teacher sees lands here (features/ask). */
export function Doors() {
  return (
    <section id="ways" className={styles.ways} aria-labelledby="schools-ways">
      <h2 id="schools-ways">Two ways to bring AMP to your school.</h2>
      <div className={styles.doors}>
        <article className={styles.door} aria-labelledby="door-now">
          <h3 id="door-now">Get AMP now</h3>
          <p>
            The easy way. Tell us how many students and we’ll send a quote.
            Schools can pay by purchase order or invoice.
          </p>
          <Link
            to="/schools"
            hash="talk"
            className={buttonClass("primary", styles.action)}
            onClick={() => track("school_door", { step: "quote" })}
          >
            Get a quote
          </Link>
        </article>
        <article className={styles.door} aria-labelledby="door-study">
          <h3 id="door-study">Apply to the study</h3>
          <p>
            A few schools and districts get AMP free for taking part in our
            study. It is real work: rostering, a data agreement and sharing
            de-identified test scores. Places are limited. We choose schools
            that can take part fully, and a lottery decides which start first.
            We reply to every application.
          </p>
          <Link
            to="/schools/study"
            className={buttonClass("secondary", styles.action)}
            onClick={() => track("school_door", { step: "study" })}
          >
            Apply
          </Link>
        </article>
      </div>
      <p className={styles.proof}>
        {studyProof} <Link to="/research">Read the research</Link>
      </p>
    </section>
  );
}
