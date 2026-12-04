import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { useEffect, useState, useSyncExternalStore } from "react";
import { firstResultReached } from "../../../learning/first-result";
import type { WorkbookSummary } from "../../../workbook/contracts";
import { qk } from "../../lib/keys";
import { usePracticeStarting } from "../../lib/practice-starting";
import { meOptions } from "../../lib/query";
import { useSession } from "../../lib/session";
import { Button } from "../../ui/Button";
import {
  downloadWorkbook,
  HISTORY_PATIENCE_MS,
  issueWorkbook,
  workbookHistoryOptions,
  workbookPreviewOptions,
} from "./api";
import {
  defaultPaper,
  defaultWorkbookChoices,
  localDate,
  workbookMessage,
} from "./model";
import styles from "./FirstWorkbook.module.css";

/** The first workbook's length: the day screen's own default. */
const FIRST_MINUTES = 45;

/*
 * The cards on a screen preview one workbook at a time. A preview is the
 * server's slowest read (the learner's answers, then a compose on one
 * worker per process); asked all at once from a parent's Today, one per
 * child, they only queue there and hold back the screen the parent opens
 * next. Each card's box holds its height while it waits its turn.
 */
const line: string[] = [];
const turnListeners = new Set<() => void>();
const lineChanged = () => turnListeners.forEach((listener) => listener());
function usePreviewTurn(place: string, waiting: boolean): boolean {
  useEffect(() => {
    if (!waiting) return;
    line.push(place);
    lineChanged();
    return () => {
      line.splice(line.indexOf(place), 1);
      lineChanged();
    };
  }, [place, waiting]);
  return useSyncExternalStore(
    (listener) => {
      turnListeners.add(listener);
      return () => turnListeners.delete(listener);
    },
    () => line[0] === place,
  );
}

/**
 * Today's workbook, made from the learner's answers so far, with the
 * defaults (mixed, at level, the day's idea): the one already made today,
 * else a preview, which spends nothing. Downloading issues the preview
 * (one free workbook, when no plan covers them) and saves it.
 */
export function useFirstWorkbook(learnerId: string, enabled = true) {
  const session = useSession();
  const client = useQueryClient();
  const [date] = useState(localDate);
  const [paper] = useState(defaultPaper);
  const [requestId] = useState(() => crypto.randomUUID());
  const input = {
    date,
    minutes: FIRST_MINUTES,
    paper,
    choices: defaultWorkbookChoices,
    requestId,
  } as const;
  const history = useQuery({
    ...workbookHistoryOptions(session, learnerId, date),
    enabled,
  });
  const made = history.data?.workbooks[0];
  const [place] = useState(() => crypto.randomUUID());
  // A preview not answered in this long fails, so it leaves the line.
  const previewOptions = workbookPreviewOptions(
    session,
    learnerId,
    input,
    HISTORY_PATIENCE_MS,
  );
  const settled = client.getQueryState(previewOptions.queryKey);
  // In the line while it wants a preview it has not had.
  const waiting =
    enabled &&
    history.isSuccess &&
    !made &&
    settled?.data === undefined &&
    settled?.status !== "error";
  const turn = usePreviewTurn(place, waiting);
  const preview = useQuery({
    ...previewOptions,
    enabled: enabled && history.isSuccess && !made && turn,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
  const download = useMutation({
    mutationFn: async () => {
      const book = made ?? (await issueWorkbook(session, learnerId, input));
      if (!made) {
        client.setQueryData(
          workbookHistoryOptions(session, learnerId, date).queryKey,
          (prior: { workbooks: WorkbookSummary[]; pdf: boolean } | undefined) => ({
            pdf: prior?.pdf ?? false,
            workbooks: [book, ...(prior?.workbooks ?? [])],
          }),
        );
        void client.invalidateQueries({ queryKey: meOptions(session).queryKey });
        void client.invalidateQueries({
          queryKey: qk.account(session.accountId, "workbooks", learnerId),
        });
      }
      await downloadWorkbook(
        session,
        learnerId,
        book,
        paper,
        history.data?.pdf ?? false,
      );
      return book;
    },
    onError: (error) => console.error("AMP couldn’t download a first workbook", error),
  });
  return {
    workbook: made ?? preview.data,
    error: history.error ?? preview.error,
    retry: () => {
      void history.refetch();
      void preview.refetch();
    },
    download,
  };
}

/**
 * A workbook made from these answers, one press from paper: on the first
 * result, and on a parent's Today and child page until the child's first
 * workbook exists. Its box holds its height while the preview arrives.
 */
export function FirstWorkbookCard({
  learnerId,
  onDownload,
  held = false,
}: {
  learnerId: string;
  /** After the press, before the download (analytics). */
  onDownload?: () => void;
  /** Asks nothing more: the screen is being left. */
  held?: boolean;
}) {
  const { workbook, error, retry, download } = useFirstWorkbook(
    learnerId,
    !held,
  );
  const failed = !workbook && error;
  return (
    <section
      className={styles.card}
      aria-labelledby={`first-workbook-${learnerId}`}
      data-first-workbook=""
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" className={styles.mark}>
        <path d="M6 3.5h9l3.5 3.5v13.5H6z M15 3.5V7h3.5 M9 11h6 M9 14.5h6 M9 18h3.5" />
      </svg>
      <div className={styles.text}>
        <h3 id={`first-workbook-${learnerId}`} className={styles.title}>
          A workbook from these answers
        </h3>
        <p className={styles.meta} aria-live="polite">
          {failed ? (
            <>
              {workbookMessage(error, "The workbook didn’t load.")}{" "}
              <button type="button" className="text-button" onClick={retry}>
                Try again
              </button>
            </>
          ) : workbook ? (
            `${workbook.problems} problems · about ${Math.round(workbook.estimatedMinutes)} min`
          ) : (
            <span className={`${styles.pending} amp-skeleton`} aria-hidden="true" />
          )}
        </p>
        {download.isError && (
          <p className={styles.failed} role="alert">
            {workbookMessage(
              download.error,
              "The workbook didn’t download. Try again.",
            )}
          </p>
        )}
      </div>
      <Button
        variant="secondary"
        className={styles.download}
        disabled={!workbook || download.isPending}
        aria-busy={download.isPending || (!workbook && !failed)}
        onClick={() => {
          onDownload?.();
          download.mutate();
        }}
      >
        <svg viewBox="0 0 20 20" aria-hidden="true" className={styles.icon}>
          <path d="M10 3.5v9M6 9l4 4 4-4M4 16.5h12" />
        </svg>
        Download
      </Button>
    </section>
  );
}

/**
 * The first-workbook card on a parent's screens: once the child has reached
 * their first result (`answered`), while no workbook of theirs exists and
 * this reader may make one. Decided when it first shows: making the
 * workbook from it leaves it in place for the page's life.
 *
 * Held while practice starts from the screen (a child's hand-over, the
 * adult's own; lib/practice-starting.ts) or the router is between screens:
 * it asks nothing then, so a press is the screen's last word, and a start
 * that fails lets it go. While practice starts it newly shows for nobody.
 */
export function FirstWorkbookUntilMade({
  learnerId,
  answered,
  canMake,
}: {
  learnerId: string;
  answered: number | undefined;
  canMake: boolean;
}) {
  const session = useSession();
  const starting = usePracticeStarting();
  const navigating = useRouterState({
    select: (state) => state.status === "pending",
  });
  const held = starting || navigating;
  const ready =
    canMake && answered !== undefined && firstResultReached(answered);
  const any = useQuery({
    ...workbookHistoryOptions(session, learnerId),
    enabled: ready && !held,
  });
  const [shown, setShown] = useState(false);
  // A move only holds what it asks: a screen arriving (Back from practice)
  // lays out with the card its cache already has, where the parent left it.
  const show =
    shown ||
    (ready && !starting && any.isSuccess && !any.data.workbooks.length);
  // Latched in render (no effect): the card never leaves once shown.
  if (show && !shown) setShown(true);
  if (!show) return null;
  return <FirstWorkbookCard learnerId={learnerId} held={held} />;
}
