import { useQuery } from "@tanstack/react-query";
import { Link, useRouter } from "@tanstack/react-router";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import {
  FAMILY_QUESTIONS_A_DAY,
  FREE_QUESTIONS,
  MAX_INSIGHT_TURNS,
  MAX_QUESTION_LENGTH,
  type InsightAnswer,
  type InsightStatus,
} from "../../../../ai/insights/contracts";
import { closeTo } from "../../../lib/return-to";
import { watchVisualFrame } from "../../../lib/visual-frame";
import { EntityLink } from "../../../nav/links";
import { ActionRow } from "../../../ui/ActionRow";
import { Button, buttonClass } from "../../../ui/Button";
import { EmptyState } from "../../../ui/EmptyState";
import { Form } from "../../../ui/Form";
import { CloseControl, LayerBackProvider } from "../../../ui/LayerControls";
import { Loading } from "../../../ui/Loading";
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
import { AskMark } from "./AskMark";
import mark from "./AskMark.module.css";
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
 * (docs/ai-help.md). It has the whole window: its own bar with the cross
 * back, the thread, which alone scrolls, and the question box at the foot,
 * above an on-screen keyboard. Before the first question it says what is
 * sent and who writes the answer. Each question takes the top of the thread
 * as it is asked; its answer has that space from the start.
 */
export function FamilyInsightsScreen() {
  const place = useFamilyPlace();
  const { data, family, session } = place;
  const router = useRouter();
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
    latest.current?.scrollIntoView({ block: "start", behavior: glide() });
  }, [thread.length]);
  const frame = useWindowFrame();
  const scroller = useRef<HTMLDivElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const more = useBelow(scroller, end, thread.length > 0);
  const box = useRef<HTMLTextAreaElement>(null);
  const ask = (question: string) => {
    if (waiting || !question.trim()) return;
    setTyped("");
    // A touch keyboard gives its room to the answer.
    if (matchMedia("(pointer: coarse)").matches) box.current?.blur();
    void askInsight(session, family, question.trim());
  };
  const children = data?.children ?? [];
  const over = thread.length >= MAX_INSIGHT_TURNS && !waiting;
  const none = status.data?.none;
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
  const done = (
    <Done
      none={none ?? null}
      family={family}
      restart={() => useInsightThreads.getState().set(id, () => [])}
      buyer={
        data?.capabilities.manageBilling
          ? children.find((child) => !child.access.hasAccess)
          : undefined
      }
    />
  );
  return (
    <FamilyFrame place={place} loading={!!data && status.isPending} immersive>
      <div ref={frame} className={styles.screen} data-insights="">
        <header className={styles.bar}>
          <h1 className={styles.title}>
            <span className={mark.orb}>
              <AskMark />
            </span>
            Ask AMP
          </h1>
          <LayerBackProvider
            value={() => closeTo(router, `/${familyHref(family)}`)}
          >
            <CloseControl />
          </LayerBackProvider>
        </header>
        <div
          ref={scroller}
          className={styles.scroller}
          data-insights-scroller=""
        >
          <div className={styles.thread} aria-live="polite" aria-busy={waiting}>
            {!last && (
              <Start>
                {none ? (
                  done
                ) : (
                  <>
                    <h2>What would you like to know?</h2>
                    <Questions
                      questions={firstQuestions(
                        children.map((child) => child.name),
                      )}
                      ask={ask}
                    />
                    <p className={styles.fine}>
                      AI answers from your kids’ records, sent without their
                      names.
                    </p>
                  </>
                )}
              </Start>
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
                {exchange === last && !none && !over && (
                  <Onward
                    exchange={exchange}
                    family={family}
                    people={children}
                    ask={ask}
                  />
                )}
                {exchange === last && <div ref={end} />}
              </section>
            ))}
          </div>
        </div>
        <div className={styles.foot}>
          <button
            type="button"
            className={styles.more}
            data-shown={more || undefined}
            tabIndex={more ? 0 : -1}
            aria-hidden={!more}
            aria-label="Show the rest"
            onClick={() =>
              end.current?.scrollIntoView({ block: "end", behavior: glide() })
            }
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 5v14M6 13l6 6 6-6" />
            </svg>
          </button>
          {none || over ? (
            last && done
          ) : (
            <Form
              className={styles.composer}
              onSubmit={(event) => {
                event.preventDefault();
                ask(typed);
              }}
            >
              <textarea
                ref={box}
                rows={1}
                className={styles.input}
                aria-label="Your question"
                placeholder="Ask a question"
                value={typed}
                maxLength={MAX_QUESTION_LENGTH}
                autoComplete="off"
                enterKeyHint="send"
                onChange={(event) => setTyped(event.target.value)}
                onKeyDown={(event) => {
                  if (
                    event.key !== "Enter" ||
                    event.shiftKey ||
                    event.nativeEvent.isComposing
                  )
                    return;
                  event.preventDefault();
                  ask(typed);
                }}
              />
              <button
                type="submit"
                className={styles.send}
                aria-label="Ask"
                disabled={waiting || !typed.trim()}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 19V5M6 11l6-6 6 6" />
                </svg>
              </button>
            </Form>
          )}
        </div>
      </div>
    </FamilyFrame>
  );
}

const glide = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches
    ? ("instant" as const)
    : ("smooth" as const);

/** Holds the screen to the part of the window on view, so the question box
 * stands on an on-screen keyboard, never under it. */
function useWindowFrame() {
  const [screen, setScreen] = useState<HTMLElement | null>(null);
  useLayoutEffect(
    () =>
      screen
        ? watchVisualFrame((height, top) => {
            screen.style.setProperty("--ask-height", `${height}px`);
            screen.style.setProperty("--ask-top", `${top}px`);
          })
        : undefined,
    [screen],
  );
  return setScreen;
}

/** Whether `end` is still below what `scroller` shows. */
function useBelow(
  scroller: RefObject<HTMLElement | null>,
  end: RefObject<HTMLElement | null>,
  on: boolean,
) {
  const [below, setBelow] = useState(false);
  useEffect(() => {
    const root = scroller.current;
    if (!on || !root) return setBelow(false);
    const look = () => {
      const foot = end.current?.getBoundingClientRect().bottom;
      setBelow(
        foot !== undefined && foot > root.getBoundingClientRect().bottom + 24,
      );
    };
    look();
    const sizes = new ResizeObserver(look);
    sizes.observe(root);
    if (root.firstElementChild) sizes.observe(root.firstElementChild);
    // The words of an answer grow inside the space it already has.
    const words = new MutationObserver(look);
    words.observe(root, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    root.addEventListener("scroll", look, { passive: true });
    return () => {
      sizes.disconnect();
      words.disconnect();
      root.removeEventListener("scroll", look);
    };
  }, [scroller, end, on]);
  return below;
}

/** Nothing asked yet: the mark, over what there is to do. */
const Start = ({ children }: { children: ReactNode }) => (
  <div className={styles.start}>
    <span className={mark.orb}>
      <AskMark />
    </span>
    {children}
  </div>
);

const Questions = ({
  questions,
  ask,
}: {
  questions: readonly string[];
  ask: (question: string) => void;
}) => (
  <div
    className={styles.suggestions}
    role="group"
    aria-label="Questions to ask"
  >
    {questions.map((question) => (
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
);

/** Under the latest answer: what to ask next. With no AI answer to follow
 * up, each child's own records are the next place. */
function Onward({
  exchange: { state, answer },
  family,
  people,
  ask,
}: {
  exchange: InsightExchange;
  family: string;
  people: readonly FamilyChild[];
  ask: (question: string) => void;
}) {
  if (state !== "done" || !answer) return null;
  if (answer.reply)
    return answer.next.length > 0 ? (
      <Questions questions={answer.next} ask={ask} />
    ) : null;
  return (
    <div className={styles.suggestions} role="group" aria-label="Open">
      {people.map((child) => (
        <Link
          key={child.id}
          to="/$"
          params={{ _splat: familyHref(family, `kids/${child.id}`) }}
          className={styles.suggestion}
        >
          {child.name}’s progress
        </Link>
      ))}
    </div>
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

/** Why there is no question box now, and what to do instead. */
function Done({
  none,
  family,
  restart,
  buyer,
}: {
  none: InsightStatus["none"] | null;
  family: string;
  restart: () => void;
  buyer: FamilyChild | undefined;
}) {
  return (
    <div className={styles.done} data-insights-done="">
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
