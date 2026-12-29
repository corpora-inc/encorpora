// ui-own modal: a conversation fills the whole screen; Dialog and Sheet are panels over a page
import * as Dialog from "@radix-ui/react-dialog";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useRef, type ReactNode } from "react";
import {
  classAnswer,
  type ClassQuestion,
} from "../../../../../ai/insights/class-contracts";
import {
  readyWords,
  type ReadyQuestion,
} from "../../../../../ai/insights/ready";
import {
  minutesWords,
  PRACTICED_WORDS,
} from "../../../../../schools/practice-rules";
import type { TodayResponse } from "../../../../../schools/today-contracts";
import { request } from "../../../../lib/api";
import { isNotFound, reportError } from "../../../../lib/report-error";
import { useSession } from "../../../../lib/session";
import { EntityLink } from "../../../../nav/links";
import { useSheet } from "../../../../nav/sheet";
import { Button, buttonClass } from "../../../../ui/Button";
import { Loading } from "../../../../ui/Loading";
import { CloseControl } from "../../../../ui/LayerControls";
import { AskMark } from "../../../family/insights/AskMark";
import mark from "../../../family/insights/AskMark.module.css";
import {
  askInsight,
  insightStatusOptions,
  useInsightThreads,
  type InsightPlace,
  type Prepared,
  type Question,
} from "../../../family/insights/api";
import {
  Conversation,
  Questions,
  useWindowFrame,
} from "../../../family/insights/Conversation";
import insights from "../../../family/insights/Insights.module.css";
import { orgOptions } from "../../api";
import type { AuthSession } from "../../../../auth";
import { useDemoOrg } from "../../demo/DemoSetupAction";
import { classKey } from "../teacher-api";
import styles from "./ClassInsights.module.css";

type Choice = {
  label: string;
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
        question: { task: "reteach", skill },
        ...evidence,
      },
      {
        label: "Give me an exit question",
        question: { task: "check", skill },
        ...evidence,
      },
    );
  }
  const quiet = students.filter((s) => s.weekProblems === 0);
  if (quiet.length)
    choices.push({
      label: "Who hasn’t answered this week?",
      question: { task: "practice" },
      fact: `${quiet.length} of ${students.length} ${students.length === 1 ? "student" : "students"} ${quiet.length === 1 ? "has" : "have"} no answers this week.`,
      detail:
        "A student may have opened a lesson or started work without submitting an answer.",
      names: quiet.map((s) => s.name),
    });
  if (week.problems || week.minutes)
    choices.push({
      label: "How did practice go this week?",
      question: { task: "reflect" },
      fact: `${week.working} of ${week.students} practiced for ${PRACTICED_WORDS}.`,
      detail: `Class total · ${minutesWords(week.minutes, "active minute")} · ${week.problems.toLocaleString("en-US")} ${week.problems === 1 ? "answer" : "answers"}`,
    });
  return choices;
}

/** AMP's ready-made tasks, and the one last asked. Their request names no
 * student and no record. */
function useTasks(today: TodayResponse) {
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
  const selected = choices.find(
    (c) =>
      c.question.task === reply.variables?.task &&
      (!("skill" in c.question) ||
        ("skill" in reply.variables &&
          c.question.skill === reply.variables.skill)),
  );
  return { choices, reply, selected };
}
type Asked = ReturnType<typeof useTasks>;

/** A task's answer, read as the conversation's own are: the question, what
 * the class's records say, then the idea. */
function TaskAnswer({ reply, selected }: Asked) {
  if (isNotFound(reply.error))
    return <p role="alert">Ask AMP is no longer available for this class.</p>;
  if (!selected) return null;
  const answer = reply.data;
  return (
    <section
      className={`${insights.thread} ${styles.answer}`}
      aria-live="polite"
    >
      <h2 className={insights.question}>{selected.label}</h2>
      <div className={insights.part}>
        <h3>From class records</h3>
        <p>
          <strong>{selected.fact}</strong>
        </p>
        {/* One student is named in the line above. */}
        {selected.names && selected.names.length > 1 && (
          <p>{selected.names.join(" · ")}</p>
        )}
        <p>{selected.detail}</p>
      </div>
      {reply.isPending ? (
        <Loading>Preparing a teaching idea</Loading>
      ) : answer?.status === "answered" ? (
        <>
          <div className={insights.part}>
            <h3>AI suggestion</h3>
            <p>{answer.idea.try}</p>
          </div>
          <div className={insights.part}>
            <h3>What to listen for</h3>
            <p>{answer.idea.listen}</p>
          </div>
          <p className={insights.fine}>Live AI may have errors.</p>
        </>
      ) : answer?.status === "limit" || answer?.status === "budget" ? (
        <p>AI suggestions are paused for today.</p>
      ) : (
        <div className={insights.part}>
          <p role="alert">The teaching idea didn’t load.</p>
          <Button
            variant="secondary"
            onClick={() => reply.mutate(selected.question)}
          >
            Try again
          </Button>
        </div>
      )}
    </section>
  );
}

/** What there is to ask: the ready-made tasks, then questions about the
 * class where it has them. The mark and the heading go once something is
 * asked. */
function Choices({
  asked: { choices, reply, selected },
  about = [],
  ask,
  children,
}: {
  asked: Asked;
  about?: readonly Question[];
  ask?: (question: Question) => void;
  /** What is sent, or what would open the question box. */
  children: ReactNode;
}) {
  const tasks = choices.filter((choice) => choice !== selected);
  return (
    <div className={selected ? styles.next : insights.start}>
      {!selected && (
        <>
          <span className={mark.orb}>
            <AskMark />
          </span>
          <h2>What would you like to know?</h2>
        </>
      )}
      <div className={styles.choices} data-two={!!ask || undefined}>
        <Questions
          questions={tasks.map((choice) => choice.label)}
          ask={(asked) => {
            const choice = tasks.find((entry) => entry.label === asked);
            if (choice && !reply.isPending) reply.mutate(choice.question);
          }}
        />
        {ask && <Questions questions={about} ask={ask} />}
      </div>
      {children}
    </div>
  );
}

/** A class with the ready-made tasks alone: they fill the window, and one
 * line says what opens the teacher's own questions. */
function TasksOnly({ today }: { today: TodayResponse }) {
  const asked = useTasks(today);
  const session = useSession();
  const org = useQuery({
    ...orgOptions(session, today.class.orgId),
    refetchOnMount: false,
  }).data;
  const reads = org?.can?.includes("privacy.read");
  return (
    <div className={insights.scroller}>
      <TaskAnswer {...asked} />
      <div className={insights.thread}>
        <Choices asked={asked}>
          {/* A tutoring group has no school agreement to accept. */}
          {org?.kind === "school" && (
            <p className={insights.fine}>
              To ask your own questions here, a school admin accepts AMP’s
              current data agreement
              {reads ? (
                <>
                  {" on the school’s "}
                  <Link
                    to="/$"
                    params={{ _splat: `school/${today.class.orgId}/privacy` }}
                  >
                    Privacy page
                  </Link>
                  .
                </>
              ) : (
                " on the school’s Privacy page."
              )}
            </p>
          )}
        </Choices>
      </div>
    </div>
  );
}

const classQuestions = (
  session: AuthSession,
  { id, orgId }: TodayResponse["class"],
): InsightPlace => ({
  id: `${session.accountId}:${id}`,
  path: `/school/classes/${id}/questions`,
  status: classKey(session, { org: orgId, class: id }, "questions"),
});

/** A question AMP wrote, sent as which one and whose (a student's id), never
 * as its words: they hold a name, which may have changed or left the class
 * since the page opened (ai/insights/ready.ts). */
const prepared = (ask: ReadyQuestion, name = ""): Prepared => ({
  words: readyWords(ask, name),
  ask,
});
const howIs = ({ id, name }: { id: string; name: string }) =>
  prepared({ ready: "how", learner: id }, name);

/** What a teacher asks that the ready-made tasks don't: about one student,
 * by name, and about the class. */
function firstQuestions({ todos, students }: TodayResponse): Question[] {
  const one = todos.find((todo) => todo.kind === "stuck") ?? { students };
  return [
    ...(students.length > 3 ? [prepared({ ready: "pull-aside" })] : []),
    ...one.students.slice(0, 1).map(howIs),
    "Who is ready for more?",
    "Whose level went up this month?",
  ];
}

/** The tasks and any question about the class (docs/ai-help.md). The server
 * says which classes have it, at every question. */
function Ask({ today }: { today: TodayResponse }) {
  const session = useSession();
  const place = classQuestions(session, today.class);
  const status = useQuery(insightStatusOptions(session, place));
  const asked = useTasks(today);
  if (status.isPending) return <Loading>Loading questions</Loading>;
  return (
    <Conversation
      place={place}
      lead={<TaskAnswer {...asked} />}
      start={(ask) => (
        <Choices asked={asked} about={firstQuestions(today)} ask={ask}>
          <p className={insights.fine}>
            AI answers from the class’s records, sent without names.
          </p>
        </Choices>
      )}
      open={({ label, to }) =>
        to.kind === "student" ? (
          <EntityLink
            entity={{ kind: "student", id: to.person }}
            className={buttonClass("secondary")}
          >
            {label}
          </EntityLink>
        ) : to.kind === "skill" ? (
          <EntityLink
            entity={{ kind: "skill", id: to.skill }}
            className={buttonClass("secondary")}
          >
            {label}
          </EntityLink>
        ) : null
      }
      done={(none, restart) => (
        <div className={insights.done}>
          <p>
            {none === "paused"
              ? "AI answers are paused until tomorrow."
              : none
                ? "That’s all the questions for today. Ask more tomorrow."
                : "Start a new set of questions."}
          </p>
          {!none && (
            <Button variant="primary" onClick={restart}>
              New questions
            </Button>
          )}
        </div>
      )}
    />
  );
}

/** Ask AMP over a class's Today: the whole window, as a family's is, with
 * the cross back to where the teacher was. `student`: over that student's
 * page, where the tap itself asks how they are doing, in the class's one
 * thread; the teacher goes on from the answer. */
export function ClassInsights({
  today,
  student,
}: {
  today: TodayResponse;
  student?: { id: string; name: string; first: string };
}) {
  const sheet = useSheet(
    student ? `class-insights:${student.id}` : "class-insights",
  );
  // Anyone can type a real student's details into the demo's box.
  const demo = useDemoOrg(today.class.orgId);
  const session = useSession();
  const frame = useWindowFrame();
  const opener = useRef<HTMLSpanElement>(null);
  // What is left to ask is here before the window opens.
  useQuery({
    ...insightStatusOptions(session, classQuestions(session, today.class)),
    enabled: !!today.canAskRecords,
  });
  const label = student ? `Ask AMP about ${student.first}` : "Ask AMP";
  const show = () => {
    sheet.show();
    if (!student) return;
    const place = classQuestions(session, today.class);
    const question = howIs(student);
    const last = useInsightThreads.getState().threads[place.id]?.at(-1);
    // Opened again with the answer still there: it is read again, not asked.
    if (last?.state !== "waiting" && last?.question !== question.words)
      void askInsight(session, place, question);
  };
  return (
    <Dialog.Root open={sheet.open} onOpenChange={sheet.onOpenChange}>
      <span ref={opener}>
        <Button
          className={styles.entry}
          variant="quiet"
          onClick={show}
          aria-haspopup="dialog"
          aria-label={label}
          title={label}
        >
          <span className={mark.orb}>
            <AskMark />
          </span>
          <span className={styles.label} data-ask-label="">
            {label}
          </span>
        </Button>
      </span>
      <Dialog.Portal>
        <Dialog.Content
          ref={frame}
          className={`${insights.screen} ${styles.window}`}
          data-class-questions=""
          aria-describedby={undefined}
          tabIndex={-1}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            (event.currentTarget as HTMLElement | null)?.focus({
              preventScroll: true,
            });
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            opener.current
              ?.querySelector("button")
              ?.focus({ preventScroll: true });
          }}
        >
          <header className={insights.bar}>
            <Dialog.Title className={insights.title}>
              <span className={mark.orb}>
                <AskMark />
              </span>
              Ask AMP
              <span className={styles.about}>
                {demo ? "Made-up class. Leave real students out." : null}
              </span>
            </Dialog.Title>
            <CloseControl />
          </header>
          {today.canAskRecords ? (
            <Ask key={today.class.id} today={today} />
          ) : (
            <TasksOnly key={today.class.id} today={today} />
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
