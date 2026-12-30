/**
 * The family the house interface rules are judged on, for the browser suite
 * (verify-house-ui.ts) and the device lane (verify-house-device.ts) alike:
 * the fixture's paid family with rewards on, time in the bank, a week of
 * practice on record, and a child for each lane of the arcade's screens.
 */
import { randomUUID } from "node:crypto";
import type { Connect } from "vite";
import type { ShellFixture } from "../app-shell-fixture";
import { SchoolRepository } from "../../src/schools/repository";
import {
  attemptSchema,
  batchInputSchema,
  recordAttempt,
  serveBatch,
} from "../../src/server/practice-serve";
import { PLAYERS } from "../house-screens";
import { practiceResponse } from "../ui-practice-answer";

/** Readies the family, and gives who the screens are opened for
 * (house-screens.ts `houseScreens`). */
export async function houseFamily(fixture: ShellFixture): Promise<{
  learner: string;
  child: string;
  players: string[];
  classroom: string;
  plainClassroom: string;
}> {
  // Rewards on for the family's class: the arcade is there to open.
  const { class_id: classId } = (
    await fixture.pool.query<{ class_id: string }>(
      "SELECT class_id FROM amp_families WHERE account_id=$1",
      [fixture.paid.account],
    )
  ).rows[0]!;
  await fixture.pool.query(
    `INSERT INTO amp_reward_class_settings(class_id,enabled) VALUES($1,true)
     ON CONFLICT (class_id) DO UPDATE SET enabled=true`,
    [classId],
  );
  /** Time in a learner's bank, as answers would have paid it. */
  const bank = (learner: string) =>
    fixture.pool.query(
      `INSERT INTO amp_reward_ledger(id,learner_id,amount,reason,source_id,policy_version,terms_id)
       VALUES($1,$2,$3,'correct',$4,'time-bank-v1',repeat('0',64))`,
      [randomUUID(), learner, 3600, `fixture:${randomUUID()}`],
    );
  /** A child of the family for one lane of the arcade's screens, with access
   * as the fixture's own children have it and time to spend. */
  async function player(name: string) {
    const { id } = await fixture.repository.create(
      fixture.paid.account,
      name,
      2015,
    );
    await fixture.pool.query(
      "INSERT INTO amp_grants(id,learner_id,channel,external_order_id,status,starts_at,ends_at) VALUES($1,$2,'pilot',$1,'active',now()-interval '20 days',now()+interval '345 days')",
      [`fixture-${id}`, id],
    );
    await bank(id);
    return id;
  }
  const players: string[] = [];
  for (let i = 0; i < PLAYERS; i++)
    players.push(await player(`Player ${i + 1}`));
  await bank(fixture.paid.jordan.id);
  // A week of practice time on record before any screen opens. The child's
  // page draws its chart from the minutes on record; left to the run, those
  // are whatever the practice screens have clocked by the time the page
  // loads, and the page was judged now with its chart and now without (three
  // sizes of sixteen without it, in one pass of three on the runner,
  // 2026-12-24).
  await fixture.pool.query(
    `INSERT INTO amp_active_days(learner_id,day,surface,active_ms)
     SELECT $1,current_date-n,'practice',(10+n*3)*60000 FROM generate_series(1,6) AS n
     ON CONFLICT (learner_id,day,surface,skill_id) DO UPDATE SET active_ms=EXCLUDED.active_ms`,
    [fixture.paid.jordan.id],
  );
  // The child's level, found as every child's is: the next problem is asked
  // for, which reads their answers and keeps their level for today
  // (server/practice-serve.ts), and it is answered. Without it the page says
  // where they start and draws no chart (Child.tsx, `starts`).
  await fixture.repository.transaction(
    fixture.paid.account,
    fixture.paid.jordan.id,
    async (tx) => {
      const served = await serveBatch(
        tx,
        fixture.paid.jordan.id,
        batchInputSchema.parse({ count: 1 }),
        {},
      );
      const problem = (await tx.problem(served.problems[0]!.id))!;
      await recordAttempt(
        tx,
        attemptSchema.parse({
          problemId: problem.public.id,
          requestId: randomUUID(),
          response: practiceResponse(problem, true),
        }),
        {},
      );
    },
  );
  return {
    learner: fixture.paid.jordan.id,
    child: fixture.paid.avery.id,
    players,
    ...(await classrooms(fixture)),
  };
}

/** The class rewards are not open to. The fixture's own server opens them to
 * every class, so its two answers about this one are given here as the
 * server gives them for a class that is not listed (`AMP_REWARDS`): the
 * experience does not say `rewards`, and the class's rewards say they are
 * not available. */
let plain: string | undefined;
let api = "";
export const closedToRewards: Connect.NextHandleFunction = (
  request,
  response,
  next,
) => {
  const base = `/api/v1/school/classes/${plain}`;
  const path = request.url?.split("?")[0];
  const asked = plain && request.method === "GET" ? path : undefined;
  if (asked !== `${base}/rewards` && asked !== `${base}/experience`)
    return next();
  const answer = (status: number, body: object) => {
    response.writeHead(status, {
      "content-type": "application/json",
      "cache-control": "no-store",
    });
    response.end(JSON.stringify(body));
  };
  if (asked.endsWith("/rewards")) return answer(200, { available: false });
  void fetch(api + request.url, {
    headers: {
      cookie: request.headers.cookie ?? "",
      authorization: request.headers.authorization ?? "",
    },
  }).then(async (got) => {
    const { rewards: _open, ...rest } = (await got.json()) as {
      rewards?: boolean;
    };
    answer(got.status, rest);
  }, next);
};

/** Two classes of a school, their teacher the fixture's starter (who is on
 * no other screen judged), with standings on so who is left off them shows:
 * one with rewards on, and one rewards are not open to, where the rows of
 * its experience are the last before the links and the roster. Gives the
 * addresses of their settings. */
async function classrooms(
  fixture: ShellFixture,
): Promise<{ classroom: string; plainClassroom: string }> {
  const schools = new SchoolRepository(fixture.pool);
  const school = await schools.createOrg(
    {
      kind: "school",
      name: "Alder Street School",
      timezone: "America/New_York",
    },
    { version: "fixture-1", signerName: "Fixture", signerTitle: "Head" },
  );
  await schools.addStaff({
    orgId: school.id,
    role: "admin",
    givenName: "Ana",
    familyName: "Ruiz",
    accountId: fixture.starter.account,
  });
  async function classOf(name: string, students: string[]) {
    const { id } = await schools.createClass(school.id, { name });
    await schools.addStaff({
      orgId: school.id,
      role: "teacher",
      givenName: "Ana",
      familyName: "Ruiz",
      accountId: fixture.starter.account,
      classId: id,
    });
    for (const givenName of students)
      await schools.provisionStudent(school.id, {
        givenName,
        gradeLevel: 6,
        classId: id,
      });
    await fixture.pool.query(
      `INSERT INTO amp_scope_settings(scope_kind,scope_id,"values") VALUES('class',$1,$2)
       ON CONFLICT (scope_kind,scope_id) DO UPDATE SET "values"=EXCLUDED."values"`,
      [id, JSON.stringify({ standings: "class" })],
    );
    return id;
  }
  const at = (id: string) => `/school/${school.id}/classes/${id}/settings`;
  const rewarded = await classOf("Grade 6 Math", [
    "Amara",
    "Bob",
    "Caleb",
    "Jim",
    "Maximiliana Alexandrina Wilhelmina Bartholomew-Featherstonehaugh Montgomery",
    "Theo",
  ]);
  await fixture.pool.query(
    `INSERT INTO amp_reward_class_settings(class_id,enabled) VALUES($1,true)
     ON CONFLICT (class_id) DO UPDATE SET enabled=true`,
    [rewarded],
  );
  // The server itself: beside the page's, one port on.
  const web = new URL(fixture.origin);
  api = `http://127.0.0.1:${Number(web.port) + 1}`;
  plain = await classOf("Grade 7 Math", ["Bob", "Jim"]);
  return { classroom: at(rewarded), plainClassroom: at(plain) };
}
