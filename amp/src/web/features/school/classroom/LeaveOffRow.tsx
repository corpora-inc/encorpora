import { useState, type ReactNode } from "react";
import { Button } from "../../../ui/Button";
import { Chips } from "../../../ui/Chips";
import { Dialog } from "../../../ui/Dialog";
import styles from "./Experience.module.css";

/** Names that fit in the row itself: a home's, a tutor's group. */
const FEW = 6;

/**
 * Who in a class is left off something (standings, rewards): a row of its
 * settings like any other, what it does on the left and the students' names
 * in the controls' column beside it, or under it on a narrow screen. One
 * press leaves one student off, or puts them back. A class's many names stay
 * a tap away: its row says who is off.
 */
export function LeaveOffRow({
  id,
  title,
  label,
  none,
  students,
  disabled,
  onChange,
  children,
}: {
  id: string;
  title: string;
  /** Names the group of students for a screen reader. */
  label: string;
  /** Said where the class has no students yet. */
  none: string;
  students: readonly { id: string; name: string; leftOff: boolean }[];
  disabled: boolean;
  onChange: (change: { id: string; leftOff: boolean }) => void;
  /** What being left off means. */
  children: ReactNode;
}) {
  const [choosing, setChoosing] = useState(false);
  const off = students.filter((student) => student.leftOff);
  const chips = (
    <Chips
      label={label}
      disabled={disabled}
      options={students.map((student) => ({
        value: student.id,
        label: student.name,
      }))}
      value={off.map((student) => student.id)}
      onChange={(next) => {
        const changed = students.find(
          (student) => student.leftOff !== next.includes(student.id),
        );
        if (changed) onChange({ id: changed.id, leftOff: !changed.leftOff });
      }}
    />
  );
  return (
    <section
      className={styles.row}
      aria-labelledby={id}
      data-setting="left-off"
    >
      <div className={styles.rowText}>
        <h2 id={id}>{title}</h2>
        <p>{children}</p>
      </div>
      {students.length > FEW ? (
        <div className={styles.leftOff}>
          <p className={off.length ? undefined : styles.none}>
            {off.length
              ? off.map((student) => student.name).join(", ")
              : "No one"}
          </p>
          <Button variant="secondary" onClick={() => setChoosing(true)}>
            {disabled ? "See students" : "Choose students"}
          </Button>
          <Dialog open={choosing} onOpenChange={setChoosing} title={title}>
            {chips}
          </Dialog>
        </div>
      ) : students.length ? (
        chips
      ) : (
        <p className={styles.none}>{none}</p>
      )}
    </section>
  );
}
