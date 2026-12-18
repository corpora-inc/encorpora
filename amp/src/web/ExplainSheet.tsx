import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  explainQuestions,
  explainReportReasons,
  type ExplainAnswer,
  type ExplainAsk,
  type ExplainPart,
  type ExplainQuestionId,
  type ExplainReport,
  type ExplainReportReason,
} from "../ai/explain/contracts";
import { readAnswer } from "./lib/event-stream";
import { Button } from "./ui/Button";
import { Loading } from "./ui/Loading";
import { MathText } from "./MathText";
import { ReplyText } from "./ReplyText";
import "./explain-sheet.css";

export type ExplainActions = {
  /** `read` shows the words so far, while the answer is written. */
  ask: (
    ask: ExplainAsk["ask"],
    read: (response: Response) => Promise<unknown>,
  ) => Promise<ExplainAnswer>;
  report: (report: ExplainReport) => Promise<void>;
};
/** One question and what came back. */
export type ExplainExchange = {
  question: string;
  ask: ExplainAsk["ask"];
  state: "waiting" | "failed" | "done";
  /** Null once done: no AI answer, so the worked steps stand in. */
  reply: ExplainAnswer["reply"];
  /** What has been written so far, while waiting. */
  text?: string;
  reported?: boolean;
};
type Option = { label: string; ask: ExplainAsk["ask"] };

const reasons = Object.entries(explainReportReasons) as [
  ExplainReportReason,
  string,
][];

/** An AI explanation of an answered problem (docs/ai-help.md). The learner
 * taps questions and never types. Each question takes the top of the panel
 * as its answer comes; the buttons keep one place, whatever they hold. */
export function ExplainSheet({
  questions,
  steps,
  actions,
  exchanges,
  setExchanges,
  lesson,
  next: nextProblem,
  nextLabel,
}: {
  questions: readonly ExplainQuestionId[];
  /** The worked steps, for when there is no AI answer. */
  steps: readonly string[];
  actions: ExplainActions;
  /** Kept by the workspace, so closing the panel loses nothing. */
  exchanges: readonly ExplainExchange[];
  setExchanges: (
    change: (before: readonly ExplainExchange[]) => ExplainExchange[],
  ) => void;
  /** Where to go when there is no AI answer to build on. */
  lesson: () => void;
  next: () => void;
  /** What the way on says where it is not the next problem. */
  nextLabel?: ReactNode;
}) {
  const [reporting, setReporting] = useState<string | null>(null);
  const [reportFailed, setReportFailed] = useState(false);
  const thread = useRef<HTMLDivElement>(null);
  const last = exchanges.at(-1);
  const next = options(questions, exchanges);

  async function ask({ label, ask }: Option) {
    setReporting(null);
    const update = (change: Partial<ExplainExchange>) =>
      setExchanges((before) => [
        ...before.slice(0, -1),
        { ...before.at(-1)!, ...change },
      ]);
    setExchanges((before) => [
      // A question tried again takes its own place.
      ...(before.at(-1)?.state === "failed" ? before.slice(0, -1) : before),
      { question: label, ask, state: "waiting", reply: null },
    ]);
    try {
      const { reply } = await actions.ask(ask, (response) =>
        readAnswer(response, ({ text }: ExplainPart) => update({ text })),
      );
      update({ state: "done", reply });
    } catch (failure) {
      console.error("AMP explanation failed to load:", failure);
      update({ state: "failed" });
    }
  }
  // Opening the panel asks the first question: that is what it is for.
  const begun = useRef(false);
  useEffect(() => {
    if (begun.current || exchanges.length) return;
    begun.current = true;
    const id = questions[0]!;
    void ask({ label: explainQuestions[id], ask: { question: id } });
  }, []);
  useEffect(() => {
    const pane = thread.current;
    const latest = pane?.lastElementChild as HTMLElement | null;
    if (pane && latest)
      pane.scrollTo({
        top: latest.offsetTop - pane.offsetTop,
        behavior:
          exchanges.length > 1 &&
          !matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "smooth"
            : "instant",
      });
  }, [exchanges.length]);

  async function report(replyId: string, reason: ExplainReportReason) {
    setReportFailed(false);
    try {
      await actions.report({ replyId, reason });
      setReporting(null);
      setExchanges((before) =>
        before.map((e) =>
          e.reply?.id === replyId ? { ...e, reported: true } : e,
        ),
      );
    } catch (failure) {
      console.error("AMP explanation report failed to send:", failure);
      setReportFailed(true);
    }
  }

  return (
    <>
      <div
        className="explain-thread"
        ref={thread}
        aria-live="polite"
        aria-busy={last?.state === "waiting"}
        // It scrolls, so keyboards must be able to reach it.
        tabIndex={0}
        role="log"
        aria-label="Explanation"
      >
        {exchanges.map((exchange, index) => (
          <section key={index} className="explain-exchange">
            <h3>
              <MathText text={exchange.question} />
            </h3>
            {exchange.state === "waiting" ? (
              exchange.text ? (
                <ReplyText text={exchange.text} />
              ) : (
                <Loading>Working it out…</Loading>
              )
            ) : exchange.state === "failed" ? (
              <p>That didn’t load. Check your connection and try again.</p>
            ) : exchange.reply ? (
              <>
                <ReplyText text={exchange.reply.text} />
                <p className="explain-source">
                  <span>Live AI may have errors.</span>
                  <button
                    type="button"
                    className="text-button explain-report"
                    disabled={exchange.reported}
                    aria-expanded={reporting === exchange.reply.id}
                    onClick={() => {
                      const { id } = exchange.reply!;
                      setReportFailed(false);
                      setReporting((now) => (now === id ? null : id));
                    }}
                  >
                    {exchange.reported ? "Reported" : "Report"}
                  </button>
                </p>
              </>
            ) : (
              <ol className="feedback-steps">
                {steps.map((step, at) => (
                  <li key={at}>
                    <MathText text={step} />
                  </li>
                ))}
              </ol>
            )}
          </section>
        ))}
      </div>
      {last?.state === "failed" ? (
        <div className="explain-onward">
          <Button variant="primary" onClick={() => void ask(next[0]!)}>
            {next[0]!.label}
          </Button>
        </div>
      ) : last?.state === "done" && !last.reply ? (
        <div className="explain-onward">
          <Button variant="secondary" onClick={lesson}>
            Lesson
          </Button>
          <Button variant="primary" onClick={nextProblem}>
            {nextLabel ?? (
              <>
                Next <span aria-hidden="true">→</span>
              </>
            )}
          </Button>
        </div>
      ) : (
        <div
          className="explain-next"
          data-waiting={last?.state === "waiting" || undefined}
          role="group"
          aria-label={reporting ? "What’s wrong?" : "Ask next"}
        >
          <p className="explain-next-label" aria-live="polite">
            {reporting
              ? reportFailed
                ? "That didn’t send. Try again."
                : "What’s wrong?"
              : next.length
                ? "Ask next"
                : ""}
          </p>
          {reporting
            ? reasons.map(([reason, label]) => (
                <button
                  key={reason}
                  type="button"
                  onClick={() => void report(reporting, reason)}
                >
                  {label}
                </button>
              ))
            : next.map((option) => (
                <button
                  key={option.label}
                  type="button"
                  onClick={() => void ask(option)}
                >
                  <MathText text={option.label} />
                </button>
              ))}
        </div>
      )}
    </>
  );
}

export type ExplainWallActions = {
  signUp: () => void;
  signIn: () => void;
};
/** Explain for someone who isn't signed in (docs/ai-help.md, "Before an
 * account"): the questions they could ask, and the way to ask them. */
export function ExplainWall({
  questions,
  actions,
}: {
  questions: readonly ExplainQuestionId[];
  actions: ExplainWallActions;
}) {
  return (
    <div className="explain-wall" data-explain-wall="">
      <ul aria-label="What you can ask">
        {questions.map((id) => (
          <li key={id}>{explainQuestions[id]}</li>
        ))}
      </ul>
      <p>
        Tap a question and AI explains your answer, live. An account is free,
        and a new one keeps the answers you’ve given.
      </p>
      <div className="explain-wall-actions">
        <Button variant="primary" onClick={actions.signUp}>
          Create a free account
        </Button>
        <Button variant="secondary" onClick={actions.signIn}>
          Sign in
        </Button>
      </div>
    </div>
  );
}

/** What can be asked now: the latest reply's follow-ups, then AMP's own
 * questions not asked yet, three at most. */
export function options(
  questions: readonly ExplainQuestionId[],
  exchanges: readonly ExplainExchange[],
): Option[] {
  const last = exchanges.at(-1);
  if (!last || last.state === "waiting") return [];
  if (last.state === "failed") return [{ label: "Try again", ask: last.ask }];
  // No AI answer this time: another question would show the same steps.
  if (!last.reply) return [];
  const asked = new Set(exchanges.map((exchange) => exchange.question));
  // A reported reply isn't built on.
  const followUps = (last.reported ? [] : last.reply.next).map(
    (label, next) => ({
      label,
      ask: { replyId: last.reply!.id, next },
    }),
  );
  const own = questions.map((id) => ({
    label: explainQuestions[id],
    ask: { question: id },
  }));
  return [...followUps.slice(0, 2), ...own, ...followUps.slice(2)]
    .filter((option) => !asked.has(option.label))
    .slice(0, 3);
}
