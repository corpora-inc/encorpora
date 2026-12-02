import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { areas, strandAreas } from "../../../curriculum/areas";
import { areaLevels, dashboardLevel } from "../../../learning/area-levels";
import { track } from "../../lib/analytics";
import { learnerFrontierOptions } from "../../lib/learning-view";
import { useSession } from "../../lib/session";
import { useSheet } from "../../nav/sheet";
import { Button } from "../../ui/Button";
import { Sheet } from "../../ui/Sheet";
import { AreaRows } from "../learners/AreaRows";
import { FirstWorkbookCard } from "../workbooks/FirstWorkbook";
import { FIRST_RESULT_ANSWERS, type FirstResultViewer } from "./first-result";
import { LevelDots } from "./LevelDots";
import { ResultOfferSlot } from "./ResultOfferSlot";
import styles from "./FirstResult.module.css";

/** The first result's sheet, named in the history entry (nav/sheet.ts): a
 * reload keeps it open, and Back closes it to practice. */
export const FIRST_RESULT_SHEET = "first-result";

export const useFirstResultSheet = () => useSheet(FIRST_RESULT_SHEET);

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
      <div className={styles.body} data-first-result={grownUp ? "grown-up" : viewer}>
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
  const byArea = areaLevels(frontier.data.strands, (strand) => strandAreas[strand]);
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
