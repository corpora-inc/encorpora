/**
 * Fixtures for the automatic-mail tests (docs/parent-signup.md, "Automatic
 * mail"): a migrated scratch schema, accounts made through the pitch, their
 * learners and answers, the template approvals, and a drain that sends what
 * is due.
 */
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migrate } from "../../scripts/migrate.js";
import { runPipelineCommand } from "../../src/acquisition/pipeline.js";
import {
  completeSignup,
  createSignupIntent,
  markSignupVerified,
} from "../../src/parent-followup/repository.js";
import {
  signupNotice,
  templateVersions,
} from "../../src/parent-followup/contracts.js";
import {
  deliverParentFollowup,
  type DeliveryOptions,
  type Transport,
} from "../../src/parent-followup/worker.js";
import type { FollowupMail } from "../../src/parent-followup/mail.js";

export const config = {
  origin: "https://amp.example.com",
  sender: "AMP <hello@example.com>",
  postalAddress: "Example Company, 123 Main St, Example, NY 10001",
  apiKey: "test",
};
export const options = { skip: !process.env.AMP_TEST_DATABASE_URL };

export async function withSchema(run: (pool: Pool) => Promise<void>) {
  const url = process.env.AMP_TEST_DATABASE_URL!;
  const schema = `automail_${randomUUID().replaceAll("-", "")}`;
  const admin = new Pool({ connectionString: url, max: 1 });
  const scoped = new URL(url);
  scoped.searchParams.set("options", `-c search_path=${schema}`);
  const pool = new Pool({ connectionString: scoped.href, max: 5 });
  try {
    await admin.query(`CREATE SCHEMA ${schema}`);
    await migrate(scoped.href);
    await run(pool);
  } finally {
    await pool.end();
    await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await admin.end();
  }
}

/** A new account through the pitch, verified now. */
export async function signup(
  pool: Pool,
  id: string,
  { program, email }: { program?: "az-esa" | "ar-efa"; email?: string } = {},
) {
  const token = await createSignupIntent(pool, {
    ...(program ? { program } : {}),
    newsletter: true,
    notice: signupNotice,
  });
  await pool.query(
    `INSERT INTO amp_auth_users(id,name,email,"emailVerified","createdAt") VALUES ($1,'Reader',$2,true,clock_timestamp())`,
    [id, email ?? `${id}@example.com`],
  );
  await completeSignup(pool, `amp.parent-signup=${token}`, id);
  await markSignupVerified(pool, id);
}
export const persona = (pool: Pool, id: string, as: string, done = true) =>
  Promise.all([
    pool.query(
      "INSERT INTO amp_activation_milestones(account_id,step,persona) VALUES ($1,'persona_chosen',$2) ON CONFLICT DO NOTHING",
      [`amp|${id}`, as],
    ),
    pool.query(
      `INSERT INTO amp_first_runs(account_id,persona,done_at,updated_at) VALUES ($1,$2,CASE WHEN $3 THEN now() END,now())
       ON CONFLICT(account_id) DO UPDATE SET persona=excluded.persona,done_at=excluded.done_at`,
      [`amp|${id}`, as, done],
    ),
  ]);
export async function learner(
  pool: Pool,
  account: string,
  { adult = false, workbooksUsed = 0 } = {},
) {
  const id = randomUUID();
  await pool.query(
    "INSERT INTO amp_learners(id,account_id,name,adult,free_workbooks_used) VALUES ($1,$2,'Learner',$3,$4)",
    [id, `amp|${account}`, adult, workbooksUsed],
  );
  return id;
}
/** `n` answers, the last `ago` before now, a minute apart. */
export async function answer(
  pool: Pool,
  learnerId: string,
  n: number,
  ago = "0",
) {
  for (let i = 0; i < n; i++) {
    const problem = randomUUID();
    await pool.query(
      "INSERT INTO amp_instances(id,learner_id,content) VALUES ($1,$2,'{}')",
      [problem, learnerId],
    );
    await pool.query(
      `INSERT INTO amp_attempts(id,learner_id,problem_id,request_id,outcome,created_at)
       VALUES ($1,$2,$3,$1,jsonb_build_object('correct',$4::boolean,'skillId','equivalent-fractions',
         'createdAt',now()-$5::interval-make_interval(mins=>$6)),now()-$5::interval-make_interval(mins=>$6))`,
      [randomUUID(), learnerId, problem, i % 4 !== 3, ago, n - 1 - i],
    );
  }
}
/** Every current template approved, as after the founder's read. A stage
 * still sends only while it is switched on. */
export const approveAll = async (pool: Pool) => {
  for (const templateVersion of templateVersions)
    await runPipelineCommand(pool, {
      action: "approve-template",
      templateVersion,
      reference: "founder read the rendered previews, test",
    });
};
export const outbox = async (pool: Pool, id: string) =>
  (
    await pool.query(
      "SELECT stage,stopped_reason,accepted_at IS NOT NULL AS sent,template_version FROM amp_parent_followup_outbox WHERE user_id=$1 ORDER BY stage",
      [id],
    )
  ).rows;
/** Delivers everything due as the job does, collecting what went. */
export async function drain(pool: Pool, options: DeliveryOptions = {}) {
  const sent: FollowupMail[] = [];
  const send: Transport = async (mail) => {
    sent.push(mail);
    return { accepted: `re_${randomUUID()}` };
  };
  while (await deliverParentFollowup(pool, config, send, options));
  return sent;
}

/** As if `by` had passed since every send so far (or one account's): moves
 * the outbox's acceptances and the ledger's send and reservation times back. */
export async function backdateSends(pool: Pool, by: string, user?: string) {
  await pool.query(
    "UPDATE amp_parent_followup_outbox SET accepted_at=accepted_at-$1::interval WHERE accepted_at IS NOT NULL AND ($2::text IS NULL OR user_id=$2)",
    [by, user ?? null],
  );
  await pool.query(
    "UPDATE amp_acquisition_messages SET sent_at=sent_at-$1::interval,claimed_at=claimed_at-$1::interval WHERE ($2::text IS NULL OR user_id=$2)",
    [by, user ?? null],
  );
}
