import { useEffect } from "react";
import type { BarAsk as Shown } from "../../../public-arcade/asks";
import { count } from "../../../public-arcade/count";
import styles from "./PublicArcade.module.css";
import { signingUp, wayHref } from "./ways";

/**
 * The bar's line to the grown-up (public-arcade/asks.ts), beside the time
 * left: play goes on under it, and its box is there from the first frame, so
 * a new line moves nothing. When lines change is the schedule's
 * (public-arcade/schedule.ts). Its link opens a tab of
 * its own, so a round in play is paused and kept, not lost.
 *
 * Not a live region: a screen reader meets it in the bar and is not
 * interrupted by it.
 */
export function BarAsk({
  page,
  ask,
  earns,
}: {
  page: string;
  /** Null before the first, and once the last screen is up. */
  ask: Shown | null;
  earns: boolean;
}) {
  const id = ask?.id;
  useEffect(() => {
    if (id) count({ page, what: "asked", ask: id });
  }, [page, id]);
  return (
    <div className={styles.barAsk} data-arcade-bar={id ?? ""}>
      {ask ? (
        <p className={styles.barLine}>
          {/* Only the words fade in anew. The link stays the same element, so
              a keyboard on it keeps its place when the line changes. */}
          <span key={ask.id}>Grown-ups: {ask.text}</span>
          <a
            href={wayHref(ask.way)}
            target="_blank"
            // Sign-up is AMP's own and reads why from the tab it came from
            // (sessionStorage goes to a tab with an opener).
            rel={ask.way === "account" ? "opener" : "noopener"}
            onClick={() => {
              count({ page, what: "taken", ask: ask.id });
              if (ask.way === "account") signingUp(earns);
            }}
          >
            {ask.link}
          </a>
        </p>
      ) : (
        <p className={styles.barLine}>
          <span>A free game from AMP</span>
        </p>
      )}
    </div>
  );
}
