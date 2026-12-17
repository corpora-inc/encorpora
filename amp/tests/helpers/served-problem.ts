import type { Pool } from "pg";
import type { SavedProblem } from "../../src/server/repository.js";

/**
 * The private problem behind one the server sent: its stored row.
 *
 * The server saves every problem it serves, key included, in
 * `amp_instances` and grades attempts against that row. Regenerating from
 * `templateId` and `seed` is not the same problem: the server generates for
 * the formats the client declared (server/practice-serve.ts), so a task that
 * needs a figure or a response format the client lacks is sent on its earlier
 * surface, with a different key. Read the row instead.
 */
export async function storedProblem(
  pool: Pick<Pool, "query">,
  problemId: string,
): Promise<SavedProblem> {
  const { rows } = await pool.query(
    "SELECT content FROM amp_instances WHERE id=$1",
    [problemId],
  );
  const row = rows[0] as { content: SavedProblem } | undefined;
  if (!row)
    throw new Error(`No stored problem ${problemId}: was it served?`);
  return row.content;
}
