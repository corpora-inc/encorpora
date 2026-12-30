import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { standing } from "../../../../lib/AppError";
import { Button, buttonClass } from "../../../../ui/Button";
import { formatJoinCode } from "../../../../../schools/contracts";
import { CopyButton } from "../../../../ui/CopyButton";
import { joinLink } from "../../join/JoinWays";
import { currentSession } from "../../api";
import { orgPath } from "../../paths";
import {
  RequestSeatsButton,
  StartPracticeButton,
  startDetail,
  useClassAccess,
  endedStep,
  useBackoffRetry,
  useCanRollover,
  useRevokeOnRefusal,
} from "../../pilots/ClassAccess";
import { presenceOptions } from "../api";
import { SignInCode, type CodeProps } from "./SignInCode";
import styles from "./Today.module.css";

/** The widest code there is: the slot's height is measured on it. */
const WIDEST = "WWWWWW";

/** Today's header slot for practice, always about what to do next and
 * always one height (premium rule 1): before Start it is the Start action,
 * while practice runs the class code, after it ends the step that answers
 * why (seats, the next school year, the roster), and while the server is
 * asked a calm placeholder of the same shape. Every action it offers
 * succeeds for its reader. A hidden
 * copy of the code row on the widest code holds the height; each state sits
 * over it in the same two rows (one row wider up), so no transition moves
 * anything below and no state leaves an empty band. */
export function PracticeSlot({
  live = false,
  ...props
}: CodeProps & {
  /** The cockpit shows a session: on a phone the code takes one short row
   * (the roster needs the room). Wider screens are unchanged. */
  live?: boolean;
}) {
  const { place } = props;
  const access = useClassAccess(place);
  const session = currentSession();
  // The code, from the same read as every screen's (one store).
  const presence = useQuery({
    ...presenceOptions(session, place),
    refetchOnMount: false,
    // A failed read is asked again on a backoff, never by mounting.
    retryOnMount: false,
  });
  useBackoffRetry(presence);
  // Refused: no cached code stands, and the class is read again.
  const read = standing(presence);
  useRevokeOnRefusal(presence, place);
  const code = read?.class.joinCode || null;
  const ended = endedStep(access, useCanRollover(place));
  // The server said practice opened after the code was read: read the code
  // again (CP-3 r7). Once per answer; "Checking" never outlives the reads.
  const stale =
    !access.closed &&
    !access.pending &&
    presence.isSuccess &&
    !code &&
    presence.dataUpdatedAt < access.answeredAt;
  useEffect(() => {
    if (stale && !presence.isFetching) void presence.refetch();
  }, [stale, access.answeredAt]);
  // A newer read of the code says practice is closed while the class's
  // answer says open: the class is asked again, once per such read.
  const disagrees =
    !access.closed &&
    !stale &&
    !!read &&
    presence.dataUpdatedAt >= access.answeredAt &&
    read.class.practice !== undefined &&
    read.class.practice !== "open";
  useEffect(() => {
    if (disagrees) access.retry();
  }, [disagrees, presence.dataUpdatedAt]);
  const again = () => {
    void presence.refetch();
    access.retry();
  };
  const tryAgain = (
    <Button variant="secondary" onClick={again}>
      Try again
    </Button>
  );
  const { view } = access;
  let state: string;
  let shown: ReactNode;
  if (access.pending) {
    state = "checking";
    shown = <Placeholder />;
  } else if (read === undefined && presence.isError) {
    // The code's first read failed: ask again.
    state = "unavailable";
    shown = <Line title="Couldn’t load the class code" action={tryAgain} />;
  } else if (read === undefined) {
    state = "checking";
    shown = <Placeholder />;
  } else if (code && !access.closed) {
    state = "open";
    shown = (
      <>
        <SignInCode {...props} code={code} />
        {live && <LiveCode place={place} code={code} board={props.board} />}
      </>
    );
  } else if (read === null || access.unavailable) {
    // Refused, or where practice stands couldn't be read.
    state = "unavailable";
    shown = <Line title="Couldn’t check practice" action={tryAgain} />;
  } else if (access.checking) {
    state = "checking";
    shown = <Placeholder />;
  } else if (access.practice === "ended") {
    state = `ended-${access.end ?? "coverage"}`;
    // The step that answers why (useEndedStep, shared with the board,
    // the cards and Students): only an action that succeeds.
    shown = (
      <Line
        title={ended.title}
        detail={
          ended.action
            ? ended.action === "seats"
              ? "The class’s work, grades and reports stay."
              : undefined
            : access.end === "session"
              ? "Its reports and grades stay here."
              : "The class’s teacher can request seats."
        }
        action={
          ended.action === "seats" ? (
            <RequestSeatsButton primary />
          ) : ended.action === "year" ? (
            <Link
              to="/$"
              params={{ _splat: orgPath(place.org, "year") }}
              className={buttonClass("primary")}
            >
              Set up next year
            </Link>
          ) : ended.action === "students" ? (
            <Link
              to="/school/$org/classes/$class/roster"
              params={place}
              className={buttonClass("secondary")}
            >
              See students
            </Link>
          ) : undefined
        }
      />
    );
  } else if (view.kind === "start") {
    state = "start";
    shown = (
      <Line
        title="Start practice"
        detail={startDetail(view)}
        action={
          <StartPracticeButton
            place={place}
            pilot={access.pilot}
            label="Start"
          />
        }
      />
    );
  } else if (access.practice === "waiting") {
    state = "waiting";
    shown = (
      <Line
        title={
          view.kind === "empty"
            ? "No students yet"
            : "Waiting for the class’s teacher to start practice"
        }
      />
    );
  } else if (presence.isError) {
    // Open, but the code couldn't be read: ask again.
    state = "unavailable";
    shown = <Line title="Couldn’t load the class code" action={tryAgain} />;
  } else if (presence.isFetching || stale || disagrees) {
    state = "checking";
    shown = <Placeholder />;
  } else {
    // Open by the class's answer, yet a newer read of the code has none.
    state = "unavailable";
    shown = <Line title="Couldn’t check practice" action={tryAgain} />;
  }
  return (
    <div
      className={styles.codeSlot}
      data-code-slot={state}
      data-live-slot={
        live && (state === "open" || state === "checking") ? state : undefined
      }
    >
      <div className={styles.codeSlotHold} aria-hidden="true" inert>
        {/* Whoever may make a new code holds room for its wider form, the
            button sign-in shows while paused by guessing: that pause is
            read with the code, after the slot paints, and comes and goes
            during a visit. */}
        <SignInCode {...props} locked={props.manage} code={WIDEST} />
      </div>
      <div className={styles.codeSlotShown}>{shown}</div>
    </div>
  );
}

/** The code in one short row, for a phone while a session runs: the code,
 * Copy link and, where the bar doesn't offer it, Full screen. Shown in the
 * place of the code's two rows (Today.module.css); wider screens never see
 * it. */
function LiveCode({
  place,
  code,
  board,
}: {
  place: { org: string; class: string };
  code: string;
  board: boolean;
}) {
  return (
    <div className={styles.liveCode} data-live-code="">
      <span className={styles.liveCodeLabel}>Code</span>
      <strong className={styles.liveCodeValue}>{formatJoinCode(code)}</strong>
      <CopyButton
        text={joinLink(code)}
        label="Copy link"
        copied="Link copied"
        className={styles.liveCopy}
      />
      {board && (
        <Link
          to="/school/$org/classes/$class/start"
          params={place}
          className={styles.liveBoard}
          aria-label="Full screen"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
          </svg>
        </Link>
      )}
    </div>
  );
}

/** One state of the slot: what it is, in two lines, and its one action. */
function Line({
  title,
  detail,
  action,
}: {
  title: string;
  /** A second line, where the title alone would leave the slot empty. */
  detail?: string;
  action?: ReactNode;
}) {
  return (
    <div
      className={`${styles.slotLine} ${action ? "" : styles.slotText}`}
      data-slot-line=""
    >
      <div className={styles.slotInfo}>
        <h2 className={styles.slotTitle}>{title}</h2>
        {detail && <p className={styles.slotDetail}>{detail}</p>}
      </div>
      {action && <div className={styles.slotAction}>{action}</div>}
    </div>
  );
}

/** While the server is asked: the code row's shape, quiet. */
function Placeholder() {
  return (
    <div
      className={styles.slotPlaceholder}
      role="status"
      aria-label="Checking practice"
    >
      <span />
      <span />
    </div>
  );
}
