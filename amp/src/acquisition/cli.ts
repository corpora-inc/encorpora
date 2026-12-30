/** The acquisition pipeline's operator command: `report`, `apply` and
 * `apply-batch`, with private JSON on stdin and stdout, and `weekly-count
 * <date>`: how many people an issue of AMP Weekly would go to now, and why the
 * others are held, and `study-places`: what the place rule would do if the
 * job ran now (docs/research-join.md, "Keeping a place"). Numbers only; they
 * read and send nothing.
 *
 * The server build bundles this file to `src/acquisition/cli.mjs`
 * (`scripts/build-server.ts`), so production runs it on plain node:
 *
 *   node src/acquisition/cli.mjs apply-batch < /private/commands.json
 *
 * An API pod is close to its memory limit while it serves, and a process
 * started in it shares that limit. Compiling TypeScript there (tsx under npm)
 * costs well over 100 MiB a run; the bundle costs about what node itself does.
 * A batch is one process and one connection for any number of commands. */
import { realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { createDatabasePool } from "../server/database.js";
import { runPipelineCommand } from "./pipeline.js";
import { acquisitionPipelineReport } from "./report.js";
import { weeklyCount } from "../parent-followup/weekly/audience.js";
import { JOIN_STUDY } from "../research/join-terms.js";
import { placeReport } from "../research/place-rule.js";

export const USAGE =
  "Usage: acquisition pipeline report | apply < private-command.json | apply-batch < private-commands.json | weekly-count <date> | study-places";
const ACTIONS = [
  "report",
  "apply",
  "apply-batch",
  "weekly-count",
  "study-places",
] as const;
type Action = (typeof ACTIONS)[number];
/** One command stays small; a batch holds a whole mailing. */
const LIMIT: Record<"apply" | "apply-batch", number> = {
  apply: 250_000,
  "apply-batch": 4_000_000,
};
export const BATCH_MAX = 5000;

/** Never PostgreSQL constraint detail, mail bodies or command input. */
export const safeMessage = (error: unknown) =>
  error instanceof Error && !("code" in error)
    ? error.message
    : "Pipeline database operation failed";

export type BatchResult = {
  applied: number;
  replayed: number;
  failed: number;
  /** Counts by action, with `record-event` split by kind. */
  tally: Record<string, number>;
  /** Where each failure is in the input, and why. No addresses. */
  errors: { index: number; action: string; message: string }[];
};

/** A command's action and kind, only when they look like ours: this runs
 * before validation, and whatever it returns is printed. */
const NAME = /^[a-z][a-z_-]{0,39}$/;
const label = (command: unknown) => {
  if (!command || typeof command !== "object") return "unknown";
  const { action, kind } = command as { action?: unknown; kind?: unknown };
  if (typeof action !== "string" || !NAME.test(action)) return "unknown";
  return typeof kind === "string" && NAME.test(kind)
    ? `${action}:${kind}`
    : action;
};

/**
 * Applies commands in order, each in its own transaction. A failed command is
 * reported and the rest still run: every command is idempotent under its event
 * key, so the whole batch can be sent again after the cause is fixed.
 */
export async function applyBatch(
  run: (command: unknown) => Promise<unknown>,
  commands: unknown,
): Promise<BatchResult> {
  if (!Array.isArray(commands))
    throw new Error("A batch is a JSON array of commands");
  if (commands.length > BATCH_MAX)
    throw new Error(`A batch holds at most ${BATCH_MAX} commands`);
  const result: BatchResult = {
    applied: 0,
    replayed: 0,
    failed: 0,
    tally: {},
    errors: [],
  };
  for (const [index, command] of commands.entries()) {
    const name = label(command);
    try {
      const done = (await run(command)) as { replay?: boolean } | undefined;
      if (done?.replay) result.replayed += 1;
      else result.applied += 1;
      result.tally[name] = (result.tally[name] ?? 0) + 1;
    } catch (error) {
      result.failed += 1;
      result.errors.push({ index, action: name, message: safeMessage(error) });
    }
  }
  return result;
}

/**
 * The whole input, decoded once. Decoding each chunk alone would split a
 * character that straddles two chunks and store replacement characters, and
 * the batch sent again would then differ from the first under the same keys.
 */
export async function readJson(
  input: AsyncIterable<Buffer | string>,
  limit: number,
) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of input) {
    const bytes = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
    size += bytes.length;
    if (size > limit) throw new Error("Input is too large");
    chunks.push(bytes);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
  } catch {
    // The parser's own message quotes the input around the fault.
    throw new Error("Input is not valid JSON");
  }
}

export async function runCli(argv = process.argv.slice(2)) {
  const action = argv[0] as Action;
  if (
    !ACTIONS.includes(action) ||
    argv.length !== (action === "weekly-count" ? 2 : 1)
  )
    throw new Error(USAGE);
  if (!process.env.AMP_DATABASE_URL)
    throw new Error("AMP_DATABASE_URL is required");
  const pool = createDatabasePool({
    connectionString: process.env.AMP_DATABASE_URL,
  });
  try {
    if (action === "report") {
      console.log(
        JSON.stringify(await acquisitionPipelineReport(pool), null, 2),
      );
    } else if (action === "weekly-count") {
      console.log(JSON.stringify(await weeklyCount(pool, argv[1]!), null, 2));
    } else if (action === "study-places") {
      console.log(JSON.stringify(await placeReport(pool, JOIN_STUDY), null, 2));
    } else if (action === "apply") {
      console.log(
        JSON.stringify(
          await runPipelineCommand(
            pool,
            await readJson(process.stdin, LIMIT.apply),
          ),
          null,
          2,
        ),
      );
    } else {
      const result = await applyBatch(
        (command) => runPipelineCommand(pool, command),
        await readJson(process.stdin, LIMIT["apply-batch"]),
      );
      console.log(JSON.stringify(result, null, 2));
      if (result.failed) process.exitCode = 1;
    }
  } catch (error) {
    console.error(safeMessage(error));
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

/** Whether this file is the program node was started with. The path is
 * resolved first: through a symlink the two would differ, and the command
 * would exit 0 having done nothing. */
function startedDirectly() {
  try {
    return (
      import.meta.url === pathToFileURL(realpathSync(process.argv[1]!)).href
    );
  } catch {
    return false;
  }
}

if (startedDirectly()) await runCli();
