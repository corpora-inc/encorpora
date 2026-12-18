import { Link, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useSession } from "../../lib/session";
import { buttonClass } from "../../ui/Button";
import { Page } from "../../ui/Page";
import { PageHeader } from "../../ui/PageHeader";
import { rewardsCatalogOptions } from "../market/api";
import { gamePath, PRACTICE_FROM } from "../market/paths";
import {
  RewardsOffNotice,
  SessionStatus,
  ToMarket,
  useMarketSession,
} from "../market/session";
import { shownWords } from "../market/units";
import styles from "./Games.module.css";

/** How a place spends the bank, in words: "Free", "Half speed". */
function rateWords(rate: number): string {
  if (rate === 0) return "Free to play";
  if (rate === 1) return "Uses time at its own pace";
  if (rate < 1) return `Uses time at ${rate === 0.5 ? "half" : `${rate}×`} speed`;
  return `Uses time at ${rate}× speed`;
}

/**
 * The arcade (`/learners/<learner>/arcade`, docs/rewards.md "Games"): the
 * games the server meters, each with how fast it spends the bank. No
 * minutes are bought up front: a game spends while the learner plays, and
 * "Save my time" is always on screen. Until a game is listed, the shelf
 * says so and offers the way back to the market.
 */
export function ArcadeScreen() {
  const { learnerId } = useParams({ strict: false }) as { learnerId: string };
  const session = useSession();
  // The loader brought the state and the catalog, and found rewards on.
  const view = useMarketSession(learnerId, "hub");
  const games = useQuery(rewardsCatalogOptions(session, learnerId)).data?.games ?? [];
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
        subtitle={shownWords(view.left?.bank ?? view.on.balance, view.on.display)}
        actions={<ToMarket view={view} />}
      />
      <SessionStatus view={view} />
      {games.length === 0 ? (
        <div className={styles.empty} data-arcade-empty>
          <p className={styles.emptyLine}>New games are on their way.</p>
          <ToMarket view={view} />
        </div>
      ) : (
        <ul className={styles.shelf} aria-label="Games">
          {games.map((game) => (
            <li key={game.id} className={styles.tile}>
              <div className={styles.tileText}>
                <h2 className={styles.tileTitle}>{game.id}</h2>
                <p className={styles.tilePrice}>{rateWords(game.rate)}</p>
              </div>
              <div className={styles.tileAction}>
                {view.open ? (
                  <Link
                    to={gamePath(learnerId, game.id) as never}
                    state={{ [PRACTICE_FROM]: view.practice } as never}
                    className={buttonClass("primary")}
                  >
                    Play
                  </Link>
                ) : (
                  <p className={styles.tileNote}>Opens with the market.</p>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
