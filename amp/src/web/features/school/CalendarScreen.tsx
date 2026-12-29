import { reportError } from "../../lib/report-error";
import { useOpenSheet, useSheetNav } from "../../nav/sheet";
import { useScreenView } from "./view-store";
import { OrgFrame } from "./OrgFrame";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { ViewLink } from "./ViewLink";
import { useState } from "react";
import {
  divisionKinds,
  divisionLabels,
  formatDay,
  type DivisionKind,
} from "../../../schools/calendar";
import type { SessionResource } from "../../../schools/setup-contracts";
import type { GradingKind } from "../../../schools/contracts";
import { useLoggedError } from "../../feedback";
import { Button, buttonClass } from "../../ui/Button";
import { DatePicker } from "../../ui/DatePicker";
import { EmptyState } from "../../ui/EmptyState";
import { Segmented } from "../../ui/Segmented";
import { Sheet } from "../../ui/Sheet";
import { Toast } from "../../ui/Toast";
import {
  calendarOptions,
  currentSession,
  orgOptions,
  refreshSchool,
  school,
  schoolGradingOptions,
} from "./api";
import { FormNote, PageHead } from "./parts";
import { orgPath } from "./paths";
import { overSchools } from "./school-names";
import { YearRibbon } from "./YearRibbon";
import {
  gradingChoices,
  gradingWords,
  todayIn,
  yearAfter,
  yearOf,
} from "../school-year/model";
import styles from "./School.module.css";

/** The term choice of a small class: None is the whole year, no terms. */
const TERM_CHOICES = gradingChoices;

/** Changing one session's dates (the year, a term): a sheet of two days. */
export function EditSheet({
  orgId,
  period: entry,
  onClose,
}: {
  orgId: string;
  /** The year or term whose dates change. */
  period: SessionResource;
  onClose: () => void;
}) {
  const session = currentSession();
  const [startsOn, setStartsOn] = useState(entry.startsOn);
  const [endsOn, setEndsOn] = useState(entry.endsOn);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useLoggedError(error);
  const backwards = endsOn < startsOn;
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={entry.name}
      description={entry.kind === "year" ? "The whole school year" : undefined}
    >
      <div className={styles.sheetForm}>
        <DatePicker label="First day" value={startsOn} onChange={setStartsOn} />
        <DatePicker
          label="Last day"
          value={endsOn}
          onChange={setEndsOn}
          error={backwards ? "The last day has to be after the first." : ""}
        />
        <FormNote error={error} />
        <Button
          variant="primary"
          className={styles.sheetAction}
          aria-busy={busy}
          disabled={busy || backwards}
          onClick={() => {
            setBusy(true);
            setError("");
            void school
              .updateSession(session, orgId, entry.id, { startsOn, endsOn })
              .then(() => refreshSchool(session))
              .then(onClose)
              .catch((failure) => {
                setError(
                  reportError(failure, {
                    doing: "save those dates",
                    fallback: "Those dates didn’t save. Try again.",
                  }),
                );
                setBusy(false);
              });
          }}
        >
          Save dates
        </Button>
      </div>
    </Sheet>
  );
}

/** The school year and its terms: the dates, the kind of term, the year as a
 * bar, and each term's dates. The school's Calendar screen shows it whole;
 * a family's or a lone class's Settings shows it as one compact section
 * (docs/design/ia.md), so a small place never opens a school-level page. */
export function YearCalendar({
  orgId,
  compact = false,
  section = false,
  grading,
}: {
  orgId: string;
  compact?: boolean;
  /** In a small class's Settings, the class's own term choice drives the
   * picker: None (the whole year) · Semesters · Trimesters · Quarters. */
  grading?: {
    value: GradingKind;
    onChange: (kind: GradingKind) => void;
    disabled?: boolean;
  };
  /** A section of the school's Settings: the year and every set of terms its
   * classes grade by, with nothing to choose (a class chooses its own). */
  section?: boolean;
}) {
  // The set of terms shown: this screen's view (view-store.ts). One
  // period's dates open in a sheet over it (nav/sheet.ts).
  const [shownView, setShownView] = useScreenView<{ view: string }>();
  const sheets = useSheetNav();
  const openSheet = useOpenSheet();
  const session = currentSession();
  const org = useQuery(orgOptions(session, orgId)).data;
  const calendar = useQuery(calendarOptions(session, orgId));
  const sessions = calendar.data ?? [];
  const year = yearOf(sessions, todayIn(org?.timezone));
  const next = yearAfter(sessions, year);
  const kinds = divisionKinds.filter((kind) =>
    sessions.some(
      (entry) => entry.kind === kind && entry.parentId === year?.id,
    ),
  );
  const asked = divisionKinds.find((kind) => kind === shownView.view);
  const shown: DivisionKind | null = grading
    ? divisionKinds.includes(grading.value as DivisionKind)
      ? (grading.value as DivisionKind)
      : null
    : (asked ?? kinds[0] ?? null);
  const parts = sessions.filter(
    (entry) => entry.kind === shown && entry.parentId === year?.id,
  );
  const canEdit = org?.can?.includes("calendar.write") === true;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useLoggedError(error);
  const editing = sessions.find((entry) => openSheet === `edit:${entry.id}`);
  const pick = (kind: DivisionKind) => {
    setShownView({ view: kind });
    if (kinds.includes(kind) || !canEdit) return;
    setBusy(true);
    setError("");
    void school
      .addDivision(session, orgId, kind)
      .then(() => refreshSchool(session))
      .catch((failure) =>
        setError(
          reportError(failure, {
            doing: "save those terms",
            fallback: "Those terms didn’t save. Try again.",
          }),
        ),
      )
      .finally(() => setBusy(false));
  };
  const changeDates =
    canEdit && year ? (
      <Button
        variant={compact ? "quiet" : "secondary"}
        onClick={() => sheets.show(`edit:${year.id}`)}
      >
        {compact ? "Change dates" : "Change year dates"}
      </Button>
    ) : null;
  const body = calendar.isError ? (
    <EmptyState
      title="The calendar didn’t load"
      action={
        <Button variant="secondary" onClick={() => void calendar.refetch()}>
          Try again
        </Button>
      }
    />
  ) : !year ? (
    calendar.isPending ? null : overSchools(org) ? (
      <EmptyState
        title="Each school keeps its own year"
        action={
          <Link
            to="/$"
            params={{ _splat: orgPath(orgId) }}
            className={buttonClass("secondary")}
          >
            See schools
          </Link>
        }
      >
        Its dates, terms and grading periods are in that school’s Settings.
      </EmptyState>
    ) : (
      <EmptyState title="No school year yet">
        A default year appears when the first class is added.
      </EmptyState>
    )
  ) : (
    <div className={styles.calendarBody} data-compact={compact || undefined}>
      <div className={styles.calendarControl}>
        {grading ? (
          <Segmented
            label="Terms"
            compact
            dense
            disabled={grading.disabled}
            value={grading.value}
            onChange={(kind) => grading.onChange(kind as GradingKind)}
            options={TERM_CHOICES.map((kind) => ({
              value: kind,
              label: kind === "year" ? "None" : divisionLabels[kind].plural,
            }))}
          />
        ) : (
          <Segmented
            label="Terms"
            compact
            dense={compact}
            disabled={busy || (compact && !canEdit)}
            value={shown}
            onChange={pick}
            options={divisionKinds.map((kind) => ({
              value: kind,
              label: divisionLabels[kind].plural,
            }))}
          />
        )}
        {!compact && (
          <p className={styles.fieldHelp}>
            Each class chooses which of these it grades by.
          </p>
        )}
      </div>
      <YearRibbon
        startsOn={year.startsOn}
        endsOn={year.endsOn}
        division={shown}
        sessions={parts.length ? parts : undefined}
        list={!parts.length && !!shown}
      />
      {parts.length > 0 && !!shown && (
        <ul className={styles.sessionList}>
          {parts.map((part) => (
            <li key={part.id}>
              <span>
                <strong>{part.name}</strong>
                <span className={styles.quiet}>
                  {formatDay(part.startsOn, false)} to{" "}
                  {formatDay(part.endsOn, false)}
                </span>
              </span>
              {canEdit && !part.inherited && (
                <Button
                  variant="quiet"
                  onClick={() => sheets.show(`edit:${part.id}`)}
                >
                  Edit
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <FormNote error={error} />
    </div>
  );
  if (section)
    return (
      <section className={styles.settingsSection} aria-labelledby="school-year">
        <div className={styles.settingsHead}>
          <div>
            <h2 id="school-year">School year and terms</h2>
            {/* A district has none of its own: what is below says so. */}
            {(year || !overSchools(org)) && (
              <p className={styles.quiet}>
                {year
                  ? `${year.name}, ${formatDay(year.startsOn)} to ${formatDay(year.endsOn)}`
                  : "\u00a0"}
              </p>
            )}
          </div>
          {canEdit && year && (
            <div className={styles.settingsActions}>
              {!next && org?.can?.includes("year.rollover") && (
                <Link
                  to="/$"
                  params={{ _splat: orgPath(orgId, "year") }}
                  className={buttonClass("quiet")}
                >
                  Start next year
                </Link>
              )}
              {changeDates}
            </div>
          )}
        </div>
        {calendar.isError || !year ? (
          body
        ) : (
          <div className={styles.calendarBody}>
            {/* The choice first: what it draws below changes height, and the
                control under a finger never moves. */}
            <SchoolGradingPicker orgId={orgId} />
            {kinds.length === 0 ? (
              <>
                <YearRibbon
                  startsOn={year.startsOn}
                  endsOn={year.endsOn}
                  division={null}
                  list={false}
                />
                <p className={styles.quiet}>
                  No terms: classes grade the whole year.
                </p>
              </>
            ) : (
              kinds.map((kind) => {
                const terms = sessions.filter(
                  (entry) => entry.kind === kind && entry.parentId === year.id,
                );
                return (
                  <div key={kind} className={styles.termSet}>
                    {/* Named only where there are several sets. */}
                    {kinds.length > 1 && <h3>{divisionLabels[kind].plural}</h3>}
                    <YearRibbon
                      startsOn={year.startsOn}
                      endsOn={year.endsOn}
                      division={kind}
                      sessions={terms}
                      list={false}
                    />
                    <ul className={styles.sessionList}>
                      {terms.map((part) => (
                        <li key={part.id}>
                          <span>
                            <strong>{part.name}</strong>
                            <span className={styles.quiet}>
                              {formatDay(part.startsOn, false)} to{" "}
                              {formatDay(part.endsOn, false)}
                            </span>
                          </span>
                          {canEdit && !part.inherited && (
                            <Button
                              variant="quiet"
                              onClick={() => sheets.show(`edit:${part.id}`)}
                            >
                              Edit
                            </Button>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })
            )}
          </div>
        )}
        {/* Set up ahead of time: said to be next year's, never this one's. */}
        {next && (
          <div className={styles.settingsHead}>
            <div>
              <h3>Next year is set up</h3>
              <p className={styles.quiet}>
                {next.name}, {formatDay(next.startsOn)} to{" "}
                {formatDay(next.endsOn)}
              </p>
            </div>
            <div className={styles.settingsActions}>
              <ViewLink
                to={orgPath(orgId, "classes")}
                view={{ year: next.id }}
                className={buttonClass("quiet")}
              >
                See its classes
              </ViewLink>
              {canEdit && !next.inherited && (
                <Button
                  variant="secondary"
                  onClick={() => sheets.show(`edit:${next.id}`)}
                >
                  Change its dates
                </Button>
              )}
            </div>
          </div>
        )}
        {editing && (
          <EditSheet
            key={editing.id}
            orgId={orgId}
            period={editing}
            onClose={() => sheets.close(`edit:${editing.id}`)}
          />
        )}
      </section>
    );
  const sheet = editing && (
    <EditSheet
      key={editing.id}
      orgId={orgId}
      period={editing}
      onClose={() => sheets.close(`edit:${editing.id}`)}
    />
  );
  if (compact)
    return (
      <section className={styles.yearSection} aria-labelledby="school-year">
        <div className={styles.yearHead}>
          <div>
            <h2 id="school-year">School year</h2>
            <p className={styles.quiet}>
              {year
                ? `${formatDay(year.startsOn)} to ${formatDay(year.endsOn)}`
                : "\u00a0"}
            </p>
          </div>
          {changeDates}
        </div>
        {body}
        {sheet}
      </section>
    );
  return (
    <>
      <PageHead
        title="Calendar"
        detail={
          year
            ? `${formatDay(year.startsOn)} to ${formatDay(year.endsOn)}`
            : " "
        }
        action={
          canEdit && year ? (
            <>
              {org?.can?.includes("year.rollover") && (
                <Link
                  to="/$"
                  params={{ _splat: orgPath(orgId, "year") }}
                  className={buttonClass("secondary")}
                >
                  Start next year
                </Link>
              )}
              {changeDates}
            </>
          ) : undefined
        }
      />
      {body}
      {sheet}
    </>
  );
}

/** The old Calendar address: the year now lives in Settings, the school's or,
 * for a family or a lone class, the class's (docs/design/ia.md). */
export function CalendarScreen() {
  const { org: orgId } = useParams({ strict: false }) as { org: string };
  const session = currentSession();
  const org = useQuery(orgOptions(session, orgId)).data;
  if (!org) return null;
  // A school's year and terms are its Calendar tab. A family's open in its
  // class's Settings from the route's guard (familyEquivalent); a one-class
  // school's links go there directly, and its old Calendar address shows
  // the same year here, in place, never a redirect from render.
  return (
    <OrgFrame orgId={orgId} nav="calendar" title="Calendar" narrow>
      {/* The screen's one h1 (its tab names it, so it isn't shown again). */}
      <PageHead title="Calendar" />
      <div className={styles.settingsPage}>
        <YearCalendar orgId={orgId} section />
      </div>
    </OrgFrame>
  );
}

/** The school's grading periods, set once for every class, beside its year
 * and terms (schools/grading-default.ts). A class follows them unless one is
 * set differently; when any is, a count leads to those classes. */
function SchoolGradingPicker({ orgId }: { orgId: string }) {
  const session = currentSession();
  const org = useQuery(orgOptions(session, orgId)).data;
  const grading = useQuery(schoolGradingOptions(session, orgId));
  const [error, setError] = useState("");
  const canEdit = org?.can?.includes("calendar.write") === true;
  const data = grading.data;
  if (!data) return null;
  const choose = (kind: GradingKind) => {
    if (kind === "custom" || kind === data.kind) return;
    void school
      .setSchoolGrading(session, orgId, kind)
      .then(() => refreshSchool(session))
      .catch((failure: unknown) => {
        console.error("The school's grading periods didn't save", failure);
        setError("That change didn’t save. Try again.");
      });
  };
  return (
    <div className={styles.field} data-school-grading="">
      <span className={styles.fieldLabel}>Grading periods</span>
      <Segmented<GradingKind>
        label="Grading periods"
        compact
        dense
        disabled={!canEdit}
        value={data.kind}
        onChange={choose}
        options={(["year", "semester", "trimester", "quarter"] as const).map(
          (value) => ({ value, label: gradingWords(value) }),
        )}
      />
      {data.own > 0 && (
        <p className={styles.fieldHelp}>
          <ViewLink to={orgPath(orgId, "classes")} view={{ periods: "own" }}>
            {data.own === 1
              ? "1 class uses its own periods"
              : `${data.own} classes use their own periods`}
          </ViewLink>
        </p>
      )}
      <Toast message={error} onDismiss={() => setError("")} />
    </div>
  );
}

/** A grading choice in words (school-year/model.ts). */
export { gradingWords };
