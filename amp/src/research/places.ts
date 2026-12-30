/** The study's places (docs/research-join.md, "Places"): at most
 * `STUDY_PLACES` accounts hold one at a time. A place is one account: one
 * family, one adult learning for themselves, or one educator with their
 * class, however many learners. An account holds a place while its choice
 * to share is in force and its study access is running, so stopping
 * sharing, or study access ending, frees the place for another. */
import type { PoolClient } from "pg";

type Database = Pick<PoolClient, "query">;

/** Whether choice `c` (an `amp_research_consents` alias) holds a place:
 * in force, with the account's research gift running. The gift is found by
 * its unique `(source, reference)`, one probe. */
export const HOLDS = (c: string) =>
  `(${c}.withdrawn_at IS NULL AND EXISTS(SELECT 1 FROM amp_access_gifts pg
     WHERE pg.source='research' AND pg.reference=${c}.study||':'||${c}.account_id
       AND pg.revoked_at IS NULL AND pg.ends_at>now()))`;

/** Whether the account holds a place in the study now. */
export async function holdsPlace(
  db: Database,
  accountId: string,
  study: string,
) {
  return !!(
    await db.query(
      `SELECT 1 FROM amp_research_consents c
       WHERE c.account_id=$1 AND c.study=$2 AND ${HOLDS("c")}`,
      [accountId, study],
    )
  ).rowCount;
}

/** How many places are taken now. The study's choices in force are read
 * from their own index (`amp_research_consents_study_in_force`, migration
 * 0209), so the standing research use's rows, about one per account, are
 * never read; there are never many more of this study's than places. */
export async function placesTaken(db: Database, study: string) {
  return (
    await db.query<{ taken: number }>(
      `SELECT count(*)::int AS taken FROM amp_research_consents c
       WHERE c.study=$1 AND ${HOLDS("c")}`,
      [study],
    )
  ).rows[0]!.taken;
}

/** Whether the account may take a place: it holds one already (joining
 * again, which changes nothing), or one is free. For an account without a
 * place this takes the study's lock, held to the end of the transaction, so
 * two accounts never take the last place between them: the second counts
 * only after the first has committed. The caller is in a transaction and
 * holds the account's lock, always taken first. */
export async function mayTakePlace(
  client: PoolClient,
  accountId: string,
  study: string,
  places: number,
) {
  if (await holdsPlace(client, accountId, study)) return true;
  await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
    `study-places:${study}`,
  ]);
  return (await placesTaken(client, study)) < places;
}
