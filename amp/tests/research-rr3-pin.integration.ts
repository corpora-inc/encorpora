import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { strFromU8, unzipSync } from "fflate";
import { Pool } from "pg";
import { migrate } from "../scripts/migrate.js";
import { assertTestDatabaseTarget } from "../scripts/test-database-preflight.js";
import { researchExtract } from "../src/research/export.js";
import { enrollParticipant } from "../src/research/participants.js";
import { studyIdKeyFrom } from "../src/research/study-id.js";

/* The pilot's extract, byte for byte, on one seeded database. The fixture was
   written by this file run against the export as it was before the standing
   study (docs/data-use.md). Write it again only for a change meant for the
   pilot: AMP_WRITE_RR3_PIN=1. The skill catalog is left out: it follows the
   curriculum. */
const FIXTURE = new URL("./fixtures/rr3-extract.json", import.meta.url);
const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

test(
  "the pilot's extract is byte for byte as it was",
  { skip: !process.env.AMP_TEST_DATABASE_URL },
  async (t) => {
    const url = process.env.AMP_TEST_DATABASE_URL!;
    assertTestDatabaseTarget(url);
    const schema = `amp_pin_${randomUUID().replaceAll("-", "")}`;
    const admin = new Pool({ connectionString: url, max: 1 });
    await admin.query(`CREATE SCHEMA ${schema}`);
    const scoped = new URL(url);
    scoped.searchParams.set("options", `-c search_path=${schema}`);
    await migrate(scoped.href);
    const pool = new Pool({ connectionString: scoped.href, max: 2 });
    t.after(async () => {
      await pool.end();
      await admin.query(`DROP SCHEMA ${schema} CASCADE`);
      await admin.end();
    });

    // A family with verified consent (a child, one of no known age, one 13
    // or older, one who left the study), and one without (a child, an adult).
    const year = new Date().getUTCFullYear();
    const learners: [number, string, number | null, boolean][] = [
      [1, "amp|pin-a", year - 8, false],
      [2, "amp|pin-a", null, false],
      [3, "amp|pin-a", year - 16, false],
      [4, "amp|pin-a", year - 9, false],
      [5, "amp|pin-b", year - 8, false],
      [6, "amp|pin-b", null, true],
    ];
    await pool.query(
      "INSERT INTO amp_parent_consents(account_id,policy_version,verification_method,evidence_reference) VALUES('amp|pin-a','fixture','manual','fixture')",
    );
    // Noon UTC twenty days ago: every record keeps its local day and week.
    const start = `(date_trunc('day',now() AT TIME ZONE 'UTC')-interval '20 days'+interval '12 hours') AT TIME ZONE 'UTC'`;
    for (const [n, account, birthYear, adult] of learners) {
      const learner = id(n);
      await pool.query(
        `INSERT INTO amp_learners(id,account_id,name,birth_year,adult,timezone,created_at)
         VALUES($1,$2,'Fixture',$3,$4,CASE WHEN $4 THEN 'America/New_York' END,now()-interval '60 days')`,
        [learner, account, birthYear, adult],
      );
      await enrollParticipant(pool, { study: "rr3", learnerId: learner });
      await pool.query(
        `UPDATE amp_research_participants SET enrolled_at=${start},withdrawn_at=CASE WHEN $2 THEN now() END WHERE learner_id=$1`,
        [learner, n === 4],
      );
      // Before enrolment, at it, and through the weeks after.
      for (const [i, hours] of [-50, -1, 0, 1, 30, 200, 395].entries()) {
        const at = `${start}+interval '${hours} hours'`;
        const problem = id(n * 1000 + i);
        const kind = ["right", "wrong", "right", "skipped", "paper", "wrong"][
          i
        ];
        await pool.query(
          `INSERT INTO amp_instances(id,learner_id,content,created_at) VALUES($1,$2,$3,${at})`,
          [
            problem,
            learner,
            {
              public: { id: problem, skillId: "s", templateId: `t${i}` },
              selection: {
                reason: "review",
                strand: "number",
                practicePolicy: "p",
              },
              ...(kind === "skipped" ? { skipped: true } : {}),
            },
          ],
        );
        if (kind && kind !== "skipped")
          await pool.query(
            `INSERT INTO amp_attempts(id,learner_id,problem_id,request_id,outcome,created_at)
             VALUES($1,$2,$3,$1,$4::jsonb||jsonb_build_object('createdAt',${at}+interval '12.3 seconds'),${at}+interval '12.3 seconds')`,
            [
              id(n * 1000 + 500 + i),
              learner,
              problem,
              {
                correct: kind !== "wrong",
                assisted: kind === "wrong",
                skillId: "s",
                templateId: `t${i}`,
                ...(kind === "wrong"
                  ? { help: ["hint", "video"], parts: [true, false] }
                  : {}),
                ...(kind === "paper"
                  ? { evidenceSource: "paper", evidenceWeight: 0.5 }
                  : {}),
              },
            ],
          );
        await pool.query(
          `INSERT INTO amp_workbooks(id,learner_id,workbook_date,number,minutes,paper,spec,code,created_at)
           VALUES($1,$2,((${at}) AT TIME ZONE 'UTC')::date,$3,30,'letter',$4,$5,${at})`,
          [
            id(n * 1000 + 700 + i),
            learner,
            i + 1,
            {
              version: 2,
              level: 3,
              sections: [{ kind: "practice", items: [{}, {}] }],
              choices: { areas: [], lean: "level", lesson: true },
            },
            `${n}${n}${n}${n}-${i}${i}${i}${i}`,
          ],
        );
        await pool.query(
          `INSERT INTO amp_adult_checkins(learner_id,"at",role,kind) VALUES($1,${at},'parent',$2)`,
          [learner, ["view", "assign", "score"][i % 3]],
        );
      }
      // A day's totals and level, by whole days around enrolment.
      for (const days of [-2, 0, 1, 8, 16]) {
        const day = `((${start}) AT TIME ZONE 'UTC')::date+(${days})`;
        await pool.query(
          `INSERT INTO amp_active_days(learner_id,day,surface,active_ms) VALUES($1,${day},'practice',$2),($1,${day},'hint',$3)`,
          [learner, 100_000 + days * 1000, 30_000 + days * 1000],
        );
        await pool.query(
          `INSERT INTO amp_help_days(learner_id,day,kind,opened) VALUES($1,${day},'hint',$2),($1,${day},'video_play',1)`,
          [learner, 10 + days],
        );
        await pool.query(
          `INSERT INTO amp_level_days(learner_id,day,frontier,policy_version) VALUES($1,${day},$2,'p')`,
          [
            learner,
            {
              expected: 3,
              overall: { level: 5 + days / 10, sd: 0.4, answered: 40 },
              strands: {},
            },
          ],
        );
      }
    }

    const client = await pool.connect();
    const parts: Uint8Array[] = [];
    try {
      const { chunks } = researchExtract({
        client,
        study: "rr3",
        key: studyIdKeyFrom({ AMP_RESEARCH_ID_KEY: "pinned-key-".repeat(4) }),
      });
      for await (const chunk of chunks) parts.push(chunk);
    } finally {
      client.release();
    }
    const files = Object.fromEntries(
      Object.entries(unzipSync(Buffer.concat(parts)))
        .filter(([name]) => name !== "skills.csv" && name !== "manifest.json")
        .map(([name, data]) => [name, strFromU8(data)]),
    );
    if (process.env.AMP_WRITE_RR3_PIN)
      await writeFile(FIXTURE, `${JSON.stringify(files, null, 2)}\n`);
    assert.deepEqual(files, JSON.parse(await readFile(FIXTURE, "utf8")));
    // Learners 1, 2, 3 and 6: consent, or no need of it.
    assert.equal(files["participants.csv"]!.trimEnd().split("\r\n").length, 5);
  },
);
