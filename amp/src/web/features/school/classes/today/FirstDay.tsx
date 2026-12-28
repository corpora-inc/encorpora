import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import type { LiveSignal } from "../../../../../schools/live/contracts";
import { publicOrigin } from "../../../../app/route-head";
import { standing } from "../../../../lib/AppError";
import { reportError } from "../../../../lib/report-error";
import { useSession } from "../../../../lib/session";
import { Button, buttonClass } from "../../../../ui/Button";
import { CopyButton } from "../../../../ui/CopyButton";
import { QrCode } from "../../../../ui/QrCode";
import { Toast } from "../../../../ui/Toast";
import { dropSignal, useResolveSignal } from "../../../live/api";
import { useServerNow } from "../../../live/clock";
import { SignalStrip } from "../../../live/SignalStrip";
import { useLiveClass } from "../../../live/useLiveClass";
import { CodeTiles } from "../../join/CodeTiles";
import { joinLink } from "../../join/JoinWays";
import { presenceOptions, useResetPictures, useStaffSession } from "../api";
import type { CockpitPermissions } from "./ClassCockpit";
import styles from "./FirstDay.module.css";

/** How often the first day asks who has arrived. */
export const FIRST_DAY_POLL_MS = 5000;

/** Where students type the code, as the board says it (locally too). */
const joinHost = () =>
  import.meta.env.DEV ? new URL(publicOrigin).host : location.host;

/**
 * A class no one has practiced in yet (docs/design/ia.md, rule 7): one
 * centred column about the one thing to do, getting students signed in. The
 * code as the board draws it, the board itself, and cards for students who
 * would rather scan. The page turns into Today by itself once half the
 * class has practiced, or the next day (TodayScreen asks again while this
 * shows): the code never leaves while students still need it.
 */
export function FirstDay({
  place,
  code,
  cards,
  students,
  course,
  grades,
  practicing,
  can,
  onGoOn,
  more,
}: {
  place: { org: string; class: string };
  code: string;
  /** May print sign-in cards here. */
  cards: boolean;
  students: number;
  /** The class's course: where its students' practice begins. */
  course: { label: string; level: number } | null;
  /** Every student's grade is known (a tutor gives birth years). */
  grades: boolean;
  /** How many have answered a problem today. */
  practicing: number;
  /** What this adult may answer here; null when not a session's to watch. */
  can: CockpitPermissions | null;
  /** To the class's usual Today, once there is something on it. */
  onGoOn: () => void;
  /** Under it: a tutoring group's families still to join. */
  more?: ReactNode;
}) {
  const session = useStaffSession();
  const here =
    standing(
      useQuery({
        ...presenceOptions(session, place),
        refetchInterval: FIRST_DAY_POLL_MS,
      }),
    )?.students.filter((student) => student.here).length ?? 0;
  const link = joinLink(code);
  return (
    <section
      className={styles.day}
      aria-labelledby="first-day"
      data-first-day=""
    >
      <h2 id="first-day" className={styles.lead}>
        Your students sign in with this code
      </h2>
      <div className={styles.ways}>
        <p
          className={styles.code}
          role="img"
          aria-label={`Class code ${[...code].join(" ")}`}
          data-class-code={code}
        >
          <CodeTiles code={code} solid />
        </p>
        <QrCode
          className={styles.qr}
          value={link}
          label="QR code that opens this class’s sign-in"
        />
      </div>
      <p className={styles.how}>
        At <strong translate="no">{joinHost()}/join</strong> they type it, tap
        their name and pick three pictures.
      </p>
      <div className={styles.actions}>
        <Link
          to="/school/$org/classes/$class/start"
          params={place}
          className={buttonClass("primary")}
          data-primary
        >
          Show it on the board
        </Link>
        {cards && (
          <Link
            to="/school/$org/classes/$class/cards"
            params={place}
            search={{}}
            className={buttonClass("secondary")}
          >
            Print sign-in cards
          </Link>
        )}
        <CopyButton text={link} label="Copy link" copied="Link copied" />
      </div>
      {more && <div className={styles.more}>{more}</div>}
      {/* The first problems are a warm start, easier than the course
          (learning/practice-policy.ts): said before a teacher sees one. */}
      <p className={styles.how}>
        {course && course.level >= 1
          ? `Practice opens a little easier than ${course.label.replace(" ", "\u00a0")}, then finds each student’s level.`
          : grades
            ? "Practice opens a little easier than each student’s grade, then finds their level."
            : "Practice opens easy, then finds each student’s level."}
      </p>
      {/* A student who forgot their pictures waits for this adult. The line
          is always held: a request or an arrival moves nothing. */}
      {can && <Requests place={place} can={can} />}
      <div className={styles.here}>
        <p role="status">
          {practicing
            ? `${Math.max(here, practicing)} of ${students} signed in, ${practicing} practicing`
            : here
              ? `${here} of ${students} signed in`
              : ""}
        </p>
        {practicing > 0 && (
          <Button variant="quiet" onClick={onGoOn}>
            See the class
          </Button>
        )}
      </div>
    </section>
  );
}

/** What students ask for while they sign in: new pictures, a hand. */
function Requests({
  place,
  can,
}: {
  place: { org: string; class: string };
  can: CockpitPermissions;
}) {
  const session = useSession();
  const staff = useStaffSession();
  const client = useQueryClient();
  const snapshot = useLiveClass(place).data;
  const now = useServerNow(snapshot?.serverNow, undefined);
  const resolve = useResolveSignal(place);
  const reset = useResetPictures(staff, place);
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState("");
  const act = async (signal: LiveSignal, send: () => Promise<unknown>) => {
    setPending((held) => new Set(held).add(signal.id));
    try {
      await send();
      dropSignal(client, session, place, signal.id);
    } catch (failure) {
      setError(
        reportError(failure, {
          doing: `answer ${signal.name}`,
          fallback: `That didn’t go through for ${signal.name}. Try again.`,
        }),
      );
    } finally {
      setPending(
        (held) => new Set([...held].filter((other) => other !== signal.id)),
      );
    }
  };
  return (
    <div className={styles.requests}>
      <SignalStrip
        resting
        signals={snapshot?.signals ?? []}
        now={now}
        pending={pending}
        onAcknowledge={
          can.resolve
            ? (signal) => void act(signal, () => resolve.mutateAsync(signal.id))
            : undefined
        }
        onResetPictures={
          can.resetPictures
            ? (signal) =>
                void act(signal, () => reset.mutateAsync(signal.personId))
            : undefined
        }
      />
      <Toast message={error} onDismiss={() => setError("")} />
    </div>
  );
}
