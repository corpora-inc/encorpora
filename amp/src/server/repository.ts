import type { ExplainQuestionId } from "../ai/explain/contracts";
import {
  recordActivation,
  recordLearnerActivation,
} from "../analytics/activation.js";
import { courseBand } from "../schools/term-grades.js";
import { activeToday } from "../schools/principal.js";
import type { PoolConfig } from "pg";
import { schoolPilotAccess, schoolAllowance } from "../schools/pilot-access.js";
import type { GlossaryCard, GlossaryLexicon } from "../glossary/types";
import {
  defaultPracticeSettings,
  practiceSettingsSchema,
  type PracticeSettings,
  type PracticeChange,
} from "../learning/practice-settings";
import { activateGiftInTransaction } from "../access-grants/repository.js";
import { pastCoppaAge } from "../privacy/coppa-age.js";
import {
  isLiveTrial,
  masteredSkills,
  recordTrialEvent,
  recordTrialMilestones,
  type TrialProgress,
  LIVE_TRIAL,
  trialProgressFromCounts,
} from "./trial-progress";
import { skills } from "../curriculum/catalog";
import { templates } from "../math/engine";
import { historicalTemplates } from "../math/historical-templates";
import {
  answerHelpKinds,
  recordPrint,
  type AnswerHelp,
} from "../schools/help-events.js";
import type { CurriculumGoal } from "../curriculum/alignment/contracts.js";
import { learnerCurriculumGoals } from "../schools/curriculum.js";
import { learnerClassLooks } from "../schools/learner-class-settings.js";
import type { ClassLook, ShownLook } from "../learning/look.js";
import { recordLearnerActivity } from "../schools/evidence.js";
import {
  noteLearnerEvent,
  noteLearnerSettings,
} from "../schools/live/events.js";
import {
  recordCheckin,
  type CheckinKind,
  type CheckinRole,
} from "../learning/checkins.js";
import { readLearnerSkill } from "../schools/teacher-reads.js";
import type { StudentSkillResponse } from "../schools/teacher-contracts.js";
import {
  estimateFrontier,
  initialLevel,
  NO_COURSE_START,
  startFromGrade,
  startingSd,
  overallTrend,
  type Estimate,
  type Frontier,
  type FrontierObservation,
} from "../learning/frontier";
import { DEFAULT_FRONTIER_POLICY } from "../learning/frontier-policy";
import {
  REPORTED_SD_VERSION,
  reportEstimate,
  storedEstimate,
} from "../learning/frontier-report";
import {
  advanceLearnerFrontier,
  applyStrandRestart,
  CHECKPOINT_EVERY,
  decodeLearnerFrontier,
  encodeLearnerFrontier,
  frontierCatalog,
  isCurrentLearnerFrontier,
  newLearnerFrontier,
  OFF_THREAD_ANSWERS,
  readLearnerFrontier,
  type LearnerObservation,
} from "./learner-frontier";
import { workbookWorker } from "../workbook/off-thread";
import {
  trendCounts,
  trendStep,
  type TrendPoint,
} from "../learning/level-check";
const templateById = new Map(
  [...templates, ...historicalTemplates].map((t) => [t.id, t]),
);
const skillById = new Map(skills.map((s) => [s.id, s]));
/** The frontier from a starting level and answers, replayed in full. */
function frontierFrom(
  start: number,
  observations: readonly FrontierObservation[],
  now: number,
  startSd?: number,
  gradeStart?: boolean,
): Frontier {
  return estimateFrontier({
    start,
    startSd,
    gradeStart,
    observations,
    now,
    ...frontierCatalog,
  });
}
import {
  lockLearningAccount,
  learningConsentActive,
  namingConsentActive,
} from "./account-access.js";
import { insertFamilyChild } from "./learner-label.js";
import { goesByNumber, PARENT_ENTRY } from "../learning/nickname.js";
import {
  familyHasLearnerRoom,
  freeAllowance,
  TOO_MANY_LEARNERS,
  type FreeAllowance,
} from "../learning/free-allowance.js";
import {
  refreshAdultAccess,
  accessGrantsFor,
  grantInForce,
} from "../account/adult-access.js";
import { profilesCovered } from "../account/practice-profiles.js";
import { secondParentOwner } from "../family/second-parent.js";
import {
  resolveStudentSession,
  type StudentSession,
} from "../schools/principal.js";
import { randomUUID } from "node:crypto";
import {
  isTrialAccount,
  newTrialToken,
  TRIAL_DAYS,
  TRIAL_PREFIX,
  trialLimits,
  trialTokenHash,
  type TrialLimits,
} from "./trials";
import type { Pool, PoolClient } from "pg";
import { createDatabasePool } from "./database.js";
import { ensureFamilyClass, syncFamilyGrade } from "../family/family-class.js";
import { drizzle } from "drizzle-orm/node-postgres";
import { eq, and, isNull } from "drizzle-orm";
import * as schema from "./schema";
import type { SkillEvidence } from "./evidence.js";
import type { LearnerSkillProgress } from "./progress";
import type { GeneratedProblem, ProblemVariant } from "../math/contracts";
import type { PracticeSkip } from "../learning/skip";
import { checkpointSince, type Checkpoint } from "../learning/checkpoints";
import type { CheckpointProgress } from "../learning/checkpoint-progress";
import { checkpointProgress, type PlacedAttempt } from "./checkpoint";
import type { ProblemFlag } from "../feedback/problem-flags";
import type { FilmFlag } from "../feedback/film-flags";
import { saveFilmFlag } from "../feedback/film-flag-store.js";
import type { RewardsAvailability } from "../rewards/availability.js";
import { REWARDS_START, type RewardsStart } from "../rewards/settings.js";
import { RewardStore, rewardsPossibleSql } from "../rewards/store.js";
import type { WorkbookRecord } from "../workbook/contracts";
import {
  UNCHOSEN_ADULT_START,
  type StartingBand,
  type PracticeStartingPoint,
} from "../learning/starting-point";
import {
  isVisitStart,
  visitPrior,
  type VisitStart,
} from "../learning/visit-start.js";
export type Learner = {
  id: string;
  name: string;
  birthYear: number | null;
  namePending?: boolean;
  /** Goes by their number ("Child 2"): no nickname chosen yet. */
  defaultName?: boolean;
};
export type Outcome = {
  ingestionSequence?: string;
  id: string;
  problemId: string;
  requestId: string;
  skillId: string;
  templateId: string;
  correct: boolean;
  assisted: boolean;
  response: string;
  explanation: string[];
  answer: string;
  createdAt: string;
  /** Multi-part choice: whether each blank, in blank order, was right.
   * Structured work: whether each row (an ordering: each position) was
   * right. Credit (`correct`) still needs every part. */
  parts?: boolean[];
  /** Only on a skip's reveal, which is never stored as an attempt. */
  skipped?: true;
  /** The instance's realized variant and axis values, for per-axis evidence. */
  variant?: ProblemVariant;
  /** The kinds of help the answer had (`answerHelp`); absent for none and
   * for answers stored before it was recorded. */
  help?: ("hint" | "lesson" | "video" | "example" | "person")[];
  /** The look on screen when it was answered (`learning/look.ts`); absent
   * from older and native clients. */
  look?: ShownLook;
  /** Where the answer came from; absent for in-app answers. */
  evidenceSource?: "paper";
  /** Answered over a paused game (docs/rewards.md, "A problem inside a
   * game"): the game and its session. Absent: answered in practice. */
  context?: GameContext;
  /** Below 1 for evidence weaker than a graded answer (a parent's mark
   * without the answer). Absent means 1. */
  evidenceWeight?: number;
  /** The chance a guess answers this problem right, for the level
   * (`FrontierObservation.guessChance`); absent before 2026-12-17. */
  guessChance?: number;
  /** Term cards for the explanation's words. Added to the response only,
   * never stored with the attempt. */
  glossary?: GlossaryCard[];
  glossaryLexicon?: GlossaryLexicon;
  /** The AI questions this answer can be asked (docs/ai-help.md). Added to
   * the response only, never stored with the attempt. */
  explain?: ExplainQuestionId[];
};
export type SavedProblem = GeneratedProblem & {
  /** Serving context is private and immutable for evidence interpretation. */
  practiceEpoch?: number;
  practiceRevision?: number;
  workingTogether?: boolean;
  selection?: unknown;
  hintViewed?: boolean;
  lessonViewed?: boolean;
  /** Passed with Skip: the answer was shown, and it can no longer be
   * answered for credit. Read by the insights report's skip rate. */
  skipped?: boolean;
  skippedAt?: string;
  /** The latest time a game asked for this problem over its paused screen
   * (rewards/game-problems.ts). An answer says it was given there only when
   * it names this game and session. */
  gameOffer?: GameContext & { offeredAt: string };
};
/** A game's request for a problem: which game, in which of its sessions. */
export type GameContext = { kind: "game"; gameId: string; sessionId: string };
// Defined on its own so a module that only throws or checks it (the PDF
// release build, docs/deployment.md "Modules") does not import the server.
import { ApiError } from "./api-error.js";
export { ApiError };
/** Whose sign-in made a practice change (migration 0145): a student's own
 * session, or an account's. An account's sign-in on a family device is the
 * parent's and the child's alike, so `account` can't say which of them. */
export type PracticeChangeSource = "student" | "account";
export interface LearnerTransaction {
  practiceSettings(): Promise<PracticeSettings>;
  /** Paper composition only needs the links, never a learner's answer history. */
  curriculumGoals?(
    includeEvidence?: boolean,
  ): Promise<readonly CurriculumGoal[]>;
  /** What this learner's classes say about look (`learning/look.ts`). */
  classLooks(): Promise<ClassLook[]>;
  practiceChange(
    requestId: string,
  ): Promise<{ change: PracticeChange; result: PracticeSettings } | undefined>;
  savePracticeChange(
    change: PracticeChange,
    result: PracticeSettings,
    madeIn?: PracticeChangeSource,
  ): Promise<void>;
  startingPoint(): Promise<PracticeStartingPoint>;
  setStartingPoint(band: StartingBand): Promise<void>;
  setBirthYear(birthYear: number): Promise<void>;
  satMathFocus(): Promise<boolean>;
  setSatMathFocus(enabled: boolean): Promise<void>;
  /** Placement estimate replayed from the learner's whole attempt history. */
  frontier(now?: number): Promise<Frontier>;
  /** This learner's level for today, in their day (`amp_learner_zone`). */
  saveLevelDay(frontier: Frontier): Promise<void>;
  /** Whether this is an adult's own learner (docs/families.md), or one of
   * their practice profiles. */
  isAdult(): Promise<boolean>;
  /** Whether this is a practice profile: an adult practicing as someone else. */
  isSimulation(): Promise<boolean>;
  namePending(): Promise<boolean>;
  recentAttempts(): Promise<Outcome[]>;
  skillEvidence(): Promise<SkillEvidence[]>;
  attemptByRequest(requestId: string): Promise<Outcome | undefined>;
  attemptByProblem(problemId: string): Promise<Outcome | undefined>;
  progress(skillIds: string[]): Promise<LearnerSkillProgress[]>;
  /** This learner on one skill (a skill layer over Pathways): the engine's
   * counts and their latest answers on it, as a teacher reads a student's. */
  skillWork(skillId: string): Promise<StudentSkillResponse>;
  problem(id: string): Promise<SavedProblem | undefined>;
  /** Help this learner's devices said was opened on a problem
   * (`amp_help_events`), whichever device or page load it was. Absent where
   * nothing is recorded (a visit before an account). */
  helpOpened?(problemId: string): Promise<AnswerHelp[]>;
  saveProblem(problem: SavedProblem): Promise<void>;
  saveProblems(problems: readonly SavedProblem[]): Promise<void>;
  saveAttempt(outcome: Outcome): Promise<void>;
  /** Marks a problem skipped (see learning/skip.ts); no attempt is written. */
  saveSkip(problem: SavedProblem): Promise<void>;
  /** This session's skips, oldest first, for the planner's variety. */
  recentSkips(): Promise<PracticeSkip[]>;
  hasAccess(): Promise<boolean>;
  freeAllowance(): Promise<FreeAllowance>;
  /** Answers left in an anonymous trial, or null for a parent's learner. */
  trialRemaining(): Promise<number | null>;
  /** The free run's phase and totals, or null for a parent's learner. */
  trialProgress(): Promise<TrialProgress | null>;
  /** Skills missed earlier in this learner's history and now review-ready. */
  masteredSkills(): Promise<string[]>;
  /** The frontier as estimated from only the first `answers` answers. */
  frontierAfter(answers: number): Promise<Frontier>;
  /** The overall estimate after 0, every level-check step and all answers:
   * how the level moved (learning/level-check.ts). With `points`, the step
   * widens so a long record gives at most about that many. */
  frontierTrend(points?: number): Promise<TrendPoint[]>;
  /** What moved from the checkpoint before `at` to `at` on the free meter
   * (learning/checkpoints.ts, server/checkpoint.ts). */
  checkpoint(at: Checkpoint): Promise<CheckpointProgress>;
  trialPaywall(): Promise<void>;
  /** The learner's birth year, or null when none was given. */
  birthYear(): Promise<number | null>;
  /** This learner's saved report for a request, or for a problem. */
  flag(
    key: { requestId: string } | { problemId: string },
  ): Promise<{ id: string; requestId: string } | undefined>;
  saveFlag(flag: ProblemFlag): Promise<void>;
  /** This learner's workbooks, newest first (one date, or all; at most
   * `limit` when given). */
  workbooks(date?: string, limit?: number): Promise<WorkbookRecord[]>;
  workbook(id: string): Promise<WorkbookRecord | undefined>;
  /** Stores a workbook unless one exists for its date, number and length;
   * returns the stored one either way. */
  saveWorkbook(workbook: WorkbookRecord): Promise<WorkbookRecord>;
  setWorkbookPaper(id: string, paper: WorkbookRecord["paper"]): Promise<void>;
  /** The workbook printed with this code (newest when codes repeat). */
  workbookByCode(code: string): Promise<WorkbookRecord | undefined>;
  /** Results entered from paper so far, by workbook id (none: absent). */
  paperResultCounts(): Promise<Map<string, number>>;
  /** Workbooks made in the last day, whose problems mixed practice holds back. */
  recentWorkbooks(): Promise<WorkbookRecord[]>;
  /** A visit's answers become this new learner's first (server/visit). */
  adoptVisit?(visit: AdoptedVisit): Promise<"adopted" | "already" | "refused">;
  /** This learner's points, market visits and game time (docs/rewards.md),
   * in this transaction. Absent where a learner has no stored record. */
  rewards?(): RewardStore;
}
/** A visit's answers, checked, for the learner made from it. */
export type AdoptedVisit = {
  start: VisitStart;
  /** Names the visit once (`amp_learners.visit_digest`). */
  digest: string;
  problems: readonly SavedProblem[];
  outcomes: readonly Outcome[];
  /** The problem planned after them, unanswered: practice opens on it. */
  next: SavedProblem | null;
};
export interface Repository {
  /** The anonymous free-trial allowance and its placement length. */
  readonly limits?: TrialLimits;
  /** Whether rewards are offered anywhere (`AMP_REWARDS`): false, and a
   * route that exists only for rewards answers not found before it reads
   * the database. */
  readonly rewardsOffered?: boolean;
  /** Records a lesson PDF sent to an authorized learner, when their help is
   * recorded (`help-events.ts`). */
  recordPrint?(
    learnerId: string,
    lessonId: string,
    kind: string,
  ): Promise<void>;
  /** Records an adult checking in on a learner (`learning/checkins.ts`). */
  recordCheckin?(
    log: Parameters<typeof recordCheckin>[1],
    learnerId: string,
    role: CheckinRole,
    kind: CheckinKind,
  ): Promise<void>;
  /** Credits a heartbeat of active time and help to one of the account's
   * learners (`recordLearnerActivity`). False when it has no such learner. */
  recordActivity?(
    accountId: string,
    learnerId: string,
    body: unknown,
  ): Promise<boolean>;
  /** Saves a "Report this film" report; a retry returns the saved one, and
   * null when another viewer used the request id (feedback/film-flag-store). */
  saveFilmFlag?(flag: FilmFlag): Promise<{ id: string } | null>;
  /** Whether learning is allowed: for the account, or for one of its
   * learners, where the account's adult learner needs no parental consent. */
  hasConsent(accountId: string, learnerId?: string): Promise<boolean>;
  list(accountId: string): Promise<Learner[]>;
  create(
    accountId: string,
    name: string | undefined,
    birthYear?: number | null,
  ): Promise<Learner>;
  transaction<T>(
    accountId: string,
    learnerId: string,
    run: (tx: LearnerTransaction) => Promise<T>,
  ): Promise<T>;
  close(): Promise<void>;
  /** Starts an anonymous placement trial; returns the device's token once. */
  createTrial(
    birthYear: number,
    owner?: string,
  ): Promise<{ token: string; learnerId: string; expiresAt: string }>;
  currentTrial?(
    owner: string,
    legacyToken?: string,
  ): Promise<{
    token: string;
    learnerId: string;
    birthYear: number;
    expiresAt: string;
  } | null>;
  /** The synthetic account for a live trial token, or null. */
  trialAccount(token: string, owner?: string): Promise<string | null>;
  /** A live student token's learner and the account it acts as, or null. */
  studentAccount?(token: string): Promise<StudentSession | null>;
  /** The account holder who owns this child, when `accountId` is that
   * family's second parent (docs/families.md); otherwise null. */
  secondParentOwner?(
    accountId: string,
    learnerId: string,
  ): Promise<string | null>;
  /** Moves a trial learner, with all answers, into a parent's account. */
  adoptTrial(accountId: string, token: string, name: string): Promise<Learner>;
}
export class PostgresRepository implements Repository {
  readonly pool: Pool;
  recordPrint(learnerId: string, lessonId: string, kind: string) {
    return recordPrint(this.pool, learnerId, lessonId, kind);
  }
  recordCheckin(
    log: Parameters<typeof recordCheckin>[1],
    learnerId: string,
    role: CheckinRole,
    kind: CheckinKind,
  ) {
    return recordCheckin(this.pool, log, learnerId, role, kind);
  }
  recordActivity(accountId: string, learnerId: string, body: unknown) {
    return recordLearnerActivity(this.pool, accountId, learnerId, body);
  }
  saveFilmFlag(flag: FilmFlag) {
    return saveFilmFlag(this.pool, flag);
  }
  constructor(
    connectionString: string,
    private readonly options: {
      development?: boolean;
      /** Free problems per anonymous trial (`AMP_FREE_PROBLEMS`). */
      freeProblems?: number;
      /** Pool settings for the long-running server (`serverPoolOptions`). */
      pool?: Omit<PoolConfig, "max" | "connectionString">;
      /** Where rewards are offered (`AMP_REWARDS`, rewards/availability.ts).
       * Absent: nowhere, and the answer path does no rewards work. */
      rewards?: RewardsAvailability;
      /** Whether each kind of account's rewards start on
       * (rewards/settings.ts). Absent: the product's. */
      rewardsStart?: RewardsStart;
    } = {},
  ) {
    this.pool = createDatabasePool({ connectionString, ...options.pool });
    this.limits = trialLimits(options.freeProblems);
    this.rewardsOffered = !!options.rewards;
  }
  readonly limits: TrialLimits;
  readonly rewardsOffered: boolean;
  async hasConsent(accountId: string, learnerId?: string) {
    const client = await this.pool.connect();
    try {
      return await learningConsentActive(client, accountId, false, learnerId);
    } finally {
      client.release();
    }
  }

  async list(accountId: string) {
    const rows = await drizzle(this.pool)
      .select({
        id: schema.learners.id,
        name: schema.learners.name,
        namePending: schema.learners.namePending,
        identityScope: schema.learners.identityScope,
        labelNumber: schema.learners.labelNumber,
        birthYear: schema.learners.birthYear,
        satMathFocus: schema.learners.satMathFocus,
      })
      .from(schema.learners)
      .where(
        and(
          eq(schema.learners.accountId, accountId),
          isNull(schema.learners.deletedAt),
          // Practice profiles are the adult's own practice, never the
          // family's learners.
          eq(schema.learners.simulation, false),
        ),
      );
    return rows.map(({ identityScope, labelNumber, ...learner }) => ({
      ...learner,
      ...(goesByNumber({
        name: learner.name,
        identity_scope: identityScope,
        label_number: labelNumber,
      })
        ? { defaultName: true }
        : {}),
    }));
  }
  async create(
    accountId: string,
    name: string | undefined,
    birthYear?: number | null,
  ) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await lockLearningAccount(client, accountId);
      // A parent names their own child with or without verified consent
      // (docs/parent-consent.md#childrens-names). Without it a child who may
      // be under 13 learns on the restricted basis, so a birth year is
      // needed; blank is "Child 2". A child 13 or older is outside COPPA
      // (16 CFR 312.2): never restricted, never stopped by a withdrawal.
      const canName =
        pastCoppaAge(birthYear) ||
        (await namingConsentActive(
          client,
          accountId,
          this.options.development,
        ));
      const restricted = !canName || name === undefined;
      if (restricted && birthYear == null)
        throw new ApiError(400, "A birth year is required");
      if (
        !canName &&
        (
          await client.query(
            "SELECT 1 FROM amp_parent_consents WHERE account_id=$1 AND withdrawn_at IS NOT NULL",
            [accountId],
          )
        ).rowCount
      )
        throw new ApiError(403, "Learning consent has been withdrawn");
      if (!(await familyHasLearnerRoom(client, accountId)))
        throw new ApiError(403, TOO_MANY_LEARNERS);
      let learner: {
        id: string;
        name: string;
        birthYear: number | null;
        namePending: boolean;
      };
      if (restricted)
        learner = await insertFamilyChild(client, accountId, birthYear!, name);
      else {
        learner = {
          id: randomUUID(),
          name,
          birthYear: birthYear ?? null,
          namePending: false,
        };
        await client.query(
          `INSERT INTO amp_learners(id,account_id,name,birth_year,name_basis,name_basis_version,name_basis_at)
           VALUES($1,$2,$3,$4,$5,$6,now())`,
          [
            learner.id,
            accountId,
            learner.name,
            learner.birthYear,
            PARENT_ENTRY.method,
            PARENT_ENTRY.version,
          ],
        );
      }
      // A child is a student of their family's class from the start.
      await ensureFamilyClass(client, this.pool, accountId, {
        converting: false,
      });
      if (!restricted)
        await recordActivation(client, { accountId, step: "learner_added" });
      // A gift waiting for this account starts for the new child on the
      // basis they learn on; access is not collection, so consent is not
      // asked for it.
      await activateGiftInTransaction(
        client,
        accountId,
        learner.id,
        this.options,
      );
      await client.query("COMMIT");
      return learner;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
  async transaction<T>(
    accountId: string,
    learnerId: string,
    run: (tx: LearnerTransaction) => Promise<T>,
  ): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await lockLearningAccount(client, accountId);
      if (
        !(await learningConsentActive(
          client,
          accountId,
          this.options.development,
          learnerId,
        ))
      )
        throw new ApiError(
          403,
          "Parent consent is required before collecting learning data",
        );
      // Where rewards are offered, the same read says whether they could be on
      // for this learner, so practice with them off asks nothing more.
      const { rewards, rewardsStart = REWARDS_START } = this.options;
      const found = await client.query(
        `SELECT *${rewards ? `,${rewardsPossibleSql("$1", rewardsStart)} AS rewards_possible` : ""} FROM amp_learners WHERE id=$1 AND account_id=$2 AND deleted_at IS NULL FOR UPDATE`,
        [learnerId, accountId],
      );
      if (!found.rowCount) throw new ApiError(404, "Learner not found");
      if (isTrialAccount(accountId)) {
        const live = await client.query(
          "SELECT 1 FROM amp_trials WHERE learner_id=$1 AND adopted_at IS NULL AND expires_at>now()",
          [learnerId],
        );
        if (!live.rowCount)
          throw new ApiError(401, "This free trial has ended");
      }
      const result = await run(
        new PgTransaction(
          client,
          learnerId,
          this.limits,
          found.rows[0],
          found.rows[0].rewards_possible ? rewards : undefined,
          rewardsStart,
        ),
      );
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
  async close() {
    await this.pool.end();
  }
  async createTrial(birthYear: number, owner?: string) {
    const id = randomUUID(),
      learnerId = randomUUID(),
      token = newTrialToken(),
      expiresAt = new Date(Date.now() + TRIAL_DAYS * 86400000);
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      if (owner) {
        await client.query(
          "SELECT pg_advisory_xact_lock(hashtextextended($1,0))",
          [owner],
        );
        const existing = await client.query(
          `SELECT t.id,t.learner_id,t.expires_at,l.birth_year FROM amp_trials t
           JOIN amp_learners l ON l.id=t.learner_id
           WHERE owner_account_id=$1 AND adopted_at IS NULL AND expires_at>now()`,
          [owner],
        );
        if (existing.rowCount) {
          await client.query("COMMIT");
          const row = existing.rows[0];
          return {
            token: row.id,
            learnerId: row.learner_id,
            birthYear: row.birth_year,
            expiresAt: row.expires_at.toISOString(),
          };
        }
      }
      await client.query(
        "INSERT INTO amp_learners(id,account_id,name,birth_year) VALUES($1,$2,'Trial',$3)",
        [learnerId, `${TRIAL_PREFIX}${id}`, birthYear],
      );
      await client.query(
        "INSERT INTO amp_trials(id,token_hash,learner_id,expires_at,owner_account_id) VALUES($1,$2,$3,$4,$5)",
        [id, trialTokenHash(token), learnerId, expiresAt, owner ?? null],
      );
      await recordTrialEvent(client, learnerId, "trial_started");
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
    return {
      token: owner ? id : token,
      learnerId,
      birthYear,
      expiresAt: expiresAt.toISOString(),
    };
  }
  async currentTrial(owner: string, legacyToken?: string) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        "SELECT pg_advisory_xact_lock(hashtextextended($1,0))",
        [owner],
      );
      let result = await client.query(
        `SELECT t.id,t.learner_id,t.expires_at,l.birth_year FROM amp_trials t
         JOIN amp_learners l ON l.id=t.learner_id
         WHERE owner_account_id=$1 AND adopted_at IS NULL AND expires_at>now()`,
        [owner],
      );
      if (!result.rowCount && legacyToken) {
        result = await client.query(
          `UPDATE amp_trials SET owner_account_id=$1 WHERE token_hash=$2
           AND owner_account_id IS NULL AND adopted_at IS NULL AND expires_at>now()
           RETURNING id,learner_id,expires_at,
           (SELECT birth_year FROM amp_learners WHERE id=learner_id) AS birth_year`,
          [owner, trialTokenHash(legacyToken)],
        );
      }
      await client.query("COMMIT");
      const row = result.rows[0];
      return row
        ? {
            token: row.id,
            learnerId: row.learner_id,
            birthYear: row.birth_year,
            expiresAt: row.expires_at.toISOString(),
          }
        : null;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
  studentAccount(token: string) {
    return resolveStudentSession(this.pool, token);
  }
  secondParentOwner(accountId: string, learnerId: string) {
    return secondParentOwner(this.pool, accountId, learnerId);
  }
  async trialAccount(token: string, owner?: string) {
    const result = await this.pool.query(
      `SELECT id FROM amp_trials WHERE
       ((token_hash=$1 AND (owner_account_id IS NULL OR owner_account_id=$3))
        OR (id::text=$2 AND owner_account_id=$3))
       AND adopted_at IS NULL AND expires_at>now()`,
      [trialTokenHash(token), token, owner ?? null],
    );
    return result.rowCount ? `${TRIAL_PREFIX}${result.rows[0].id}` : null;
  }
  async adoptTrial(accountId: string, token: string, name: string) {
    if (isTrialAccount(accountId))
      throw new ApiError(403, "Sign in as a parent to keep this progress");
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await lockLearningAccount(client, accountId);
      if (
        !(await learningConsentActive(
          client,
          accountId,
          this.options.development,
        ))
      )
        throw new ApiError(
          403,
          "Parent consent is required before collecting learning data",
        );
      const trial = await client.query(
        `SELECT id,learner_id,adopted_by FROM amp_trials WHERE ((token_hash=$1 AND (owner_account_id IS NULL OR owner_account_id=$2)) OR (id::text=$3 AND owner_account_id=$2))
         AND ((adopted_at IS NULL AND expires_at>now()) OR adopted_by=$2) FOR UPDATE`,
        [trialTokenHash(token), accountId, token],
      );
      if (!trial.rowCount) throw new ApiError(404, "trial_ended");
      // A retry after a lost response returns the learner it already saved.
      if (trial.rows[0].adopted_by === accountId) {
        const saved = await client.query(
          "SELECT id,name,birth_year FROM amp_learners WHERE id=$1 AND account_id=$2 AND deleted_at IS NULL",
          [trial.rows[0].learner_id, accountId],
        );
        if (!saved.rowCount) throw new ApiError(404, "trial_ended");
        await client.query("COMMIT");
        return {
          id: saved.rows[0].id,
          name: saved.rows[0].name,
          birthYear: saved.rows[0].birth_year,
        };
      }
      const { id, learner_id: learnerId } = trial.rows[0];
      const moved = await client.query(
        "UPDATE amp_learners SET account_id=$1,name=$2 WHERE id=$3 AND account_id=$4 AND deleted_at IS NULL RETURNING birth_year",
        [accountId, name, learnerId, `${TRIAL_PREFIX}${id}`],
      );
      if (!moved.rowCount) throw new ApiError(404, "Trial learner not found");
      await client.query(
        "UPDATE amp_trials SET adopted_at=now(),adopted_by=$2 WHERE id=$1",
        [id, accountId],
      );
      await ensureFamilyClass(client, this.pool, accountId, {
        converting: false,
      });
      await activateGiftInTransaction(
        client,
        accountId,
        learnerId,
        this.options,
      );
      await client.query("COMMIT");
      return { id: learnerId, name, birthYear: moved.rows[0].birth_year };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
}
/** The start a learner made from a visit keeps (migration 0164), if any. */
function visitStartOf(learner: Record<string, unknown> | undefined) {
  const start = learner?.visit_start;
  return isVisitStart(start) ? start : null;
}
const observationColumns = `a.outcome->>'templateId' AS "templateId",(outcome->>'correct')::boolean AS correct,
        (outcome->>'assisted')::boolean AS assisted,outcome->>'createdAt' AS "createdAt",(outcome->>'evidenceWeight')::float8 AS "evidenceWeight",
        (outcome->>'guessChance')::float8 AS "guessChance", COALESCE((i.content->>'practiceRevision')::int,0) AS "practiceRevision"`;
const workbookColumns = `id,to_char(workbook_date,'YYYY-MM-DD') AS date,number,minutes,paper,spec,code,created_at AS "createdAt"`;
function workbookRow(row: Record<string, unknown>): WorkbookRecord {
  return {
    id: row.id as string,
    date: row.date as string,
    number: row.number as number,
    minutes: row.minutes as WorkbookRecord["minutes"],
    paper: row.paper as WorkbookRecord["paper"],
    spec: row.spec as WorkbookRecord["spec"],
    code: row.code as string,
    createdAt: (row.createdAt as Date).toISOString(),
  };
}
export class PgTransaction implements LearnerTransaction {
  private settingsCache?: Promise<PracticeSettings>;
  practiceSettings(): Promise<PracticeSettings> {
    return (this.settingsCache ??= this.db
      .query("SELECT state FROM amp_practice_settings WHERE learner_id=$1", [
        this.learnerId,
      ])
      .then(({ rows }) =>
        rows[0]
          ? practiceSettingsSchema.parse(rows[0].state)
          : defaultPracticeSettings(),
      ));
  }
  async curriculumGoals(
    includeEvidence = true,
  ): Promise<readonly CurriculumGoal[]> {
    const goals = await learnerCurriculumGoals(this.db, this.learnerId);
    if (!includeEvidence || !goals.length) return goals;

    const scope = (links: CurriculumGoal["links"]) => ({
      skills: new Set(
        links.filter((l) => !l.templateIds).map((l) => l.skillId),
      ),
      families: new Set(links.flatMap((l) => l.templateIds ?? [])),
    });
    const links = goals.flatMap((g) => g.links);
    const all = scope(links);
    const targets = scope(links.filter((l) => l.role === "target"));
    const settings = await this.practiceSettings();
    // Collect evidence once across classes. Keep every matching target attempt
    // for the taper, but only the last five per other skill or named family.
    // The skill projection spans epochs and can evict a named family's evidence.
    type Result = NonNullable<CurriculumGoal["targetOutcomes"]>[number];
    const { rows } = await this.db.query<Result>(
      `WITH relevant AS (
         SELECT a.outcome->>'skillId' AS skill, a.outcome->>'templateId' AS family,
           a.evidence_sequence AS seq,
           (a.outcome->>'correct')::boolean IS TRUE
           AND (a.outcome->>'assisted')::boolean IS FALSE
           AND COALESCE((a.outcome->>'evidenceWeight')::float,1)>=1 AS independent
         FROM amp_attempts a JOIN amp_instances i ON i.id=a.problem_id
         WHERE a.learner_id=$1 AND COALESCE((i.content->>'practiceEpoch')::int,0)=$2
           AND (a.outcome->>'skillId'=ANY($3::text[]) OR a.outcome->>'templateId'=ANY($4::text[]))
       ), ranked AS (
         SELECT *, row_number() OVER (PARTITION BY skill ORDER BY seq DESC) AS skill_n,
           row_number() OVER (PARTITION BY family ORDER BY seq DESC) AS family_n
         FROM relevant
       )
       SELECT skill AS "skillId", family AS "templateId", independent FROM ranked
       WHERE skill=ANY($5::text[]) OR family=ANY($6::text[])
          OR (skill_n<=5 AND skill=ANY($3::text[]))
          OR (family_n<=5 AND family=ANY($4::text[]))
       ORDER BY seq`,
      [
        this.learnerId,
        settings.epoch,
        [...all.skills],
        [...all.families],
        [...targets.skills],
        [...targets.families],
      ],
    );
    const familyOutcomes = new Map<string, boolean[]>();
    const skillOutcomes = new Map<string, boolean[]>();
    function remember(
      map: Map<string, boolean[]>,
      id: string,
      independent: boolean,
    ) {
      const recent = map.get(id) ?? [];
      if (recent.length === 5) recent.shift();
      recent.push(independent);
      map.set(id, recent);
    }
    for (const { skillId, templateId, independent } of rows) {
      if (all.skills.has(skillId))
        remember(skillOutcomes, skillId, independent);
      if (all.families.has(templateId))
        remember(familyOutcomes, templateId, independent);
    }
    return goals.map((goal) => {
      const target = scope(goal.links.filter((l) => l.role === "target"));
      return {
        ...goal,
        familyOutcomes,
        skillOutcomes,
        targetOutcomes: rows.filter(
          (r) =>
            target.skills.has(r.skillId) || target.families.has(r.templateId),
        ),
      };
    });
  }
  classLooks(): Promise<ClassLook[]> {
    return learnerClassLooks(this.db, this.learnerId);
  }
  private rewardStore?: RewardStore;
  rewards(): RewardStore {
    return (this.rewardStore ??= new RewardStore(
      this.db,
      this.learnerId,
      this.rewardsAvailability,
      this.rewardsStart,
    ));
  }
  async practiceChange(requestId: string) {
    const { rows } = await this.db.query(
      "SELECT change,result FROM amp_practice_changes WHERE learner_id=$1 AND request_id=$2",
      [this.learnerId, requestId],
    );
    return rows[0] as
      { change: PracticeChange; result: PracticeSettings } | undefined;
  }
  async savePracticeChange(
    change: PracticeChange,
    result: PracticeSettings,
    madeIn?: PracticeChangeSource,
  ) {
    await this.db.query(
      "INSERT INTO amp_practice_changes(learner_id,request_id,change,result,made_in) VALUES($1,$2,$3,$4,$5)",
      [
        this.learnerId,
        change.requestId,
        JSON.stringify(change),
        JSON.stringify(result),
        madeIn ?? null,
      ],
    );
    await this.db.query(
      "INSERT INTO amp_practice_settings(learner_id,state) VALUES($1,$2) ON CONFLICT(learner_id) DO UPDATE SET state=EXCLUDED.state,updated_at=now()",
      [this.learnerId, JSON.stringify(result)],
    );
    this.settingsCache = Promise.resolve(result);
    // A grown-up's "Allow Colorful" reaches the child's open screen: the
    // stream it holds says its settings changed (schools/live/events.ts).
    if (change.kind === "allowColorful")
      await noteLearnerSettings(this.db, this.learnerId);
  }
  constructor(
    private db: PoolClient,
    private learnerId: string,
    private limits: TrialLimits = trialLimits(),
    /** The locked learner row, so reading it again costs no round trip. */
    private learnerRow?: Record<string, unknown>,
    /** Where rewards are offered (`AMP_REWARDS`); absent, nowhere. */
    private rewardsAvailability?: RewardsAvailability,
    private rewardsStart: RewardsStart = REWARDS_START,
  ) {}
  async startingPoint(): Promise<PracticeStartingPoint> {
    const result = await this.db.query(
      'SELECT starting_band AS band,starting_policy AS "policyVersion",COALESCE(starting_excluded_strands,ARRAY[]::text[]) AS "excludedStrands" FROM amp_learners WHERE id=$1',
      [this.learnerId],
    );
    const point = result.rows[0] as PracticeStartingPoint;
    if (point.band === null && (await this.learner())?.adult === true)
      return { ...point, band: UNCHOSEN_ADULT_START, policyVersion: 1 };
    return point;
  }
  async setStartingPoint(band: StartingBand): Promise<void> {
    const observed = await this.db.query(
      "SELECT skill_id FROM amp_skill_evidence WHERE learner_id=$1",
      [this.learnerId],
    );
    const strands = new Map(skills.map((skill) => [skill.id, skill.strand]));
    const excluded = [
      ...new Set(
        observed.rows.map((row) => strands.get(row.skill_id) ?? row.skill_id),
      ),
    ].sort();
    this.learnerRow = undefined;
    await this.db.query(
      "UPDATE amp_learners SET starting_band=$2,starting_policy=1,starting_excluded_strands=COALESCE(starting_excluded_strands,$3::text[]) WHERE id=$1",
      [this.learnerId, band, excluded],
    );
  }
  private async learner() {
    if (!this.learnerRow) {
      const result = await this.db.query(
        "SELECT * FROM amp_learners WHERE id=$1",
        [this.learnerId],
      );
      this.learnerRow = result.rows[0] as Record<string, unknown> | undefined;
    }
    return this.learnerRow;
  }
  async satMathFocus() {
    return (await this.learner())!.sat_math_focus as boolean;
  }
  async setSatMathFocus(enabled: boolean) {
    this.learnerRow = undefined;
    await this.db.query(
      "UPDATE amp_learners SET sat_math_focus=$2 WHERE id=$1",
      [this.learnerId, enabled],
    );
  }
  async setBirthYear(birthYear: number) {
    this.learnerRow = undefined;
    await this.db.query("UPDATE amp_learners SET birth_year=$2 WHERE id=$1", [
      this.learnerId,
      birthYear,
    ]);
    // A family class shows the grade the year implies.
    await syncFamilyGrade(this.db, this.learnerId);
  }
  async frontier(
    now = Date.now(),
    answers: number | null = null,
  ): Promise<Frontier> {
    return answers === null
      ? this.currentFrontier(now)
      : this.frontierAtAnswer(now, answers);
  }
  async isAdult() {
    return (await this.learner())?.adult === true;
  }
  async isSimulation() {
    return (await this.learner())?.simulation === true;
  }
  async namePending() {
    return (await this.learner())?.name_pending === true;
  }
  async saveLevelDay(frontier: Frontier) {
    // Scheduling has already read the posterior sd. The stored width is the
    // calibrated report, so a level day and the live planner do not share it.
    const estimate = (e: Estimate) => storedEstimate(e);
    // Every learner's level day, in the day their answers roll up in.
    await this.db.query(
      `INSERT INTO amp_level_days(learner_id,day,frontier,policy_version)
       VALUES($1,(now() AT TIME ZONE amp_learner_zone($1))::date,$2::jsonb,$3)
       ON CONFLICT(learner_id,day) DO UPDATE SET frontier=EXCLUDED.frontier,policy_version=EXCLUDED.policy_version`,
      [
        this.learnerId,
        JSON.stringify({
          sdVersion: REPORTED_SD_VERSION,
          overall: estimate(frontier.overall),
          strands: Object.fromEntries(
            Object.entries(frontier.strands).map(([id, e]) => [
              id,
              estimate(e),
            ]),
          ),
        }),
        DEFAULT_FRONTIER_POLICY.version,
      ],
    );
  }
  /** The level now, from the stored state plus any answers since it was saved. */
  private async currentFrontier(now: number): Promise<Frontier> {
    const settings = await this.practiceSettings();
    const key = {
      epoch: settings.epoch,
      start: await this.startingLevel(now),
      startSd: await this.startingSd(),
      gradeStart: await this.gradeStart(now),
      strandStarts: settings.strandStarts,
    };
    const row = await this.db.query(
      "SELECT state FROM amp_frontier_states WHERE learner_id=$1",
      [this.learnerId],
    );
    const decoded = row.rows[0]
      ? decodeLearnerFrontier(row.rows[0].state as string)
      : null;
    const stored =
      decoded && isCurrentLearnerFrontier(decoded, key) ? decoded : null;
    const history = await this.db.query(
      `SELECT ${observationColumns},a.evidence_sequence::text AS sequence FROM amp_attempts a JOIN amp_instances i ON i.id=a.problem_id
        WHERE a.learner_id=$1 AND COALESCE((i.content->>'practiceEpoch')::int,0)=$2 AND a.evidence_sequence>$3::bigint ORDER BY a.evidence_sequence`,
      [this.learnerId, settings.epoch, stored?.sequence ?? "0"],
    );
    const observations = history.rows as LearnerObservation[];
    let state;
    if (observations.length > OFF_THREAD_ANSWERS) {
      const updated = await workbookWorker().frontierState({
        stored: stored ? encodeLearnerFrontier(stored) : null,
        observations,
        key,
      });
      state = decodeLearnerFrontier(updated)!;
    } else {
      state = advanceLearnerFrontier(
        stored ?? newLearnerFrontier(key),
        observations,
      );
    }
    if (observations.length >= CHECKPOINT_EVERY)
      await this.db.query(
        "INSERT INTO amp_frontier_states(learner_id,state) VALUES($1,$2) ON CONFLICT(learner_id) DO UPDATE SET state=EXCLUDED.state,updated_at=now()",
        [this.learnerId, encodeLearnerFrontier(state)],
      );
    return readLearnerFrontier(state, now);
  }
  /** The level as it was after a learner's first `answers` answers. */
  private async frontierAtAnswer(now: number, answers: number) {
    const { start, startSd, gradeStart, observations, settings } =
      await this.frontierInputs(now, answers);
    const frontier = frontierFrom(
      start,
      observations,
      now,
      startSd,
      gradeStart,
    );
    for (const [strand, reset] of Object.entries(settings.strandStarts))
      applyStrandRestart(
        frontier,
        strand,
        reset.level,
        frontierFrom(
          reset.level,
          observations.filter(
            (o) =>
              o.practiceRevision >= reset.revision &&
              skillById.get(templateById.get(o.templateId)?.skillId ?? "")
                ?.strand === strand,
          ),
          now,
        ),
      );
    return frontier;
  }
  /** The reported level's prior width (`startingSd`): wide for an adult. */
  private async startingSd() {
    const learner = await this.learner();
    const visit = visitStartOf(learner);
    if (visit) return visitPrior(visit).startSd;
    return startingSd({
      birthYear: learner?.birth_year as number | null | undefined,
      adult: learner?.adult === true,
      simulation: learner?.simulation === true,
      band: learner?.starting_band as Parameters<typeof startingSd>[0]["band"],
    });
  }
  /** Whether the start is the learner's grade, not a guess (`startFromGrade`):
   * a birth year, or a start that came from the course of their class. */
  private async gradeStart(now: number) {
    const learner = await this.learner();
    const visit = visitStartOf(learner);
    if (visit) return visitPrior(visit).gradeStart;
    const birthYear = learner?.birth_year as number | null | undefined;
    if (birthYear != null) return startFromGrade({ birthYear });
    // The start is settled first: a course start is kept on the learner.
    await this.startingLevel(now);
    if (
      !learner ||
      learner.starting_band ||
      learner.adult ||
      learner.starting_course_level == null
    )
      return false;
    const courseStart = Number(learner.starting_course_level);
    return startFromGrade({
      courseStart,
      // Only the one ambiguous level needs the classes read.
      classCourses:
        courseStart === NO_COURSE_START ? await this.classCourses() : [],
    });
  }
  /** The levels of the courses of the learner's classes today, in the order
   * a start is taken from them; none while course placement is off. Read
   * once a request. */
  private classCourseLevels?: Promise<number[]>;
  private classCourses() {
    return (this.classCourseLevels ??= this.db
      .query<{ course_bands: string[] }>(
        `SELECT c.course_bands FROM amp_people p
         JOIN amp_enrollments e ON e.person_id=p.id AND e.role='student'
         JOIN amp_classes c ON c.id=e.class_id AND c.archived_at IS NULL
         JOIN amp_orgs o ON o.id=c.org_id
         WHERE p.learner_id=$1 AND p.deleted_at IS NULL AND ${activeToday("e", "o")}
           AND EXISTS(SELECT 1 FROM amp_org_roles r WHERE r.person_id=p.id AND r.role='student'
             AND r.org_id=ANY(o.path) AND ${activeToday("r", "o")})
           AND (SELECT enabled FROM amp_course_placement WHERE singleton)
         ORDER BY e.begin_on,c.id`,
        [this.learnerId],
      )
      .then((classes) =>
        classes.rows.flatMap((row) => {
          const course = courseBand(row.course_bands);
          return course ? [course.level] : [];
        }),
      ));
  }
  private async startingLevel(now: number) {
    const learner = await this.learner();
    // A learner made from a visit starts where the visit did, ahead of a
    // birth year: the level they saw before signing up is theirs.
    const visit = visitStartOf(learner);
    if (visit) return visitPrior(visit).start;
    if (
      learner &&
      "starting_course_level" in learner &&
      learner.birth_year == null &&
      !learner.starting_band &&
      !learner.adult
    ) {
      if (learner.starting_course_level != null)
        return Number(learner.starting_course_level);
      // Legacy writers can have recorded evidence after the schema migration.
      // This indexed existence check also handles pre-migration learners lazily.
      const answered = (
        await this.db.query(
          "SELECT 1 FROM amp_attempts WHERE learner_id=$1 LIMIT 1",
          [this.learnerId],
        )
      ).rowCount;
      if (answered) {
        await this.db.query(
          "UPDATE amp_learners SET starting_course_level=2 WHERE id=$1",
          [this.learnerId],
        );
        learner.starting_course_level = 2;
        return 2;
      }
      const enabled = (
        await this.db.query(
          "SELECT enabled FROM amp_course_placement WHERE singleton",
        )
      ).rows[0]?.enabled;
      if (!enabled) return 2;
      const [course] = await this.classCourses();
      {
        const level = course ?? 2;
        await this.db.query(
          "UPDATE amp_learners SET starting_course_level=$2 WHERE id=$1",
          [this.learnerId, level],
        );
        learner.starting_course_level = level;
        return level;
      }
    }
    return initialLevel({
      birthYear: learner?.birth_year as number | null | undefined,
      adult: learner?.adult === true,
      band: learner?.starting_band as Parameters<
        typeof initialLevel
      >[0]["band"],
      now,
    });
  }
  /** The starting estimate from age and the answers in evidence order. */
  private async frontierInputs(now: number, answers: number | null = null) {
    const settings = await this.practiceSettings();
    const history = await this.db.query(
      `SELECT ${observationColumns} FROM amp_attempts a JOIN amp_instances i ON i.id=a.problem_id
        WHERE a.learner_id=$1 AND COALESCE((i.content->>'practiceEpoch')::int,0)=$3 ORDER BY a.evidence_sequence LIMIT $2`,
      [this.learnerId, answers, settings.epoch],
    );
    return {
      settings,
      start: await this.startingLevel(now),
      startSd: await this.startingSd(),
      gradeStart: await this.gradeStart(now),
      observations: history.rows as (FrontierObservation & {
        practiceRevision: number;
      })[],
    };
  }
  async frontierTrend(points?: number): Promise<TrendPoint[]> {
    const now = Date.now();
    const { start, startSd, gradeStart, observations } =
      await this.frontierInputs(now);
    return overallTrend(
      { start, startSd, gradeStart, observations, now, ...frontierCatalog },
      trendCounts(observations.length, trendStep(observations.length, points)),
    ).map((point) => {
      const { level, sd, low, high } = reportEstimate({
        ...point,
        independent: 0,
      });
      return { answered: point.answered, level, sd, low, high };
    });
  }
  async checkpoint(at: Checkpoint): Promise<CheckpointProgress> {
    const since = checkpointSince(at);
    // The free meter's steps in order: answers in the app and skips (never
    // a workbook's results, which spend nothing: learning/free-allowance.ts).
    const steps = (
      await this.db.query<{ at: Date }>(
        `SELECT at FROM (
           SELECT created_at AS at FROM amp_attempts
            WHERE learner_id=$1 AND outcome->>'evidenceSource' IS DISTINCT FROM 'paper'
           UNION ALL
           SELECT (content->>'skippedAt')::timestamptz FROM amp_instances
            WHERE learner_id=$1 AND (content->>'skipped')::boolean AND content->>'skippedAt' IS NOT NULL
         ) steps ORDER BY at`,
        [this.learnerId],
      )
    ).rows;
    // When the meter reached `n`; a meter not there yet reaches past now.
    const reached = (n: number) =>
      n > steps.length
        ? Infinity
        : n < 1
          ? -Infinity
          : steps[n - 1]!.at.getTime();
    const start = reached(since);
    const end = reached(at);
    const { epoch } = await this.practiceSettings();
    const { rows } = await this.db.query<{
      outcome: Outcome;
      at: Date;
      current: boolean;
    }>(
      `SELECT a.outcome,a.created_at AS at,COALESCE((i.content->>'practiceEpoch')::int,0)=$2 AS current
         FROM amp_attempts a JOIN amp_instances i ON i.id=a.problem_id
        WHERE a.learner_id=$1 ORDER BY a.evidence_sequence`,
      [this.learnerId, epoch],
    );
    const placed = rows.map(({ outcome, at: time, current }) => {
      const t = time.getTime();
      const window: PlacedAttempt["window"] =
        t <= start ? "before" : t <= end ? "in" : "after";
      return { outcome, window, current };
    });
    // The level replays this practice's answers only (a reset starts anew).
    const answers = (upTo: (window: PlacedAttempt["window"]) => boolean) =>
      placed.filter((a) => a.current && upTo(a.window)).length;
    const now = Date.now();
    return checkpointProgress({
      at,
      since,
      before: await this.frontier(
        now,
        answers((w) => w === "before"),
      ),
      after: await this.frontier(
        now,
        answers((w) => w !== "after"),
      ),
      attempts: placed,
    });
  }
  async recentAttempts() {
    const settings = await this.practiceSettings();
    const result = await this.db.query(
      "SELECT a.outcome,a.evidence_sequence::text AS sequence FROM amp_attempts a JOIN amp_instances i ON i.id=a.problem_id WHERE a.learner_id=$1 AND COALESCE((i.content->>'practiceEpoch')::int,0)=$2 ORDER BY a.evidence_sequence DESC LIMIT 12",
      [this.learnerId, settings.epoch],
    );
    return result.rows
      .map((r) => ({ ...r.outcome, ingestionSequence: r.sequence }) as Outcome)
      .reverse();
  }
  async attemptByRequest(requestId: string) {
    const result = await this.db.query(
      "SELECT outcome FROM amp_attempts WHERE learner_id=$1 AND request_id=$2",
      [this.learnerId, requestId],
    );
    return result.rows[0]?.outcome as Outcome | undefined;
  }
  async attemptByProblem(problemId: string) {
    const result = await this.db.query(
      "SELECT outcome FROM amp_attempts WHERE learner_id=$1 AND problem_id=$2",
      [this.learnerId, problemId],
    );
    return result.rows[0]?.outcome as Outcome | undefined;
  }
  async skillEvidence(): Promise<SkillEvidence[]> {
    const result = await this.db.query(
      "SELECT state FROM amp_skill_evidence WHERE learner_id=$1 ORDER BY skill_id",
      [this.learnerId],
    );
    return result.rows.map((row) => row.state as SkillEvidence);
  }
  async skillWork(skillId: string): Promise<StudentSkillResponse> {
    const { rows } = await this.db.query(
      "SELECT COALESCE(timezone,'America/New_York') AS timezone FROM amp_learners WHERE id=$1",
      [this.learnerId],
    );
    return readLearnerSkill(
      this.db,
      this.learnerId,
      (rows[0]?.timezone as string | undefined) ?? "America/New_York",
      skillId,
    );
  }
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
  async problem(id: string) {
    const result = await this.db.query(
      "SELECT content FROM amp_instances WHERE id=$1 AND learner_id=$2",
      [id, this.learnerId],
    );
    return result.rows[0]?.content as SavedProblem | undefined;
  }
  async helpOpened(problemId: string) {
    const { rows } = await this.db.query(
      `SELECT DISTINCT e.kind::text AS kind FROM amp_help_events e
        JOIN amp_instances i ON i.id=e.problem_id AND i.learner_id=e.learner_id
       WHERE e.learner_id=$1 AND e.problem_id=$2 AND e."at">=i.created_at-interval '1 day'
         AND e.kind::text=ANY($3::text[])`,
      [this.learnerId, problemId, answerHelpKinds],
    );
    return rows.map((row) => row.kind as AnswerHelp);
  }
  async saveProblem(problem: SavedProblem) {
    await this.db.query(
      "INSERT INTO amp_instances(id,learner_id,content) VALUES($1,$2,$3) ON CONFLICT(id) DO UPDATE SET content=EXCLUDED.content WHERE amp_instances.learner_id=EXCLUDED.learner_id",
      [problem.public.id, this.learnerId, JSON.stringify(problem)],
    );
  }
  /** Saves a batch in one round trip. */
  async saveProblems(problems: readonly SavedProblem[]) {
    await this.db.query(
      "INSERT INTO amp_instances(id,learner_id,content) SELECT id,$2,content::jsonb FROM unnest($1::text[],$3::text[]) AS p(id,content) ON CONFLICT(id) DO UPDATE SET content=EXCLUDED.content WHERE amp_instances.learner_id=EXCLUDED.learner_id",
      [
        problems.map((problem) => problem.public.id),
        this.learnerId,
        problems.map((problem) => JSON.stringify(problem)),
      ],
    );
  }
  async saveAttempt(outcome: Outcome) {
    await this.db.query(
      "INSERT INTO amp_attempts(id,learner_id,problem_id,request_id,outcome) VALUES($1,$2,$3,$4,$5)",
      [
        outcome.id,
        this.learnerId,
        outcome.problemId,
        outcome.requestId,
        JSON.stringify(outcome),
      ],
    );
    if (outcome.evidenceSource !== "paper") await this.chargeFreeOnline();
    await recordTrialMilestones(this.db, this.learnerId, this.limits);
    await recordLearnerActivation(this.db, this.learnerId, "answer");
    // Live class sessions: tell a running session's cockpit (schools/live).
    if (outcome.evidenceSource !== "paper")
      await noteLearnerEvent(this.db, this.learnerId, "answer");
  }
  async trialProgress() {
    const result = await this.db.query(
      `SELECT answers.*,skips.skipped FROM amp_trials t JOIN amp_learners l ON l.id=t.learner_id,
        LATERAL (SELECT count(*)::int AS answered,count(*) FILTER (WHERE (outcome->>'correct')::boolean)::int AS correct,
          count(*) FILTER (WHERE (outcome->>'assisted')::boolean)::int AS assisted FROM amp_attempts WHERE learner_id=t.learner_id) answers,
        LATERAL (SELECT count(*)::int AS skipped FROM amp_instances WHERE learner_id=t.learner_id AND (content->>'skipped')::boolean) skips
       WHERE t.learner_id=$1 AND ${LIVE_TRIAL}`,
      [this.learnerId],
    );
    const counts = result.rows[0];
    return counts
      ? trialProgressFromCounts(counts, this.limits, counts.skipped)
      : null;
  }
  async saveSkip(problem: SavedProblem) {
    const previous = await this.problem(problem.public.id);
    await this.saveProblem(problem);
    if (!previous?.skipped) await this.chargeFreeOnline();
    await recordTrialMilestones(this.db, this.learnerId, this.limits);
  }
  async recentSkips(): Promise<PracticeSkip[]> {
    const settings = await this.practiceSettings();
    const result = await this.db.query(
      `SELECT content->'public'->>'templateId' AS "templateId",
        content->'public'->>'skillId' AS "skillId", content->>'skippedAt' AS "createdAt"
       FROM amp_instances WHERE learner_id=$1 AND (content->>'skipped')::boolean
         AND created_at>now()-interval '3 hours'
         AND COALESCE((content->>'practiceEpoch')::int,0)=$2
       ORDER BY content->>'skippedAt' DESC LIMIT 12`,
      [this.learnerId, settings.epoch],
    );
    return (result.rows as PracticeSkip[]).reverse();
  }
  async masteredSkills() {
    return masteredSkills(await this.skillEvidence());
  }
  async frontierAfter(answers: number) {
    return this.frontier(Date.now(), answers);
  }
  async trialPaywall() {
    if (!(await isLiveTrial(this.db, this.learnerId)))
      throw new ApiError(404, "Trial not found");
    await recordTrialEvent(this.db, this.learnerId, "paywall");
  }
  async birthYear() {
    return ((await this.learner())?.birth_year as number | null) ?? null;
  }
  async flag(key: { requestId: string } | { problemId: string }) {
    const byRequest = "requestId" in key;
    const result = await this.db.query(
      `SELECT id,request_id AS "requestId" FROM amp_problem_flags WHERE learner_id=$1 AND ${byRequest ? "request_id=$2::uuid" : "problem_id=$2"}`,
      [this.learnerId, byRequest ? key.requestId : key.problemId],
    );
    return result.rows[0] as { id: string; requestId: string } | undefined;
  }
  async saveFlag(flag: ProblemFlag) {
    await this.db.query(
      `INSERT INTO amp_problem_flags(id,learner_id,request_id,problem_id,template_id,template_version,seed,skill_id,
        prompt,figure_kind,response_kind,response,outcome,assisted,reasons,note,web_commit,api_commit,client_kind,
        viewport_width,viewport_height) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)`,
      [
        flag.id,
        this.learnerId,
        flag.requestId,
        flag.problemId,
        flag.templateId,
        flag.templateVersion,
        flag.seed,
        flag.skillId,
        flag.prompt,
        flag.figureKind,
        flag.responseKind,
        flag.response,
        flag.outcome,
        flag.assisted,
        flag.reasons,
        flag.note,
        flag.webCommit,
        flag.apiCommit,
        flag.clientKind,
        flag.viewport.width,
        flag.viewport.height,
      ],
    );
  }
  async workbooks(date?: string, limit?: number) {
    const result = await this.db.query(
      `SELECT ${workbookColumns} FROM amp_workbooks WHERE learner_id=$1
        AND ($2::date IS NULL OR workbook_date=$2::date)
        ORDER BY workbook_date DESC,number DESC,minutes
        LIMIT COALESCE($3::integer, CASE WHEN $2::date IS NULL THEN 400 END)`,
      [this.learnerId, date ?? null, limit ?? null],
    );
    return result.rows.map(workbookRow);
  }
  async workbook(id: string) {
    const result = await this.db.query(
      `SELECT ${workbookColumns} FROM amp_workbooks WHERE learner_id=$1 AND id=$2`,
      [this.learnerId, id],
    );
    return result.rows[0] ? workbookRow(result.rows[0]) : undefined;
  }
  async saveWorkbook(workbook: WorkbookRecord) {
    const inserted = await this.db.query(
      `INSERT INTO amp_workbooks(id,learner_id,workbook_date,number,minutes,paper,spec,code)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8)
        ON CONFLICT(learner_id,workbook_date,number,minutes) DO NOTHING`,
      [
        workbook.id,
        this.learnerId,
        workbook.date,
        workbook.number,
        workbook.minutes,
        workbook.paper,
        JSON.stringify(workbook.spec),
        workbook.code,
      ],
    );
    if (inserted.rowCount && !(await this.hasAccess()))
      await this.db.query(
        "UPDATE amp_learners SET free_workbooks_used=LEAST(5,free_workbooks_used+1) WHERE id=$1",
        [this.learnerId],
      );
    if (inserted.rowCount)
      await recordLearnerActivation(this.db, this.learnerId, "workbook");
    const result = await this.db.query(
      `SELECT ${workbookColumns} FROM amp_workbooks WHERE learner_id=$1
        AND workbook_date=$2 AND number=$3 AND minutes=$4`,
      [this.learnerId, workbook.date, workbook.number, workbook.minutes],
    );
    return workbookRow(result.rows[0]);
  }
  async setWorkbookPaper(id: string, paper: WorkbookRecord["paper"]) {
    await this.db.query(
      "UPDATE amp_workbooks SET paper=$3 WHERE learner_id=$1 AND id=$2",
      [this.learnerId, id, paper],
    );
  }
  async workbookByCode(code: string) {
    const result = await this.db.query(
      `SELECT ${workbookColumns} FROM amp_workbooks WHERE learner_id=$1 AND code=$2
        ORDER BY created_at DESC LIMIT 1`,
      [this.learnerId, code],
    );
    return result.rows[0] ? workbookRow(result.rows[0]) : undefined;
  }
  async paperResultCounts() {
    // Paper results are attempts with request ids `paper:<workbook>:<n>`
    // (workbook/results.ts), read with the learner's own index.
    const result = await this.db.query(
      `SELECT split_part(request_id,':',2) AS id,count(*)::int AS entered
        FROM amp_attempts WHERE learner_id=$1 AND request_id LIKE 'paper:%'
        GROUP BY 1`,
      [this.learnerId],
    );
    return new Map(
      result.rows.map((row) => [row.id as string, row.entered as number]),
    );
  }
  async recentWorkbooks() {
    const result = await this.db.query(
      `SELECT ${workbookColumns} FROM amp_workbooks WHERE learner_id=$1
        AND created_at>now()-interval '24 hours' ORDER BY created_at DESC LIMIT 20`,
      [this.learnerId],
    );
    return result.rows.map(workbookRow);
  }
  async trialRemaining() {
    return (await this.trialProgress())?.remaining ?? null;
  }
  /** Shared by online access and offline issue/reuse/preflight/reconcile.
   * Caller holds the account and learner locks; profiles never get grants. */
  async refreshDerivedAccess() {
    const learner = await this.learner();
    if (learner?.adult && !learner.simulation)
      await refreshAdultAccess(
        this.db,
        learner.account_id as string,
        this.learnerId,
      );
  }
  async hasAccess() {
    const learner = await this.learner();
    // A practice profile has no grant: the account's own access covers it.
    if (learner?.simulation)
      return profilesCovered(this.db, learner.account_id as string);
    await this.refreshDerivedAccess();
    const access = await accessGrantsFor(this.db, [this.learnerId]);
    const result = await this.db.query(
      "SELECT 1 FROM unnest($1::text[]) g(id) WHERE amp_school_grant_valid(id) LIMIT 1",
      [
        access.grants
          .filter((g) => grantInForce(g, access.now))
          .map((g) => g.id),
      ],
    );
    return (
      !!result.rowCount ||
      (await schoolPilotAccess(this.db, this.learnerId)).active
    );
  }
  async freeAllowance() {
    const { rows } = await this.db.query(
      "SELECT free_online_used,free_workbooks_used FROM amp_learners WHERE id=$1",
      [this.learnerId],
    );
    return schoolAllowance(
      freeAllowance(rows[0].free_online_used, rows[0].free_workbooks_used),
      (await schoolPilotAccess(this.db, this.learnerId)).managed,
    );
  }
  /**
   * A visit's answers become this learner's first, as if answered here: each
   * problem and answer stored in order (evidence, the free problems used and
   * the activation milestones follow as for any answer), the visit's start
   * kept so the level is the one it showed, and today's level saved. The
   * problem its result named is stored unanswered, as if served here, so
   * practice resumes on it (`resumeProblemId`). Only a
   * learner with no answers takes a visit, and one visit makes one learner:
   * a retry finds it already taken.
   */
  async adoptVisit(visit: AdoptedVisit) {
    const learner = await this.learner();
    if (learner?.visit_digest === visit.digest) return "already" as const;
    if (learner?.visit_digest != null) return "refused" as const;
    const answered = await this.db.query(
      "SELECT 1 FROM amp_attempts WHERE learner_id=$1 LIMIT 1",
      [this.learnerId],
    );
    if (answered.rowCount) return "refused" as const;
    await this.db.query(
      "UPDATE amp_learners SET visit_start=$2,visit_digest=$3 WHERE id=$1",
      [this.learnerId, visit.start, visit.digest],
    );
    this.learnerRow = undefined;
    await this.saveProblems(visit.problems);
    for (const outcome of visit.outcomes) await this.saveAttempt(outcome);
    if (visit.next) {
      const practice = await this.practiceSettings();
      await this.saveProblem({
        ...visit.next,
        practiceEpoch: practice.epoch,
        practiceRevision: practice.revision,
        workingTogether: practice.workingTogether,
      });
    }
    await this.saveLevelDay(await this.frontier());
    return "adopted" as const;
  }
  private async chargeFreeOnline() {
    if (await this.hasAccess()) return;
    await this.db.query(
      "UPDATE amp_learners SET free_online_used=LEAST(100,free_online_used+1) WHERE id=$1",
      [this.learnerId],
    );
  }
}
