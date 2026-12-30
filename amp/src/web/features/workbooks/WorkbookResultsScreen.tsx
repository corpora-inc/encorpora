import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams, useRouter } from "@tanstack/react-router";
import { closeTo } from "../../lib/return-to";
import { Sheet } from "../../ui/Sheet";
import { useWorkbookPaths } from "./paths";
import { useState } from "react";
import { invalidateAccount } from "../../lib/query";
import { useSession } from "../../lib/session";
import { MathText } from "../../MathText";
import { Button } from "../../ui/Button";
import { TextField } from "../../ui/TextField";
import { Toast } from "../../ui/Toast";
import type {
  WorkbookResultEntry,
  WorkbookResultRow,
} from "../../../workbook/contracts";
import { saveWorkbookResults, workbookResultsOptions } from "./api";
import { dateLabel, sectionNames, workbookMessage } from "./model";
import { WorkbookFrame, whose, type WorkbookLearner } from "./WorkbookFrame";
import { PageHeader } from "../../ui/PageHeader";
import styles from "./Workbooks.module.css";

type Draft = { answer?: string; mark?: "right" | "not-yet" };

export function WorkbookResultsScreen() {
  const { learnerId, workbookId } = useParams({ strict: false }) as {
    learnerId: string;
    workbookId: string;
  };
  return (
    <WorkbookFrame learnerId={learnerId}>
      {(learner) => <Results learner={learner} workbookId={workbookId} />}
    </WorkbookFrame>
  );
}

/** A workbook's results, as a sheet over the screen that lists the
 * learner's workbooks (useWorkbookPaths): a family child's page. Its own
 * address; ✕, Escape and the browser's Back close it to that screen. */
export function WorkbookResultsSheet({
  learner,
  workbookId,
}: {
  learner: WorkbookLearner;
  workbookId: string;
}) {
  const router = useRouter();
  const paths = useWorkbookPaths();
  const session = useSession();
  const data = useQuery(
    workbookResultsOptions(session, learner.id, workbookId),
  ).data;
  return (
    <Sheet
      open
      tall
      title={resultsTitle(data)}
      description={resultsLede(learner)}
      onOpenChange={(open) => {
        if (!open) closeTo(router, `/${paths.list(learner.id)}`);
      }}
      returnFocus={() => document.querySelector<HTMLElement>("main h1") ?? null}
    >
      <Results learner={learner} workbookId={workbookId} header={false} />
    </Sheet>
  );
}

const resultsTitle = (
  data: { workbook: { number: number; date: string } } | undefined,
) =>
  data
    ? `No. ${data.workbook.number} · ${dateLabel(data.workbook.date)}`
    : "Workbook results";
const resultsLede = (learner: WorkbookLearner) =>
  whose(learner).own
    ? "Type each answer, or mark it."
    : `Type ${learner.name}’s answers, or mark each one.`;

function Results({
  learner,
  workbookId,
  header = true,
}: {
  learner: WorkbookLearner;
  workbookId: string;
  /** In a sheet, the sheet's own title says it. */
  header?: boolean;
}) {
  const session = useSession();
  const client = useQueryClient();
  const results = useQuery(
    workbookResultsOptions(session, learner.id, workbookId),
  );
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const [message, setMessage] = useState("");
  const [rowError, setRowError] = useState<{ n: number; text: string } | null>(
    null,
  );
  const [saved, setSaved] = useState("");
  const entries = Object.entries(drafts).flatMap(
    ([key, draft]): WorkbookResultEntry[] => {
      const n = Number(key);
      if (draft.answer?.trim()) return [{ n, answer: draft.answer.trim() }];
      if (draft.mark) return [{ n, mark: draft.mark }];
      return [];
    },
  );
  const save = useMutation({
    mutationFn: () =>
      saveWorkbookResults(session, learner.id, workbookId, entries),
    onSuccess: (data) => {
      client.setQueryData(
        workbookResultsOptions(session, learner.id, workbookId).queryKey,
        data,
      );
      setDrafts({});
      setMessage("");
      setRowError(null);
      setSaved(
        data.recorded
          ? `${data.recorded} ${data.recorded === 1 ? "result" : "results"} saved. Progress is updated.`
          : "These results were already saved.",
      );
      // Progress, levels and practice read the same account store.
      void invalidateAccount(session.accountId);
    },
    onError: (error) => {
      const text = workbookMessage(
        error,
        "The results weren't saved. Try again.",
      );
      const n = Number(/problem (\d+)/i.exec(text)?.[1]);
      setRowError(Number.isFinite(n) && n > 0 ? { n, text } : null);
      setMessage(text);
    },
  });
  const set = (n: number, draft: Draft) => {
    setSaved("");
    setMessage("");
    if (rowError?.n === n) setRowError(null);
    setDrafts((current) => ({ ...current, [n]: draft }));
  };
  const data = results.data;
  const open = data?.rows.filter((row) => !row.recorded).length ?? 0;
  // The problems nothing is said about yet: mark the few missed, then these.
  const rest =
    data?.rows.filter(
      (row) =>
        !row.recorded && !drafts[row.n]?.answer?.trim() && !drafts[row.n]?.mark,
    ) ?? [];
  const restRight = () => {
    setSaved("");
    setMessage("");
    setDrafts((current) => ({
      ...current,
      ...Object.fromEntries(rest.map(({ n }) => [n, { mark: "right" }])),
    }));
  };
  return (
    <>
      {header && (
        <PageHeader
          title={resultsTitle(data)}
          subtitle={resultsLede(learner)}
        />
      )}
      {results.error ? (
        <p className={styles.message} role="alert">
          {workbookMessage(
            results.error,
            "This workbook's results didn't load. Try again.",
          )}
          <button
            type="button"
            className={styles.retry}
            onClick={() => void results.refetch()}
          >
            Try again
          </button>
        </p>
      ) : !data ? (
        <div className={`${styles.skeleton} amp-skeleton`} aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
      ) : (
        <>
          <p className={styles.summary} aria-live="polite">
            <span className={styles.code}>{data.workbook.code}</span> ·{" "}
            {data.rows.length - open} of {data.rows.length} recorded
          </p>
          <ol className={styles.resultRows} aria-label="Problems">
            {data.rows.map((row) => (
              <ResultRowView
                key={row.n}
                row={row}
                draft={drafts[row.n] ?? {}}
                error={rowError?.n === row.n ? rowError.text : ""}
                disabled={save.isPending}
                onChange={(draft) => set(row.n, draft)}
              />
            ))}
          </ol>
          {/* The save bar stays one button tall while pinned; a failed save
              says so in the shared toast, and a problem it names is also
              marked on that problem's row. */}
          <div className={`${styles.saveBar} ${styles.saveBoth}`}>
            <Button
              variant="secondary"
              disabled={!rest.length || save.isPending}
              data-rest-right=""
              onClick={restRight}
            >
              Mark the rest right
            </Button>
            <Button
              variant="primary"
              className={styles.download}
              disabled={!entries.length || save.isPending}
              aria-busy={save.isPending}
              onClick={() => save.mutate()}
            >
              {save.isPending
                ? "Saving…"
                : entries.length
                  ? `Save ${entries.length} ${entries.length === 1 ? "result" : "results"}`
                  : open
                    ? "Save results"
                    : "All saved"}
            </Button>
          </div>
        </>
      )}
      <Toast message={saved} tone="status" onDismiss={() => setSaved("")} />
      {/* At the top: the pinned Save button below stays free for a retry. */}
      <Toast
        message={message}
        placement="top"
        onDismiss={() => setMessage("")}
      />
    </>
  );
}

function ResultRowView({
  row,
  draft,
  error,
  disabled,
  onChange,
}: {
  row: WorkbookResultRow;
  draft: Draft;
  error: string;
  disabled: boolean;
  onChange: (draft: Draft) => void;
}) {
  const id = `problem-${row.n}`;
  const locked = disabled || !!row.recorded;
  const shown: Draft = row.recorded
    ? row.recorded.response
      ? { answer: row.recorded.response }
      : { mark: row.recorded.correct ? "right" : "not-yet" }
    : draft;
  return (
    <li className={styles.resultRow} aria-labelledby={`${id}-label`}>
      <div className={styles.resultHead}>
        <span className={styles.number} id={`${id}-label`}>
          {row.n}
          <span className={styles.srOnly}> · problem {row.n}</span>
        </span>
        <span className={styles.resultSection}>
          {sectionNames[row.section]}
        </span>
      </div>
      {row.label && <p className={styles.resultLabel}>{row.label}</p>}
      <p className={styles.prompt}>
        <MathText text={row.prompt} />
      </p>
      <div className={styles.resultControls}>
        {row.entry === "number" && (
          // A typed answer's own error is said under its field.
          <div className={styles.answerField}>
            <TextField
              label="Answer"
              inputMode="text"
              autoComplete="off"
              maxLength={40}
              value={shown.answer ?? ""}
              disabled={locked}
              error={error || undefined}
              onChange={(event) =>
                onChange(
                  event.target.value ? { answer: event.target.value } : {},
                )
              }
            />
          </div>
        )}
        {row.entry === "choice" && (
          <div className={styles.pickField}>
            <span aria-hidden="true">Answer</span>
            <Picker
              label={`Answer to problem ${row.n}`}
              options={(row.options ?? []).map((o) => ({
                value: o.id,
                label: o.letter,
                title: o.label,
              }))}
              value={shown.answer ?? null}
              disabled={locked}
              onChange={(value) => onChange({ answer: value })}
            />
          </div>
        )}
        <div className={styles.pickField}>
          <span aria-hidden="true">
            {row.entry === "mark" ? "Mark" : "Or mark"}
          </span>
          <Picker
            label={`Mark problem ${row.n}`}
            options={[
              { value: "right", label: "Right" },
              { value: "not-yet", label: "Not yet" },
            ]}
            value={shown.answer ? null : (shown.mark ?? null)}
            disabled={locked}
            onChange={(value) =>
              onChange({ mark: value as "right" | "not-yet" })
            }
          />
        </div>
      </div>
      <p id={`${id}-error`} className={styles.rowError} aria-live="polite">
        {row.recorded ? (
          <span
            className={`${styles.recorded} ${row.recorded.correct ? styles.right : styles.notYet}`}
          >
            {row.recorded.correct ? "Right" : "Not yet"}
            {row.recorded.response
              ? ` · answer ${row.recorded.response}`
              : " · marked"}
          </span>
        ) : row.entry === "number" ? null : (
          error
        )}
      </p>
    </li>
  );
}

/** A compact single-choice row of 44 px segments. */
function Picker({
  label,
  options,
  value,
  disabled,
  onChange,
}: {
  label: string;
  options: { value: string; label: string; title?: string }[];
  value: string | null;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={styles.picker}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          aria-label={
            option.title ? `${option.label}: ${option.title}` : undefined
          }
          disabled={disabled}
          className={styles.pick}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
