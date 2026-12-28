import { workbookFilename, workbookDisposition } from "./filename.js";
import type { FastifyBaseLogger, FastifyInstance } from "fastify";
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { skills } from "../curriculum/catalog.js";
import { lessons } from "../content/lessons.js";
import { templates } from "../math/engine.js";
import { isSchoolAccount, studentBearer } from "../schools/principal.js";
import type { Authenticator } from "../server/auth.js";
import {
  ApiError,
  type LearnerTransaction,
  type Repository,
} from "../server/repository.js";
import { isTrialAccount } from "../server/trials.js";
import type { TrialProgress } from "../server/trial-progress.js";
import { trialWorkbookAllowance } from "../learning/trial-workbooks.js";
import { strandEstimate, type Frontier } from "../learning/frontier.js";
import {
  mixedCurriculumGoals,
  templateGrade,
} from "../server/mixed-practice.js";
import {
  printable,
  specChoices,
  WORKBOOK_HISTORY,
  workbookCode,
  workbookMinutes,
  workbookSections,
  type WorkbookMinutes,
} from "./compose.js";
import {
  workbookAreaNames,
  workbookPapers,
  workbookRequestSchema,
  workbookDraftSchema,
  type WorkbookChoicesInput,
  type WorkbookRecord,
  type WorkbookSummary,
} from "./contracts.js";
import type { ComposeInput } from "./compute.js";
import { workbookWorker } from "./off-thread.js";
import { workbookFooter } from "./render.js";
import { PaperEntryError, recordPaperResults, resultRows } from "./results.js";
import { RendererUnavailable, type WorkbookRenderer } from "./pdf.js";

const DAY = 86_400_000;
const staleWorkbook =
  "Some problems in this workbook have been updated since it was made. Make today's workbook instead.";
const templateById = new Map(templates.map((t) => [t.id, t]));
/** Problems regenerate from template, version and seed. A workbook reprints
 * while every stored version is one that template can still produce.
 * `reprintsFrom` is the oldest such version; it defaults to the current one. */
export function workbookIsCurrent(spec: WorkbookRecord["spec"]): boolean {
  return spec.sections.every((s) =>
    s.items.every((i) => {
      const meta = templateById.get(i.templateId);
      if (!meta) return false;
      return i.templateVersion >= (meta.reprintsFrom ?? meta.version);
    }),
  );
}
const skillTitle = (id: string) => skills.find((s) => s.id === id)?.title ?? id;
const catalogOrder = new Map(skills.map((skill, at) => [skill.id, at]));
/** The skills a workbook is held to, as the screens name them: id and
 * title, in the catalog's order. */
export const heldSkills = (ids: readonly string[]) =>
  [...ids]
    .sort((a, b) => (catalogOrder.get(a) ?? 0) - (catalogOrder.get(b) ?? 0))
    .map((id) => ({ id, title: skillTitle(id) }));
const lessonTitle = new Map(lessons.map((l) => [l.id, l.title]));
const typeTitle = new Map(templates.map((t) => [t.id, t.title]));

export function workbookSummary(
  record: WorkbookRecord,
  entered?: number,
): WorkbookSummary {
  return {
    id: record.id,
    date: record.date,
    number: record.number,
    minutes: record.minutes,
    paper: record.paper,
    code: record.code,
    createdAt: record.createdAt,
    estimatedMinutes: workbookMinutes(record.spec),
    choices: specChoices(record.spec),
    problems: record.spec.sections.reduce((n, s) => n + s.items.length, 0),
    ...(record.spec.choices?.skills?.length
      ? { skills: heldSkills(record.spec.choices.skills) }
      : {}),
    ...(entered === undefined ? {} : { entered }),
    sections: workbookSections(record.spec).map((s) => ({
      kind: s.kind,
      problems: s.items.length,
      title: s.lessonTemplateId
        ? (typeTitle.get(s.lessonTemplateId) ?? null)
        : s.lessonId
          ? (lessonTitle.get(s.lessonId) ?? null)
          : null,
    })),
  };
}

/** A trial's free workbooks: the allowance, and the ones made, oldest
 * first (the first made is workbook 1). `pdf`: whether downloads are PDFs. */
export async function trialWorkbooks(
  tx: LearnerTransaction,
  progress: TrialProgress,
  pdf: boolean,
) {
  const made = (await tx.workbooks()).sort(
    (a, b) =>
      a.createdAt.localeCompare(b.createdAt) ||
      a.date.localeCompare(b.date) ||
      a.number - b.number ||
      a.minutes - b.minutes,
  );
  return {
    ...trialWorkbookAllowance(
      progress.totals.answered,
      made.length,
      progress.free,
    ),
    pdf,
    items: made.map(({ id, date, number, paper }) => ({
      id,
      date,
      number,
      paper,
    })),
  };
}

/** A new workbook is for a local calendar date near today: within a day of
 * the server's UTC date covers every time zone. Stored workbooks of any date
 * stay available. */
export function composableDate(date: string, now: number): boolean {
  const day = Date.parse(`${date}T00:00:00Z`);
  const today = Date.parse(
    `${new Date(now).toISOString().slice(0, 10)}T00:00:00Z`,
  );
  return Math.abs(day - today) <= DAY;
}

const nodes = new Map(skills.map((s) => [s.id, s]));
/** The skills with a problem type that prints: a workbook can be held to
 * these (the index offers Workbook on them alone). */
export const printableSkills: ReadonlySet<string> = new Set(
  templates
    .filter((t) => nodes.has(t.skillId) && printable(t))
    .map((t) => t.skillId),
);
const areaOrder = Object.keys(workbookAreaNames);
/** Strands a parent can choose: printable work within a grade and a half
 * below to a grade above the strand's estimated level, in curriculum order. */
export function workbookAreas(frontier: Frontier): string[] {
  const near = new Set<string>();
  for (const t of templates) {
    const node = nodes.get(t.skillId);
    if (!node || !printable(t)) continue;
    const offset =
      templateGrade(t, nodes) - strandEstimate(frontier, node.strand).level;
    if (offset >= -1.5 && offset <= 1) near.add(node.strand);
  }
  return [...near].sort(
    (a, b) =>
      (areaOrder.indexOf(a) + 1 || 99) - (areaOrder.indexOf(b) + 1 || 99) ||
      a.localeCompare(b),
  );
}

/** What a new workbook is composed from, read in the learner's transaction:
 * the learner's own evidence and recent workbooks, so each roll is new. A
 * learner without answers gets a workbook from the starting estimate (age or
 * chosen starting point). Composing it is the slow part (about a second on
 * the worker, off-thread.ts) and needs nothing more from the database. */
async function composeInput(
  tx: LearnerTransaction,
  learnerId: string,
  input: {
    date: string;
    minutes: WorkbookMinutes;
    number: number;
    choices?: WorkbookChoicesInput;
    focusSkill?: string;
    focusTemplate?: string;
    /** A fixed roll for the static demo school (`compose.ts` `seedDate`). */
    seedKey?: { learnerKey: string; date: string };
  },
  now: number,
): Promise<ComposeInput> {
  const recent = await tx.recentAttempts();
  const frontier = await tx.frontier(now);
  // An area no longer near the learner's level (an old link, a learner who
  // moved on) is left out rather than refused; none left is mixed. The
  // stored choices say what was used, and the screen follows them.
  const offered = new Set(workbookAreas(frontier));
  // A workbook held to skills prints only theirs: a skill that isn't in the
  // curriculum, or has no problem type that prints, is refused, never
  // quietly replaced by mixed work.
  const held = input.choices?.skills;
  if (held) {
    const unknown = held.filter((id) => !printableSkills.has(id));
    if (unknown.length)
      throw new ApiError(
        400,
        unknown.length === held.length
          ? "These skills have no printable problems yet. Choose other skills."
          : "One of these skills has no printable problems yet. Take it out and try again.",
      );
  }
  const choices = input.choices && {
    ...input.choices,
    areas: input.choices.areas.filter((a) => offered.has(a)),
  };
  return {
    frontier,
    evidence: await tx.skillEvidence(),
    curriculumGoals:
      input.focusSkill ||
      held?.length ||
      input.choices?.areas.length ||
      (choices && choices.lean !== "level")
        ? undefined
        : await mixedCurriculumGoals(tx, { includeEvidence: false }),
    recentTemplateIds: recent.map((a) => a.templateId),
    history: (await tx.workbooks(undefined, WORKBOOK_HISTORY)).map(
      (w) => w.spec,
    ),
    choices,
    ...(input.focusSkill ? { focusSkill: input.focusSkill } : {}),
    ...(input.focusTemplate ? { focusTemplate: input.focusTemplate } : {}),
    date: input.date,
    number: input.number,
    minutes: input.minutes,
    learnerKey: input.seedKey?.learnerKey ?? learnerId,
    ...(input.seedKey ? { seedDate: input.seedKey.date } : {}),
    now,
  };
}

type WorkbookInput = {
  date: string;
  minutes: WorkbookMinutes;
  paper: WorkbookRecord["paper"];
  number?: number;
  choices?: WorkbookChoicesInput;
  focusSkill?: string;
  focusTemplate?: string;
  seedKey?: { learnerKey: string; date: string };
  requestId?: string;
};
type WorkbookRules = {
  allowed: (date: string) => void;
  beforeMaking?: () => Promise<void>;
  /** Prepare a summary without a workbook record or allowance use. */
  preview?: boolean;
};
/** A workbook request as the learner's transaction decides it: the stored
 * workbook, or a new one's record and what it is composed from. */
export type WorkbookPlan =
  | { status: 200; record: WorkbookRecord }
  | {
      compose: ComposeInput;
      record: Omit<WorkbookRecord, "spec" | "code">;
    };

/** The stored workbook for this date, number and length, or what a new one
 * is made from: every read a workbook needs, and every refusal, inside the
 * learner's transaction. Composing it (`composeWorkbookFrom`) needs no
 * database, so a request that saves nothing composes after the transaction
 * has ended and holds no lock while it does. */
export async function planWorkbook(
  tx: LearnerTransaction,
  learnerId: string,
  input: WorkbookInput,
  at: number,
  rules: WorkbookRules,
): Promise<WorkbookPlan> {
  const sameDay = await tx.workbooks(input.date);
  const number =
    input.number ?? Math.max(0, ...sameDay.map((w) => w.number)) + 1;
  const existing = input.requestId
    ? await tx.workbook(input.requestId)
    : sameDay.find((w) => w.number === number && w.minutes === input.minutes);
  if (existing) {
    if (
      input.requestId &&
      (existing.date !== input.date || existing.minutes !== input.minutes)
    )
      throw new ApiError(
        409,
        "This workbook has already been saved. Make another to change its options.",
      );
    if (existing.paper !== input.paper && !rules.preview) {
      await tx.setWorkbookPaper(existing.id, input.paper);
      existing.paper = input.paper;
    }
    return { status: 200, record: existing };
  }
  if (number > 999)
    throw new ApiError(409, "This day already has 999 workbooks");
  rules.allowed(input.date);
  await rules.beforeMaking?.();
  return {
    compose: await composeInput(
      tx,
      learnerId,
      {
        date: input.date,
        minutes: input.minutes,
        number,
        ...(input.choices ? { choices: input.choices } : {}),
        ...(input.focusSkill ? { focusSkill: input.focusSkill } : {}),
        ...(input.focusTemplate ? { focusTemplate: input.focusTemplate } : {}),
        ...(input.seedKey
          ? { seedKey: input.seedKey }
          : input.requestId
            ? {
                seedKey: {
                  learnerKey: createHash("sha256")
                    .update(`${learnerId}:${input.requestId}`)
                    .digest("hex")
                    .slice(0, 32),
                  date: input.date,
                },
              }
            : {}),
      },
      at,
    ),
    record: {
      id: input.requestId ?? randomUUID(),
      date: input.date,
      number,
      minutes: input.minutes,
      paper: input.paper,
      createdAt: new Date(at).toISOString(),
    },
  };
}

/*
 * An account's previews take turns. A parent's screen asks one per child as
 * soon as it shows; read and planned all at once, they only crowd the
 * server ahead of its one compose at a time, and hold back the screen the
 * parent opens next. Other accounts never wait on them.
 */
const previewTails = new Map<string, Promise<unknown>>();
function previewInTurn<T>(account: string, work: () => Promise<T>) {
  const turn = (previewTails.get(account) ?? Promise.resolve()).then(work);
  const tail = turn.catch(() => undefined);
  previewTails.set(account, tail);
  void tail.then(() => {
    if (previewTails.get(account) === tail) previewTails.delete(account);
  });
  return turn;
}

/** A planned workbook, composed on the worker: same plan, same workbook. */
export async function composeWorkbookFrom(
  plan: Extract<WorkbookPlan, { compose: ComposeInput }>,
): Promise<WorkbookRecord> {
  const spec = await workbookWorker().compose(plan.compose);
  return { ...plan.record, spec, code: workbookCode(spec) };
}

/** The workbook for this date, number and length: the stored one when it has
 * been made, or a new one. Same inputs, same workbook, so a retry is safe.
 * `allowed` says which dates this caller may make new workbooks for, and
 * refuses the rest; `beforeMaking` can refuse too. A new one is composed and
 * saved inside the caller's transaction, so a workbook that spends an
 * allowance is counted in turn. */
export async function findOrMakeWorkbook(
  tx: LearnerTransaction,
  learnerId: string,
  input: WorkbookInput,
  at: number,
  rules: WorkbookRules,
): Promise<{ status: 200 | 201; record: WorkbookRecord }> {
  const plan = await planWorkbook(tx, learnerId, input, at, rules);
  if ("status" in plan) return plan;
  const prepared = await composeWorkbookFrom(plan);
  const record = rules.preview ? prepared : await tx.saveWorkbook(prepared);
  return { status: rules.preview ? 200 : 201, record };
}

/** The printed workbook as a PDF: rendered for each request, never stored, and
 * outside any learner transaction. A renderer that is down answers 503. */
export async function renderWorkbookPdf(
  renderer: WorkbookRenderer | null | undefined,
  page: { html: string; format: "Letter" | "A4"; footer: string | undefined },
  log: Pick<FastifyBaseLogger, "error" | "info">,
): Promise<Buffer> {
  const started = Date.now();
  let pdf: Buffer;
  try {
    if (!renderer)
      throw new RendererUnavailable("No workbook renderer configured");
    pdf = await renderer.render({
      html: page.html,
      format: page.format,
      footer: page.footer,
    });
  } catch (error) {
    log.error(
      {
        err: error instanceof Error ? error.message : String(error),
        durationMs: Date.now() - started,
      },
      "Workbook PDF render failed",
    );
    throw new ApiError(
      503,
      "Your workbook is being prepared; try again in a minute.",
    );
  }
  log.info(
    { durationMs: Date.now() - started, bytes: pdf.length },
    "Workbook PDF rendered",
  );
  return pdf;
}

export function registerWorkbookRoutes(
  app: FastifyInstance,
  options: {
    repository: Repository;
    parent: Authenticator;
    development?: boolean;
    now?: () => number;
    /** Null or absent: PDF requests answer 503 (and are logged). */
    renderer?: WorkbookRenderer | null;
    /** The app's public https origin (`AMP_ACCOUNTS_URL`). Printed results
     * pages carry a QR code to the results route only when it is set. */
    publicUrl?: string;
  },
) {
  const now = options.now ?? Date.now;
  const publicUrl = options.publicUrl ? new URL(options.publicUrl) : undefined;
  const results =
    publicUrl &&
    (publicUrl.protocol === "https:" || publicUrl.hostname === "localhost")
      ? (record: WorkbookRecord, learnerId: string) => ({
          baseUrl: publicUrl.origin,
          learnerId,
          workbookId: record.id,
        })
      : () => undefined;
  const learnerParams = z.object({ learnerId: z.string().uuid() }).strict();
  const workbookParams = learnerParams
    .extend({ workbookId: z.string().uuid() })
    .strict();
  /** The authenticated owner or learner-bound student session. */
  async function account(request: Parameters<Authenticator>[0]) {
    const accountId = await options.parent(request);
    return { accountId, trial: isTrialAccount(accountId) };
  }
  /** Ownership and consent are enforced by the learner transaction. Issued
   * workbooks remain readable and recordable after an allowance is used. */
  async function access(
    tx: LearnerTransaction,
    trial: boolean,
  ): Promise<TrialProgress | null> {
    if (trial) {
      const progress = await tx.trialProgress();
      if (!progress) throw new ApiError(401, "This free trial has ended");
      return progress;
    }
    return null;
  }
  /** Results become learning evidence, which a trial collects only by
   * answering in the app; the screens never offer it to a trial. */
  function parentOnly(trial: boolean) {
    if (trial)
      throw new ApiError(
        403,
        "Save this learner to an account to enter workbook results.",
      );
  }
  /** The name on the cover. A trial learner has none, so its cover keeps
   * the line to write one, as samples do. */
  async function nameOf(accountId: string, learnerId: string, trial: boolean) {
    if (trial) return undefined;
    return (await options.repository.list(accountId)).find(
      (l) => l.id === learnerId,
    )?.name;
  }

  app.get("/api/v1/learners/:learnerId/workbooks", async (request) => {
    const { accountId, trial } = await account(request);
    const { learnerId } = learnerParams.parse(request.params);
    const { date, code } = z
      .object({
        date: workbookRequestSchema.shape.date.optional(),
        /** The printed code, any case, with or without its dash. */
        code: z
          .string()
          .trim()
          .max(20)
          .transform((value) => value.toUpperCase().replace(/[^A-Z0-9]/g, ""))
          .pipe(z.string().regex(/^[A-Z0-9]{8}$/, "Enter the 8-character code"))
          .transform((value) => `${value.slice(0, 4)}-${value.slice(4)}`)
          .optional(),
      })
      .strict()
      .parse(request.query);
    return options.repository.transaction(accountId, learnerId, async (tx) => {
      await access(tx, trial);
      const found = code ? await tx.workbookByCode(code) : undefined;
      const entered = code ? null : await tx.paperResultCounts();
      return {
        workbooks: code
          ? found
            ? [workbookSummary(found)]
            : []
          : (await tx.workbooks(date)).map((record) =>
              workbookSummary(record, entered?.get(record.id) ?? 0),
            ),
        /** Whether downloads are PDFs; otherwise the printable document. */
        pdf: !!options.renderer,
      };
    });
  });

  /** The areas a parent can choose for this learner. */
  app.get("/api/v1/learners/:learnerId/workbooks/areas", async (request) => {
    const { accountId, trial } = await account(request);
    const { learnerId } = learnerParams.parse(request.params);
    return options.repository.transaction(accountId, learnerId, async (tx) => {
      await access(tx, trial);
      return {
        areas: workbookAreas(await tx.frontier(now())).map((id) => ({
          id,
          label: workbookAreaNames[id] ?? id,
        })),
      };
    });
  });

  // The builder only previews. Explicit issue actions save a workbook and
  // consume allowance; older clients retain the original creation endpoint.
  for (const mode of ["legacy", "preview", "issue"] as const) {
    const suffix = mode === "legacy" ? "" : `/${mode}`;
    app.post(
      `/api/v1/learners/:learnerId/workbooks${suffix}`,
      async (request, reply) => {
        const { accountId, trial } = await account(request);
        const { learnerId } = learnerParams.parse(request.params);
        const input = (
          mode === "legacy" ? workbookRequestSchema : workbookDraftSchema
        ).parse(request.body);
        const at = now();
        const preview = mode === "preview";
        const rules = (
          tx: LearnerTransaction,
          progress: TrialProgress | null,
        ) => ({
          preview,
          allowed: (date: string) => {
            if (!composableDate(date, at))
              throw new ApiError(
                400,
                "Workbooks can be made for today only. Open today's workbook instead.",
              );
          },
          // A trial makes only the workbooks it has earned. The learner row is
          // locked for this transaction, so concurrent requests count in turn.
          beforeMaking: async () => {
            if (!progress) {
              if (options.development || (await tx.hasAccess())) return;
              const allowance = (await tx.freeAllowance()).workbooks;
              if (allowance.available <= 0)
                throw new ApiError(
                  402,
                  allowance.nextAt
                    ? `The next free workbook unlocks at ${allowance.nextAt} problems.`
                    : "free-workbooks-complete",
                );
              return;
            }
            const allowance = trialWorkbookAllowance(
              progress.totals.answered,
              (await tx.workbooks()).length,
              progress.free,
            );
            if (allowance.available <= 0)
              throw new ApiError(
                403,
                allowance.nextAt
                  ? `The next free workbook unlocks at ${allowance.nextAt} problems.`
                  : "All free workbooks are made. Choose a plan to print more.",
              );
          },
        });
        if (preview) {
          // A preview saves nothing, so it reads what the workbook is made
          // from and lets the learner go before composing it (about a second
          // on the worker): their practice, a hand-over to them and their
          // page's reads never wait on a preview a parent's screen asked for.
          const record = await previewInTurn(accountId, async () => {
            // Asked and left (another screen, another draft): nobody waits.
            if (request.raw.socket?.destroyed) return null;
            const plan = await options.repository.transaction(
              accountId,
              learnerId,
              async (tx) =>
                planWorkbook(
                  tx,
                  learnerId,
                  input,
                  at,
                  rules(tx, await access(tx, trial)),
                ),
            );
            return "status" in plan ? plan.record : composeWorkbookFrom(plan);
          });
          if (!record) return reply.code(204).send();
          return reply.code(200).send(workbookSummary(record));
        }
        const result = await options.repository.transaction(
          accountId,
          learnerId,
          async (tx) => {
            const progress = await access(tx, trial);
            const made = await findOrMakeWorkbook(
              tx,
              learnerId,
              input,
              at,
              rules(tx, progress),
            );
            return { status: made.status, body: workbookSummary(made.record) };
          },
        );
        // A new workbook made for a child from a grown-up's sign-in is work
        // assigned to them (an adult's own is their own practice).
        if (
          result.status === 201 &&
          !trial &&
          !isSchoolAccount(accountId) &&
          !studentBearer(request)
        )
          await options.repository.recordCheckin?.(
            request.log,
            learnerId,
            "parent",
            "assign",
          );
        // Answer only after the transaction commits.
        return reply.code(result.status).send(result.body);
      },
    );
  }

  /** Results entered from the printed workbook: one row per problem. */
  app.get(
    "/api/v1/learners/:learnerId/workbooks/:workbookId/results",
    async (request) => {
      const { accountId, trial } = await account(request);
      parentOnly(trial);
      const { learnerId, workbookId } = workbookParams.parse(request.params);
      return options.repository.transaction(
        accountId,
        learnerId,
        async (tx) => {
          await access(tx, trial);
          const record = await tx.workbook(workbookId);
          if (!record) throw new ApiError(404, "Workbook not found");
          if (!workbookIsCurrent(record.spec))
            throw new ApiError(410, staleWorkbook);
          return {
            workbook: workbookSummary(record),
            rows: await resultRows(tx, record),
          };
        },
      );
    },
  );
  /** Records results as `paper` evidence. Rows already recorded are kept,
   * so sending the same results again changes nothing. */
  app.post(
    "/api/v1/learners/:learnerId/workbooks/:workbookId/results",
    async (request, reply) => {
      const { accountId, trial } = await account(request);
      parentOnly(trial);
      // A student's teacher marks their paper, at school or at home.
      if (isSchoolAccount(accountId) || studentBearer(request))
        throw new ApiError(403, "Your teacher marks paper workbooks.");
      const { learnerId, workbookId } = workbookParams.parse(request.params);
      const { entries } = z
        .object({
          entries: z
            .array(
              z.union([
                z
                  .object({
                    n: z.number().int().min(1).max(200),
                    answer: z.string().trim().min(1).max(200),
                  })
                  .strict(),
                z
                  .object({
                    n: z.number().int().min(1).max(200),
                    mark: z.enum(["right", "not-yet"]),
                  })
                  .strict(),
              ]),
            )
            .min(1)
            .max(200),
        })
        .strict()
        .parse(request.body);
      try {
        const result = await options.repository.transaction(
          accountId,
          learnerId,
          async (tx) => {
            await access(tx, trial);
            const record = await tx.workbook(workbookId);
            if (!record) throw new ApiError(404, "Workbook not found");
            if (!workbookIsCurrent(record.spec))
              throw new ApiError(410, staleWorkbook);
            const recorded = await recordPaperResults(
              tx,
              record,
              entries,
              new Date(now()),
            );
            return {
              recorded,
              workbook: workbookSummary(record),
              rows: await resultRows(tx, record),
            };
          },
        );
        if (result.recorded)
          await options.repository.recordCheckin?.(
            request.log,
            learnerId,
            "parent",
            "score",
          );
        return reply.send(result);
      } catch (error) {
        if (error instanceof PaperEntryError)
          return reply
            .code(400)
            .send({ error: error.message, problem: error.problem });
        throw error;
      }
    },
  );

  /** The printable workbook as one HTML document, printed from the
   * parent's browser. The download when no PDF renderer is configured. */
  app.get(
    "/api/v1/learners/:learnerId/workbooks/:workbookId/document",
    async (request, reply) => {
      const { accountId, trial } = await account(request);
      const { learnerId, workbookId } = workbookParams.parse(request.params);
      const { paper } = z
        .object({ paper: z.enum(workbookPapers).optional() })
        .strict()
        .parse(request.query);
      const learnerName = await nameOf(accountId, learnerId, trial);
      const record = await options.repository.transaction(
        accountId,
        learnerId,
        async (tx) => {
          await access(tx, trial);
          const found = await tx.workbook(workbookId);
          if (!found) throw new ApiError(404, "Workbook not found");
          return found;
        },
      );
      if (!workbookIsCurrent(record.spec))
        throw new ApiError(410, staleWorkbook);
      const html = await workbookWorker(app.log).html({
        spec: record.spec,
        learnerName,
        paper: paper ?? record.paper,
        results: trial ? undefined : results(record, learnerId),
      });
      return reply
        .type("text/html; charset=utf-8")
        .header(
          "Content-Disposition",
          workbookDisposition(workbookFilename(record, learnerName, "html")),
        )
        .send(html);
    },
  );

  /** The printed workbook as a PDF, rendered for each request and never
   * stored. Rendering happens outside the learner transaction; a renderer
   * that is down answers 503. */
  app.get(
    "/api/v1/learners/:learnerId/workbooks/:workbookId/pdf",
    async (request, reply) => {
      const { accountId, trial } = await account(request);
      const { learnerId, workbookId } = workbookParams.parse(request.params);
      const query = z
        .object({ format: z.enum(["Letter", "A4"]).optional() })
        .strict()
        .parse(request.query);
      const learnerName = await nameOf(accountId, learnerId, trial);
      const page = await options.repository.transaction(
        accountId,
        learnerId,
        async (tx) => {
          await access(tx, trial);
          const record = await tx.workbook(workbookId);
          if (!record) throw new ApiError(404, "Workbook not found");
          if (!workbookIsCurrent(record.spec))
            throw new ApiError(410, staleWorkbook);
          const format =
            query.format ?? (record.paper === "a4" ? "A4" : "Letter");
          const html = await workbookWorker(app.log).html({
            spec: record.spec,
            learnerName,
            paper: format === "A4" ? "a4" : "letter",
            results: trial ? undefined : results(record, learnerId),
          });
          return { record, html, format, footer: workbookFooter(record.spec) };
        },
      );
      const pdf = await renderWorkbookPdf(options.renderer, page, request.log);
      return reply
        .type("application/pdf")
        .header(
          "Content-Disposition",
          workbookDisposition(
            workbookFilename(page.record, learnerName, "pdf", page.format),
          ),
        )
        .send(pdf);
    },
  );
}
