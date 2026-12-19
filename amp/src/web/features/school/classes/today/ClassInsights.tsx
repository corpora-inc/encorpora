import { useMutation } from "@tanstack/react-query";
import {
  classAnswer,
  type ClassQuestion,
} from "../../../../../ai/insights/class-contracts";
import {
  minutesWords,
  PRACTICED_WORDS,
} from "../../../../../schools/practice-rules";
import type { TodayResponse } from "../../../../../schools/today-contracts";
import { request } from "../../../../lib/api";
import { isNotFound, reportError } from "../../../../lib/report-error";
import { useSession } from "../../../../lib/session";
import { useSheet } from "../../../../nav/sheet";
import { Button } from "../../../../ui/Button";
import { Loading } from "../../../../ui/Loading";
import { Sheet } from "../../../../ui/Sheet";
import { AskMark } from "../../../family/insights/AskMark";
import mark from "../../../family/insights/AskMark.module.css";
import styles from "./ClassInsights.module.css";

type Choice = {
  label: string;
  action: string;
  question: ClassQuestion;
  fact: string;
  detail: string;
  names?: string[];
};

/** These are the records the teacher can already read. Only the question
 * key and, for math, the public catalog skill key may leave the browser. */
function questions(today: TodayResponse): Choice[] {
  const { week, students } = today;
  const gap = today.todos.find(
    (todo) => todo.kind === "shared-gap" || todo.kind === "stuck",
  );
  const skill = gap?.groupSheet?.skillId ?? gap?.misses?.[0]?.skillId;
  const choices: Choice[] = [];
  if (skill && gap) {
    const evidence = {
      fact: gap.title,
      detail: gap.rule ?? gap.detail,
      names: gap.students.map((s) => s.name),
    };
    choices.push(
      {
        label: "What could I reteach?",
        action: "Reteach",
        question: { task: "reteach", skill },
        ...evidence,
      },
      {
        label: "Give me an exit question",
        action: "Exit question",
        question: { task: "check", skill },
        ...evidence,
      },
    );
  }
  const quiet = students.filter((s) => s.weekProblems === 0);
  if (quiet.length)
    choices.push({
      label: "Who hasn’t answered this week?",
      action: "Check in",
      question: { task: "practice" },
      fact: `${quiet.length} of ${students.length} ${students.length === 1 ? "student" : "students"} ${quiet.length === 1 ? "has" : "have"} no answers this week.`,
      detail:
        "A student may have opened a lesson or started work without submitting an answer.",
      names: quiet.map((s) => s.name),
    });
  if (week.problems || week.minutes)
    choices.push({
      label: "How did practice go this week?",
      action: "This week",
      question: { task: "reflect" },
      fact: `${week.working} of ${week.students} practiced for ${PRACTICED_WORDS}.`,
      detail: `Class total · ${minutesWords(week.minutes, "active minute")} · ${week.problems.toLocaleString("en-US")} ${week.problems === 1 ? "answer" : "answers"}`,
    });
  return choices;
}

function Ask({ today }: { today: TodayResponse }) {
  const session = useSession();
  const choices = questions(today);
  const reply = useMutation({
    mutationFn: (question: ClassQuestion) =>
      request(`/school/classes/${today.class.id}/insights`, classAnswer, {
        token: session.token,
        body: question,
      }),
    onError: (error) => reportError(error, "ask about this class"),
    gcTime: 0,
  });
  if (isNotFound(reply.error))
    return <p role="alert">Ask AMP is no longer available for this class.</p>;
  const selected = choices.find(
    (c) =>
      c.question.task === reply.variables?.task &&
      (!("skill" in c.question) ||
        ("skill" in reply.variables &&
          c.question.skill === reply.variables.skill)),
  );
  const answer = reply.data;
  const paused = answer?.status === "limit" || answer?.status === "budget";
  return (
    <div className={styles.body}>
      <div className={styles.options}>
        {choices.map((choice) => (
          <Button
            key={choice.question.task}
            variant={choice === selected ? "primary" : "secondary"}
            aria-pressed={choice === selected}
            title={choice.label}
            disabled={reply.isPending}
            onClick={() => reply.mutate(choice.question)}
          >
            {choice.action}
          </Button>
        ))}
      </div>
      {!selected && (
        <p className={styles.note}>
          Pick a question to see class records and a teaching idea. The AI gets
          only a task and, when needed, the math topic.
        </p>
      )}
      {selected && (
        <section className={styles.response} aria-live="polite">
          <h3>{selected.label}</h3>
          <p className={styles.note}>From class records</p>
          <p>
            <strong>{selected.fact}</strong>
          </p>
          {selected.names && <p>{selected.names.join(" · ")}</p>}
          <p>{selected.detail}</p>
          {reply.isPending ? (
            <Loading>Preparing a teaching idea</Loading>
          ) : answer?.status === "answered" ? (
            <>
              <h3>AI suggestion</h3>
              <p>{answer.idea.try}</p>
              <p>
                <strong>What to listen for</strong>
              </p>
              <p>{answer.idea.listen}</p>
              <p className={styles.note}>Live AI may have errors.</p>
            </>
          ) : paused ? (
            <p>
              AI suggestions are paused for today. Class records are available
              above.
            </p>
          ) : (
            <p role="alert">
              The teaching idea didn’t load. Choose the question again to retry.
            </p>
          )}
        </section>
      )}
    </div>
  );
}

export function ClassInsights({ today }: { today: TodayResponse }) {
  const sheet = useSheet("class-insights");
  return (
    <>
      <Button
        className={styles.entry}
        variant="quiet"
        onClick={sheet.show}
        aria-haspopup="dialog"
        aria-label="Ask AMP"
        title="Ask AMP"
      >
        <span className={mark.orb}>
          <AskMark />
        </span>
        <span className={styles.label}>Ask AMP</span>
      </Button>
      <Sheet
        open={sheet.open}
        onOpenChange={sheet.onOpenChange}
        title="Ask AMP"
        description={today.class.name}
        tall
      >
        {sheet.open && <Ask key={today.class.id} today={today} />}
      </Sheet>
    </>
  );
}
