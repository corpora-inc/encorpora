import { useMemo } from "react";
import { Link, useParams } from "@tanstack/react-router";
import { resolveOutfit } from "../../../rewards/outfit";
import { Page } from "../../ui/Page";
import { PageHeader } from "../../ui/PageHeader";
import { AvatarFigure } from "../avatar/AvatarFigure";
import { studioPath } from "../avatar/model";
import { arcadePath, PRACTICE_FROM } from "./paths";
import {
  RewardsOffNotice,
  MarketBar,
  useMarketSession,
  type MarketView,
} from "./session";
import { shownWords } from "./units";
import styles from "./Market.module.css";

/**
 * The market's hub (`/learners/<learner>/market`, docs/rewards.md "The
 * market"): practice's badge opens it. The time left and the way back to
 * practice ("Earn more") are the app bar's end on every screen of the
 * market (`MarketBar`); the screen is the learner's avatar and the two
 * doors, each one tap: the studio and the arcade.
 *
 * `MarketFloor` below is the seam the 3D market replaces: it receives the
 * learner, their outfit and where practice was, and must offer the same two
 * doors as links to the same addresses.
 */
export function MarketScreen() {
  const { learnerId } = useParams({ strict: false }) as { learnerId: string };
  const view = useMarketSession(learnerId, "hub");
  if (!view.on)
    return (
      <Page width="wide" className={styles.market}>
        <PageHeader title="Market" />
        <RewardsOffNotice practice={view.practice} />
      </Page>
    );
  return (
    <Page width="wide" className={styles.market}>
      <PageHeader
        title="Market"
        subtitle={shownWords(
          view.left?.bank ?? view.on.balance,
          view.on.display,
        )}
      />
      <MarketBar view={view} />
      <MarketFloor view={view} />
    </Page>
  );
}

/** The hub's body: the avatar, large, and the two doors. */
function MarketFloor({ view }: { view: MarketView }) {
  const on = view.on!;
  const owned = useMemo(() => new Set(on.inventory), [on.inventory]);
  const outfit = useMemo(
    () => resolveOutfit(on.equipped, owned),
    [on.equipped, owned],
  );
  const carry = { [PRACTICE_FROM]: view.practice } as never;
  return (
    <div className={styles.floor} data-market-floor>
      <div className={styles.stage}>
        <AvatarFigure
          outfit={outfit}
          kind="portrait"
          label="Your avatar"
          turnable
          className={styles.figure}
        />
      </div>
      <nav className={styles.doors} aria-label="Market">
        <Link
          to={studioPath(view.learnerId) as never}
          state={carry}
          className={styles.door}
        >
          <svg viewBox="0 0 48 48" aria-hidden="true" className={styles.icon}>
            {/* A hanger: try on, buy, wear. */}
            <path d="M24 14a4 4 0 1 1 4 4c-2 0-4 1.2-4 3.4V23" />
            <path d="M24 23 7 33.5c-1.6 1-.9 3.5 1 3.5h32c1.9 0 2.6-2.5 1-3.5Z" />
          </svg>
          <span className={styles.doorName}>Studio</span>
        </Link>
        <Link
          to={arcadePath(view.learnerId) as never}
          state={carry}
          className={styles.door}
        >
          <svg viewBox="0 0 48 48" aria-hidden="true" className={styles.icon}>
            {/* A game pad. */}
            <path d="M15 15h18a10 10 0 0 1 9.8 12l-1.4 7a4.5 4.5 0 0 1-7.8 2.2L30 32H18l-3.6 4.2a4.5 4.5 0 0 1-7.8-2.2l-1.4-7A10 10 0 0 1 15 15Z" />
            <path d="M15 21v6M12 24h6" />
            <circle cx="31" cy="22.5" r="1.6" />
            <circle cx="35" cy="26.5" r="1.6" />
          </svg>
          <span className={styles.doorName}>Arcade</span>
        </Link>
      </nav>
    </div>
  );
}
