import { useCurriculumDetails } from "../curriculum/CurriculumDetails";
import { useQuery } from "@tanstack/react-query";
import { qk } from "../../lib/keys";
import { useRef, useState } from "react";
import type { Outcome } from "../../../server/repository";
import type { ProgressSnapshot } from "../../../server/progress";
import { FocusDialog } from "../../PracticeWorkspace";
import { FindingLevel } from "../level/LevelDots";
import { bandLabel } from "../pathways/model";
import {
  answerPathways,
  answersToStrength,
  type AnswerSkill,
} from "./answer-pathways";
import { answerProgressSchema } from "./answer-progress";
import styles from "./AnswerFeedback.module.css";
import { useEvidenceMoments } from "./celebration/Celebration";
import { usePoints } from "./points";

const pointsText = (n: number) =>
  `${n.toLocaleString("en-US")} ${n === 1 ? "point" : "points"}`;

/** What the answer paid in rewards, when they are on for the learner: the
 * server's answer then carries it (docs/rewards.md, "Endpoints"). */
function paidBy(outcome: object): { earned: number; balance: number } | null {
  const reward = (outcome as { reward?: unknown }).reward;
  if (!reward || typeof reward !== "object") return null;
  const { earned, balance } = reward as Record<string, unknown>;
  return typeof earned === "number" && typeof balance === "number"
    ? { earned, balance }
    : null;
}

export function AnswerFeedback({
  outcome,
  skills,
  templates,
  identity,
  loadProgress,
  choose,
  busy,
  finding,
  warmUp,
}: {
  outcome: Outcome;
  skills: readonly AnswerSkill[];
  templates: readonly { id: string; skillId: string }[];
  /** Account/trial and learner scope; never a credential. */
  identity: readonly string[];
  loadProgress: () => Promise<ProgressSnapshot>;
  choose?: (templateId: string, skillId?: string) => void;
  busy: boolean;
  /** The learner's answers with this one, while they count toward the
   * first result (features/level/first-result.ts). */
  finding?: number;
  /** A visit's: its first answers are a warm-up (`FindingLevel`). */
  warmUp?: boolean;
}) {
  const { shown, scope } = useCurriculumDetails();
  const [reveal, setReveal] = useState<string | null>(null);
  const details = shown || reveal === scope;
  const paths = answerPathways(outcome.skillId, skills, templates);
  const progress = useQuery({
    queryKey: qk.answerFeedback(identity, outcome.id),
    queryFn: async ({ signal }) => {
      const progress = await loadProgress();
      signal.throwIfAborted();
      return answerProgressSchema.parse(progress);
    },
    staleTime: Infinity,
    gcTime: 60_000,
    retry: false,
    enabled: outcome.correct && !outcome.skipped,
  });
  const evidence = progress.data?.skills.find(
    (s) => s.skillId === outcome.skillId,
  );
  // The learner's points with this answer counted (null: not known here).
  const points = usePoints(outcome);
  const paid = paidBy(outcome);
  // Colorful's Strong and Earned moments, as the skill's record arrives.
  useEvidenceMoments(outcome, evidence);
  const [direction, setDirection] = useState<"buildsOn" | "leadsTo" | null>(
    null,
  );
  const trigger = useRef<HTMLButtonElement | null>(null);
  if (!paths.skill?.title) return null;
  return (
    <div className={styles.feedback} data-answer-feedback>
      <div className={styles.skillLine}>
        <strong>{paths.skill.title}</strong>
        {paid ? (
          // Rewards on: the points are rewards' (the server's answer says
          // what this one paid), the one count practice shows.
          paid.earned > 0 && (
            <span className={styles.xp} data-points={paid.balance}>
              {`+${paid.earned} · ${pointsText(paid.balance)}`}
            </span>
          )
        ) : (
          outcome.correct &&
          !outcome.assisted &&
          !outcome.skipped && (
            <span className={styles.xp} data-points={points ?? undefined}>
              {points == null ? "+1 point" : `+1 · ${pointsText(points)}`}
            </span>
          )
        )}
      </div>
      {outcome.correct && !outcome.skipped && (
        <div
          className={styles.strength}
          aria-live="polite"
          aria-busy={progress.isPending}
          data-strength=""
        >
          {progress.isError ? (
            <span>
              Progress unavailable.{" "}
              <button onClick={() => void progress.refetch()}>Retry</button>
            </span>
          ) : evidence ? (
            <>
              <span className={styles.recent} aria-hidden="true">
                {Array.from({ length: 5 }, (_, i) => {
                  const answer = evidence.recent?.[i];
                  return (
                    <i
                      key={i}
                      data-state={
                        !answer
                          ? "empty"
                          : answer.correct && !answer.assisted
                            ? "independent"
                            : "practiced"
                      }
                    />
                  );
                })}
              </span>
              <span>
                <strong>
                  {evidence.status === "review-ready" ? "Strong" : "Building"}
                </strong>
                <small>
                  {evidence.status === "review-ready"
                    ? `${evidence.recentIndependentCorrect} of 5 recent answers without help`
                    : `${answersToStrength(evidence.recent)} more correct without help for Strong`}
                </small>
              </span>
            </>
          ) : progress.isPending ? (
            // The loaded layout, wordless: the bars and the two lines' boxes
            // hold their places and shine, so the strength arriving moves
            // nothing and no status is read out.
            <>
              <span className={styles.recent} aria-hidden="true">
                {Array.from({ length: 5 }, (_, i) => (
                  <i key={i} data-state="empty" />
                ))}
              </span>
              <span
                className={`${styles.pending} amp-skeleton`}
                aria-hidden="true"
                data-strength-pending=""
              >
                <span />
                <span />
                <span />
              </span>
            </>
          ) : (
            <span>Skill practiced</span>
          )}
        </div>
      )}
      {finding !== undefined && (
        <FindingLevel
          answered={finding}
          missed={!outcome.correct || !!outcome.assisted}
          warmUp={warmUp}
        />
      )}
      {choose &&
        (paths.buildsOn.length > 0 ||
          (outcome.correct && paths.leadsTo.length > 0)) && (
          <div
            className={styles.connections}
            aria-label="Explore connected skills"
          >
            {(["buildsOn", "leadsTo"] as const).map((which) =>
              paths[which].length > 0 &&
              (which === "buildsOn" || outcome.correct) ? (
                <button
                  key={which}
                  disabled={busy}
                  onClick={(event) => {
                    trigger.current = event.currentTarget;
                    setDirection(which);
                  }}
                >
                  <span aria-hidden="true">
                    {which === "buildsOn" ? "↙" : "↗"}
                  </span>
                  {which === "buildsOn" ? "Builds on" : "Leads to"}
                </button>
              ) : null,
            )}
          </div>
        )}
      {direction && choose && (
        <FocusDialog
          title={direction === "buildsOn" ? "Builds on" : "Leads to"}
          close={() => setDirection(null)}
          returnFocus={trigger.current}
        >
          <p className={styles.intro}>Choose a skill to practice.</p>
          {!shown && (
            <button
              type="button"
              className="text-button"
              aria-label={
                details
                  ? "Hide details: curriculum grades"
                  : "Show details: curriculum grades"
              }
              aria-pressed={details}
              onClick={() => setReveal(details ? null : scope)}
            >
              {details ? "Hide details" : "Show details"}
            </button>
          )}
          {details && (
            <p className={styles.intro}>
              Grades place each skill in the curriculum. They aren’t your level.
            </p>
          )}
          <ul className={styles.choices}>
            {paths[direction].map((skill, index) => (
              <li key={skill.id}>
                {skill.foundation &&
                  !paths[direction][index - 1]?.foundation && (
                    <h3 className={styles.foundationHeading}>
                      Supporting skills
                    </h3>
                  )}
                <button
                  disabled={busy}
                  onClick={() => {
                    setDirection(null);
                    choose(skill.templateId, skill.id);
                  }}
                >
                  <span className={styles.choiceContent}>
                    {details && skill.gradeBand && (
                      <span className={styles.grade}>
                        {bandLabel(skill.gradeBand)}
                      </span>
                    )}
                    <strong>{skill.title}</strong>
                    {skill.connected ? (
                      <small>
                        {skill.connected.label} · {skill.connected.explanation}
                      </small>
                    ) : (
                      skill.description && <small>{skill.description}</small>
                    )}
                  </span>
                  <span aria-hidden="true">→</span>
                </button>
              </li>
            ))}
          </ul>
        </FocusDialog>
      )}
    </div>
  );
}
