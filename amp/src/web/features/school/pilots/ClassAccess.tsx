import { reportError } from "../../../lib/report-error";
import { useQuery } from "@tanstack/react-query";
import { CopyButton } from "../../../ui/CopyButton";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { z } from "zod";
import { AGREEMENT_VERSION } from "../../../../schools/agreement";
import type { PilotState } from "../../../../schools/pilot-contracts";
import { AppError, refused, standing } from "../../../lib/AppError";
import { queryClient } from "../../../lib/query";
import { useLoggedError } from "../../../feedback";
import { Link } from "@tanstack/react-router";
import { Button, buttonClass } from "../../../ui/Button";
import { EmptyState } from "../../../ui/EmptyState";
import { Loading } from "../../../ui/Loading";
import { Sheet } from "../../../ui/Sheet";
import { Stepper } from "../../../ui/Stepper";
import { TextArea } from "../../../ui/TextField";
import { Toast } from "../../../ui/Toast";
import { currentSession, orgOptions, refreshSchool } from "../api";
import { orgPath } from "../paths";
import { classYearOptions } from "../org/org-api";
import { sheetState, useSheet } from "../../../nav/sheet";
import type { FeedEntry } from "../classes/today/Feed";
import { Authorization } from "./Authorization";
import { pilotApi, pilotOptions, purchaseRequestOptions } from "./api";
import {
  accessView,
  pilotTerms,
  STUDY_FREE,
  practiceDate,
  practiceView,
  type AccessView,
} from "./presentation";
import styles from "./Pilot.module.css";
import school from "../School.module.css";
import { Form } from "../../../ui/Form";

type Place = { org: string; class: string };

/** Whether a class's students can practice, as the server says (its
 * class-year read): the sign-in tools (the code, the board, cards) follow
 * this exactly, for every role. `unknown`: it couldn't be read. */
export type Practice = "open" | "waiting" | "ended" | "unknown";

/** Where a school class stands on practice access, read once and shared by
 * Today, Students and Settings (the same queries, so each says the same).
 * The server's practice state decides whether its sign-in tools are open;
 * the pilot, for those who may read it, says what to do about it (start,
 * when it ends, partial coverage). */
export function useClassAccess(place: Place): {
  view: AccessView;
  pilot: PilotState | undefined;
  teaches: boolean;
  /** Can ask for seats for this class: its teacher, or a school admin
   * (who runs a self-serve school's classes and is its buyer). */
  requests: boolean;
  /** Still learning where the class stands: screens hold their sign-in
   * tools' place rather than show and then withdraw them. */
  pending: boolean;
  practice: Practice;
  /** No student can sign in now (or it couldn't be checked): its code,
   * board and cards are withheld. */
  closed: boolean;
  /** A known moment passed: the tools wait while the server is asked. */
  checking: boolean;
  /** Where the class stands couldn't be checked: say so, with Try again. */
  unavailable: boolean;
  /** Why practice ended, when the server says (CP-3 r7). */
  end: "session" | "roster" | "coverage" | null;
  /** What waiting practice waits for: its students (its pilot runs), or
   * Start (no pilot, no license). Null when not waiting or not said. */
  wait: "students" | "start" | null;
  /** This reader can add the class's students (its teacher, its school). */
  adds: boolean;
  /** When the server last answered where the class stands (this page's
   * clock): a code read before it may be stale. */
  answeredAt: number;
  retry: () => void;
} {
  const session = currentSession();
  const org = useQuery({
    ...orgOptions(session, place.org),
    refetchOnMount: false,
  }).data;
  const school = org?.kind === "school" && !org.demo;
  const teaches = org?.teaches?.includes(place.class) ?? false;
  const requests = teaches || (org?.can?.includes("classes.update") ?? false);
  // Only someone the server lets read the class's pilot asks for it: its
  // teacher, or an administrator. A viewer or an aide would only be
  // refused, and a refused read would hold the screen's wait forever.
  const readable = teaches || (org?.can?.includes("pilot.read") ?? false);
  // A failed read stays failed until Try again (or a change invalidates
  // it): each screen that mounts must not ask again, or a wait that holds
  // the screen would ask forever.
  const query = useQuery({
    ...pilotOptions(session, place.class),
    enabled: school && readable,
    retryOnMount: false,
  });
  // Whether students can practice, for every reader of the class (a viewer
  // and an aide too): the sign-in tools follow the class, never the role.
  const year = useQuery({
    ...classYearOptions(session, place.class),
    enabled: school,
    refetchOnMount: false,
    retryOnMount: false,
    // A screen left open, then looked at again, reads where it stands.
    refetchOnWindowFocus: true,
  });
  // Anything deciding practice can next change at a known moment (the
  // server's `recheckAt`): a screen left open withholds its sign-in tools
  // from that moment and asks the server again; the answer decides
  // (CP-3 r4). Time is measured in the server's clock, from its answer and
  // this page's monotonic clock: a device clock set wrong can't close an
  // open class or open a closed one.
  // The answer as it stands: a refusal (401, 403, 404) revokes the cached
  // one, whatever it said and however far off its moment (CP-3 r6).
  const answer = standing(year) ?? undefined;
  const remaining = recheckRemaining(answer);
  const due = remaining !== null && remaining <= 0;
  // The last ask failed (its answer is older than its failure): the cached
  // answer is not a fresh one.
  const failedLast = year.errorUpdatedAt > year.dataUpdatedAt;
  // Failures in a row since the last answer: they space the next tries.
  const failures = useRef({ since: 0, count: 0 });
  if (failures.current.since !== year.dataUpdatedAt)
    failures.current = { since: year.dataUpdatedAt, count: 0 };
  const counted = useRef(0);
  if (failedLast && counted.current !== year.errorUpdatedAt) {
    counted.current = year.errorUpdatedAt;
    failures.current.count++;
  }
  const [wake, setWake] = useState(0);
  useEffect(() => {
    if (remaining === null) return;
    const ask = () => {
      // Every screen part watching this class shares one ask: a read in
      // flight is joined, never cancelled and sent again.
      void year.refetch({ cancelRefetch: false });
      void queryClient.invalidateQueries({
        predicate: (entry) =>
          entry.queryKey.includes(place.class) &&
          !entry.queryKey.includes("class-year"),
      });
    };
    if (remaining <= 0) {
      if (year.isFetching) return;
      // Due: ask now. A failed ask is asked again soon (5 s, 15 s, then
      // every minute) while the screen says it couldn't check; only an
      // answer goes back to the hourly measure.
      if (!failedLast) {
        ask();
        return;
      }
      const delay =
        RETRY_MS[Math.min(failures.current.count, RETRY_MS.length) - 1] ??
        RETRY_MS[0]!;
      // Several parts of a screen arm this together: the first to fire
      // asks, the rest see the query moved on and leave it.
      const key = classYearOptions(session, place.class).queryKey;
      const armed = [year.errorUpdatedAt, year.dataUpdatedAt];
      const again = setTimeout(() => {
        const state = queryClient.getQueryState(key);
        if (
          state?.errorUpdatedAt === armed[0] &&
          state.dataUpdatedAt === armed[1] &&
          state.fetchStatus === "idle"
        )
          ask();
      }, delay);
      return () => clearTimeout(again);
    }
    // Never armed further than an hour ahead: each wake re-measures and
    // re-arms, so a far deadline (or setTimeout's 24.8-day limit) is never
    // lost.
    const timer = setTimeout(
      () => setWake((n) => n + 1),
      Math.min(remaining + 250, MAX_WAIT_MS),
    );
    return () => clearTimeout(timer);
  }, [
    answer?.recheckAt,
    answer?.serverNow,
    answer?.receivedAt,
    year.errorUpdatedAt,
    year.isFetching,
    due,
    wake,
    place.class,
  ]);
  const retry = () => {
    void year.refetch();
    if (readable) void query.refetch();
  };
  const pilot = query.data;
  const pending =
    !org || (school && (year.isPending || (readable && query.isPending)));
  if (!school)
    return {
      view: { kind: "none" },
      pilot,
      teaches,
      requests,
      pending,
      practice: "open",
      closed: false,
      checking: false,
      unavailable: false,
      end: null,
      wait: null,
      adds: false,
      answeredAt: year.dataUpdatedAt,
      retry,
    };
  // Unknown is never open: a failed read, or an answer without the state.
  const read: Practice = answer
    ? (answer.practice ?? "unknown")
    : year.isError
      ? "unknown"
      : "waiting";
  // The server's word; while a recheck is due, its tools wait for the next.
  const practice: Practice = read;
  const checking = due && read === "open";
  const unavailable =
    !pending &&
    (practice === "unknown" ||
      (readable && query.isError) ||
      // A due recheck that failed: say so, with Try again, never an
      // endless "Checking practice".
      (due && failedLast));
  const wait = practice === "waiting" ? (answer?.practiceWait ?? null) : null;
  const adds = !!answer?.can?.some(
    (action) => action === "class.import" || action === "students.add",
  );
  // A class whose pilot runs waits only for its students: never "waiting
  // for the teacher" (that is a class with no pilot and no license).
  const view: AccessView = pilot
    ? accessView(pilot, teaches)
    : practiceView(practice, wait);
  return {
    view,
    pilot,
    teaches,
    requests,
    pending,
    practice,
    closed: practice !== "open" || checking,
    checking,
    unavailable,
    end: practice === "ended" ? (answer?.practiceEnd ?? null) : null,
    wait,
    adds,
    answeredAt: year.dataUpdatedAt,
    retry,
  };
}

/** What ended practice's next step is, for this reader (CP-3 r7, r8): the
 * school year over is the school's next year to set up (seats can't reopen
 * it), none of its students able to sign in is the roster to look at, and
 * coverage run out is seats, which only its teacher requests. Every surface
 * that shows ended practice (Today, the board, the cards, Students) takes
 * its action from here, so none offers one that can't succeed. */
export type EndedStep = {
  title: string;
  action: "seats" | "year" | "students" | null;
};
export function endedStep(
  access: {
    end: "session" | "roster" | "coverage" | null;
    teaches: boolean;
    requests?: boolean;
  },
  /** This reader can set up the school's next year. */
  rollover: boolean,
): EndedStep {
  if (access.end === "session")
    return {
      title: "This class’s school year is over",
      action: rollover ? "year" : null,
    };
  if (access.end === "roster")
    return {
      title: "None of its students can sign in today",
      action: "students",
    };
  return {
    title: "Practice has ended",
    action: (access.requests ?? access.teaches) ? "seats" : null,
  };
}
/** Whether this reader can set up its school's next year. */
export function useCanRollover(place: Place) {
  return !!useQuery({
    ...orgOptions(currentSession(), place.org),
    refetchOnMount: false,
  }).data?.can?.includes("year.rollover");
}
export function useEndedStep(place: Place): EndedStep {
  return endedStep(useClassAccess(place), useCanRollover(place));
}

/** A read of the class refused (401, 403, 404: this reader lost it): the
 * class's own state is read again at once, so every screen's cached
 * answers and capabilities give way to the refusal (`standing`), never
 * waiting for a later moment (CP-3 r7). A passing failure changes nothing. */
export function useRevokeOnRefusal(
  query: { error: unknown; errorUpdatedAt: number },
  place: Place,
) {
  const refusal = refused(query.error) ? query.errorUpdatedAt : 0;
  useEffect(() => {
    if (!refusal) return;
    void queryClient.invalidateQueries({
      queryKey: classYearOptions(currentSession(), place.class).queryKey,
    });
  }, [refusal, place.class]);
}

/** The longest a screen waits before measuring again. */
const MAX_WAIT_MS = 60 * 60 * 1000;
/** How soon a failed recheck is asked again, then every minute. */
export const RETRY_MS = [5_000, 15_000, 60_000] as const;

/** A failed read (not a refusal) is asked again on the practice recheck's
 * own spacing, 5 s, 15 s, then every minute, never in a burst (CP-3 r8).
 * The count starts over at the next answer. */
export function useBackoffRetry(query: {
  isError: boolean;
  isFetching: boolean;
  error: unknown;
  errorUpdatedAt: number;
  dataUpdatedAt: number;
  refetch: (options?: { cancelRefetch?: boolean }) => unknown;
}) {
  const failures = useRef({ since: query.dataUpdatedAt, seen: 0, count: 0 });
  if (failures.current.since !== query.dataUpdatedAt)
    failures.current = { since: query.dataUpdatedAt, seen: 0, count: 0 };
  if (query.isError && failures.current.seen !== query.errorUpdatedAt) {
    failures.current.seen = query.errorUpdatedAt;
    failures.current.count++;
  }
  const waiting = query.isError && !refused(query.error) && !query.isFetching;
  useEffect(() => {
    if (!waiting) return;
    const delay =
      RETRY_MS[Math.min(failures.current.count, RETRY_MS.length) - 1] ??
      RETRY_MS[0]!;
    const again = setTimeout(
      () => void query.refetch({ cancelRefetch: false }),
      delay,
    );
    return () => clearTimeout(again);
  }, [waiting, query.errorUpdatedAt]);
}

/** How long until the class should be asked again, in the server's time:
 * its `recheckAt` less its clock at the answer, less what this page's
 * monotonic clock says has passed since. Null when there's nothing dated
 * (or an older server sent no clock). */
export function recheckRemaining(
  year:
    | { recheckAt?: string | null; serverNow?: string; receivedAt?: number }
    | undefined,
  now = performance.now(),
): number | null {
  if (!year?.recheckAt || !year.serverNow || year.receivedAt === undefined)
    return null;
  const at = Date.parse(year.recheckAt),
    server = Date.parse(year.serverNow);
  if (!Number.isFinite(at) || !Number.isFinite(server)) return null;
  return at - server - (now - year.receivedAt);
}

/** Starting practice: at once when the class is authorized, else through
 * the authorization sheet (a class that arrived from a roster sync). */
function useStartPractice(place: Place, pilot: PilotState | undefined) {
  const session = currentSession();
  const authorizeSheet = useSheet("authorize");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useLoggedError(error);
  const start = async () => {
    if (!pilot || busy) return;
    if (!pilot.authorized) {
      authorizeSheet.show();
      return;
    }
    setBusy(true);
    setError("");
    try {
      await pilotApi.activate(session, place.class);
      await refreshSchool(session);
    } catch (failure) {
      setError(
        reportError(failure, {
          doing: "start practice",
          fallback: "Practice didn’t start. Try again.",
        }),
      );
    } finally {
      setBusy(false);
    }
  };
  return { start, busy, error, clear: () => setError("") };
}

export function StartPracticeButton({
  place,
  pilot,
  label = "Start practice",
}: {
  place: Place;
  pilot: PilotState | undefined;
  label?: string;
}) {
  const { start, busy, error, clear } = useStartPractice(place, pilot);
  return (
    <>
      <Button
        variant="primary"
        aria-busy={busy}
        disabled={busy}
        onClick={() => void start()}
      >
        {label}
      </Button>
      <Toast message={error} onDismiss={clear} />
    </>
  );
}

export function RequestSeatsButton({ primary }: { primary: boolean }) {
  const seats = useSheet("seats");
  return (
    <Button variant={primary ? "primary" : "secondary"} onClick={seats.show}>
      Request seats
    </Button>
  );
}

/** What starting would run to: "30 days, through Dec 14", or a class
 * joining its teacher's running practice, "Through Dec 14". */
export const startDetail = (view: Extract<AccessView, { kind: "start" }>) =>
  view.study
    ? STUDY_FREE
    : view.joining
      ? `Through ${practiceDate(view.until)}`
      : `30 days, through ${practiceDate(view.until)}`;

/** Today's feed item for practice access: only while there is something to
 * do about it (start, or arrange seats). Active practice needs no item. */
export function accessFeedEntry(
  view: AccessView,
  place: Place,
  pilot: PilotState | undefined,
  canRequest: boolean,
  /** The ended step (`useEndedStep`): seats only where seats answer it. */
  ended?: EndedStep,
): FeedEntry | null {
  // Starting is required, the rest are states: none has a box to tick.
  const entry = (
    title: string,
    detail: string,
    actions: FeedEntry["actions"],
  ) =>
    ({
      id: `practice-${view.kind}`,
      title,
      detail,
      // Practice access is never an optional to-do: no box to tick, the
      // one required action at the end of its line.
      mark: "status",
      actions,
    }) as const;
  switch (view.kind) {
    case "start":
      return entry(
        "Start practice",
        startDetail(view),
        // The title names the action; its button says only Start.
        <StartPracticeButton place={place} pilot={pilot} label="Start" />,
      );
    case "waiting":
      return entry(
        "Waiting for the class’s teacher to start practice",
        "",
        null,
      );
    case "ending":
      return entry(
        `Practice ends ${practiceDate(view.until)}`,
        "Seats from your school keep it going. The class’s work, grades and reports stay either way.",
        canRequest ? <RequestSeatsButton primary /> : null,
      );
    case "ended":
      return entry(
        ended?.title ?? "Practice has ended",
        "",
        canRequest && (!ended || ended.action === "seats") ? (
          <RequestSeatsButton primary />
        ) : null,
      );
    case "partial":
      return entry(
        `${view.covered} of ${view.students} students have practice access`,
        canRequest
          ? "Request seats for the rest of the class."
          : "The class’s teacher can request the remaining seats.",
        canRequest ? <RequestSeatsButton primary={false} /> : null,
      );
    default:
      return null;
  }
}

/** The pilot's last days, before its grace: asked in time for a school to
 * say yes. Only on Today; the rest of the pilot needs nothing. */
const LAST_DAYS = 7;
export function pilotEndingEntry(
  view: AccessView,
  graceEndsAt: string | null | undefined,
  canRequest: boolean,
  now = new Date(),
): FeedEntry | null {
  if (
    view.kind !== "active" ||
    !graceEndsAt ||
    !canRequest ||
    Date.parse(view.until) - now.getTime() > LAST_DAYS * 86_400_000
  )
    return null;
  return {
    id: "practice-last-days",
    title: `The free pilot ends ${practiceDate(view.until, now)}`,
    detail: `Practice goes on until ${practiceDate(graceEndsAt, now)}. Seats from your school keep it going after that.`,
    mark: "status",
    actions: <RequestSeatsButton primary={false} />,
  };
}

/** The Students header's one primary action while practice isn't running:
 * Start practice before, Request seats after. The bar's Start class takes
 * the same place once practice runs, so the header never reflows. */
export function AccessHeaderAction({
  view,
  place,
  pilot,
}: {
  view: AccessView;
  place: Place;
  pilot: PilotState | undefined;
}) {
  const ended = useEndedStep(place);
  if (view.kind === "start")
    return <StartPracticeButton place={place} pilot={pilot} />;
  // Seats only where seats are the answer (not an ended school year).
  if (view.kind === "ended" && ended.action === "seats")
    return <RequestSeatsButton primary />;
  return null;
}

/** Class Settings: how long practice is paid for, as a section like every other (its heading,
 * one quiet line, and Request seats for its teacher). */
export function AccessLine({ place }: { place: Place }) {
  const { view, requests, pilot } = useClassAccess(place);
  const seats = useSheet("seats");
  const terms = pilotTerms(view, pilot?.graceEndsAt);
  const text =
    terms ??
    (view.kind === "active"
      ? `Through ${practiceDate(view.until)}`
      : view.kind === "ending"
        ? `Ends ${practiceDate(view.until)}`
        : view.kind === "ended"
          ? "Ended"
          : view.kind === "partial"
            ? `${view.covered} of ${view.students} students have access`
            : null);
  if (!text) return null;
  return (
    <section
      className={school.settingsSection}
      aria-labelledby="class-practice"
      data-access={view.kind}
    >
      <div className={school.settingsHead}>
        <div>
          <h2 id="class-practice">
            {view.kind === "study"
              ? "AMP study"
              : terms && view.kind !== "ended"
                ? "Free pilot"
                : "Seats"}
          </h2>
          <p className={school.quiet}>{text}</p>
        </div>
        {requests && view.kind !== "study" && (
          <Button variant="secondary" onClick={seats.show}>
            Request seats
          </Button>
        )}
      </div>
    </section>
  );
}

/**
 * The class's next access step, where a screen shows students who need a
 * seat (the workbook stack): the same step Today's feed offers (Start, or
 * Request seats, or who can), from `accessFeedEntry`, with its sheets here,
 * so the request is made in place. Nothing while the class has no step.
 */
export function AccessStep({ place }: { place: Place }) {
  const access = useClassAccess(place);
  const ended = useEndedStep(place);
  const entry = accessFeedEntry(
    access.view,
    place,
    access.pilot,
    access.requests,
    ended,
  );
  if (!entry) return null;
  return (
    <div className={styles.accessStep} data-access-step={access.view.kind}>
      <p>
        <strong>{entry.title}</strong>
        {entry.detail && <span> {entry.detail}</span>}
      </p>
      {entry.actions && (
        <div className={styles.accessStepAction}>{entry.actions}</div>
      )}
      <AccessSheets place={place} />
    </div>
  );
}

/** The sheets practice access opens over a class page, in history state
 * (nav/sheet.ts: "seats", "authorize"), so Back and refresh keep them. */
export function AccessSheets({ place }: { place: Place }) {
  const { view, pilot, teaches, requests } = useClassAccess(place);
  const seatsSheet = useSheet("seats");
  const authorizeSheet = useSheet("authorize");
  const seats = seatsSheet.open;
  const authorize = authorizeSheet.open;
  if (view.kind === "none" || !requests) return null;
  return (
    <>
      <RequestSeatsSheet
        key={`${currentSession().accountId}:${place.class}`}
        place={place}
        students={pilot?.coverage?.students ?? 0}
        open={seats}
        onClose={seatsSheet.close}
      />
      {teaches && view.kind === "start" && pilot && !pilot.authorized && (
        <AuthorizeSheet
          place={place}
          detail={
            view.study
              ? STUDY_FREE
              : `30 days, through ${practiceDate(view.until)}`
          }
          open={authorize}
          onClose={authorizeSheet.close}
        />
      )}
    </>
  );
}

/** Who holds the overlapping request, from the server's scoped refusal. */
function holderName(body: unknown): string {
  const parsed = z
    .object({
      conflicts: z.array(z.object({ holderName: z.string() })),
    })
    .safeParse(body);
  if (!parsed.success) return "";
  return [
    ...new Set(
      parsed.data.conflicts.map((row) => row.holderName.trim()).filter(Boolean),
    ),
  ].join(" and ");
}

function RequestSeatsSheet({
  place,
  students,
  open,
  onClose,
}: {
  place: Place;
  students: number;
  open: boolean;
  onClose: () => void;
}) {
  const session = currentSession();
  // The class's open buyer link, read from the server: it survives a
  // refresh, and asking again returns the same one.
  const existing = useQuery({
    ...purchaseRequestOptions(session, place.class),
    enabled: open,
  });
  const request = existing.data?.request ?? null;
  const made = request?.url ?? null;
  const [count, setCount] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  // Another teacher's open link already covers this class: say who, and
  // offer no button that would only be refused again.
  const [holder, setHolder] = useState<string | null>(null);
  useLoggedError(error);
  useLoggedError(existing.error?.message ?? "");
  useLoggedError(
    holder === null ? "" : "Another teacher’s buyer link covers this class.",
  );
  const seats = count ?? Math.max(1, students);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await pilotApi.purchase(session, {
        orgId: place.org,
        classIds:
          editing && request?.canEdit ? request.classIds : [place.class],
        seats,
        note: note.trim(),
      });
      await queryClient.invalidateQueries({
        queryKey: purchaseRequestOptions(session, place.class).queryKey,
      });
      setEditing(false);
      setHolder(null);
    } catch (failure) {
      if (
        failure instanceof AppError &&
        failure.code === "purchase_scope_conflict"
      ) {
        setHolder(holderName(failure.body));
        setEditing(false);
        await existing.refetch();
      } else
        setError(
          reportError(failure, {
            doing: "save the seat request",
            fallback: "The link didn’t save. Try again.",
            details: { class: place.class },
          }),
        );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Sheet
        open={open}
        onOpenChange={(next) => {
          if (!next) onClose();
        }}
        title="Request seats"
        description="A link for whoever approves purchases at your school. They see the seats, your note and how to get a quote, never a student’s name."
      >
        {/* Every state holds the form's height, so the sheet never jumps
            between the form, the link and a wait. */}
        <div className={styles.seatsBody}>
          {existing.isPending ? (
            <Loading className="amp-loading-whole">Opening the request</Loading>
          ) : existing.error ? (
            <div className={styles.sheetBody}>
              <p role="alert">The request couldn’t load. Try again.</p>
              <Button
                variant="secondary"
                aria-busy={existing.isFetching}
                onClick={() => void existing.refetch()}
              >
                Try again
              </Button>
            </div>
          ) : made && !editing ? (
            <div className={styles.sheetBody}>
              {holder !== null && (
                <p className={styles.quiet} role="status">
                  {holder
                    ? `${holder} already has a link for this class. You can share it below.`
                    : "A link already covers this class. You can share it below."}
                </p>
              )}
              <p className={styles.quiet}>
                {request!.seats.toLocaleString()}{" "}
                {request!.seats === 1 ? "seat" : "seats"} · Expires{" "}
                {practiceDate(request!.expiresAt)}
              </p>
              {!!request?.note && (
                <p className={styles.quiet}>{request.note}</p>
              )}
              <div className={styles.sheetActions}>
                <CopyButton
                  text={made}
                  label="Copy link"
                  primary
                  shareUrl={made}
                />
                <a
                  href={made}
                  target="_blank"
                  rel="noreferrer"
                  referrerPolicy="no-referrer"
                  className={styles.quietLink}
                >
                  Preview
                </a>
                {request?.canEdit && (
                  <Button
                    variant="quiet"
                    onClick={() => {
                      setCount(request.seats);
                      setNote(request.note);
                      setEditing(true);
                      setHolder(null);
                    }}
                  >
                    Edit request
                  </Button>
                )}
              </div>
            </div>
          ) : holder !== null ? (
            <div className={styles.sheetBody}>
              <p className={styles.quiet} role="status">
                {holder
                  ? `${holder} already has a link for this class. Ask ${holder} for it.`
                  : "Another teacher already has a link for this class. Ask them for it."}
              </p>
            </div>
          ) : (
            <Form className={styles.sheetBody} onSubmit={submit}>
              {editing && (
                <p className={styles.quiet}>
                  Saving creates a new link to share with your school.
                </p>
              )}
              <Stepper
                label="Seats"
                value={seats}
                min={1}
                max={9999}
                onChange={setCount}
              />
              <TextArea
                label="Your note (optional)"
                hint="Leave out students’ names."
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={1000}
                rows={3}
              />
              <div className={styles.sheetActions}>
                <Button
                  type="submit"
                  variant="primary"
                  aria-busy={busy}
                  disabled={busy}
                >
                  {editing ? "Save request" : "Get link"}
                </Button>
                {editing && (
                  <Button
                    variant="quiet"
                    disabled={busy}
                    onClick={() => setEditing(false)}
                  >
                    Cancel
                  </Button>
                )}
              </div>
            </Form>
          )}
        </div>
      </Sheet>
      <Toast message={error} onDismiss={() => setError("")} />
    </>
  );
}

function AuthorizeSheet({
  place,
  detail,
  open,
  onClose,
}: {
  place: Place;
  /** What starting runs to. */
  detail: string;
  open: boolean;
  onClose: () => void;
}) {
  const session = currentSession();
  const [name, setName] = useState(session.name ?? "");
  const [authorized, setAuthorized] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useLoggedError(error);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await pilotApi.authorize(session, place.class, {
        version: AGREEMENT_VERSION,
        signerName: name.trim(),
        authorized: true,
      });
      await pilotApi.activate(session, place.class);
      await refreshSchool(session);
      onClose();
    } catch (failure) {
      setError(
        reportError(failure, {
          doing: "start practice",
          fallback: "Practice didn’t start. Try again.",
        }),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Sheet
        open={open}
        onOpenChange={(next) => {
          if (!next) onClose();
        }}
        title="Start practice"
        description={detail}
      >
        <Form className={styles.sheetBody} onSubmit={submit}>
          <Authorization
            name={name}
            authorized={authorized}
            onName={setName}
            onAuthorized={setAuthorized}
            disabled={busy}
          />
          <div className={styles.sheetActions}>
            <Button
              type="submit"
              variant="primary"
              aria-busy={busy}
              disabled={busy || !authorized || !name.trim()}
            >
              Start practice
            </Button>
          </div>
        </Form>
      </Sheet>
      <Toast message={error} onDismiss={() => setError("")} />
    </>
  );
}

/** In place of a sign-in tool (the board, cards) while no student of the
 * class can practice: the code reaches students only once practice runs, so
 * this says where the class stands and offers the one next step that works.
 * Null while practice runs, or for a class without a pilot (a family's). */
export function ClosedSignIn({
  place,
  also,
  onRetry,
  known,
}: {
  place: Place;
  /** Beside the next step: the board's Close. The class's own tabs are the
   * way anywhere else; there is no in-page Back. */
  also?: ReactNode;
  /** Also read again what the screen itself read (the board's presence). */
  onRetry?: () => void;
  /** What a fresher read of the screen's own said (the board's poll). */
  known?: Practice;
}) {
  const access = useClassAccess(place);
  const { view, pilot, retry } = access;
  const ended = useEndedStep(place);
  // The fresher answer wins over a cached open or unknown one.
  const practice =
    known &&
    known !== "open" &&
    (access.practice === "open" || access.practice === "unknown")
      ? known
      : access.practice;
  const unavailable = access.unavailable && practice === access.practice;
  const actions = (next: ReactNode) =>
    next || also ? (
      <div className={styles.sheetActions}>
        {next}
        {also}
      </div>
    ) : undefined;
  const today = `/school/${place.org}/classes/${place.class}/today`;
  const to = (label: string, sheet?: "authorize" | "seats") => (
    <Link
      to={today as never}
      state={(sheet ? sheetState(sheet) : undefined) as never}
      className={buttonClass("primary")}
    >
      {label}
    </Link>
  );
  // A known moment passed: asking the server, briefly.
  if (access.checking && practice === "open" && !unavailable)
    return (
      <div className={styles.sheetBody} data-practice-checking="">
        <Loading>Checking practice</Loading>
        {also}
      </div>
    );
  // Couldn't check, or the answers disagree (the code withheld while the
  // class reads as open): say so calmly, and try again.
  if (unavailable || practice === "open" || practice === "unknown")
    return (
      <EmptyState
        title="Couldn’t check practice"
        action={actions(
          <Button
            variant="primary"
            onClick={() => {
              retry();
              onRetry?.();
            }}
          >
            Try again
          </Button>,
        )}
      >
        The class’s code shows here once it’s clear its students can practice.
      </EmptyState>
    );
  // No students yet: whoever can add them is offered that; anyone else
  // reads that the class is empty (never "waiting for the teacher").
  if (practice === "waiting" && view.kind === "empty")
    return access.adds ? (
      <EmptyState
        title="Add your students first"
        action={actions(
          <Link
            to={`/school/${place.org}/classes/${place.class}/import` as never}
            className={buttonClass("primary")}
          >
            Add students
          </Link>,
        )}
      />
    ) : (
      <EmptyState title="No students yet" action={actions(null)} />
    );
  if (practice === "waiting" && view.kind === "start")
    return (
      <EmptyState
        title="Practice hasn’t started"
        action={actions(
          // Starting may first need the authorization sheet, which Today
          // holds; an authorized class starts right here.
          pilot?.authorized ? (
            <StartPracticeButton place={place} pilot={pilot} />
          ) : (
            to("Start practice", "authorize")
          ),
        )}
      >
        {startDetail(view)}
      </EmptyState>
    );
  if (practice === "waiting")
    return (
      <EmptyState
        title="Waiting for the class’s teacher to start practice"
        action={actions(null)}
      />
    );
  return (
    <EmptyState
      title={ended.title}
      action={actions(
        ended.action === "seats" ? (
          to("Request seats", "seats")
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
            className={buttonClass("primary")}
          >
            See students
          </Link>
        ) : null,
      )}
    >
      Reports, exports and workbooks stay with the class.
    </EmptyState>
  );
}
