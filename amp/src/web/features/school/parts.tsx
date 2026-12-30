import { createContext, useContext, useId, type ReactNode } from "react";
import { Badge } from "../../ui/Badge";
import { ScreenTitle, useNamedByTab } from "../../ui/ScreenTitle";
import { TileChoice } from "../../ui/TileChoice";
import styles from "./School.module.css";

/** Whether the frame shows sub-tabs above the screen. They already say where
 * you are, so a screen's title is not shown again under them. */
export const SubTabsShown = createContext(false);

/** A screen's title and its one line, with its main action beside them.
 * When sub-tabs or the open tab already say the title, it is for screen
 * readers only, and the line and action are the first thing on the page. */
export function PageHead({
  title,
  detail,
  action,
  own = false,
}: {
  title: string;
  /** A screen of its own under a view (the new year, under Calendar): no
   * tab says its title, so it is shown. */
  own?: boolean;
  detail?: ReactNode;
  action?: ReactNode;
}) {
  const tabbed = useContext(SubTabsShown);
  const said = useNamedByTab(title);
  const named = !own && (tabbed || said);
  if (named && !detail && action === undefined)
    return <ScreenTitle named>{title}</ScreenTitle>;
  return (
    <div className={styles.pageHead} data-tabbed={named ? "" : undefined}>
      <div className={styles.pageTitle}>
        <ScreenTitle named={named}>{title}</ScreenTitle>
        {!!detail && <p>{detail}</p>}
      </div>
      {action !== undefined && (
        <div className={styles.pageAction}>{action}</div>
      )}
    </div>
  );
}

/** The reserved line for what a form says back: an error next to its cause, or
 * a confirmation. It holds its height whether or not it has anything to say. */
export function FormNote({
  error,
  status,
}: {
  error?: string | null;
  status?: string | null;
}) {
  return (
    <p
      className={styles.note}
      data-tone={error ? "error" : "status"}
      role={error ? "alert" : "status"}
    >
      {error || status || ""}
    </p>
  );
}

export const gradeLabel = (grade: number | null | undefined) =>
  grade === null || grade === undefined
    ? "Not set"
    : grade === 0
      ? "K"
      : grade === 13
        ? "College"
        : String(grade);

/** Kindergarten through college-level, as the learning model has them. */
const GRADES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13] as const;
const gradeCell = (grade: number) =>
  grade === 0 ? "K" : grade === 13 ? "College" : String(grade);
const gradeName = (grade: number) =>
  grade === 0
    ? "Kindergarten"
    : grade === 13
      ? "College level"
      : `Grade ${grade}`;

/** Kindergarten to college, one tap each: a radio group drawn as a grid of
 * equal cells, five to a row, with College across two. Arrow keys move along
 * the grades. Where a grade is optional, tapping the chosen one clears it. */
export function GradePicker({
  value,
  onChange,
  label = "Grade",
  allowEmpty = true,
}: {
  value: number | null;
  onChange: (grade: number | null) => void;
  label?: string;
  allowEmpty?: boolean;
}) {
  const id = useId();
  return (
    <div className={styles.field}>
      <span className={styles.fieldLabel} id={id}>
        {label}
        {allowEmpty && <span className={styles.optional}> (optional)</span>}
      </span>
      {/* The shared tile grid; an optional grade clears with a second tap. */}
      <TileChoice
        labelledBy={id}
        tiles={GRADES.map((grade) => ({
          value: grade,
          label: gradeCell(grade),
          name: gradeName(grade),
          ...(grade === 13 ? { span: 2 as const } : {}),
        }))}
        value={value}
        onChange={onChange}
        columns={{ narrow: 5, wide: 7 }}
        clearable={allowEmpty}
      />
    </div>
  );
}

export const roleNames: Record<string, string> = {
  admin: "Admin",
  teacher: "Teacher",
  aide: "Aide",
  viewer: "Viewer",
};

/** A student's seat, said once wherever students are listed: Seated, nothing
 * while a teacher's practice covers them (or before it starts: `needed`
 * false), else Needs a seat. */
export function SeatBadge({
  student,
  needed = true,
}: {
  student: { seated: boolean; pilotCovered?: boolean };
  needed?: boolean;
}) {
  if (student.seated) return <Badge tone="success">Seated</Badge>;
  if (student.pilotCovered || !needed) return null;
  return <Badge tone="warning">Needs a seat</Badge>;
}
