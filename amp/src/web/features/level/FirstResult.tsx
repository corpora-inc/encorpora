import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { areas, strandAreas } from "../../../curriculum/areas";
import { areaLevels, dashboardLevel } from "../../../learning/area-levels";
import {
  checkpointSince,
  type Checkpoint,
} from "../../../learning/checkpoints";
import type { FreeAllowance } from "../../../learning/free-allowance";
import { track } from "../../lib/analytics";
import type { AuthSession } from "../../auth";
import { learnerFrontierOptions } from "../../lib/learning-view";
import { queryClient } from "../../lib/query";
import { useSession } from "../../lib/session";
import { Button } from "../../ui/Button";
import { Sheet } from "../../ui/Sheet";
import { AskCard } from "../ask/AskCard";
import { AreaRows } from "../learners/AreaRows";
import { FirstWorkbookCard } from "../workbooks/FirstWorkbook";
import { checkpointOptions } from "./api";
import {
  checkpointTitle,
  progressLines,
  type CheckpointReader,
} from "./checkpoint-words";
import {
  FIRST_RESULT_ANSWERS,
  useCheckpointSheet,
  useFirstResultSheet,
  type FirstResultViewer,
} from "./first-result";
import { GrownUpSlot } from "./GrownUpSlot";
import { LevelDots } from "./LevelDots";
import { ResultOfferSlot } from "./ResultOfferSlot";
import styles from "./FirstResult.module.css";

/*
 * The sheets over practice after the answer that reaches one: the first
 * result (the eighth answer) and each checkpoint after it (learning/
 * checkpoints.ts). Loaded on their own (first-result.ts `loadResultSheets`),
 * never with practice.
 */

/** A checkpoint's progress, read as the answer that reaches it is given, so
 * its sheet opens with its lines. */
export const prefetchCheckpoint = (
  session: AuthSession,
  learnerId: string,
  at: Checkpoint,
) => queryClient.prefetchQuery(checkpointOptions(session, learnerId, at));

const FROM = `From ${FIRST_RESULT_ANSWERS} answers. It sharpens as you go.`;

/**
 * The first result, over practice after the answer that reaches it
 * (`first-result.ts`). An adult reads where they start, by area, what comes
 * next and a workbook made from these answers. A child reads that their
 * practice is set and what comes next, with no grade numbers; "Show a
 * grown-up" turns the same sheet to the adult's view of it, and collects
 * nothing. "Keep going" closes it to the next problem, already there.
 */
export function FirstResult({
  learner,
  viewer,
  upNext,
  workbook,
}: {
  learner: { id: string; name: string };
  viewer: FirstResultViewer;
  /** The next problem's skill. */
  upNext: string | undefined;
  /** Whether a workbook can be made for this learner now. */
  workbook: boolean;
}) {
  const sheet = useFirstResultSheet();
  const [grownUp, setGrownUp] = useState(false);
  const adultView = viewer === "adult" || grownUp;
  const title =
    viewer === "adult"
      ? "Here’s where you start."
      : grownUp
        ? `Where ${learner.name} starts`
        : `${FIRST_RESULT_ANSWERS} answers done.`;
  const keepGoing = () => {
    track("first_result_keep_going", { for: viewer });
    sheet.close();
  };
  return (
    <Sheet
      open={sheet.open}
      onOpenChange={(open) => {
        if (!open) setGrownUp(false);
        sheet.onOpenChange(open);
      }}
      title={title}
      description={adultView ? FROM : "Your practice is set."}
      // The levels and the workbook hold their boxes as they arrive; a
      // child's few lines need no full-height sheet.
      tall={adultView}
      returnFocus={() =>
        // The next problem's answer, else the practice it sits in.
        document.querySelector<HTMLElement>("main input, main textarea, main")
      }
    >
      <div
        className={styles.body}
        data-first-result={grownUp ? "grown-up" : viewer}
      >
        {adultView ? (
          <ResultLevels learnerId={learner.id} />
        ) : (
          <LevelDots answered={FIRST_RESULT_ANSWERS} />
        )}
        {upNext && (
          <p className={styles.next} data-up-next="">
            <span className={styles.nextLabel}>Up next</span>
            <strong>{upNext}</strong>
          </p>
        )}
        {adultView && workbook && (
          <FirstWorkbookCard
            learnerId={learner.id}
            onDownload={() => track("first_result_print", { for: viewer })}
          />
        )}
        {adultView && <ResultOfferSlot learnerId={learner.id} />}
        <div className={styles.actions}>
          <Button
            variant="primary"
            className={styles.go}
            onClick={keepGoing}
            data-keep-going=""
          >
            Keep going
          </Button>
          {viewer === "child" && !grownUp && (
            <>
              <Button
                variant="quiet"
                className={styles.grownUp}
                onClick={() => {
                  track("show_grown_up", {});
                  setGrownUp(true);
                }}
                data-show-grown-up=""
              >
                Show a grown-up
              </Button>
              <GrownUpSlot learnerId={learner.id} />
            </>
          )}
        </div>
      </div>
    </Sheet>
  );
}

/**
 * A checkpoint (learning/checkpoints.ts), over practice after the answer or
 * skip that reaches it, compact enough for a phone held upright: what moved
 * since the last one in at most two lines, the workbook, the plan's one line
 * for the adult the asks speak to, and "Keep practicing". A child reads their
 * own lines with no grade numbers and no workbook or price; "Show a grown-up"
 * turns it to the adult's view, as on the first result.
 */
export function CheckpointResult({
  learner,
  viewer,
  at,
  allowance,
  workbook,
}: {
  learner: { id: string; name: string };
  viewer: FirstResultViewer;
  at: Checkpoint;
  allowance: FreeAllowance;
  /** Whether a workbook can be made for this learner now. */
  workbook: boolean;
}) {
  const sheet = useCheckpointSheet();
  const session = useSession();
  const [grownUp, setGrownUp] = useState(false);
  const adultView = viewer === "adult" || grownUp;
  const reader: CheckpointReader =
    viewer === "adult"
      ? { kind: "own" }
      : grownUp
        ? { kind: "grown-up", name: learner.name }
        : { kind: "child" };
  const progress = useQuery({
    ...checkpointOptions(session, learner.id, at),
    enabled: sheet.open,
  });
  useEffect(() => {
    if (progress.error)
      console.error("A checkpoint’s progress didn’t load", progress.error);
  }, [progress.error]);
  const lines = progress.data
    ? progressLines(progress.data, reader)
    : progress.error
      ? [`${at - checkpointSince(at)} more problems done.`]
      : null;
  const keepGoing = () => {
    track("checkpoint_keep_going", { at, for: viewer });
    sheet.close();
  };
  // A family's five free workbooks are there from the start (learning/
  // free-allowance.ts): every second checkpoint offers one made from the
  // answers so far; the others say how many are left.
  const left = workbook ? allowance.workbooks.available : 0;
  return (
    <Sheet
      open={sheet.open}
      onOpenChange={(open) => {
        if (!open) setGrownUp(false);
        sheet.onOpenChange(open);
      }}
      title={checkpointTitle(at, reader)}
      returnFocus={() =>
        document.querySelector<HTMLElement>("main input, main textarea, main")
      }
    >
      <div
        className={styles.body}
        data-checkpoint={grownUp ? "grown-up" : viewer}
        data-at={at}
      >
        <ul className={styles.lines} data-progress-lines="">
          {lines ? (
            lines.map((line) => <li key={line}>{line}</li>)
          ) : (
            <li
              className={`${styles.linesPending} amp-skeleton`}
              aria-hidden="true"
            />
          )}
        </ul>
        {adultView &&
          left > 0 &&
          (at % 20 === 0 ? (
            <FirstWorkbookCard
              learnerId={learner.id}
              fresh
              onDownload={() => track("checkpoint_print", { at, for: viewer })}
            />
          ) : (
            <p className={styles.workbooksLeft} data-workbooks-left={left}>
              {left} free {left === 1 ? "workbook" : "workbooks"} left to print.
            </p>
          ))}
        {adultView && <AskCard moment={`${at}`} learnerId={learner.id} quiet />}
        <div className={styles.actions}>
          <Button
            variant="primary"
            className={styles.go}
            onClick={keepGoing}
            data-keep-going=""
          >
            Keep practicing
          </Button>
          {viewer === "child" && !grownUp && (
            <>
              <Button
                variant="quiet"
                className={styles.grownUp}
                onClick={() => {
                  track("show_grown_up", { at });
                  setGrownUp(true);
                }}
                data-show-grown-up=""
              >
                Show a grown-up
              </Button>
              <GrownUpSlot learnerId={learner.id} at={at} />
            </>
          )}
        </div>
      </div>
    </Sheet>
  );
}

/** The learner's level in each of the five areas, with grades, from the
 * answers so far: each dashed while it rests on few answers. */
function ResultLevels({ learnerId }: { learnerId: string }) {
  const session = useSession();
  const frontier = useQuery(learnerFrontierOptions(session, learnerId));
  if (!frontier.data)
    return (
      <div
        className={`${styles.levelsPending} amp-skeleton`}
        aria-hidden="true"
        data-levels-pending=""
      />
    );
  const byArea = areaLevels(
    frontier.data.strands,
    (strand) => strandAreas[strand],
  );
  return (
    <AreaRows
      areas={areas.map(({ id, title }) => ({
        area: id,
        title,
        level: byArea[id],
        checked: null,
      }))}
      overall={dashboardLevel(frontier.data.overall)}
      numbers
      label="Level by area"
    />
  );
}
