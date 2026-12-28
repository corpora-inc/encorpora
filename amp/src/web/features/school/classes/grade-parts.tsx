import { useSession } from "../../../lib/session";
import { useEffect, useRef, useState } from "react";
import type { SuggestionResource } from "../../../../schools/teacher-contracts";
import { failureMessage, useSaveFinal, type Place } from "./teacher-api";
import { CellField } from "../../../ui/CellField";
import styles from "./Teacher.module.css";

export function Suggested({ suggestion }: { suggestion: SuggestionResource }) {
  // One child alone, or a class of one with no target: nothing to measure a
  // letter against, so its facts stand without one.
  if (suggestion.status === "facts-only")
    return (
      <span
        className={styles.notEnough}
        title="With no one to compare with and no weekly target, AMP shows the facts without a letter."
      >
        Facts only, no letter
      </span>
    );
  if (suggestion.status !== "ready")
    return <span className={styles.notEnough}>Not enough work yet</span>;
  return (
    <span className={styles.suggested}>
      <strong>{suggestion.letters}</strong>, {suggestion.low}–{suggestion.high}
    </span>
  );
}

/** A blank on a gradebook line. Whatever form the school uses, it saves on blur
 * with a quiet check beside it, and nothing around it moves. */
export function FinalField({
  place,
  student,
  term,
  final,
  editable,
  onError,
  onSaved,
}: {
  place: Place;
  student: { id: string; name: string; first: string };
  term: string;
  final: string | null;
  editable: boolean;
  onError: (message: string) => void;
  onSaved: (message: string) => void;
}) {
  const session = useSession();
  const save = useSaveFinal(session, place);
  const [draft, setDraft] = useState(final ?? "");
  const [state, setState] = useState<"idle" | "saved" | "failed">("idle");
  const editing = useRef(false);
  /** Typed in and not saved yet: the same grade typed again is saved too, so
   * it is the teacher's own from then on. It stays until a save succeeds,
   * Escape takes it back or another value arrives, so leaving the field again
   * after a failure tries again. */
  const typed = useRef(false);
  /** The value on its way to the server, untouched since it was sent. */
  const sending = useRef<string | null>(null);
  /** The last try failed, and the screen says so. */
  const failed = useRef(false);
  const fade = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(fade.current), []);
  // A new value from elsewhere (its sheet, a refetch), unless they're typing. A
  // failed save leaves the value as it was, so the typing stays to try again.
  useEffect(() => {
    if (editing.current) return;
    typed.current = false;
    setDraft(final ?? "");
  }, [final]);
  if (!editable)
    return <span className={styles.finalFrozen}>{final || "—"}</span>;
  const commit = () => {
    editing.current = false;
    const value = draft.trim();
    if (value !== draft) setDraft(value);
    const again = typed.current && value !== "";
    if (value === (final ?? "") && !again) return;
    if (sending.current === value) return;
    sending.current = value;
    save.mutate(
      { student: student.id, term, value },
      {
        onSuccess: () => {
          // Typed again while it was on its way: that is still to save.
          if (sending.current === value) typed.current = false;
          sending.current = null;
          // A failure said before this try is over.
          if (failed.current) onError("");
          failed.current = false;
          setState("saved");
          onSaved(`Saved ${student.first}’s final grade.`);
          clearTimeout(fade.current);
          fade.current = setTimeout(() => setState("idle"), 1800);
        },
        onError: (error) => {
          sending.current = null;
          failed.current = true;
          setState("failed");
          onError(
            `${student.first}’s final grade didn’t save. ${failureMessage(
              error,
              "Check your connection, then leave the field again to retry.",
            )}`,
          );
        },
      },
    );
  };
  return (
    <span className={styles.finalCell} data-state={state}>
      <CellField
        className={styles.finalInput}
        value={draft}
        maxLength={24}
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="next"
        aria-label={`Final grade for ${student.name}`}
        aria-invalid={state === "failed" || undefined}
        onFocus={() => {
          editing.current = true;
        }}
        // An A typed over an A is input, though never a change.
        onInput={() => {
          typed.current = true;
          sending.current = null;
        }}
        onChange={(event) => {
          setDraft(event.target.value);
          if (state !== "idle") setState("idle");
        }}
        onKeyDown={(event) => {
          // Escape takes the edit back, then the grid moves focus to the cell.
          if (event.key !== "Escape") return;
          typed.current = false;
          setDraft(final ?? "");
          if (state === "failed") setState("idle");
        }}
        onBlur={commit}
      />
      <svg className={styles.finalMark} viewBox="0 0 16 16" aria-hidden="true">
        <path d="m3.5 8.5 3 3 6-7" />
      </svg>
    </span>
  );
}
