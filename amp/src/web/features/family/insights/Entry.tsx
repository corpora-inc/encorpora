import { Link } from "@tanstack/react-router";
import { nativeRuntime } from "../../../native-runtime";
import { familyHref, type FamilyPlace } from "../FamilyFrame";
import styles from "./Insights.module.css";

/** Today's way in to Insights. The store apps come later: theirs needs
 * "Turn on" first (App Store Review Guideline 5.1.2(i)) and a Report button
 * (Google Play, AI-Generated Content policy). */
export function InsightsEntry({ place }: { place: FamilyPlace }) {
  if (nativeRuntime || !place.data?.capabilities.askInsights) return null;
  return (
    <Link
      to="/$"
      params={{ _splat: familyHref(place.family, "ask") }}
      className={styles.entry}
      data-insights-entry=""
    >
      Ask about practice
      <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
        <path
          d="m4.5 2.5 3.5 3.5-3.5 3.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        />
      </svg>
    </Link>
  );
}
