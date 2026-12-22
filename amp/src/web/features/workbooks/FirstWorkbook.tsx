import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { useState } from "react";
import { firstResultReached } from "../../../learning/first-result";
import type { WorkbookSummary } from "../../../workbook/contracts";
import { qk } from "../../lib/keys";
import { usePracticeStarting } from "../../lib/practice-starting";
import { meOptions } from "../../lib/query";
import { useSession } from "../../lib/session";
import { Button } from "../../ui/Button";
import {
  downloadWorkbook,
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
import { offerRequestId } from "./offer-id";
import styles from "./FirstWorkbook.module.css";

/** The first workbook's length: the day screen's own default. */
const FIRST_MINUTES = 45;

/**
 * Today's workbook, made from the learner's answers so far, with the
 * defaults (mixed, at level, the day's idea): the one already made today,
 * else a preview, which spends nothing. Downloading issues the preview
 * (one free workbook, when no plan covers them) and saves it.
 */
export function useFirstWorkbook(
  learnerId: string,
  enabled = true,
  /** No workbook of theirs exists, so none today: the preview is asked at
   * once, with no read of the day before it. */
  none = false,
  /** A workbook not yet made, even when one was made today: a checkpoint's
   * newly earned one (learning/checkpoints.ts). Once downloaded, that one. */
  fresh = false,
) {
  const session = useSession();
  const [issued, setIssued] = useState<WorkbookSummary | null>(null);
  const client = useQueryClient();
  const [date] = useState(localDate);
  const [paper] = useState(defaultPaper);
  const history = useQuery({
    ...workbookHistoryOptions(session, learnerId, date),
    enabled: enabled && !none,
  });
  // The same offer on every load until one is made (offer-id.ts).
  const input = {
    date,
    minutes: FIRST_MINUTES,
    paper,
    choices: defaultWorkbookChoices,
    requestId: offerRequestId(
      learnerId,
      date,
      none ? 0 : (history.data?.workbooks.length ?? 0),
    ),
  } as const;
  // A download puts the one it made here, read or not.
  const made = fresh ? (issued ?? undefined) : history.data?.workbooks[0];
  const preview = useQuery({
    ...workbookPreviewOptions(session, learnerId, input),
    enabled: enabled && (none || history.isSuccess) && !made,
    // Its id stays the same all day, so ask again each time the card shows:
    // answers given since the last look are in the one it would make.
    staleTime: 0,
    refetchOnWindowFocus: false,
  });
  const download = useMutation({
    mutationFn: async () => {
      const book = made ?? (await issueWorkbook(session, learnerId, input));
      if (!made) {
        setIssued(book);
        client.setQueryData(
          workbookHistoryOptions(session, learnerId, date).queryKey,
          (
            prior: { workbooks: WorkbookSummary[]; pdf: boolean } | undefined,
          ) => ({
            pdf: prior?.pdf ?? false,
            workbooks: [book, ...(prior?.workbooks ?? [])],
          }),
        );
        void client.invalidateQueries({
          queryKey: meOptions(session).queryKey,
        });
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
    onError: (error) =>
      console.error("AMP couldn’t download a first workbook", error),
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
  title = "A workbook from these answers",
  held = false,
  none = false,
  fresh = false,
  inRow = false,
}: {
  learnerId: string;
  /** In a learner's block on a list of learner rows (a family's Today): its
   * Download takes the rows' action column (`--learner-action`), one
   * column with each row's Practice. */
  inRow?: boolean;
  /** After the press, before the download (analytics). */
  onDownload?: () => void;
  title?: string;
  /** Asks nothing more: the screen is being left. */
  held?: boolean;
  /** Known to have no workbook yet (`useFirstWorkbook`). */
  none?: boolean;
  /** A workbook not yet made (`useFirstWorkbook`). */
  fresh?: boolean;
}) {
  const { workbook, error, retry, download } = useFirstWorkbook(
    learnerId,
    !held,
    none,
    fresh,
  );
  const failed = !workbook && error;
  return (
    <section
      className={inRow ? styles.inRow : styles.card}
      aria-labelledby={`first-workbook-${learnerId}`}
      data-first-workbook=""
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" className={styles.mark}>
        <path d="M6 3.5h9l3.5 3.5v13.5H6z M15 3.5V7h3.5 M9 11h6 M9 14.5h6 M9 18h3.5" />
      </svg>
      <div className={styles.text}>
        <h3 id={`first-workbook-${learnerId}`} className={styles.title}>
          {title}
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
            <span
              className={`${styles.pending} amp-skeleton`}
              aria-hidden="true"
            />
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
  inRow = false,
}: {
  learnerId: string;
  answered: number | undefined;
  canMake: boolean;
  /** In a learner's block on a list of learner rows (`FirstWorkbookCard`). */
  inRow?: boolean;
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
  return (
    <FirstWorkbookCard
      learnerId={learnerId}
      held={held}
      none={any.data?.workbooks.length === 0}
      inRow={inRow}
    />
  );
}
