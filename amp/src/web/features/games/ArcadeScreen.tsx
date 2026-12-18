import { useParams } from "@tanstack/react-router";
import { EmptyState } from "../../ui/EmptyState";
import { Page } from "../../ui/Page";
import { PageHeader } from "../../ui/PageHeader";
import { ToMarket, useVisit, VisitStatus } from "../market/VisitStatus";
import styles from "./Games.module.css";

const points = (n: number) => `${n.toLocaleString("en-US")} ${n === 1 ? "point" : "points"}`;

/**
 * The arcade (`/learners/<learner>/arcade`): the games a market visit can
 * buy time for (docs/rewards.md, "Games"). The shelf is empty until the game
 * kit brings its games, so the arcade says so and offers only the ways that
 * work: the market, and the visit's own "End visit".
 */
export function ArcadeScreen() {
  const { learnerId } = useParams({ strict: false }) as { learnerId: string };
  // The loader brought the state and the clock, and found rewards on.
  const view = useVisit(learnerId);
  const state = view.on;
  if (!state) return null;
  return (
    <Page width="standard" className={styles.arcade}>
      <PageHeader
        title="Arcade"
        subtitle={points(state.balance)}
        actions={<ToMarket view={view} />}
      />
      <VisitStatus view={view} />
      <EmptyState title="No games yet" />
    </Page>
  );
}
