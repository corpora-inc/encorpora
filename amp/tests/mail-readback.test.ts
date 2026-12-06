/**
 * Bounces and complaints read back from the provider (docs/parent-signup.md,
 * "Bounces and complaints"): what each provider event means for us, how soon
 * we ask again, and that a run stays inside its bound and its failure rules.
 * The database side is in mail-readback.integration.ts.
 */
import test from "node:test";
import assert from "node:assert/strict";
import type { Pool } from "pg";
import {
  READBACK_LIMIT,
  deliveryStatus,
  nextCheckMinutes,
  readBack,
  resendLookup,
  type LookupAnswer,
} from "../src/parent-followup/readback.js";
import { stopReason } from "../src/parent-followup/worker.js";

test("each provider event maps to delivered, bounced, complained, failed or nothing yet", () => {
  const cases: [unknown, string | null][] = [
    ["delivered", "delivered"],
    ["opened", "delivered"],
    ["clicked", "delivered"],
    ["bounced", "bounced"],
    ["suppressed", "bounced"],
    ["complained", "complained"],
    ["failed", "failed"],
    ["canceled", "failed"],
    // A soft bounce is delivery_delayed: nothing changes.
    ["delivery_delayed", null],
    ["sent", null],
    ["queued", null],
    ["scheduled", null],
    ["something-new", null],
    [null, null],
    [undefined, null],
    [42, null],
  ];
  for (const [event, status] of cases)
    assert.equal(deliveryStatus(event), status, String(event));
});

test("the next lookup backs off to six hours, and delivered waits six hours", () => {
  assert.deepEqual(
    [1, 2, 3, 4, 5, 6, 7, 8, 20].map((n) => nextCheckMinutes(n, null)),
    [5, 10, 20, 40, 80, 160, 320, 360, 360],
  );
  assert.equal(nextCheckMinutes(1, "delivered"), 360);
});

test("a bounced or complained account stops every later row with that reason", () => {
  const row = {
    stage: "nudge",
    template_version: "nudge-v2",
    has_contact: true,
    unsubscribed_at: new Date(),
    suppressed_at: new Date(),
  };
  assert.equal(
    stopReason({ ...row, undeliverable: "bounced" }, true),
    "bounced",
  );
  assert.equal(
    stopReason({ ...row, undeliverable: "complained" }, true),
    "complained",
  );
  assert.equal(
    stopReason({ ...row, undeliverable: null }, true),
    "unsubscribed",
  );
});

/** A pool whose queue never runs dry: every claim returns a fresh row. */
function endlessPool() {
  const writes: unknown[][] = [];
  let claims = 0;
  const pool = {
    query: async (sql: string, params: unknown[]) => {
      if (
        sql.startsWith(
          "UPDATE amp_parent_followup_outbox SET delivery_check_at",
        )
      ) {
        claims++;
        return {
          rows: [
            {
              id: `row-${claims}`,
              user_id: "account",
              receipt: `provider-${claims}`,
              delivery_checks: 0,
              delivery_status: null,
            },
          ],
        };
      }
      writes.push(params);
      return { rows: [], rowCount: 1 };
    },
  } as unknown as Pool;
  return { pool, writes, claims: () => claims };
}

test("a run makes at most its bound of lookups", async () => {
  const { pool, claims } = endlessPool();
  let asked = 0;
  const run = await readBack(pool, async () => {
    asked++;
    return { lastEvent: "sent" };
  });
  assert.equal(asked, READBACK_LIMIT);
  assert.equal(claims(), READBACK_LIMIT);
  assert.equal(run.checked, READBACK_LIMIT);
  assert.equal(run.pending, READBACK_LIMIT);
  assert.equal(
    (
      await readBack(pool, async () => ({ lastEvent: "delivered" }), {
        limit: 3,
      })
    ).delivered,
    3,
  );
});

test("401 or 403: one line naming it, read-back off for the run, nothing recorded on the row", async () => {
  for (const status of [401, 403]) {
    const { pool, writes } = endlessPool();
    const logged: string[] = [];
    let asked = 0;
    const run = await readBack(
      pool,
      async () => {
        asked++;
        return { status };
      },
      { log: (line) => logged.push(line) },
    );
    assert.equal(asked, 1);
    assert.equal(run.off, status);
    assert.deepEqual(run.skipped, { "key-cannot-read": 1 });
    assert.equal(writes.length, 0);
    assert.equal(logged.length, 1);
    const line = JSON.parse(logged[0]!);
    assert.equal(line.event, "parent-followup-readback-off");
    assert.equal(line.status, status);
    assert.match(line.message, /cannot read/);
    assert.doesNotMatch(logged[0]!, /provider-1|account/);
  }
});

test("429, 5xx, a timeout or a throw end the run's lookups; a 404 or other 4xx skips one message", async () => {
  const stops: [LookupAnswer | Error, string][] = [
    [{ status: 429 }, "rate-limited"],
    [{ status: 500 }, "provider-error"],
    [{ status: 503 }, "provider-error"],
    [{ failure: "timeout" }, "timeout"],
    [{ failure: "unreadable" }, "unreadable"],
    [new TypeError("fetch failed"), "network"],
  ];
  for (const [answer, reason] of stops) {
    const { pool, writes } = endlessPool();
    const logged: string[] = [];
    let asked = 0;
    const run = await readBack(
      pool,
      async () => {
        asked++;
        if (answer instanceof Error) throw answer;
        return answer;
      },
      { log: (line) => logged.push(line) },
    );
    assert.equal(asked, 1, reason);
    assert.deepEqual(run.skipped, { [reason]: 1 });
    assert.equal(run.off, null);
    // The lookup is counted on the row and it is asked again later.
    assert.equal(writes.length, 1);
    assert.ok(logged.length >= 1);
    assert.ok(logged.every((l) => !/provider-1/.test(l)));
  }
  const { pool } = endlessPool();
  const answers: LookupAnswer[] = [
    { status: 404 },
    { status: 422 },
    { lastEvent: "delivered" },
  ];
  const run = await readBack(pool, async () => answers.shift()!, {
    limit: 3,
    log: () => {},
  });
  assert.deepEqual(run.skipped, { "not-found": 1, "provider-422": 1 });
  assert.equal(run.delivered, 1);
});

test("the Resend lookup reads last_event by id and never sends the key elsewhere", async () => {
  const realFetch = globalThis.fetch;
  const seen: { url: string; auth: string | null; method?: string }[] = [];
  const replies = [
    new Response(
      JSON.stringify({ object: "email", id: "x", last_event: "bounced" }),
      { status: 200 },
    ),
    new Response(JSON.stringify({ name: "restricted_api_key" }), {
      status: 401,
    }),
    new Response("not json", { status: 200 }),
  ];
  globalThis.fetch = async (url, init) => {
    seen.push({
      url: String(url),
      auth: new Headers(init?.headers).get("authorization"),
      method: init?.method,
    });
    return replies.shift()!;
  };
  const errors = console.error;
  console.error = () => {};
  try {
    const lookup = resendLookup({
      origin: "https://amp.example.com",
      sender: "AMP <hello@example.com>",
      postalAddress: "Example Company, 123 Main St, Example, NY 10001",
      apiKey: "re_synthetic",
    });
    assert.deepEqual(await lookup("4ef9a417-02e9-4d39-ad75-9611e0fcc33c"), {
      lastEvent: "bounced",
    });
    assert.deepEqual(await lookup("a/b"), { status: 401 });
    assert.deepEqual(await lookup("c"), { failure: "unreadable" });
    assert.equal(
      seen[0]!.url,
      "https://api.resend.com/emails/4ef9a417-02e9-4d39-ad75-9611e0fcc33c",
    );
    assert.equal(seen[1]!.url, "https://api.resend.com/emails/a%2Fb");
    assert.equal(seen[0]!.auth, "Bearer re_synthetic");
    assert.equal(seen[0]!.method, "GET");
  } finally {
    globalThis.fetch = realFetch;
    console.error = errors;
  }
});
