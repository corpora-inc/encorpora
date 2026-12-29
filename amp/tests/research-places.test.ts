/**
 * The study's places and the words that state them (docs/research-join.md,
 * "Places" and "Keeping a place"): one number for the places and one for
 * the days, said the same on the study page, in the words a person agrees
 * to and in the member's welcome; the first words kept, with one paragraph
 * added; the count taken under the study's lock, only for an account that
 * holds no place; and the route's answers: every place taken is an answer,
 * not an error, and a lock that waited too long says to try again.
 */
import test from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import type { PoolClient } from "pg";
import type { FamilyRepository } from "../src/family/repository.js";
import { registerResearchJoinRoutes } from "../src/research/join-routes.js";
import {
  ACCEPTED_CONSENT_VERSIONS,
  STUDY_PLACES,
  STUDY_PRACTICE_DAYS,
  joinAnswerSchema,
  researchConsent,
  studyStateSchema,
} from "../src/research/join-terms.js";
import { mayTakePlace } from "../src/research/places.js";
import { pilotPage } from "../src/research/report.js";
import { followupPreviews } from "../scripts/followup-previews.js";

const places = STUDY_PLACES.toLocaleString("en-US");

test("the page, the choice and the welcome state one number of places and one of days", () => {
  assert.equal(STUDY_PLACES, 1000);
  assert.equal(STUDY_PRACTICE_DAYS, 30);
  assert.deepEqual(pilotPage.places, {
    heading: "Keeping your place",
    paragraphs: [
      `The study has ${places} places. A place is one family, one adult learner, or one educator with their class.`,
      `To keep a place, someone on the account, or in the class, practices at least once every ${STUDY_PRACTICE_DAYS} days. One answered problem counts.`,
      "We write before a place lapses. A lapsed place can be taken back while places remain, and progress stays.",
    ],
  });
  assert.deepEqual(pilotPage.form.full, {
    heading: `All ${places} places are taken.`,
    body: "We’ll write when a place opens.",
    action: "Open AMP",
  });
  // The card promises nothing about what is free: a returning account may
  // have used its free problems.
  assert.doesNotMatch(
    Object.values(pilotPage.form.full).join(" "),
    /\bfree\b/i,
  );
  const welcome = followupPreviews().find(
    (preview) => preview.id === "followup-study-member-named",
  )!.email.text;
  for (const words of [
    researchConsent.paragraphs.join("\n"),
    pilotPage.places.paragraphs.join("\n"),
    welcome,
  ])
    // Said of someone who practices, never as an order to the reader.
    assert.match(
      words,
      new RegExp(
        `someone [^.]*practices at least once every ${STUDY_PRACTICE_DAYS} days`,
      ),
    );
  // Nobody is told a child is theirs: a family, an adult, an educator.
  for (const words of [
    ...pilotPage.places.paragraphs,
    pilotPage.form.full.body,
  ])
    assert.doesNotMatch(words, /your child|your kid|!/i);
});

test("the words a person agrees to: the first version, one paragraph added, nothing else changed", () => {
  assert.equal(researchConsent.version, "rr3-share-2026-12-v2");
  const added =
    "Free study access lasts while someone on the account, or in an educator’s class, practices at least once every 30 days. We write before access lapses. Sharing continues until you stop it.";
  assert.deepEqual(
    researchConsent.paragraphs.filter((paragraph) => paragraph !== added),
    // rr3-share-2026-12-v1, word for word.
    [
      "AMP’s study looks at how practice in AMP helps learners grow in math. University researchers who study how AMP works use the records.",
      "If you agree, AMP shares the practice records of the learners on this account: their answers, time spent, help used and workbooks. This includes learners you add later.",
      "Shared records carry a study ID, never a name, email or other contact details.",
      "Taking part is voluntary. You can stop sharing at any time in Account, Privacy. Records shared before you stop stay with the researchers.",
    ],
  );
  assert.equal(
    researchConsent.paragraphs.filter((paragraph) => paragraph === added)
      .length,
    1,
  );
  // Stopping stays the last thing read before the box.
  assert.match(researchConsent.paragraphs.at(-1)!, /^Taking part is voluntary/);
  assert.equal(
    researchConsent.heading,
    "Share practice records with the study",
  );
  assert.equal(
    researchConsent.agree,
    "I’m 18 or older, and I agree to share the practice records of the learners on this account with the study.",
  );
  assert.equal(researchConsent.action, "Join the study");
});

test("a new choice may be made to the current words and, for this release, the first", () => {
  assert.deepEqual(ACCEPTED_CONSENT_VERSIONS, [
    "rr3-share-2026-12-v2",
    "rr3-share-2026-12-v1",
  ]);
  // The page shows and sends the current one.
  assert.equal(ACCEPTED_CONSENT_VERSIONS[0], researchConsent.version);
});

/** A client that answers each statement in turn and keeps what was asked. */
function client(answers: { rowCount?: number; rows?: unknown[] }[]) {
  const asked: { sql: string; values: unknown[] }[] = [];
  return {
    asked,
    db: {
      query: async (sql: string, values: unknown[]) => {
        asked.push({ sql, values });
        return { rowCount: 0, rows: [], ...answers[asked.length - 1] };
      },
    } as unknown as PoolClient,
  };
}

test("an account that holds a place is let through without the lock or a count", async () => {
  const holder = client([{ rowCount: 1 }]);
  assert.equal(await mayTakePlace(holder.db, "amp|a", "rr3", 1000), true);
  assert.equal(holder.asked.length, 1);
  assert.deepEqual(holder.asked[0]!.values, ["amp|a", "rr3"]);
  assert.match(holder.asked[0]!.sql, /withdrawn_at IS NULL/);
  assert.match(
    holder.asked[0]!.sql,
    /revoked_at IS NULL AND pg\.ends_at>now\(\)/,
  );
});

test("any other account takes the study's lock, then counts: one under the cap gets in, at the cap not", async () => {
  for (const [taken, may] of [
    [0, true],
    [999, true],
    [1000, false],
    [1001, false],
  ] as const) {
    const other = client([{ rowCount: 0 }, {}, { rows: [{ taken }] }]);
    assert.equal(await mayTakePlace(other.db, "amp|b", "rr3", 1000), may);
    assert.equal(other.asked.length, 3);
    // The lock is the study's, taken before the count.
    assert.match(other.asked[1]!.sql, /pg_advisory_xact_lock/);
    assert.deepEqual(other.asked[1]!.values, ["study-places:rr3"]);
    assert.match(other.asked[2]!.sql, /count\(\*\)/);
    assert.deepEqual(other.asked[2]!.values, ["rr3"]);
  }
});

/** The join route over a stand-in for the family's transaction. */
async function route(
  transaction: (
    account: string,
    action: (db: PoolClient) => Promise<unknown>,
  ) => Promise<unknown>,
) {
  const app = Fastify();
  const mailed: unknown[] = [];
  await registerResearchJoinRoutes(app, {
    pool: { query: async () => ({ rowCount: 0, rows: [] }) } as never,
    families: { transaction } as unknown as FamilyRepository,
    authenticate: async () => "amp|asker",
    origin: "https://amp.example",
    mail: async (...sent) => void mailed.push(sent),
  });
  const answer = await app.inject({
    method: "POST",
    url: "/api/v1/research/join",
    // No ad click to bind (Global Privacy Control).
    headers: { "sec-gpc": "1" },
    payload: {
      application: {
        role: "parent",
        learners: 2,
        bands: ["3-5"],
        setting: "home",
        place: "GA",
        tests: [],
      },
      consent: { version: researchConsent.version, agreed: true },
    },
  });
  await app.close();
  return { status: answer.statusCode, body: answer.json(), mailed };
}

test("with every place taken the route answers 200 and says so; nobody is told", async () => {
  // No place held, the lock, a full count, then the application kept.
  const asker = client([
    { rowCount: 0 },
    {},
    { rows: [{ taken: STUDY_PLACES }] },
    {},
  ]);
  const answer = await route((_account, action) => action(asker.db));
  assert.equal(answer.status, 200);
  assert.deepEqual(answer.body, {
    study: "rr3",
    full: true,
    places: STUDY_PLACES,
  });
  // The page reads the answer with this schema (web features/research/api.ts):
  // what the route really sends parses as the full answer, whole.
  assert.deepEqual(joinAnswerSchema.parse(answer.body), answer.body);
  assert.equal(studyStateSchema.safeParse(answer.body).success, false);
  assert.deepEqual(answer.mailed, []);
  // The last statement keeps the application, waiting; nothing follows it:
  // no choice, no enrolment, no gift.
  assert.equal(asker.asked.length, 4);
  assert.match(asker.asked[3]!.sql, /INSERT INTO amp_research_applications/);
  assert.match(asker.asked[3]!.sql, /waiting_since/);
  assert.equal(asker.asked[3]!.values.at(-1), true);
});

test("a lock that waited too long says to try again, never that the account can't join", async () => {
  const answer = await route(async () => {
    throw Object.assign(new Error("lock timeout"), { code: "55P03" });
  });
  assert.equal(answer.status, 503);
  assert.deepEqual(answer.body, { error: "join_busy" });
});
