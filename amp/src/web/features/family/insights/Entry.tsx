import { Link } from "@tanstack/react-router";
import { familyHref } from "../redirects";
import { useAskAbout } from "./api";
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
    onClick={() => useAskAbout.getState().set(null)}
  >
    <span className={styles.orb}>
      <AskMark />
    </span>
  </Link>
);

/** The same way in, in words, where a parent reads about their kids: a line
 * that looks like the question box it opens. */
export const AskLine = ({
  family,
  child,
}: {
  family: string;
  /** On a child's page: the questions start with them. */
  child?: { id: string; name: string };
}) => (
  <Link
    to="/$"
    params={{ _splat: familyHref(family, "ask") }}
    className={styles.askLine}
    data-ask-line=""
    onClick={() => useAskAbout.getState().set(child?.id ?? null)}
  >
    <span className={styles.orb}>
      <AskMark />
    </span>
    {child ? `Ask about ${child.name}’s math` : "Ask about your kids’ math"}
  </Link>
);
