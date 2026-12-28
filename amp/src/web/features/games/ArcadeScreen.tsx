import { Link, useParams, useRouter } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useSession } from "../../lib/session";
import { Page } from "../../ui/Page";
import { PageHeader } from "../../ui/PageHeader";
import { arcadePath, PRACTICE_FROM } from "../market/paths";
import {
  goWithinMarket,
  RewardsOffNotice,
  MarketBar,
  ToMarket,
  useMarketSession,
  type MarketView,
} from "../market/session";
import { shownWords } from "../market/units";
import { arcadeShelfOptions, type ShelfCard } from "./api";
import styles from "./Games.module.css";

/**
 * The arcade (`/learners/<learner>/arcade`, docs/rewards.md "Games"): the
 * games on AMP's shelf, each by its picture and name; the time left and
 * the way back to practice are the app bar's end (`MarketBar`). A card
 * opens the game's page. An empty shelf says so and offers the way back to the market.
 */
export function ArcadeScreen() {
  const { learnerId } = useParams({ strict: false }) as { learnerId: string };
  const session = useSession();
  // The loader brought the state, found rewards on, and read the shelf.
  const view = useMarketSession(learnerId, "hub");
  const shelf = useQuery(arcadeShelfOptions(session, learnerId));
  if (!view.on)
    return (
      <Page width="standard" className={styles.arcade}>
        <PageHeader title="Arcade" />
        <RewardsOffNotice practice={view.practice} />
      </Page>
    );
  const games = shelf.data?.games ?? [];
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
      <MarketBar view={view} />
      {games.length > 0 ? (
        <ul className={styles.shelf} aria-label="Games" data-arcade-shelf>
          {games.map((game) => (
            <li key={game.id}>
              <GameCard game={game} view={view} />
            </li>
          ))}
        </ul>
      ) : (
        <div className={styles.empty} data-arcade-empty>
          <p className={styles.emptyLine}>New games are on their way.</p>
          <ToMarket view={view} />
        </div>
      )}
    </Page>
  );
}

/** One game: its picture and its name, the whole card one target. */
function GameCard({ game, view }: { game: ShelfCard; view: MarketView }) {
  const router = useRouter();
  const target = `${arcadePath(view.learnerId)}/${encodeURIComponent(game.id)}`;
  return (
    <Link
      to={target as never}
      state={{ [PRACTICE_FROM]: view.practice } as never}
      className={styles.card}
      data-game-card={game.id}
      onClick={(event) => {
        // A modified click opens the game in a new tab as usual.
        if (
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey
        )
          return;
        event.preventDefault();
        goWithinMarket(router as never, target, view.practice);
      }}
    >
      <img
        className={styles.picture}
        src={game.image}
        alt=""
        width={960}
        height={540}
        decoding="async"
      />
      <span className={styles.name}>{game.title}</span>
    </Link>
  );
}
