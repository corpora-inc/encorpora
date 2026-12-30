import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { SignedInMe } from "../../../account/contracts";
import { areas, strandAreas } from "../../../curriculum/areas";
import { areaLevels, dashboardLevel } from "../../../learning/area-levels";
import type { Checkpoint } from "../../../learning/checkpoints";
import type { FreeAllowance } from "../../../learning/free-allowance";
import { track } from "../../lib/analytics";
import type { AuthSession } from "../../auth";
import { learnerFrontierOptions } from "../../lib/learning-view";
import { meOptions, queryClient } from "../../lib/query";
import { useSession } from "../../lib/session";
import { handedChildPage } from "../../lib/student-device";
import { takeDeviceBack } from "../../lib/family-practice-history";
import { Button } from "../../ui/Button";
import { Sheet } from "../../ui/Sheet";
import { AskCard } from "../ask/AskCard";
import { GrownUpPlan } from "../ask/GrownUpPlan";
import { pricesOptions } from "../billing/prices";
import { fundingOffersOptions } from "../pay/api";
import { accountProgramId } from "../plans/offers";
import { grownUpOffer } from "../ask/rule";
import { AreaRows } from "../learners/AreaRows";
import { FirstWorkbookCard } from "../workbooks/FirstWorkbook";
import { checkpointOptions } from "./api";
import {
  checkpointTitle,
  grownUpAbout,
  grownUpTitle,
  progressLines,
} from "./checkpoint-words";
import {
  FIRST_RESULT_ANSWERS,
  useCheckpointSheet,
  useFirstResultSheet,
  type FirstResultViewer,
} from "./first-result";
import { LevelDots } from "./LevelDots";
import { ResultOfferSlot } from "./ResultOfferSlot";
import { useSendLink } from "./SendLink";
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
const FROM_GROWN_UP = `From the first ${FIRST_RESULT_ANSWERS} answers. It sharpens with every answer.`;

/**
 * The first result, over practice after the answer that reaches it
 * (`first-result.ts`). An adult reads where they start, by area, what comes
 * next and a workbook made from these answers. A child reads that their
 * practice is set and what comes next, with no grade numbers, and one more
 * action: "Show a grown-up" turns the sheet to the grown-up view
 * (`GrownUpView`). "Keep going" closes it to the next problem, already there.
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
  const adult = viewer === "adult";
  useGrownUpReads(learner.id, sheet.open && !adult);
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
      title={
        grownUp
          ? grownUpTitle(learner.name)
          : adult
            ? "Here’s where you start."
            : `${FIRST_RESULT_ANSWERS} answers done.`
      }
      description={grownUp ? undefined : adult ? FROM : "Your practice is set."}
      // The levels and the workbook hold their boxes as they arrive; a
      // child's few lines need no full-height sheet.
      tall={adult || grownUp}
      returnFocus={() =>
        // The next problem's answer, else the practice it sits in.
        document.querySelector<HTMLElement>("main input, main textarea, main")
      }
    >
      {grownUp ? (
        <GrownUpView
          learner={learner}
          moment="first-result"
          workbook={workbook}
          onKeepPracticing={keepGoing}
        />
      ) : (
        // An adult's holds "Keep going" at its foot, in view however long
        // the levels and the offers are; a child's few lines end with it.
        <div
          className={`${styles.body} ${adult ? styles.view : ""}`}
          data-first-result={viewer}
        >
          {adult ? (
            <ResultLevels learnerId={learner.id} />
          ) : (
            <LevelDots answered={FIRST_RESULT_ANSWERS} large />
          )}
          {upNext && (
            <p className={styles.next} data-up-next="">
              <span className={styles.nextLabel}>Up next</span>
              <strong>{upNext}</strong>
            </p>
          )}
          {adult && workbook && (
            <FirstWorkbookCard
              learnerId={learner.id}
              onDownload={() => track("first_result_print", { for: viewer })}
            />
          )}
          {adult && <ResultOfferSlot learnerId={learner.id} />}
          <div className={adult ? styles.grownUpActions : styles.actions}>
            <Button
              variant="primary"
              className={styles.go}
              onClick={keepGoing}
              data-keep-going=""
            >
              Keep going
            </Button>
            {!adult && (
              <ShowGrownUp
                onShow={() => {
                  track("show_grown_up", {});
                  setGrownUp(true);
                }}
              />
            )}
          </div>
        </div>
      )}
    </Sheet>
  );
}

/**
 * A checkpoint (learning/checkpoints.ts), over practice after the answer or
 * skip that reaches it, compact enough for a phone held upright: what moved
 * since the last one in at most two lines, the workbook, the plan's one line
 * for the adult the asks speak to, and "Keep practicing". A child reads their
 * own lines with no grade numbers and no workbook or price, and "Show a
 * grown-up" turns it to the grown-up view (`GrownUpView`), as on the first
 * result.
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
  const [grownUp, setGrownUp] = useState(false);
  const adult = viewer === "adult";
  useGrownUpReads(learner.id, sheet.open && !adult);
  const lines = useCheckpointLines(
    learner,
    at,
    adult ? { kind: "own" } : { kind: "child" },
    sheet.open && !grownUp,
  );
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
      // It opens whole: with its lines (none, one or two) known, so nothing
      // under the title moves once it shows (a reload reads them first).
      open={sheet.open && lines !== null}
      onOpenChange={(open) => {
        if (!open) setGrownUp(false);
        sheet.onOpenChange(open);
      }}
      title={grownUp ? grownUpTitle(learner.name) : checkpointTitle(at)}
      tall={grownUp}
      returnFocus={() =>
        document.querySelector<HTMLElement>("main input, main textarea, main")
      }
    >
      {grownUp ? (
        <GrownUpView
          learner={learner}
          moment={`${at}`}
          at={at}
          workbook={left > 0}
          onKeepPracticing={keepGoing}
        />
      ) : (
        <div className={styles.body} data-checkpoint={viewer} data-at={at}>
          <Lines lines={lines} />
          {adult &&
            left > 0 &&
            (at % 20 === 0 ? (
              <FirstWorkbookCard
                learnerId={learner.id}
                fresh
                onDownload={() =>
                  track("checkpoint_print", { at, for: viewer })
                }
              />
            ) : (
              <p className={styles.workbooksLeft} data-workbooks-left={left}>
                {left} free {left === 1 ? "workbook" : "workbooks"} left to
                print.
              </p>
            ))}
          {adult && <AskCard moment={`${at}`} learnerId={learner.id} quiet />}
          <div className={styles.actions}>
            <Button
              variant="primary"
              className={styles.go}
              onClick={keepGoing}
              data-keep-going=""
            >
              Keep practicing
            </Button>
            {!adult && (
              <ShowGrownUp
                onShow={() => {
                  track("show_grown_up", { at });
                  setGrownUp(true);
                }}
              />
            )}
          </div>
        </div>
      )}
    </Sheet>
  );
}

/** What the grown-up view shows, read while the child's view is open, so
 * it paints whole when "Show a grown-up" turns the sheet: the levels, the
 * plans' prices and the program's. */
function useGrownUpReads(learnerId: string, enabled: boolean) {
  const session = useSession();
  const me = useQuery({ ...meOptions(session), enabled }).data;
  useQuery({ ...learnerFrontierOptions(session, learnerId), enabled });
  useQuery({ ...pricesOptions, enabled });
  useQuery({
    ...fundingOffersOptions,
    enabled: enabled && !!me?.signedIn && !!accountProgramId(me),
  });
}

/** The child's view's one other action: the sheet turns to a grown-up. */
function ShowGrownUp({ onShow }: { onShow: () => void }) {
  return (
    <Button
      variant="quiet"
      className={styles.grownUp}
      onClick={onShow}
      data-show-grown-up=""
    >
      Show a grown-up
    </Button>
  );
}

/** A checkpoint's progress lines for this reader: null while they load,
 * none if they fail (the title says the count). Practice reads them before
 * it opens the sheet (app/LegacyApp.tsx), so they paint with it. */
function useCheckpointLines(
  learner: { id: string },
  at: Checkpoint,
  reader: Parameters<typeof progressLines>[1],
  enabled: boolean,
) {
  const session = useSession();
  const progress = useQuery({
    ...checkpointOptions(session, learner.id, at),
    enabled,
  });
  useEffect(() => {
    if (progress.error)
      console.error("A checkpoint’s progress didn’t load", progress.error);
  }, [progress.error]);
  return progress.data
    ? progressLines(progress.data, reader)
    : progress.error
      ? []
      : null;
}

/** What moved, held in its two lines while it loads; nothing at all when
 * nothing moved, so the sheet's spacing has no empty row. */
function Lines({ lines }: { lines: string[] | null }) {
  if (lines?.length === 0) return null;
  return (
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
  );
}

/**
 * A child's result sheet turned to the adult the child handed it to, who may
 * never have heard of AMP (the first result's and every checkpoint's): what
 * AMP is doing, in one sentence; the learner's level in each area, with
 * grades; what moved since the last checkpoint; a workbook from these
 * answers while free ones are left; the plan, with its price (an adult asked
 * to see it: features/ask/rule.ts `grownUpOffer`) and the way to it on this
 * device; then Keep practicing, back to the child's practice, and Send a
 * link, for a grown-up who isn't there. Only ever a family's child's sheet,
 * on their own sign-in or their parent's device in their hands.
 */
function GrownUpView({
  learner,
  moment,
  at,
  workbook,
  onKeepPracticing,
}: {
  learner: { id: string; name: string };
  moment: Parameters<typeof GrownUpPlan>[0]["moment"];
  at?: Checkpoint;
  /** Whether a workbook can be made from these answers now. */
  workbook: boolean;
  onKeepPracticing: () => void;
}) {
  const session = useSession();
  const me = useQuery(meOptions(session)).data;
  const account: SignedInMe | null = me?.signedIn ? me : null;
  const entry = account?.family.learners.find(
    (candidate) => candidate.id === learner.id,
  );
  const childPage = handedChildPage(learner.id);
  const offer =
    account && entry
      ? grownUpOffer(account, entry, { handed: !!childPage })
      : null;
  const lines = useCheckpointLines(
    learner,
    at ?? 20,
    { kind: "grown-up", name: learner.name },
    at !== undefined,
  );
  // The view's last control, beside Keep practicing. On the child's own
  // sign-in it is the plan's way too (no paying here), so it asks to be
  // sent to the adult themselves.
  const send = useSendLink({
    label: offer === "link" ? "Send me a link" : "Send a link",
  });
  return (
    <div
      className={`${styles.body} ${styles.view}`}
      data-first-result={at === undefined ? "grown-up" : undefined}
      data-checkpoint={at === undefined ? undefined : "grown-up"}
      data-at={at}
      data-grown-up-view=""
    >
      <p className={styles.about} data-grown-up-about="">
        {grownUpAbout(learner.name)}
      </p>
      <div className={styles.levels}>
        <ResultLevels learnerId={learner.id} />
        {at === undefined && <p className={styles.from}>{FROM_GROWN_UP}</p>}
      </div>
      {at !== undefined && <Lines lines={lines} />}
      {workbook && (
        <FirstWorkbookCard
          learnerId={learner.id}
          fresh={at !== undefined}
          onDownload={() =>
            at === undefined
              ? track("first_result_print", { for: "child" })
              : track("checkpoint_print", { at, for: "child" })
          }
        />
      )}
      {offer && account && entry && (
        <GrownUpPlan
          me={account}
          learner={entry}
          moment={moment}
          offer={offer}
          handed={childPage ? { childPage, takeBack: takeDeviceBack } : null}
        />
      )}
      {send.panel}
      <div className={styles.grownUpActions}>
        <Button
          variant="primary"
          className={styles.go}
          onClick={onKeepPracticing}
          data-keep-going=""
        >
          Keep practicing
        </Button>
        {send.button}
      </div>
    </div>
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
