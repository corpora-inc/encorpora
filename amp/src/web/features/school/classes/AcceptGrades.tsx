import { useState } from "react";
import type {
  FinalGradeChange,
  GradeRow,
} from "../../../../schools/teacher-contracts";
import { useSession } from "../../../lib/session";
import { Button } from "../../../ui/Button";
import { Dialog } from "../../../ui/Dialog";
import { Segmented } from "../../../ui/Segmented";
import type { ClassHost } from "./host";
import { failureMessage, useSaveFinals, type Place } from "./teacher-api";
import styles from "./Teacher.module.css";

type Form = "letter" | "number";
/** The middle of a row's suggested range, as a letter or a number. */
const middle = ({ suggestion: { low, high, letter } }: GradeRow, form: Form) =>
  low === null || high === null || !letter
    ? null
    : form === "letter"
      ? letter
      : String(Math.round((low + high) / 2));
/** Numbers for a teacher who has been typing numbers. */
const usual = (rows: readonly GradeRow[]): Form => {
  const typed = rows.flatMap((row) => row.final ?? []);
  const numbers = typed.filter((value) => /^\d+(\.\d+)?%?$/.test(value));
  return numbers.length * 2 > typed.length ? "number" : "letter";
};

/**
 * Every blank final grade in one step: each takes the middle of its suggested
 * range, and the teacher then changes the few they see differently. A grade
 * already entered is never touched, here or on the server. Until the page is
 * left, the same place takes the step back; a grade saved since stays, the
 * same letter too: what is undone is that save (`revision`), not a value. While
 * a server from before revisions answers, neither step is offered.
 */
export function AcceptGrades({
  place,
  term,
  rows,
  words,
  onMessage,
  onError,
}: {
  place: Place;
  term: string;
  rows: readonly GradeRow[];
  words: ClassHost["words"];
  onMessage: (message: string) => void;
  onError: (message: string) => void;
}) {
  const save = useSaveFinals(useSession(), place);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Form>("letter");
  const [accepted, setAccepted] = useState<
    readonly { student: string; revision: string }[]
  >([]);
  const blank = rows.filter((row) => !row.final);
  const changes = blank.flatMap((row): FinalGradeChange[] => {
    const to = middle(row, form);
    return to && row.revision !== undefined
      ? [{ student: row.id, revision: row.revision, to }]
      : [];
  });
  const saves = new Map(rows.map((row) => [row.id, row.revision]));
  const undo = accepted.filter(
    ({ student, revision }) => saves.get(student) === revision,
  );
  const grades = (n: number) => `${n} final ${n === 1 ? "grade" : "grades"}`;
  const people = (n: number) =>
    `${n} ${n === 1 ? words.learner : words.learners}`;
  // Offered as the page opens, it keeps its place: typing the last grades
  // moves nothing under the teacher's hand.
  const [offered] = useState(changes.length > 1);
  const without = blank.length - changes.length;
  const entered = rows.length - blank.length;
  const example = blank.find((row) => middle(row, form));
  const send = (
    list: readonly FinalGradeChange[],
    done: (changed: typeof accepted) => void,
    failed: string,
  ) =>
    save.mutate(
      { term, changes: list },
      {
        onSuccess: ({ changed }) => done(changed),
        onError: (error) => onError(failureMessage(error, failed)),
        onSettled: () => setOpen(false),
      },
    );
  if (rows.some((row) => row.revision === undefined)) return null;
  if (undo.length)
    return (
      <Button
        variant="quiet"
        aria-busy={save.isPending || undefined}
        disabled={save.isPending}
        onClick={() =>
          send(
            undo.map((save) => ({ ...save, to: null })),
            (changed) => {
              setAccepted([]);
              onMessage(`${grades(changed.length)} cleared.`);
            },
            "Those grades didn’t clear. Check your connection and try again.",
          )
        }
      >
        Undo {undo.length} accepted
      </Button>
    );
  if (!offered) return null;
  return (
    <>
      <Button
        variant="secondary"
        disabled={!changes.length}
        onClick={() => {
          setForm(usual(rows));
          setOpen(true);
        }}
      >
        Accept suggested grades
      </Button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next && !save.isPending) setOpen(false);
        }}
        title={`Set ${grades(changes.length)}?`}
      >
        <div className={styles.dialog}>
          <Segmented<Form>
            label="Grades as"
            compact
            disabled={save.isPending}
            value={form}
            options={[
              { value: "letter", label: "Letters" },
              { value: "number", label: "Numbers" },
            ]}
            onChange={setForm}
          />
          <p>
            Each is the middle of the suggested range.
            {example &&
              ` ${example.first}’s ${example.suggestion.low}–${example.suggestion.high} becomes ${middle(example, form)}.`}{" "}
            You can change any of them after.
          </p>
          {(entered > 0 || without > 0) && (
            <p>
              {entered > 0 &&
                `The ${entered === 1 ? "one" : entered} you’ve entered ${entered === 1 ? "stays" : "stay"} as ${entered === 1 ? "it is" : "they are"}. `}
              {without > 0 &&
                `${people(without)} without enough work ${without === 1 ? "stays" : "stay"} blank.`}
            </p>
          )}
          <div className={styles.dialogActions}>
            <Button
              variant="secondary"
              disabled={save.isPending}
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              aria-busy={save.isPending || undefined}
              disabled={save.isPending}
              onClick={() =>
                send(
                  changes,
                  (changed) => {
                    setAccepted(changed);
                    onMessage(`${grades(changed.length)} set.`);
                  },
                  "Those grades didn’t save. Check your connection and try again.",
                )
              }
            >
              Set {grades(changes.length)}
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}
