import type { Frontier } from "../../learning/frontier.js";
import { masteredSkills } from "../trial-progress.js";
import {
  defaultPracticeSettings,
  type PracticeSettings,
} from "../../learning/practice-settings.js";
import {
  visitPrior,
  VISIT_ANSWERS,
  type VisitStart,
} from "../../learning/visit-start.js";
import { projectSkillEvidence, type SkillEvidence } from "../evidence.js";
import {
  advanceLearnerFrontier,
  newLearnerFrontier,
  readLearnerFrontier,
  type LearnerObservation,
} from "../learner-frontier.js";
import type { LearnerSkillProgress } from "../progress.js";
import {
  ApiError,
  type LearnerTransaction,
  type Outcome,
  type SavedProblem,
} from "../repository.js";

/** What a visit can't do: anything an account keeps. */
const signIn = () => new ApiError(401, "sign_in_to_continue");

/**
 * A visitor's practice as a learner's (`LearnerTransaction`), held in memory
 * for one request: their answers come from the browser, checked
 * (server/visit/seal.ts), and nothing is written anywhere. The planner, the
 * grader and the level read it exactly as they read a learner's database
 * transaction (server/practice-serve.ts), so a visit plans, grades and
 * estimates as a new learner's first session does.
 *
 * What it gains (the problems served, the answer recorded) is collected for
 * the route to seal and sign back to the browser.
 */
export class VisitTransaction implements LearnerTransaction {
  /** Problems served or changed in this request. */
  readonly served: SavedProblem[] = [];
  /** The answer recorded in this request, if any. */
  recorded: Outcome | null = null;
  private readonly settings = defaultPracticeSettings();
  constructor(
    private readonly start: VisitStart,
    /** The visit's answers so far, oldest first. */
    private readonly outcomes: readonly Outcome[],
    /** The problem this request is about (sealed in the browser). */
    private open: SavedProblem | null = null,
    /** Planning what would come next past the visit's last answer (its
     * result's "Up next", which the kept learner's practice opens on). */
    private readonly mode: { preview?: boolean } = {},
  ) {}

  async practiceSettings(): Promise<PracticeSettings> {
    return this.settings;
  }
  async classLooks() {
    return [];
  }
  async practiceChange() {
    return undefined;
  }
  async savePracticeChange(): Promise<void> {
    throw signIn();
  }
  async startingPoint() {
    return { band: null, policyVersion: 1 as const, excludedStrands: [] };
  }
  async setStartingPoint(): Promise<void> {
    throw signIn();
  }
  async setBirthYear(): Promise<void> {
    throw signIn();
  }
  async satMathFocus() {
    return false;
  }
  async setSatMathFocus(): Promise<void> {
    throw signIn();
  }
  /** The level as a learner's is read (PgTransaction `currentFrontier`):
   * the start, then every answer folded in, in order. */
  async frontier(now = Date.now()): Promise<Frontier> {
    return this.frontierFrom(this.outcomes, now);
  }
  private frontierFrom(outcomes: readonly Outcome[], now: number) {
    const prior = visitPrior(this.start);
    const state = newLearnerFrontier({
      epoch: this.settings.epoch,
      start: prior.start,
      ...(prior.startSd !== undefined ? { startSd: prior.startSd } : {}),
      gradeStart: prior.gradeStart,
      strandStarts: {},
    });
    return readLearnerFrontier(
      advanceLearnerFrontier(state, observations(outcomes)),
      now,
    );
  }
  async saveLevelDay(): Promise<void> {}
  async isAdult() {
    return false;
  }
  async isSimulation() {
    return false;
  }
  async namePending() {
    return true;
  }
  async recentAttempts() {
    return this.outcomes.slice(-12).map((outcome, i, recent) => ({
      ...outcome,
      ingestionSequence: String(this.outcomes.length - recent.length + i + 1),
    }));
  }
  async skillEvidence(): Promise<SkillEvidence[]> {
    return projectSkillEvidence(
      this.outcomes.map((outcome, i) => ({
        ...outcome,
        ingestionSequence: String(i + 1),
      })),
    ).sort((a, b) => a.skillId.localeCompare(b.skillId));
  }
  async attemptByRequest(requestId: string) {
    return this.outcomes.find((outcome) => outcome.requestId === requestId);
  }
  async attemptByProblem(problemId: string) {
    return this.outcomes.find((outcome) => outcome.problemId === problemId);
  }
  /** As PgTransaction's: each skill's evidence, for the answer's feedback. */
  async progress(skillIds: string[]): Promise<LearnerSkillProgress[]> {
    const bySkill = new Map(
      (await this.skillEvidence()).map((entry) => [entry.skillId, entry]),
    );
    return skillIds.map((skillId) => {
      const state = bySkill.get(skillId);
      return {
        skillId,
        attempts: state?.attempts ?? 0,
        independentCorrect: state?.independentCorrect ?? 0,
        recentIndependentCorrect: state?.recentIndependentCorrect ?? 0,
        status: state?.status ?? "new",
        lastPracticedAt: state?.lastPracticedAt ?? null,
        reviewDueAt:
          state?.reviewDueAt == null
            ? null
            : new Date(state.reviewDueAt).toISOString(),
        independentOccasions: state?.creditedRetrievals ?? 0,
        recent: (state?.recentOutcomes ?? []).map(
          ({ correct, assisted, createdAt }) => ({
            correct,
            assisted,
            at: createdAt,
          }),
        ),
      };
    });
  }
  async skillWork(): Promise<never> {
    throw signIn();
  }
  async problem(id: string) {
    return this.open?.public.id === id ? this.open : undefined;
  }
  async saveProblem(problem: SavedProblem) {
    this.open = problem;
    const at = this.served.findIndex((p) => p.public.id === problem.public.id);
    if (at >= 0) this.served[at] = problem;
    else this.served.push(problem);
  }
  async saveProblems(problems: readonly SavedProblem[]) {
    for (const problem of problems) await this.saveProblem(problem);
  }
  async saveAttempt(outcome: Outcome) {
    this.recorded = outcome;
  }
  async saveSkip(): Promise<void> {
    throw signIn();
  }
  async recentSkips() {
    return [];
  }
  async hasAccess() {
    return false;
  }
  async freeAllowance(): Promise<never> {
    // `trialRemaining` answers first: a visit's allowance is its answers.
    throw signIn();
  }
  /** A visit's answers left before its result: the allowance a trial has,
   * so serving and answering stop there as a trial's do. */
  async trialRemaining() {
    if (this.mode.preview) return 1;
    return Math.max(
      0,
      VISIT_ANSWERS - this.outcomes.length - (this.recorded ? 1 : 0),
    );
  }
  async trialProgress() {
    return null;
  }
  async masteredSkills() {
    return masteredSkills(
      projectSkillEvidence(
        [...this.outcomes, ...(this.recorded ? [this.recorded] : [])].map(
          (outcome, i) => ({ ...outcome, ingestionSequence: String(i + 1) }),
        ),
      ),
    );
  }
  async frontierAfter(answers: number) {
    return this.frontierFrom(this.outcomes.slice(0, answers), Date.now());
  }
  async frontierTrend(): Promise<never> {
    throw signIn();
  }
  /** A visit ends at its first result, well before the first checkpoint. */
  async checkpoint(): Promise<never> {
    throw signIn();
  }
  async trialPaywall(): Promise<void> {
    throw signIn();
  }
  async birthYear() {
    return null;
  }
  async flag() {
    return undefined;
  }
  async saveFlag(): Promise<void> {
    throw signIn();
  }
  async workbooks() {
    return [];
  }
  async workbook() {
    return undefined;
  }
  async saveWorkbook(): Promise<never> {
    throw signIn();
  }
  async setWorkbookPaper(): Promise<void> {
    throw signIn();
  }
  async workbookByCode() {
    return undefined;
  }
  async paperResultCounts() {
    return new Map<string, number>();
  }
  async recentWorkbooks() {
    return [];
  }
}

/** Answers as the level reads them (`observationColumns` in
 * server/repository.ts): in order, all from the first practice revision. */
export function observations(
  outcomes: readonly Outcome[],
): LearnerObservation[] {
  return outcomes.map((outcome, i) => ({
    templateId: outcome.templateId,
    correct: outcome.correct,
    assisted: outcome.assisted,
    createdAt: outcome.createdAt,
    ...(outcome.evidenceWeight !== undefined
      ? { evidenceWeight: outcome.evidenceWeight }
      : {}),
    ...(outcome.guessChance !== undefined
      ? { guessChance: outcome.guessChance }
      : {}),
    practiceRevision: 0,
    sequence: String(i + 1),
  }));
}
