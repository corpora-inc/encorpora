import type { Pool, PoolClient } from "pg";
import { z } from "zod";
import {
  ACCOUNT_PROGRAMS,
  type AccountProgram,
  type AccountProgramId,
  type AccountProgramSource,
} from "./contracts.js";

type Database = Pick<Pool | PoolClient, "query">;

/*
 * The education-funds program an account pays with (migration 0161,
 * docs/funded-purchases.md, "The account's program"). One owner: this file.
 * `/me` reads it as `fundedProgram`; the pay sheet opens on Education funds
 * for it, and its Program step changes it (web/features/pay/program.ts).
 */

/** The body of `PUT /api/v1/me/funded-program`. */
export const accountProgramInput = z.strictObject({
  program: z.enum(ACCOUNT_PROGRAMS).nullable(),
});

const isProgram = (value: unknown): value is AccountProgramId =>
  ACCOUNT_PROGRAMS.includes(value as AccountProgramId);

/** The account's program and how it was learned, or null when nothing is
 * known. */
export async function readAccountProgram(
  db: Database,
  accountId: string,
): Promise<AccountProgram | null> {
  const row = (
    await db.query<{
      program: AccountProgramId | null;
      source: AccountProgramSource;
    }>("SELECT program,source FROM amp_account_programs WHERE account_id=$1", [
      accountId,
    ])
  ).rows[0];
  return row ? { id: row.program, source: row.source } : null;
}

/**
 * The program an account pays with, or null for none or unknown: what other
 * code (the mail worker's funds line, for one) reads. It is the column
 * `amp_account_programs.program`, keyed by the account id (`amp|<user id>`).
 */
export async function accountFundedProgram(
  db: Database,
  accountId: string,
): Promise<AccountProgramId | null> {
  return (await readAccountProgram(db, accountId))?.id ?? null;
}

/** The program a sign-up arrived with: fills only an empty row, so an
 * account's own choice, "none" included, or an invoice always stands. */
export async function rememberArrivalProgram(
  db: Database,
  accountId: string,
  program: unknown,
): Promise<void> {
  if (!isProgram(program)) return;
  await db.query(
    `INSERT INTO amp_account_programs(account_id,program,source) VALUES($1,$2,'arrival')
     ON CONFLICT(account_id) DO NOTHING`,
    [accountId, program],
  );
}

/** The program of an invoice the account claimed: what it actually pays
 * with, unless the account has chosen for itself. */
export async function rememberInvoiceProgram(
  db: Database,
  accountId: string,
  program: unknown,
): Promise<void> {
  if (!isProgram(program)) return;
  await db.query(
    `INSERT INTO amp_account_programs(account_id,program,source) VALUES($1,$2,'invoice')
     ON CONFLICT(account_id) DO UPDATE SET program=excluded.program,source='invoice',updated_at=now()
     WHERE amp_account_programs.source<>'account'`,
    [accountId, program],
  );
}

/** The account’s own choice in the pay sheet’s Program step: a program, or
 * none (the retired Plans page’s). */
export async function chooseAccountProgram(
  db: Database,
  accountId: string,
  program: AccountProgramId | null,
): Promise<AccountProgram> {
  await db.query(
    `INSERT INTO amp_account_programs(account_id,program,source) VALUES($1,$2,'account')
     ON CONFLICT(account_id) DO UPDATE SET program=excluded.program,source='account',updated_at=now()`,
    [accountId, program],
  );
  return { id: program, source: "account" };
}
