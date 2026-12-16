import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  FAMILY_QUESTIONS_A_DAY,
  FREE_QUESTIONS,
  MAX_INSIGHT_TURNS,
  MAX_QUESTION_LENGTH,
  type InsightAnswer,
  type InsightStatus,
} from "../../../../ai/insights/contracts";
import { EntityLink } from "../../../nav/links";
import { ActionRow } from "../../../ui/ActionRow";
import { Button, buttonClass } from "../../../ui/Button";
import { EmptyState } from "../../../ui/EmptyState";
import { Form } from "../../../ui/Form";
import { Loading } from "../../../ui/Loading";
import { TextField } from "../../../ui/TextField";
import type { FamilyChild } from "../api";
import { FamilyFrame, familyHref, useFamilyPlace } from "../FamilyFrame";
import { ReplyText } from "../../../ReplyText";
import { PayLink } from "../../pay/link";
import {
  askInsight,
  insightStatusOptions,
  threadId,
  useInsightThreads,
  type InsightExchange,
} from "./api";
import styles from "./Insights.module.css";

export { loadInsights } from "./api";

const NONE: readonly InsightExchange[] = [];

/** What a parent usually wants to know, about their own kids. */
export function firstQuestions(names: readonly string[]): string[] {
  const [first, second] = names;
  if (!first) return [];
  return second
    ? [
        "How did everyone do this week?",
        `What should ${first} work on next?`,
        `What should ${second} work on next?`,
      ]
    : [
        `How is ${first} doing?`,
        `What should ${first} work on next?`,
        `Which skills is ${first} Strong on?`,
      ];
}

/**
 * Insights (`/family/<family>/ask`): a parent asks about their kids' practice
 * and reads two labeled parts, what the records say and what the AI suggests
 * (docs/ai-help.md). The line under the title says what is sent and who
 * writes the answer. Each question takes the top of the page as it is asked;
 * its answer has that space from the start, and the question box keeps its
 * place at the foot.
 */
export function FamilyInsightsScreen() {
  const place = useFamilyPlace();
  const { data, family, session } = place;
  const status = useQuery({
    ...insightStatusOptions(session, family),
    enabled: !!data?.capabilities.askInsights,
  });
  const id = threadId(session, family);
  const thread = useInsightThreads((state) => state.threads[id]) ?? NONE;
  const [typed, setTyped] = useState("");
  const last = thread.at(-1);
  const waiting = last?.state === "waiting";
  const latest = useRef<HTMLElement>(null);
  const asked = useRef(thread.length);
  useEffect(() => {
    if (thread.length <= asked.current) return;
    asked.current = thread.length;
    latest.current?.scrollIntoView({
      block: "start",
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }, [thread.length]);
  const ask = (question: string) => {
    if (waiting || !question.trim()) return;
    setTyped("");
    void askInsight(session, family, question.trim());
  };
  const children = data?.children ?? [];
  const starters = firstQuestions(children.map((child) => child.name));
  const suggestions = last?.state === "done" ? (last.answer?.next ?? []) : [];
  // No AI answer to follow up: each child's own records are the next place.
  const onward = last?.state === "done" && last.answer && !last.answer.reply;
  const open = !status.data?.none;
  if (data && !data.capabilities.askInsights)
    return (
      <FamilyFrame place={place}>
        <EmptyState
          title="Questions aren’t available on this account"
          action={
            <Link
              to="/$"
              params={{ _splat: familyHref(family) }}
              className={buttonClass("primary")}
            >
              Open Today
            </Link>
          }
        />
      </FamilyFrame>
    );
  return (
    <FamilyFrame
      place={place}
      loading={!!data && status.isPending}
      fill
      title="Ask about practice"
      description="AI answers from your kids’ practice records, sent without their names."
    >
      <div className={styles.screen} data-insights="" data-page-fill="">
        <div className={styles.thread} aria-live="polite" aria-busy={waiting}>
          {!last && open && (
            <div
              className={styles.starters}
              role="group"
              aria-label="Questions to ask"
            >
              {starters.map((question) => (
                <button
                  key={question}
                  type="button"
                  className={styles.suggestion}
                  onClick={() => ask(question)}
                >
                  {question}
                </button>
              ))}
            </div>
          )}
          {thread.map((exchange, index) => (
            <section
              key={index}
              ref={index === thread.length - 1 ? latest : undefined}
              className={styles.exchange}
              data-exchange=""
            >
              <h2 className={styles.question}>{exchange.question}</h2>
              <Answer
                exchange={exchange}
                family={family}
                retry={() => ask(exchange.question)}
              />
            </section>
          ))}
        </div>
        <Foot
          status={status.data}
          family={family}
          start={!last}
          over={thread.length >= MAX_INSIGHT_TURNS && !waiting}
          restart={() => useInsightThreads.getState().set(id, () => [])}
          buyer={
            data?.capabilities.manageBilling
              ? children.find((child) => !child.access.hasAccess)
              : undefined
          }
        >
          {last && (
            <div
              className={styles.suggestions}
              role="group"
              aria-label={onward ? "Open" : "Questions to ask"}
            >
              {onward
                ? children.map((child) => (
                    <Link
                      key={child.id}
                      to="/$"
                      params={{
                        _splat: familyHref(family, `kids/${child.id}`),
                      }}
                      className={styles.suggestion}
                    >
                      {child.name}’s progress
                    </Link>
                  ))
                : suggestions.map((question) => (
                    <button
                      key={question}
                      type="button"
                      className={styles.suggestion}
                      onClick={() => ask(question)}
                    >
                      {question}
                    </button>
                  ))}
            </div>
          )}
          <Form
            className={styles.composer}
            onSubmit={(event) => {
              event.preventDefault();
              ask(typed);
            }}
          >
            <TextField
              label="Your question"
              value={typed}
              maxLength={MAX_QUESTION_LENGTH}
              autoComplete="off"
              enterKeyHint="send"
              onChange={(event) => setTyped(event.target.value)}
            />
            <Button
              type="submit"
              variant="primary"
              disabled={waiting || !typed.trim()}
            >
              Ask
            </Button>
          </Form>
        </Foot>
      </div>
    </FamilyFrame>
  );
}

function Answer({
  exchange: { state, answer, part },
  family,
  retry,
}: {
  exchange: InsightExchange;
  family: string;
  retry: () => void;
}) {
  if (state === "waiting")
    return part ? <Words {...part} /> : <Loading>Reading the records…</Loading>;
  if (!answer)
    return (
      <div className={styles.part}>
        <p>That didn’t load. Check your connection and try again.</p>
        <Button variant="secondary" onClick={retry}>
          Try again
        </Button>
      </div>
    );
  return (
    <>
      <Words {...answer}>
        {!answer.reply && (
          <p>There’s no AI answer to that one. This week’s records:</p>
        )}
      </Words>
      {answer.actions.length > 0 && (
        <ActionRow label="Open">
          {answer.actions.map(({ label, to }) =>
            to.kind === "child" ? (
              <Link
                key={label}
                to="/$"
                params={{ _splat: familyHref(family, `kids/${to.learner}`) }}
                className={buttonClass("secondary")}
              >
                {label}
              </Link>
            ) : (
              <EntityLink
                key={label}
                entity={{ kind: "skill", id: to.skill }}
                className={buttonClass("secondary")}
              >
                {label}
              </EntityLink>
            ),
          )}
        </ActionRow>
      )}
      {answer.reply && <p className={styles.fine}>Live AI may have errors.</p>}
    </>
  );
}

/** The two parts of an answer, whole or as far as it is written. */
const Words = ({
  records,
  suggestion,
  children,
}: Pick<InsightAnswer, "records" | "suggestion"> & {
  children?: ReactNode;
}) => (
  <>
    <div className={styles.part}>
      <h3>From records</h3>
      {children}
      <ReplyText text={records} />
    </div>
    {suggestion && (
      <div className={styles.part}>
        <h3>AI suggestion</h3>
        <ReplyText text={suggestion} />
      </div>
    )}
  </>
);

/** The question box, or why there is none now and what to do instead. */
function Foot({
  status,
  family,
  start,
  over,
  restart,
  buyer,
  children,
}: {
  status: InsightStatus | undefined;
  family: string;
  /** Nothing asked yet: the questions stand in the page, not here. */
  start: boolean;
  over: boolean;
  restart: () => void;
  buyer: FamilyChild | undefined;
  children: ReactNode;
}) {
  const none = status?.none;
  if (!none && !over)
    return (
      <div className={styles.foot} data-start={start || undefined}>
        {children}
      </div>
    );
  return (
    <div className={styles.foot} data-insights-done="">
      <p>
        {!none
          ? "Start a new set of questions."
          : none === "free"
            ? `You’ve asked your ${FREE_QUESTIONS} free questions. With AMP, ask ${FAMILY_QUESTIONS_A_DAY} a day.`
            : none === "today"
              ? "That’s all the questions for today. Ask more tomorrow."
              : "AI answers are paused until tomorrow."}
      </p>
      {!none ? (
        <Button variant="primary" onClick={restart}>
          New questions
        </Button>
      ) : none === "free" && buyer ? (
        <PayLink learnerId={buyer.id} className={buttonClass("primary")}>
          Get access
        </PayLink>
      ) : (
        <Link
          to="/$"
          params={{ _splat: familyHref(family) }}
          className={buttonClass("secondary")}
        >
          Open Today
        </Link>
      )}
    </div>
  );
}
