import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import Fastify from "fastify";
import { Pool } from "pg";
import { migrate } from "../scripts/migrate.js";
import { registerAnalyticsRoutes } from "../src/analytics/routes.js";
import { entryContext } from "../src/analytics/entry-context.js";

/*
 * A partner network's link to the study's page,
 * `/research/pilot?utm_campaign=aln-pilot`: what the app sends
 * (lib/analytics.ts, features/research/PilotScreen.tsx), through the real
 * events route and database, then counted by
 * scripts/research-join-by-campaign.sql. No source or medium is needed.
 */

const enabled = { skip: !process.env.AMP_TEST_DATABASE_URL };
const byCampaign = readFile(
  new URL("../scripts/research-join-by-campaign.sql", import.meta.url),
  "utf8",
);

async function fixture(
  run: (pool: Pool, app: ReturnType<typeof Fastify>) => Promise<void>,
) {
  const url = process.env.AMP_TEST_DATABASE_URL!;
  const schema = `amp_join_campaign_${randomUUID().replaceAll("-", "")}`;
  const admin = new Pool({ connectionString: url, max: 1 });
  const scoped = new URL(url);
  scoped.searchParams.set("options", `-c search_path=${schema}`);
  const pool = new Pool({ connectionString: scoped.href, max: 4 });
  const app = Fastify();
  try {
    await admin.query(`CREATE SCHEMA ${schema}`);
    await migrate(scoped.href);
    // The signed-in account is the one the request names (a stand-in for
    // the session check).
    await registerAnalyticsRoutes(app, {
      pool,
      authenticate: async (request) => String(request.headers["x-account"]),
    });
    await run(pool, app);
  } finally {
    await app.close();
    await pool.end();
    await admin.query(`DROP SCHEMA ${schema} CASCADE`);
    await admin.end();
  }
}

const arrival = (search: string) =>
  entryContext({
    search,
    hostname: "amp.corpora.inc",
    referrer: "https://www.facebook.com/",
    width: 390,
    coarse: true,
  });

/** One browser's study steps, signed out or signed in to `account`. */
function steps(
  visitorId: string,
  context: ReturnType<typeof arrival>,
  list: { step: string; campaign?: string }[],
  account?: string,
) {
  const sessionId = randomUUID();
  return {
    visitorId,
    context,
    traffic: "external",
    ...(account ? { accountScope: account, accountGeneration: "initial" } : {}),
    events: list.map((props) => ({
      id: randomUUID(),
      sessionId,
      at: Date.now(),
      event: "research_join",
      props,
    })),
  };
}

test(
  "a partner network's link to the study's page: the visitor, the steps and the joined family count under its campaign",
  enabled,
  async () =>
    fixture(async (pool, app) => {
      const send = async (payload: object, account?: string) =>
        app.inject({
          method: "POST",
          url: "/api/v1/events",
          headers: account ? { "x-account": account } : {},
          payload,
        });
      const join = async (
        account: string,
        context: ReturnType<typeof arrival>,
        before: { step: string; campaign?: string }[],
        after: { step: string; campaign?: string }[],
      ) => {
        const visitorId = randomUUID();
        let sent = await send(steps(visitorId, context, before));
        assert.equal(sent.statusCode, 202, sent.body);
        // Back from sign-up, in a new tab: signed in, no labels of its own.
        sent = await send(steps(visitorId, context, after, account), account);
        assert.equal(sent.statusCode, 202, sent.body);
        return visitorId;
      };
      const link = arrival("?utm_campaign=aln-pilot");
      const tagged = [
        { step: "start", campaign: "aln-pilot" },
        { step: "apply", campaign: "aln-pilot" },
      ];
      const untagged = [{ step: "account" }, { step: "agree" }];

      // 1. The link alone, no source or medium: the visitor keeps the
      // campaign and the steps carry it.
      const linked = await join("amp|linked", link, tagged, untagged);
      assert.deepEqual(
        (
          await pool.query(
            "SELECT utm_campaign,utm_source,utm_medium,referrer FROM amp_funnel_visitors WHERE visitor_id=$1",
            [linked],
          )
        ).rows,
        [
          {
            utm_campaign: "aln-pilot",
            utm_source: null,
            utm_medium: null,
            referrer: "social",
          },
        ],
      );
      assert.deepEqual(
        (
          await pool.query(
            "SELECT props->>'step' AS step FROM amp_funnel_events WHERE visitor_id=$1 AND props->>'campaign'='aln-pilot' ORDER BY id",
            [linked],
          )
        ).rows.map((row) => row.step),
        ["start", "apply"],
      );
      // The signed-in steps tie the browser to the account.
      assert.equal(
        (
          await pool.query(
            "SELECT count(*)::int AS n FROM amp_visitor_journeys WHERE visitor_id=$1 AND account_id='amp|linked'",
            [linked],
          )
        ).rows[0].n,
        2,
      );

      // 2. An unknown label never rides on a step.
      const unknown = await send(
        steps(randomUUID(), arrival("?utm_campaign=made-up"), [
          { step: "start", campaign: "made-up" },
        ]),
      );
      assert.equal(unknown.statusCode, 400, unknown.body);

      // 3. The others: a browser that first came by the link but joined
      // from another ad (the joining tab's campaign wins); one that came the
      // link's way first and sent no tagged step (its first campaign
      // counts); one with no campaign; an internal account.
      await join(
        "amp|later-ad",
        link,
        [{ step: "start", campaign: "research-search" }],
        untagged,
      );
      await join("amp|first-touch", link, [{ step: "start" }], untagged);
      await join("amp|other", arrival(""), [{ step: "start" }], untagged);
      await join("amp|staff", link, tagged, untagged);
      await pool.query(
        `INSERT INTO amp_auth_users(id,name,email,"emailVerified") VALUES ('staff','Staff','staff@example.invalid',true);
         INSERT INTO amp_account_classifications(user_id,category,note) VALUES ('staff','internal','fixture')`,
      );

      // Every family agreed this week, but first-touch last week (the
      // Sunday before this UTC week). Learners: two of the linked family's
      // and one it deleted; one of first-touch's. Answers: one linked child
      // this week, the first-touch child last week.
      const lastWeek =
        "(date_trunc('week',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') - interval '1 day'";
      await pool.query(
        `INSERT INTO amp_research_consents(account_id,study,version,role,consented_at)
         SELECT a,'rr3','fixture','parent',CASE WHEN a='amp|first-touch' THEN ${lastWeek} ELSE now() END
         FROM unnest(ARRAY['amp|linked','amp|later-ad','amp|first-touch','amp|other','amp|staff']) a`,
      );
      await pool.query(
        `INSERT INTO amp_learners(id,account_id,name,created_at,deleted_at) VALUES
           ('linked-1','amp|linked','Learner one',now(),NULL),
           ('linked-2','amp|linked','Learner two',now(),NULL),
           ('linked-gone','amp|linked','Learner gone',now(),now()),
           ('first-1','amp|first-touch','Learner three',${lastWeek},NULL),
           ('later-1','amp|later-ad','Learner four',now(),NULL),
           ('staff-1','amp|staff','Learner five',now(),NULL)`,
      );
      await pool.query(
        `WITH made(id,learner_id,at) AS (VALUES
           ('p1','linked-1',now()),('p2','linked-1',now()),
           ('p3','first-1',${lastWeek}),('p4','later-1',now()),('p5','staff-1',now())),
         i AS (INSERT INTO amp_instances(id,learner_id,content) SELECT id,learner_id,'{}' FROM made)
         INSERT INTO amp_attempts(id,learner_id,problem_id,request_id,outcome,created_at)
         SELECT id,learner_id,id,id,
           jsonb_build_object('correct',true,'skillId','equivalent-fractions','createdAt',at),at
         FROM made`,
      );

      const rows = (await pool.query(await byCampaign)).rows;
      const none = { joined: 0, families: 0, learners: 0, active_learners: 0 };
      // Newest week first; nothing before last week.
      assert.deepEqual(
        rows.map(({ week: _week, ...counts }) => counts),
        [
          { joined: 1, families: 2, learners: 3, active_learners: 1 },
          { joined: 1, families: 1, learners: 1, active_learners: 1 },
          ...Array(6).fill(none),
        ],
      );
      assert.match(rows[0].week, /^\d{4}-\d{2}-\d{2}$/);
      // Counts only: no ids, no names.
      assert.doesNotMatch(JSON.stringify(rows), /amp\||linked|Learner/);
    }),
);
