import { areas, strandAreas } from "../curriculum/areas";
import { skills, skillTitle } from "../curriculum/catalog";
import { areaLevels } from "../learning/area-levels";
import type { CheckpointProgress } from "../learning/checkpoint-progress";
import type { Frontier } from "../learning/frontier";
import { reportFrontier } from "../learning/frontier-report";
import { summarize } from "./progress";
import type { Outcome } from "./repository";

/** A rise in an area's level worth saying at a checkpoint: at least this
 * much of a grade (the recap's "strongest in" margin, continue/Recap.tsx)… */
export const RISE_MIN = 0.3;
/** …on a level resting on at least this many answers (fewer, and the area
 * rows draw it dashed: features/learners/AreaRows.tsx). */
export const RISE_ANSWERS = 10;

/** An attempt and where it falls: up to the last checkpoint (`before`),
 * between it and this one (`in`), or after this one. */
export type PlacedAttempt = {
  outcome: Pick<
    Outcome,
    "skillId" | "correct" | "assisted" | "createdAt" | "evidenceSource"
  >;
  window: "before" | "in" | "after";
};

const titleOf = (id: string) =>
  skills.find((skill) => skill.id === id)?.title ?? skillTitle(id);
const independent = (o: PlacedAttempt["outcome"]) => o.correct && !o.assisted;

/**
 * What moved between two checkpoints, from the learner's own answers only:
 * the areas whose level rose (never a fall: a level settling lower is the
 * estimate learning, not news), the skills that became strong, and what was
 * practiced. `before` and `after` are the frontier replayed to each
 * checkpoint's answers.
 */
export function checkpointProgress({
  at,
  since,
  before,
  after,
  attempts,
}: {
  at: number;
  since: number;
  before: Frontier;
  after: Frontier;
  /** Every attempt, in evidence order. */
  attempts: readonly PlacedAttempt[];
}): CheckpointProgress {
  const area = (frontier: Frontier) =>
    areaLevels(
      reportFrontier(frontier).strands,
      (strand) => strandAreas[strand],
    );
  const from = area(before);
  const to = area(after);
  const rises = areas
    .flatMap(({ id, title }) => {
      const a = from[id];
      const b = to[id];
      return a &&
        b &&
        b.answered >= RISE_ANSWERS &&
        b.level - a.level >= RISE_MIN
        ? [{ area: id, title, from: a.level, to: b.level }]
        : [];
    })
    .sort((x, y) => y.to - y.from - (x.to - x.from));

  const inWindow = attempts.filter((a) => a.window === "in");
  const online = inWindow.filter((a) => a.outcome.evidenceSource !== "paper");
  const touched = [...new Set(inWindow.map((a) => a.outcome.skillId))];
  const strong = (list: readonly PlacedAttempt[]) =>
    new Set(
      summarize(
        list.map((a) => a.outcome as Outcome),
        touched,
      )
        .filter((skill) => skill.status === "review-ready")
        .map((skill) => skill.skillId),
    );
  const wasStrong = strong(attempts.filter((a) => a.window === "before"));
  const isStrong = strong(attempts.filter((a) => a.window !== "after"));
  const learned = touched
    .filter((id) => isStrong.has(id) && !wasStrong.has(id))
    .map((id) => ({ id, title: titleOf(id) }));

  const counts = new Map<string, number>();
  for (const { outcome } of online)
    counts.set(outcome.skillId, (counts.get(outcome.skillId) ?? 0) + 1);
  const practiced = [...counts]
    .sort(([, x], [, y]) => y - x)
    .slice(0, 3)
    .map(([id]) => ({ id, title: titleOf(id) }));

  return {
    at,
    since,
    answered: online.length,
    independent: online.filter((a) => independent(a.outcome)).length,
    rises,
    learned,
    practiced,
  };
}
