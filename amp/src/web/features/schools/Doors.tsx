import { Link } from "@tanstack/react-router";
import { studyProof } from "../../../research/study-words";
import { track } from "../../lib/analytics";
import { buttonClass } from "../../ui/Button";
import styles from "./Doors.module.css";

/** `/schools#ways`: the two ways a school or district gets AMP, given equal
 * weight: buy it through a quote ("Talk to us" below), or apply to use it free
 * as a research partner (`/schools/study`). Each card is a heading, two short
 * sentences and a button. The school ask a teacher sees lands here
 * (features/ask). */
export function Doors() {
  return (
    <section id="ways" className={styles.ways} aria-labelledby="schools-ways">
      <h2 id="schools-ways">Two ways to bring AMP to your school.</h2>
      <div className={styles.doors}>
        <article className={styles.door} aria-labelledby="door-now">
          <h3 id="door-now">Get AMP now</h3>
          <div className={styles.copy}>
            <p>Tell us how many students and we’ll send a quote.</p>
            <p>Pay by purchase order or invoice.</p>
          </div>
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
          <h3 id="door-study">Join the study</h3>
          <div className={styles.copy}>
            <p>Use AMP free as a research partner.</p>
            <p>Tell us about your school and we’ll get back to you.</p>
          </div>
          <Link
            to="/schools/study"
            className={buttonClass("primary", styles.action)}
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
