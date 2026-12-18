import { useParams } from "@tanstack/react-router";
import { Page } from "../../ui/Page";
import { PageHeader } from "../../ui/PageHeader";
import {
  RewardsOffNotice,
  SessionStatus,
  ToMarket,
  useMarketSession,
} from "../market/session";
import { shownWords } from "../market/units";
import styles from "./Games.module.css";

/**
 * The arcade (`/learners/<learner>/arcade`, docs/rewards.md "Games"). The
 * shelf is empty until the game kit brings its games: the arcade says so
 * and offers the way back to the market, under the market's status line,
 * so "Save time" is always on screen.
 */
export function ArcadeScreen() {
  const { learnerId } = useParams({ strict: false }) as { learnerId: string };
  // The loader brought the state and found rewards on.
  const view = useMarketSession(learnerId, "hub");
  if (!view.on)
    return (
      <Page width="standard" className={styles.arcade}>
        <PageHeader title="Arcade" />
        <RewardsOffNotice practice={view.practice} />
      </Page>
    );
  return (
    <Page width="standard" className={styles.arcade}>
      <PageHeader
        title="Arcade"
        subtitle={shownWords(
          view.left?.bank ?? view.on.balance,
          view.on.display,
        )}
        actions={<ToMarket view={view} />}
      />
      <SessionStatus view={view} />
      <div className={styles.empty} data-arcade-empty>
        <p className={styles.emptyLine}>New games are on their way.</p>
        <ToMarket view={view} />
      </div>
    </Page>
  );
}
