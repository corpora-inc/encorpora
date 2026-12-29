import { reportError } from "../../lib/report-error";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { useState } from "react";
import { formatDay, formatLastDay } from "../../../schools/calendar";
import { useLoggedError } from "../../feedback";
import { Badge } from "../../ui/Badge";
import { Button, buttonClass } from "../../ui/Button";
import { EmptyState } from "../../ui/EmptyState";
import { StatRow, StatTile } from "../../ui/StatTile";
import { Stepper } from "../../ui/Stepper";
import { TextArea } from "../../ui/TextField";
import {
  classesOptions,
  currentSession,
  licenseOptions,
  orgOptions,
  school,
} from "./api";
import { OrgFrame } from "./OrgFrame";
import { FormNote, PageHead } from "./parts";
import { orgPath } from "./paths";
import { institutionPilotView, pilotLeft } from "./pilots/presentation";
import {
  practiceWords,
  StartSchoolPractice,
  useSchoolPractice,
} from "./pilots/SchoolPractice";
import styles from "./School.module.css";
import { Form } from "../../ui/Form";

/** A seat count as the overview writes it: 9,992, not 9992. */
const count = (value: number | undefined) =>
  value === undefined ? "–" : value.toLocaleString("en-US");

function RequestSeats({
  orgId,
  waiting,
  first,
}: {
  orgId: string;
  waiting: number;
  /** The school has no seats yet. */
  first: boolean;
}) {
  const session = currentSession();
  const [seats, setSeats] = useState(Math.max(10, waiting));
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  useLoggedError(error);
  return (
    <Form
      className={styles.seatRequest}
      onSubmit={(event) => {
        event.preventDefault();
        setBusy(true);
        setError("");
        setStatus("");
        void school
          .requestSeats(session, orgId, {
            seats,
            ...(note.trim() ? { note: note.trim() } : {}),
          })
          .then(() => {
            setStatus(
              "Request sent. We’ll write to you shortly, and any students waiting get seats as soon as they’re added.",
            );
            setNote("");
          })
          .catch((failure) =>
            setError(
              reportError(failure, {
                doing: "send the request",
                fallback: "The request didn’t send. Email support@corpora.inc.",
              }),
            ),
          )
          .finally(() => setBusy(false));
      }}
    >
      <h2>{first ? "Request seats" : "Request more seats"}</h2>
      <Stepper
        label="Seats wanted"
        value={seats}
        onChange={setSeats}
        min={1}
        max={10_000}
        step={5}
      />
      <TextArea
        label="Note, if it helps"
        maxLength={1000}
        rows={3}
        value={note}
        placeholder="Renewal dates, a purchase order, anything we should know"
        onChange={(event) => setNote(event.target.value)}
      />
      <FormNote error={error} status={status} />
      <Button
        variant="primary"
        type="submit"
        aria-busy={busy}
        disabled={busy}
        className={styles.sheetAction}
      >
        Request seats
      </Button>
    </Form>
  );
}

/** Seats and dates. Never a price: that conversation happens with a person.
 * The School's License tab (`LicenseScreen`). */
export function LicenseSection({ orgId }: { orgId: string }) {
  const session = currentSession();
  const org = useQuery(orgOptions(session, orgId)).data;
  const view = useQuery(licenseOptions(session, orgId));
  const data = view.data;
  const license = data?.license;
  const ended = !!license && Date.parse(license.endsAt) <= Date.now();
  const zone = org?.timezone ?? "UTC";
  // With no seats in force, a running institution pilot is what lets
  // students practice: its line stands where the license's dates would.
  const pilot =
    data?.pilot && !data.seats ? institutionPilotView(data.pilot) : null;
  // No license, now or before, and no pilot from a district: the classes'
  // own free days are what there is to say.
  const bare = !!data && !license && !data.seats && !data.pilot;
  const classes = useQuery(classesOptions(session, orgId)).data ?? [];
  const practice = useSchoolPractice(
    classes.map((klass) => klass.id),
    bare && org?.can?.includes("pilot.read") === true,
  );
  const free =
    practice.kind === "none" || practice.kind === "ended" ? null : practice;
  return (
    <section className={styles.settingsSection} aria-labelledby="license">
      <div className={styles.settingsHead}>
        <div>
          <h2 id="license">{bare ? "Practice and seats" : "License"}</h2>
          <p className={styles.quiet} hidden={bare}>
            {pilot
              ? pilotLeft(pilot)
              : license
                ? ended
                  ? `Ended ${formatLastDay(license.endsAt, zone)}`
                  : `${license.evaluation ? "Evaluation, through" : "Through"} ${formatLastDay(license.endsAt, zone)}`
                : "\u00a0"}
            {!pilot && license?.reference
              ? ` · Reference ${license.reference}`
              : ""}
          </p>
        </div>
      </div>
      {view.isError ? (
        <EmptyState
          title="Your license didn’t load"
          action={
            <Button variant="secondary" onClick={() => void view.refetch()}>
              Try again
            </Button>
          }
        />
      ) : (
        <div className={styles.licenseBody}>
          <section className={styles.licenseFacts}>
            {bare ? (
              <>
                <p>
                  {free
                    ? practiceWords(free)
                    : practice.kind === "ended"
                      ? "Practice is paused until the school has seats. Students’ work, grades and reports stay."
                      : "Practice is free for 30 days from your first class, then needs seats."}
                </p>
                {free?.kind === "start" &&
                  org?.can?.includes("pilot.manage") && (
                    <div>
                      <StartSchoolPractice classIds={free.classIds} />
                    </div>
                  )}
              </>
            ) : (
              <StatRow label="Seats">
                <StatTile label="in use" value={count(data?.used)} />
                <StatTile label="available" value={count(data?.available)} />
                <StatTile label="total" value={count(data?.seats)} />
              </StatRow>
            )}
            {data && data.waiting > 0 && !free && (
              <p className={styles.waitingNote}>
                <Badge tone="warning">
                  {count(data.waiting)}{" "}
                  {data.waiting === 1 ? "student needs" : "students need"} a
                  seat
                </Badge>{" "}
                <Link
                  to="/$"
                  params={{ _splat: orgPath(orgId, "students") }}
                  className={buttonClass("quiet")}
                >
                  See students
                </Link>
              </p>
            )}
          </section>
          {org?.can?.includes("license.request") && (
            <RequestSeats
              orgId={orgId}
              waiting={data?.waiting ?? 0}
              first={bare}
            />
          )}
        </div>
      )}
    </section>
  );
}

/** `/school/$org/license`: the license, a tab of its own for those who may
 * read it (features/spaces/tabs.ts). */
export function LicenseScreen() {
  const { org: orgId } = useParams({ strict: false }) as { org: string };
  return (
    <OrgFrame orgId={orgId} nav="license" title="License" narrow>
      {/* The screen's one h1 (its tab names it, so it isn't shown again). */}
      <PageHead title="License" />
      <div className={styles.settingsPage}>
        <LicenseSection orgId={orgId} />
      </div>
    </OrgFrame>
  );
}
