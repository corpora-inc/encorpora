import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useRouter } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { resolveOutfit } from "../../../rewards/outfit";
import { useSession, useSessionOrNull } from "../../lib/session";
import { useShellTools } from "../../lib/shell-slots";
import { useErrorToast } from "../../ui/useErrorToast";
import { AvatarFigure } from "../avatar/AvatarFigure";
import {
  clockOptions,
  invalidateRewards,
  rewardsKey,
  rewardsStateOptions,
  startVisit,
  type RewardsState,
} from "../games/api";
import { entranceLabel, entranceOf, type Entrance } from "./entrance";
import { marketPath, PRACTICE_FROM } from "./paths";
import styles from "./PracticePoints.module.css";

/** What a graded answer paid, as the server says (docs/rewards.md,
 * "Endpoints"): absent when rewards are off or the credit failed. */
const rewardSchema = z.object({
  earned: z.number().int(),
  balance: z.number().int(),
  earnedSinceVisit: z.number().int(),
  entryThreshold: z.number().int(),
});

/** The root attribute that says practice shows rewards' points: Colorful's
 * own points chip steps aside (celebration/Celebration.module.css,
 * skin.css), so a child sees one count of points, never two. */
const ROOT_MARK = "data-rewards-points";

/**
 * Practice's points badge (docs/rewards.md, "Practice"): the learner's
 * avatar, small, in a ring that fills with the points earned since the last
 * visit, and their balance. It sits at the end of the bar, in a box of one
 * size for every state, so nothing beside it ever moves.
 *
 * Every number is the server's: a graded answer carries what it paid, and
 * the state is read again after each answer (the gate, the class's rule).
 * When a visit may start, the badge is the way in; while one is open, the
 * way back to it. Otherwise it is a picture, never a button that would be
 * refused.
 */
export function PracticePoints({
  learnerId,
  outcome,
}: {
  learnerId: string;
  outcome: { id: string; reward?: unknown } | null;
}) {
  const session = useSessionOrNull();
  const tools = useShellTools();
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.setAttribute(ROOT_MARK, "");
    return () => root.removeAttribute(ROOT_MARK);
  }, []);
  if (!session || !tools) return null;
  return createPortal(
    <Badge learnerId={learnerId} outcome={outcome} />,
    tools,
  );
}

/** Rendered only once a session is on hand (PracticePoints). */
function Badge({
  learnerId,
  outcome,
}: {
  learnerId: string;
  outcome: { id: string; reward?: unknown } | null;
}) {
  const session = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const errors = useErrorToast();
  const query = useQuery(rewardsStateOptions(session, learnerId));
  const state = query.data;
  const entrance = entranceOf(state);

  // A failed read is logged; the badge keeps its place and reads again
  // after the next answer.
  useEffect(() => {
    if (query.error)
      console.error("Practice's points were not read", query.error);
  }, [query.error]);

  // Each graded answer: the points it paid, from the server's answer, then
  // the state read again (whether the market may open now is the
  // server's). An answer already on screen at mount was counted then.
  const seen = useRef(outcome?.id ?? null);
  useLayoutEffect(() => {
    if (!outcome || seen.current === outcome.id) return;
    seen.current = outcome.id;
    const { queryKey } = rewardsStateOptions(session, learnerId);
    // A read already on its way may predate the answer: it must not land
    // over the points it paid.
    void queryClient
      .cancelQueries({ queryKey, exact: true })
      .catch((error: unknown) =>
        console.warn("A rewards read was not stopped", error),
      );
    const paid = rewardSchema.safeParse(outcome.reward);
    if (paid.success)
      queryClient.setQueryData(queryKey, (before: RewardsState | undefined) =>
        before?.enabled
          ? {
              ...before,
              balance: paid.data.balance,
              earnedSinceVisit: paid.data.earnedSinceVisit,
              entryThreshold: paid.data.entryThreshold,
            }
          : before,
      );
    void queryClient.invalidateQueries({ queryKey, exact: true });
    // Once per answer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outcome?.id]);

  // An open visit's clock runs out on its own: read the state again then,
  // so the badge stops offering a way back into it.
  const visitSeconds =
    state?.enabled && state.visit ? state.visit.remainingSeconds : null;
  const readAt = query.dataUpdatedAt;
  useEffect(() => {
    if (visitSeconds === null) return;
    const wait = Math.max(0, readAt + visitSeconds * 1000 - Date.now()) + 500;
    const timer = window.setTimeout(
      () => void invalidateRewards(queryClient, session, learnerId),
      wait,
    );
    return () => window.clearTimeout(timer);
  }, [visitSeconds, readAt, queryClient, session, learnerId]);

  const open = useMutation({
    mutationFn: () => startVisit(session, learnerId),
    onSuccess: async ({ visit }) => {
      queryClient.setQueryData(clockOptions(session, learnerId).queryKey, {
        visit,
        game: null,
      });
      void queryClient.invalidateQueries({
        queryKey: rewardsKey(session, learnerId),
        exact: true,
      });
      await router.navigate({
        to: marketPath(learnerId) as never,
        state: { [PRACTICE_FROM]: here(router) } as never,
      });
    },
    onError: (error) => {
      errors.report(error, "open the market");
      void invalidateRewards(queryClient, session, learnerId);
    },
  });

  const owned = useMemo(
    () => new Set(state?.enabled ? state.inventory : []),
    [state],
  );
  const outfit = useMemo(
    () => resolveOutfit(state?.enabled ? state.equipped : {}, owned),
    [state, owned],
  );

  // A rise in the balance plays once: the number rolls and the badge takes
  // the hit (CSS, transform and opacity only; none under reduced motion).
  const balance = entrance.kind === "off" ? null : entrance.balance;
  const [shown, setShown] = useState({ balance, run: 0, gain: 0 });
  if (shown.balance !== balance)
    setShown({
      balance,
      run:
        balance !== null && shown.balance !== null && balance > shown.balance
          ? shown.run + 1
          : shown.run,
      gain:
        balance !== null && shown.balance !== null
          ? balance - shown.balance
          : 0,
    });

  // Turned off since practice opened: the place stays, empty, until the
  // next problem settles the bar (practice/RewardsSeam.tsx).
  if (entrance.kind === "off" && state)
    return <span className={styles.slot} aria-hidden="true" />;
  const label = entranceLabel(entrance);
  const fraction = ringOf(entrance);
  const body = (
    <>
      <span className={styles.ring} aria-hidden="true">
        <svg viewBox="0 0 44 44" className={styles.ringArt}>
          <circle className={styles.track} cx="22" cy="22" r="20" />
          {fraction !== null && (
            <circle
              className={styles.fill}
              cx="22"
              cy="22"
              r="20"
              pathLength={100}
              style={{ strokeDashoffset: 100 - fraction * 100 }}
            />
          )}
        </svg>
        <AvatarFigure
          outfit={outfit}
          kind="badge"
          label=""
          flat
          className={styles.face}
        />
      </span>
      <span className={styles.count} aria-hidden="true">
        {/* The box's width: the widest balance it can draw, in this
            device's own font, so no balance is ever cut off. */}
        {WIDEST.map((text) => (
          <span key={text} className={styles.widest}>
            {text}
          </span>
        ))}
        <span
          key={shown.run}
          className={styles.number}
          data-run={shown.run > 0 ? "" : undefined}
        >
          {balance === null ? "" : compact(balance)}
        </span>
      </span>
      <svg viewBox="0 0 16 16" className={styles.go} aria-hidden="true">
        <path d="M6 3.5 10.5 8 6 12.5" />
      </svg>
      {shown.run > 0 && shown.gain > 0 && (
        <span key={`gain-${shown.run}`} className={styles.gain} aria-hidden="true">
          +{shown.gain}
        </span>
      )}
    </>
  );
  const common = {
    className: styles.badge,
    "data-state": entrance.kind,
    "data-run": shown.run > 0 ? String(shown.run % 2) : undefined,
    "data-rewards-badge": "",
  };
  return (
    <span className={styles.slot}>
      {entrance.kind === "open" ? (
        <button
          type="button"
          {...common}
          aria-label={label}
          aria-busy={open.isPending || undefined}
          onClick={() => {
            if (!open.isPending) open.mutate();
          }}
        >
          {body}
        </button>
      ) : entrance.kind === "return" ? (
        <Link
          to={marketPath(learnerId) as never}
          state={{ [PRACTICE_FROM]: here(router) } as never}
          {...common}
          aria-label={label}
        >
          {body}
        </Link>
      ) : (
        <span {...common} role="img" aria-label={label || "Points"}>
          {body}
        </span>
      )}
      {/* A visit this badge couldn't open says so where every error does. */}
      {errors.toast}
    </span>
  );
}

/** Practice's address as it stands: where the visit returns. */
const here = (router: { state: { location: { href: string } } }) =>
  router.state.location.href;

/** How full the ring is: the share of the way to the next visit, full when
 * one may start or is open, and none where there is no market. */
function ringOf(entrance: Entrance): number | null {
  switch (entrance.kind) {
    case "progress":
      return entrance.fraction;
    case "open":
    case "return":
      return 1;
    default:
      return null;
  }
}

/** A balance in the badge's fixed box: 9,999, then 12k, then 3M. */
const compact = (n: number) =>
  n < 10_000
    ? n.toLocaleString("en-US")
    : n < 1_000_000
      ? `${Math.floor(n / 1000)}k`
      : `${Math.floor(n / 1_000_000)}M`;

/** The widest each of compact's forms draws: the count's box holds them. */
const WIDEST = ["9,999", "999k", "999M"];
