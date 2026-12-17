import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import type { RosterSource } from "../../../schools/setup-contracts";
import type { SourceResult } from "../../../schools/sources/rows";
import { useLoggedError } from "../../feedback";
import { reportError } from "../../lib/report-error";
import { Button } from "../../ui/Button";
import { classroomApi, classroomStatusOptions, currentSession } from "./api";
import styles from "./ClassroomImport.module.css";

/** Where Google's answer lands: `…/import/google-declined` and the like. */
const returned: Record<string, string> = {
  "google-declined": "Google Classroom access wasn’t granted.",
  "google-scopes":
    "AMP needs all three read-only permissions to list your courses and students. Leave them ticked.",
  "google-failed": "Google Classroom couldn’t be connected. Try again.",
};

/** Import one Google Classroom course as a roster: connect, pick a course, and
 * hand its students to the same review as a file. Shown only when the import
 * is on and the person may use it here. */
export function ClassroomImport({
  orgId,
  classId,
  returnedAs,
  onLoaded,
}: {
  orgId: string;
  classId?: string;
  /** The address's last part, on the way back from Google. */
  returnedAs?: string;
  onLoaded: (loaded: {
    source: RosterSource;
    fileName: string;
    result: SourceResult;
  }) => Promise<void>;
}) {
  const session = currentSession();
  const status = useQuery(classroomStatusOptions(session, orgId, classId));
  const [courses, setCourses] = useState<{ id: string; name: string }[] | null>(
    null,
  );
  const [picked, setPicked] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(returned[returnedAs ?? ""] ?? "");
  useLoggedError(error);
  // Back from Google, the panel is what they came for, and on a phone it is
  // below the fold.
  const panel = useRef<HTMLElement>(null);
  const enabled = !!status.data?.enabled;
  const back = !!returnedAs?.startsWith("google-");
  useEffect(() => {
    if (enabled && back) panel.current?.scrollIntoView({ block: "center" });
  }, [enabled, back]);
  if (!status.data?.enabled) return null;
  const attempt = async (work: () => Promise<void>, message: string) => {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (failure) {
      // Google's access is read once, then gone: after a failure the panel
      // goes back to the button that gets it again.
      reportError(failure, "import from Google Classroom");
      setError(message);
      setCourses(null);
      setPicked("");
      await status.refetch();
    } finally {
      setBusy(false);
    }
  };
  const connect = () =>
    attempt(async () => {
      const { url } = await classroomApi.authorize(session, orgId, classId);
      window.location.assign(url);
    }, "Google Classroom couldn’t be reached. Try again.");
  const load = () =>
    attempt(
      async () =>
        setCourses(await classroomApi.courses(session, orgId, classId)),
      "Your courses couldn’t be loaded. Try again.",
    );
  const preview = () =>
    attempt(async () => {
      const found = await classroomApi.students(
        session,
        orgId,
        picked,
        classId,
      );
      await onLoaded({
        source: found.source as RosterSource,
        fileName: found.courseName,
        result: {
          rows: found.rows,
          issues: found.issues,
          skipped: found.skipped,
          inactive: found.inactive,
        },
      });
      void status.refetch();
    }, "That course’s students couldn’t be loaded. Try again.");
  const authorized = status.data.authorized;
  return (
    <section ref={panel} className={styles.panel} aria-label="Google Classroom">
      <h2>Google Classroom</h2>
      {courses === null ? (
        <>
          <p>Students from one of your courses. AMP only reads them.</p>
          {authorized ? (
            <Button
              variant="secondary"
              aria-busy={busy}
              disabled={busy}
              onClick={() => void load()}
            >
              Choose a course
            </Button>
          ) : (
            <Button
              variant="secondary"
              aria-busy={busy}
              disabled={busy}
              onClick={() => void connect()}
            >
              Import from Google Classroom
            </Button>
          )}
        </>
      ) : courses.length === 0 ? (
        <p>You teach no active Google Classroom courses.</p>
      ) : (
        <>
          <ul className={styles.courses} aria-label="Your courses">
            {courses.map((course) => (
              <li key={course.id}>
                <button
                  type="button"
                  className={styles.course}
                  aria-pressed={picked === course.id}
                  onClick={() => setPicked(course.id)}
                >
                  {course.name || "Untitled course"}
                </button>
              </li>
            ))}
          </ul>
          <Button
            variant="primary"
            aria-busy={busy}
            disabled={busy || !picked}
            onClick={() => void preview()}
          >
            Preview changes
          </Button>
        </>
      )}
      <p className={styles.error} role={error ? "alert" : undefined}>
        {error}
      </p>
    </section>
  );
}
