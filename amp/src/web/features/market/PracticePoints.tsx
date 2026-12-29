import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { resolveOutfit } from "../../../rewards/outfit";
import type { AuthSession } from "../../auth";
import { useShownSession } from "../../lib/session";
import { useShellTools } from "../../lib/shell-tools";
import { useErrorToast } from "../../ui/useErrorToast";
import { AvatarFigure } from "../avatar/AvatarFigure";
import { AppError } from "../../lib/AppError";
import {
  invalidateRewards,
  isGateReason,
  putGate,
  putSession,
  rewardsStateOptions,
  startSession,
  type RewardsState,
} from "./api";
import { entranceLabel, entranceOf, ringOf } from "./entrance";
import { marketPath, PRACTICE_FROM } from "./paths";
import { shownAmount, shownGain, shownWords } from "./units";
import styles from "./PracticePoints.module.css";

/** What a graded answer paid, as the server says (docs/rewards.md,
 * "Endpoints"): absent when rewards are off or the credit failed. */
const rewardSchema = z.object({
  earned: z.number().int(),
  balance: z.number().int(),
  entrySeconds: z.number().int(),
});

/** The root attribute that says practice shows rewards' bank: Colorful's
 * own points chip steps aside (celebration/Celebration.module.css,
 * skin.css), so a child sees one count, never two. Set only while the
 * badge is on screen. */
const ROOT_MARK = "data-rewards-points";

/** Marks the root while it is mounted (`ROOT_MARK`). */
function RootMark() {
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.setAttribute(ROOT_MARK, "");
    return () => root.removeAttribute(ROOT_MARK);
  }, []);
  return null;
}

/**
 * Practice's badge (docs/rewards.md, "What a child sees"): the learner's
 * avatar, small, in a ring that fills toward the market's entry minimum,
 * and their bank in its display unit. It sits at the end of the bar, in a
 * box of one size for every state, so nothing beside it ever moves.
 *
 * Every number is the server's: a graded answer carries what it paid, and
 * the state is read again after each answer (the gate, the class's rule).
 * When the market may open, the badge is the way in. Otherwise it is a
 * picture, never a button that would be refused.
 */
export function PracticePoints({
  learnerId,
  outcome,
  way = true,
}: {
  learnerId: string;
  outcome: { id: string; reward?: unknown } | null;
  /** False: a picture, never the way to the market (over a paused game). */
  way?: boolean;
}) {
  // The session of the screen on view: while a parent's screen loads over a
  // child's practice, the badge is still the child's (lib/session.ts).
  const session = useShownSession();
  const tools = useShellTools();
  if (!session || !tools) return null;
  return createPortal(
    <Badge
      session={session}
      learnerId={learnerId}
      outcome={outcome}
      way={way}
    />,
    tools,
  );
}

/** Rendered only once a session is on hand (PracticePoints). */
function Badge({
  session,
  learnerId,
  outcome,
  way,
}: {
  /** The screen on view's (`useShownSession`), never read again here. */
  session: AuthSession;
  learnerId: string;
  outcome: { id: string; reward?: unknown } | null;
  way: boolean;
}) {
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
              entrySeconds: paid.data.entrySeconds,
            }
          : before,
      );
    void queryClient.invalidateQueries({ queryKey, exact: true });
    // Once per answer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outcome?.id]);

  // A session still open here (Back from the market, another device) is
  // left alone: the market screen that leaves says it is not there, and with
  // no check-in nothing more is charged; a return within the resume window
  // goes on with it, with no entry minimum.
  const open = useMutation({
    mutationFn: () => startSession(session, learnerId, "hub"),
    onSuccess: async (reply) => {
      putSession(queryClient, session, learnerId, reply);
      await router.navigate({
        to: marketPath(learnerId) as never,
        state: { [PRACTICE_FROM]: here(router) } as never,
      });
    },
    onError: (error) => {
      // The gate said no: the badge offered a way in from a stale read.
      // Its answer goes in the cache, so the badge says how far the market
      // is. Nothing over practice: it is no failure.
      if (error instanceof AppError && isGateReason(error.code)) {
        console.info("The market didn't open: the badge was out of date", {
          code: error.code,
        });
        putGate(queryClient, session, learnerId, error.code);
        return;
      }
      // Turned off since the badge was read: the badge steps aside.
      if (error instanceof AppError && error.code === "rewards-off") {
        console.info("The market didn't open: rewards are off now");
        queryClient.setQueryData(
          rewardsStateOptions(session, learnerId).queryKey,
          { enabled: false },
        );
        void invalidateRewards(queryClient, session, learnerId);
        return;
      }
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
  const display = entrance.kind === "off" ? null : entrance.display;
  // A picture only (over a paused game): the bank, never an invitation or
  // the market's hours.
  const still = !way && entrance.kind !== "off";
  const label = still
    ? shownWords(entrance.balance, entrance.display)
    : entranceLabel(entrance, state?.enabled ? state.entrySeconds : 0);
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
          {balance === null || !display
            ? ""
            : compact(shownAmount(balance, display))}
        </span>
      </span>
      <svg viewBox="0 0 16 16" className={styles.go} aria-hidden="true">
        <path d="M6 3.5 10.5 8 6 12.5" />
      </svg>
      {shown.run > 0 && shown.gain > 0 && display && (
        <span
          key={`gain-${shown.run}`}
          className={styles.gain}
          aria-hidden="true"
        >
          {shownGain(shown.gain, display)}
        </span>
      )}
    </>
  );
  const common = {
    className: styles.badge,
    "data-state": still && entrance.kind === "open" ? "full" : entrance.kind,
    "data-run": shown.run > 0 ? String(shown.run % 2) : undefined,
    "data-rewards-badge": "",
  };
  return (
    <span className={styles.slot}>
      <RootMark />
      {entrance.kind === "open" && way ? (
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
      ) : (
        <span {...common} role="img" aria-label={label || "Your bank"}>
          {body}
        </span>
      )}
      {/* A market this badge couldn't open says so where every error does. */}
      {errors.toast}
    </span>
  );
}

/** Practice's address as it stands: where the market's way back returns. */
const here = (router: { state: { location: { href: string } } }) =>
  router.state.location.href;

/** A balance in the badge's fixed box: 9,999, then 12k, then 3M. */
const compact = (n: number) =>
  n < 10_000
    ? n.toLocaleString("en-US")
    : n < 1_000_000
      ? `${Math.floor(n / 1000)}k`
      : `${Math.floor(n / 1_000_000)}M`;

/** The widest each of compact's forms draws: the count's box holds them. */
const WIDEST = ["9,999", "999k", "999M"];
