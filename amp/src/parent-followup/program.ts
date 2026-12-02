import type { Pool, PoolClient } from "pg";
import { accountFundedProgram } from "../account/program.js";
import type { AccountProgramId } from "../account/contracts.js";

/** The funded program an account pays with (ar-efa, az-esa, nh-efa), or
 * null: the one place mail reads it. It is the account's program
 * (account/program.ts, `amp_account_programs`), the same one `/me` and the
 * pay sheet read. Every sign-up that names a program records it there
 * (`rememberArrivalProgram`, in the transaction that writes the follow-up),
 * and migration 0161 filled it from the follow-ups before that table, so the
 * follow-up's own `program` (the sign-up's attribution) is never read here. */
export async function accountProgram(
  db: Pool | PoolClient,
  userId: string,
): Promise<AccountProgramId | null> {
  return accountFundedProgram(db, `amp|${userId}`);
}
