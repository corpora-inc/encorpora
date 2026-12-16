import { Link } from "@tanstack/react-router";
import { familyHref } from "../FamilyFrame";
import { AskMark } from "./AskMark";
import styles from "./AskMark.module.css";

/** The way in to Insights: the question mark at the end of a family's bar,
 * on every screen that has one (the `ask` action, features/spaces). The bar
 * is the web's alone. The store apps come later: theirs needs "Turn on"
 * first (App Store Review Guideline 5.1.2(i)) and a Report button (Google
 * Play, AI-Generated Content policy). */
export const InsightsEntry = ({ family }: { family: string }) => (
  <Link
    to="/$"
    params={{ _splat: familyHref(family, "ask") }}
    className={styles.entry}
    aria-label="Ask AMP"
    title="Ask AMP"
    data-insights-entry=""
  >
    <span className={styles.orb}>
      <AskMark />
    </span>
  </Link>
);
