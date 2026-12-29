import { Link } from "@tanstack/react-router";
import { familyHref } from "../redirects";
import { useAskAbout } from "./about";
import { AskMark } from "./AskMark";
import styles from "./AskMark.module.css";

/** The way in to Ask AMP (BarEntry.tsx) in words, where a parent reads about their kids: a line
 * that looks like the question box it opens. */
export const AskLine = ({
  family,
  only = false,
  child,
}: {
  family: string;
  /** The family has one child. */
  only?: boolean;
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
    {child
      ? `Ask about ${child.name}’s math`
      : only
        ? "Ask about your child’s math"
        : "Ask about your kids’ math"}
  </Link>
);
