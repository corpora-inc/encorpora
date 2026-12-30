import type { ReactNode } from "react";
import type { Lesson } from "../../../content/lessons";
import type { GradeBand } from "../../../curriculum/types";
import { noteAllowed } from "../../../feedback/problem-flags";
import { gradeNumber } from "../../../learning/frontier";
import { calculatorAllowed } from "../../../math/calculator";
import type { TemplateMetadata } from "../../../math/contracts";
import type { Step } from "../../../math/scene/timeline";
import type { Outcome } from "../../../server/repository";
import type { ProgressSnapshot } from "../../../server/progress";
import type { HintedProblem } from "../../lib/problem-hints";
import { nativeRuntime } from "../../native-runtime";
import { PracticeWorkspace } from "../../PracticeWorkspace";
import { AnswerFeedback } from "./AnswerFeedback";
import { Celebration } from "./celebration/Celebration";
import {
  carriedHint,
  explainActions,
  problemLesson,
  reportProblem,
  requestHint,
  type LearningApi,
  type ShownHint,
} from "./problem-requests";
import { canListen } from "./Listen";
import { ProblemGrade } from "./ProblemGrade";
import { RewardsSeam } from "./RewardsSeam";

/** What practice reads of the lesson catalog for a problem. */
export type ProblemCatalog = {
  templates: TemplateMetadata[];
  lessons: Lesson[];
  skills: {
    id: string;
    title: string;
    gradeBand: string;
    strand: string;
    prerequisites?: string[];
    description?: string;
  }[];
};

type Props = {
  learner: {
    id: string;
    birthYear?: number | null;
    namePending?: boolean;
    satMathFocus?: boolean;
  };
  /** A school student's own sign-in (their report's note is held back while
   * their name is pending). */
  student: boolean;
  /** Account scope for the answer's progress read; never a credential. */
  accountId: string | null;
  catalog: ProblemCatalog | null;
  /** The lesson the problem's batch named, where the catalog has none. */
  lesson: Lesson | null;
  problem: HintedProblem;
  api: LearningApi;
  /** The host's way to run a request: its busy state and its error line. */
  action: (run: () => Promise<void>) => void;
  response: string;
  setResponse: (value: string) => void;
  outcome: Outcome | null;
  hint: string;
  hintCue: { problemId: string; steps: Step[] } | null;
  showHint: (hint: ShownHint) => void;
  pending: boolean;
  busy: boolean;
  error: string;
  clearError: () => void;
  submit: () => void;
  skip?: () => void;
  next: () => void;
  /** The way on after the answer, where it is not the next problem. */
  nextLabel?: ReactNode;
  easier?: () => void;
  returnToMixed?: () => void;
  /** A skill or problem type offered with the answer, to practice next. */
  choose?: (templateId: string, skillId?: string) => void;
  /** The learner's answers with this one, toward their first result. */
  finding?: number;
  exit: () => void;
  exitHref: string;
  /** The app frame's bar (app/AppShell.tsx, or the overlay's own) holds the
   * topic and tools. */
  toolbarInFrame: boolean;
  navigation?: ReactNode;
  /** The points badge: the way to the market (`way`), a picture only
   * (`picture`), or none. */
  rewards: "way" | "picture" | null;
  /** Plays the lesson's film in place, instead of going to its page. */
  playFilm?: (templateId: string) => void;
};

/**
 * One practice problem as practice shows it: the workspace with its grade,
 * calculator rule, lesson, hint, AI help, report, celebration, the answer's
 * progress and the points badge, every request the same. The practice
 * screen (app/LegacyApp.tsx) and a problem over a paused game
 * (features/practice-overlay) both draw it; each keeps its own state and
 * says what comes after the answer.
 */
export function PracticeProblem(props: Props) {
  const { learner, problem, catalog, api } = props;
  const skill = catalog?.skills.find((entry) => entry.id === problem.skillId);
  return (
    <>
      {/* Rewards' points and the way to the market (only where they are on:
       * practice/RewardsSeam.tsx), outliving each problem. */}
      {!nativeRuntime && props.rewards && (
        <RewardsSeam
          problemId={problem.id}
          outcome={props.outcome}
          way={props.rewards === "way"}
        />
      )}
      <PracticeWorkspace
        navigation={props.navigation}
        toolbarInFrame={props.toolbarInFrame}
        exit={props.exit}
        exitHref={props.exitHref}
        returnToMixed={props.returnToMixed}
        key={problem.id}
        problem={problem}
        meta={catalog?.templates.find((t) => t.id === problem.templateId)}
        skillTitle={skill?.title}
        satMathFocus={!!learner.satMathFocus}
        strand={skill?.strand}
        topicGrade={
          <ProblemGrade
            learnerId={learner.id}
            problemId={problem.id}
            strand={skill?.strand ?? "math"}
            band={skill?.gradeBand}
          />
        }
        error={props.error}
        clearError={props.clearError}
        calculator={calculatorAllowed(
          { id: problem.templateId },
          skill?.strand,
          gradeNumber[skill?.gradeBand as GradeBand] ?? 0,
        )}
        listen={canListen(skill?.gradeBand)}
        lesson={
          catalog?.lessons.find((entry) =>
            entry.templateIds.includes(problem.templateId),
          ) ?? props.lesson
        }
        reportProblem={
          // The native bridge has no report route; never offer one there.
          nativeRuntime
            ? undefined
            : (body) => reportProblem(api, learner.id, body)
        }
        // The server offers it with the answer; the native bridge has no
        // route for it.
        explain={
          nativeRuntime
            ? undefined
            : explainActions(api, learner.id, problem.id)
        }
        reportNote={noteAllowed({
          trial: false,
          schoolRestricted: props.student && learner.namePending === true,
          birthYear: learner.birthYear,
        })}
        response={props.response}
        setResponse={props.setResponse}
        outcome={props.outcome}
        celebration={<Celebration outcome={props.outcome} problem={problem} />}
        answerFeedback={
          props.outcome &&
          catalog && (
            <AnswerFeedback
              key={props.outcome.id}
              outcome={props.outcome}
              finding={props.finding}
              skills={catalog.skills}
              templates={catalog.templates}
              identity={["account", props.accountId ?? "", learner.id]}
              loadProgress={() =>
                api<ProgressSnapshot>(
                  `/learners/${learner.id}/progress?skill=${encodeURIComponent(props.outcome!.skillId)}`,
                )
              }
              busy={props.busy}
              choose={props.choose}
            />
          )
        }
        hint={props.hint}
        hintCue={props.hintCue}
        busy={props.busy}
        pending={props.pending}
        submit={props.submit}
        skip={props.skip}
        easier={props.easier}
        next={props.next}
        nextLabel={props.nextLabel}
        playFilm={props.playFilm}
        requestLesson={() => problemLesson(api, learner.id, problem.id)}
        requestHint={() => {
          // The batch's hint shows in the frame the press paints; only an
          // older batch without one waits on the server.
          const carried = carriedHint(problem);
          if (carried) return props.showHint(carried);
          props.action(async () =>
            props.showHint(await requestHint(api, learner.id, problem.id)),
          );
        }}
      />
    </>
  );
}
