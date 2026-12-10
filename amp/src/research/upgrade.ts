/** UpGrade from AMP's server.
 *
 * UpGrade is Carnegie Learning's open-source A/B testing service
 * (github.com/CarnegieLearningWeb/UpGrade, BSD-3-Clause). It assigns a
 * participant to a condition at a decision point, records that the
 * participant reached it, and keeps outcome measures for monitoring.
 *
 * AMP talks to it from the server only. The server already chooses every
 * problem, so the condition sits in the same place as the learning record,
 * the client token never reaches a device, and web and native behave alike.
 *
 * What leaves AMP, all of it in this file:
 *   - a study ID (`study-id.ts`): an HMAC of the learner's id, not reversible
 *     without the key;
 *   - study IDs of the learner's class and school, and a grade band, as
 *     group membership;
 *   - decision points reached, and the outcome numbers named in `Outcome`.
 * No name, birth year, email, free text or AMP id is sent.
 *
 * This speaks UpGrade's v6 client API directly (`/api/v6/init`, `assign`,
 * `mark`, `log`): four JSON calls. The contract is
 * `packages/backend/src/api/controllers/ExperimentClientController.v6.ts` in
 * UpGrade's repository; read at release 6.8.2. */
import { createHmac, randomUUID } from "node:crypto";

export type UpgradeConfig = {
  /** The instance's origin, e.g. `http://localhost:3030`. */
  readonly url: string;
  /** UpGrade's "context": the application name its experiments are filed under. */
  readonly context: string;
  /** `CLIENT_API_KEY` and `CLIENT_API_SECRET` of the instance. UpGrade checks
   * the token only when its client-auth setting is on; AMP always sends it. */
  readonly apiKey: string;
  readonly apiSecret: string;
  /** Per attempt. UpGrade's own JS client uses 5 s. */
  readonly timeoutMs: number;
};

/** Reads the configuration from the environment. Returns undefined when no
 * instance is configured: research is off and every learner gets the
 * current design. A half-configured instance is a mistake and throws. */
export function upgradeConfigFrom(
  env: NodeJS.ProcessEnv = process.env,
): UpgradeConfig | undefined {
  const url = env.AMP_UPGRADE_URL?.trim();
  if (!url) return undefined;
  const apiKey = env.AMP_UPGRADE_API_KEY?.trim();
  const apiSecret = env.AMP_UPGRADE_API_SECRET?.trim();
  if (!apiKey || !apiSecret)
    throw new Error(
      "AMP_UPGRADE_URL is set; AMP_UPGRADE_API_KEY and AMP_UPGRADE_API_SECRET must be set too",
    );
  return {
    url: url.replace(/\/+$/, ""),
    context: env.AMP_UPGRADE_CONTEXT?.trim() || "amp",
    apiKey,
    apiSecret,
    timeoutMs: 5000,
  };
}

/** A participant as UpGrade sees one. Every value is a study ID or a band. */
export type Participant = {
  /** `L-…` from `studyId`. */
  readonly id: string;
  /** What the learner belongs to, by group type: study IDs of the class and
   * school, and the grade band. Experiments include or exclude by these, and
   * group experiments assign by them. The group types must be declared in
   * the instance's `CONTEXT_METADATA`. */
  readonly groups?: Readonly<Record<string, readonly string[]>>;
  /** The one group of each type the learner is working in now. A group
   * experiment assigns by this, so every learner in a class gets the class's
   * condition. */
  readonly workingGroup?: Readonly<Record<string, string>>;
};

/** A place in AMP where designs can differ. */
export type DecisionPoint = { readonly site: string; readonly target: string };

export type Assignment = DecisionPoint & {
  readonly experimentId: string | null;
  /** The condition's code, e.g. `control`. */
  readonly condition: string;
  readonly conditionId: string | null;
};

/** Outcome numbers for UpGrade's monitoring screens. AMP's own tables stay
 * the analysis record. The names must be declared in the instance's metrics. */
export type Outcome = Readonly<Record<string, number | string>>;

export class UpgradeError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "UpgradeError";
  }
}

type Fetch = typeof fetch;

const base64url = (value: Buffer | string) =>
  Buffer.from(value).toString("base64url");

/** The client token UpGrade verifies: HS256 over `{ APIKey }`
 * (`ClientLibMiddleware.ts`). Short-lived, signed per request. */
export function clientToken(
  config: Pick<UpgradeConfig, "apiKey" | "apiSecret">,
  now = Date.now(),
): string {
  const seconds = Math.floor(now / 1000);
  const body = `${base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }))}.${base64url(
    JSON.stringify({ APIKey: config.apiKey, iat: seconds, exp: seconds + 300 }),
  )}`;
  const signature = createHmac("sha256", config.apiSecret)
    .update(body)
    .digest("base64url");
  return `${body}.${signature}`;
}

export type UpgradeClient = ReturnType<typeof upgradeClient>;

export function upgradeClient(config: UpgradeConfig, fetchImpl: Fetch = fetch) {
  const session = randomUUID();

  async function call<T>(
    method: "POST" | "PATCH",
    path: string,
    participantId: string,
    body: unknown,
    /** `mark` and `log` are never retried: UpGrade doesn't deduplicate them. */
    retry: boolean,
  ): Promise<T> {
    const attempt = async () => {
      let response: Response;
      try {
        response = await fetchImpl(`${config.url}/api/v6/${path}`, {
          method,
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${clientToken(config)}`,
            "User-Id": participantId,
            "Session-Id": session,
            "Client-Context": config.context,
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(config.timeoutMs),
        });
      } catch (cause) {
        throw new UpgradeError(
          `UpGrade ${path} did not answer: ${cause instanceof Error ? cause.message : String(cause)}`,
        );
      }
      if (!response.ok)
        throw new UpgradeError(
          `UpGrade ${path} answered ${response.status}: ${(await response.text()).slice(0, 300)}`,
          response.status,
        );
      return (await response.json()) as T;
    };
    try {
      return await attempt();
    } catch (error) {
      const status = error instanceof UpgradeError ? error.status : undefined;
      if (!retry || (status !== undefined && status < 500)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 300));
      return attempt();
    }
  }

  return {
    /** Registers the participant, or updates their groups. Call before any
     * other call for that participant; UpGrade answers 404 otherwise. */
    async init(participant: Participant): Promise<void> {
      const { groups: group = {}, workingGroup = {} } = participant;
      await call(
        "POST",
        "init",
        participant.id,
        {
          ...(Object.keys(group).length ? { group } : {}),
          ...(Object.keys(workingGroup).length ? { workingGroup } : {}),
        },
        true,
      );
    },

    /** The participant's condition at one decision point, or null when no
     * running experiment covers it or the participant is excluded. Null
     * means the current design. */
    async assignment(
      participantId: string,
      point: DecisionPoint,
    ): Promise<Assignment | null> {
      const rows = await call<
        {
          site: string;
          target: string;
          assignedCondition?: {
            id?: string;
            conditionCode?: string;
            experimentId?: string;
          }[];
        }[]
      >(
        "POST",
        "assign",
        participantId,
        { context: config.context, decisionPoint: point },
        true,
      );
      const row = rows.find(
        (r) => r.site === point.site && (r.target ?? "") === point.target,
      );
      const assigned = row?.assignedCondition?.[0];
      if (!assigned?.conditionCode) return null;
      return {
        ...point,
        experimentId: assigned.experimentId ?? null,
        condition: assigned.conditionCode,
        conditionId: assigned.id ?? null,
      };
    },

    /** Records that the participant reached the decision point and what AMP
     * showed. This is what enrolls them in the experiment's data. Send the
     * condition code, never a payload value. `occurrence` tells repeat
     * visits apart in a within-subjects experiment. */
    async mark(
      participantId: string,
      assignment: Assignment,
      applied: boolean,
      occurrence?: string,
    ): Promise<void> {
      await call(
        "POST",
        "mark",
        participantId,
        {
          context: config.context,
          data: {
            site: assignment.site,
            target: assignment.target,
            assignedCondition: {
              conditionCode: assignment.condition,
              ...(assignment.conditionId ? { id: assignment.conditionId } : {}),
              ...(assignment.experimentId
                ? { experimentId: assignment.experimentId }
                : {}),
            },
          },
          status: applied ? "condition applied" : "condition not applied",
          ...(occurrence ? { uniquifier: occurrence } : {}),
        },
        false,
      );
    },

    /** Sends outcome numbers. They count only for participants already
     * marked in an experiment. */
    async log(
      participantId: string,
      outcome: Outcome,
      at = new Date(),
    ): Promise<void> {
      await call(
        "POST",
        "log",
        participantId,
        {
          value: [
            { timestamp: at.toISOString(), metrics: { attributes: outcome } },
          ],
        },
        false,
      );
    },
  };
}
