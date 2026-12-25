import type { ReactNode } from "react";
import { Chips } from "../../../ui/Chips";
import styles from "./Experience.module.css";

/**
 * Who in a class is left off something (standings, rewards): a row of its
 * settings like any other, what it does on the left and the students' names
 * in the controls' column beside it, or under it on a narrow screen. One
 * press leaves one student off, or puts them back.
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
      {students.length ? (
        <Chips
          label={label}
          disabled={disabled}
          options={students.map((student) => ({
            value: student.id,
            label: student.name,
          }))}
          value={students
            .filter((student) => student.leftOff)
            .map((student) => student.id)}
          onChange={(next) => {
            const changed = students.find(
              (student) => student.leftOff !== next.includes(student.id),
            );
            if (changed)
              onChange({ id: changed.id, leftOff: !changed.leftOff });
          }}
        />
      ) : (
        <p className={styles.none}>{none}</p>
      )}
    </section>
  );
}
