import { useQuery } from "@tanstack/react-query";
import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import {
  MAX_INSIGHT_TURNS,
  MAX_QUESTION_LENGTH,
  type InsightAnswer,
  type InsightStatus,
  type InsightTarget,
} from "../../../../ai/insights/contracts";
import { ReplyText } from "../../../ReplyText";
import { useSession } from "../../../lib/session";
import { watchVisualFrame } from "../../../lib/visual-frame";
import { ActionRow } from "../../../ui/ActionRow";
import { Button } from "../../../ui/Button";
import { Form } from "../../../ui/Form";
import { Loading } from "../../../ui/Loading";
import {
  askInsight,
  insightStatusOptions,
  useInsightThreads,
  wordsOf,
  type InsightExchange,
  type InsightPlace,
  type Question,
} from "./api";
import styles from "./Insights.module.css";

const NONE: readonly InsightExchange[] = [];

/**
 * Questions about records, and their answers (docs/ai-help.md): a parent's
 * (Insights.tsx) and a teacher's (school/classes/today/ClassInsights.tsx).
 * Two rows for a grid of a set height: the thread, which alone scrolls, and
 * the question box at the foot. Each question takes the top of the thread
 * as it is asked; its answer has that space from the start.
 */
export function Conversation({
  place,
  lead,
  start,
  open,
  instead,
  done,
}: {
  place: InsightPlace;
  /** Above the thread, always. */
  lead?: ReactNode;
  /** Before the first question, while one can be asked. */
  start: (ask: (question: Question) => void) => ReactNode;
  /** The link to one thing an answer opens. */
  open: (target: InsightTarget, answer: InsightAnswer) => ReactNode;
  /** Under an answer that is AMP's own records: the next place. */
  instead?: ReactNode;
  /** Why there is no question box now, and what to do instead. */
  done: (none: InsightStatus["none"], restart: () => void) => ReactNode;
}) {
  const session = useSession();
  const status = useQuery(insightStatusOptions(session, place));
  const thread = useInsightThreads((state) => state.threads[place.id]) ?? NONE;
  const [typed, setTyped] = useState("");
  const last = thread.at(-1);
  const waiting = last?.state === "waiting";
  const latest = useRef<HTMLElement>(null);
  // Arriving with a question just sent (Entry.tsx), it takes the top too.
  const asked = useRef(waiting ? thread.length - 1 : thread.length);
  useEffect(() => {
    if (thread.length <= asked.current) return;
    asked.current = thread.length;
    latest.current?.scrollIntoView({ block: "start", behavior: glide() });
  }, [thread.length]);
  const scroller = useRef<HTMLDivElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const more = useBelow(scroller, end, thread.length > 0);
  const box = useRef<HTMLTextAreaElement>(null);
  const ask = (question: Question) => {
    if (waiting || !wordsOf(question).trim()) return;
    setTyped("");
    // A touch keyboard gives its room to the answer.
    if (matchMedia("(pointer: coarse)").matches) box.current?.blur();
    void askInsight(
      session,
      place,
      typeof question === "string" ? question.trim() : question,
    );
  };
  const over = thread.length >= MAX_INSIGHT_TURNS && !waiting;
  const none = status.data?.none ?? null;
  const finished =
    (none || over) &&
    done(none, () => useInsightThreads.getState().set(place.id, () => []));
  return (
    <>
      <div ref={scroller} className={styles.scroller} data-insights-scroller="">
        {lead}
        <div className={styles.thread} aria-live="polite" aria-busy={waiting}>
          {!last && (finished || start(ask))}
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
                open={open}
                retry={() =>
                  ask(
                    typeof exchange.ask === "string"
                      ? exchange.ask
                      : { words: exchange.question, ask: exchange.ask },
                  )
                }
              />
              {exchange === last && !finished && (
                <Onward exchange={exchange} instead={instead} ask={ask} />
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
        {finished ? (
          last && finished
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
    </>
  );
}

const glide = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches
    ? ("instant" as const)
    : ("smooth" as const);

/** Tells an element which part of the window is on view (`--ask-height`,
 * `--ask-top`), so the question box stands on an on-screen keyboard, never
 * under it. */
export function useWindowFrame() {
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

export const Questions = <Q extends Question>({
  questions,
  ask,
}: {
  questions: readonly Q[];
  ask: (question: Q) => void;
}) => (
  <div
    className={styles.suggestions}
    role="group"
    aria-label="Questions to ask"
  >
    {questions.map((question) => (
      <button
        key={wordsOf(question)}
        type="button"
        className={styles.suggestion}
        onClick={() => ask(question)}
      >
        {wordsOf(question)}
      </button>
    ))}
  </div>
);

/** Under the latest answer: what to ask next. With no AI answer to follow
 * up, the records are the next place. */
function Onward({
  exchange: { state, answer },
  instead,
  ask,
}: {
  exchange: InsightExchange;
  instead: ReactNode;
  ask: (question: Question) => void;
}) {
  if (state !== "done" || !answer) return null;
  if (!answer.reply) return instead;
  return answer.next.length > 0 ? (
    <Questions
      // Sent by their place in this answer: their words hold names.
      questions={answer.next.map((words, follow) => ({
        words,
        ask: { follow },
      }))}
      ask={ask}
    />
  ) : null;
}

function Answer({
  exchange: { state, answer, part },
  open,
  retry,
}: {
  exchange: InsightExchange;
  open: (target: InsightTarget, answer: InsightAnswer) => ReactNode;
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
          {answer.actions.map((target) => (
            <Fragment key={target.label}>{open(target, answer)}</Fragment>
          ))}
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
