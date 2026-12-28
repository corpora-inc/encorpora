import { useState, type FormEvent } from "react";
import {
  CHILD_NAME_MAX,
  childNameProblem,
} from "../../../learning/nickname";
import { reportError } from "../../lib/report-error";
import { useSession } from "../../lib/session";
import { Button } from "../../ui/Button";
import { Form } from "../../ui/Form";
import { Sheet } from "../../ui/Sheet";
import { TextField } from "../../ui/TextField";
import { useRenameKid } from "../onboarding/setup/kids-api";
import type { FamilyChild } from "./api";
import styles from "./Family.module.css";

/**
 * A name for a child who still goes by their number ("Child 1"), over
 * Today: setup never insists on one, so Today is where a parent first
 * misses it. The same save as setup's field and the child's own settings.
 */
export function NameChildSheet({
  child,
  open,
  onOpenChange,
}: {
  child: FamilyChild | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Sheet
      open={open && !!child}
      onOpenChange={onOpenChange}
      title="Add a name"
    >
      {open && child && (
        <NameForm
          key={child.id}
          child={child}
          onDone={() => onOpenChange(false)}
        />
      )}
    </Sheet>
  );
}

function NameForm({
  child,
  onDone,
}: {
  child: FamilyChild;
  onDone: () => void;
}) {
  const rename = useRenameKid(useSession());
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim() || rename.isPending) return;
    const problem = childNameProblem(name);
    if (problem) return setError(problem);
    rename.mutate(
      { id: child.id, name },
      {
        onSuccess: onDone,
        onError: (failure) =>
          setError(
            reportError(failure, {
              doing: "save the name",
              fallback: "That name didn’t save. Try again.",
            }),
          ),
      },
    );
  };
  return (
    <Form
      className={styles.addChildren}
      onSubmit={save}
      data-name-child={child.id}
    >
      <TextField
        label="First name or nickname"
        value={name}
        maxLength={CHILD_NAME_MAX}
        autoComplete="off"
        autoFocus
        error={error || undefined}
        onChange={(event) => {
          setName(event.target.value);
          setError("");
        }}
      />
      <div className={styles.formActions}>
        <Button
          type="submit"
          variant="primary"
          aria-busy={rename.isPending || undefined}
          disabled={!name.trim() || rename.isPending}
        >
          Save
        </Button>
      </div>
    </Form>
  );
}
