import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Toast } from "../../../ui/Toast";
import { useStaffSession } from "../classes/api";
import { WeeklyTarget } from "../classes/GradebookScreen";
import {
  failureMessage,
  gradebookOptions,
  useSetTarget,
} from "../classes/teacher-api";
import styles from "../School.module.css";
import rows from "./Experience.module.css";
import { SettingMeta } from "./SettingMeta";

/** A class's weekly target in its Settings: its own number, or its school's
 * until it has one. Grades and Time count against it. */
export function ClassTargetSection({
  orgId,
  classId,
}: {
  orgId: string;
  classId: string;
}) {
  const session = useStaffSession();
  const place = { org: orgId, class: classId };
  const book = useQuery(gradebookOptions(session, place, undefined)).data;
  const save = useSetTarget(session, place);
  const [error, setError] = useState("");
  const fixed = !book?.canEdit || book.targetLocked;
  const school = book?.inheritedTargetMinutes ?? null;
  return (
    <section className={styles.settingsSection} aria-labelledby="practice">
      <h2 id="practice">Practice</h2>
      <div className={rows.rows}>
        <section className={rows.row} aria-labelledby="setting-target">
          <div className={rows.rowText}>
            <h2 id="setting-target">Weekly target</h2>
            <p>Minutes for each student. Suggested grades count it too.</p>
          </div>
          <div className={`${rows.rowControl} ${rows.beside}`}>
            {/* The control's height is held while its number loads. */}
            <div className={rows.target}>
              {book &&
                (fixed ? (
                  <p className={rows.readOnly}>
                    {book.weeklyTargetMinutes ?? 0} min a week
                  </p>
                ) : (
                  <WeeklyTarget
                    place={place}
                    book={book}
                    onError={setError}
                    hideLabel
                  />
                ))}
            </div>
            <SettingMeta
              scope="class"
              own={book?.targetOwn ?? false}
              setBy={null}
              lockedAbove={book?.targetLocked ? "your school" : null}
              disabled={save.isPending}
              reset={
                book &&
                !fixed &&
                book.targetOwn &&
                school !== null &&
                school !== book.weeklyTargetMinutes
                  ? {
                      label: `Use the school’s: ${school} min`,
                      onClick: () =>
                        save.mutate(null, {
                          onError: (failure) =>
                            setError(
                              failureMessage(
                                failure,
                                "The weekly target didn’t save. Check your connection and try again.",
                              ),
                            ),
                        }),
                    }
                  : undefined
              }
            />
          </div>
        </section>
      </div>
      <Toast message={error} onDismiss={() => setError("")} />
    </section>
  );
}
