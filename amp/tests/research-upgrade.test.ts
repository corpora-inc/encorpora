import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
  clientToken,
  upgradeClient,
  upgradeConfigFrom,
  UpgradeError,
  type UpgradeConfig,
} from "../src/research/upgrade.js";

const config: UpgradeConfig = {
  url: "http://upgrade.test",
  context: "amp",
  apiKey: "key-for-tests",
  apiSecret: "secret-for-tests",
  timeoutMs: 1000,
};

type Call = {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: any;
};

/** A stand-in for UpGrade: records each request and answers from a queue. */
function server(answers: (Response | Error)[]) {
  const calls: Call[] = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    calls.push({
      url,
      method: init.method!,
      headers: init.headers as Record<string, string>,
      body: JSON.parse(init.body as string),
    });
    const answer = answers.shift() ?? json([]);
    if (answer instanceof Error) throw answer;
    return answer;
  }) as unknown as typeof fetch;
  return { calls, fetchImpl };
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const point = { site: "practice", target: "example" };
const assigned = [
  {
    site: "practice",
    target: "example",
    assignedCondition: [
      { id: "condition-1", conditionCode: "variant", experimentId: "exp-1" },
    ],
  },
];

test("research is off when no instance is configured, and a half-configured one is refused", () => {
  assert.equal(upgradeConfigFrom({}), undefined);
  assert.throws(
    () => upgradeConfigFrom({ AMP_UPGRADE_URL: "http://localhost:3030" }),
    /AMP_UPGRADE_API_KEY/,
  );
  assert.deepEqual(
    upgradeConfigFrom({
      AMP_UPGRADE_URL: "http://localhost:3030/",
      AMP_UPGRADE_API_KEY: "k",
      AMP_UPGRADE_API_SECRET: "s",
    }),
    {
      url: "http://localhost:3030",
      context: "amp",
      apiKey: "k",
      apiSecret: "s",
      timeoutMs: 5000,
    },
  );
});

test("the client token is HS256 over the instance's API key", () => {
  const [header, payload, signature] = clientToken(
    config,
    1_800_000_000_000,
  ).split(".");
  assert.deepEqual(JSON.parse(Buffer.from(payload!, "base64url").toString()), {
    APIKey: "key-for-tests",
    iat: 1_800_000_000,
    exp: 1_800_000_300,
  });
  assert.equal(
    signature,
    createHmac("sha256", "secret-for-tests")
      .update(`${header}.${payload}`)
      .digest("base64url"),
  );
});

test("init sends only the study ID and group study IDs", async () => {
  const { calls, fetchImpl } = server([json({ id: "L-AAAA-BBBB-CCCC" })]);
  await upgradeClient(config, fetchImpl).init({
    id: "L-AAAA-BBBB-CCCC",
    groups: { class: ["C-1111-2222-3333"] },
    workingGroup: { class: "C-1111-2222-3333" },
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0]!.url, "http://upgrade.test/api/v6/init");
  assert.equal(calls[0]!.headers["User-Id"], "L-AAAA-BBBB-CCCC");
  assert.match(
    calls[0]!.headers.Authorization!,
    /^Bearer [\w-]+\.[\w-]+\.[\w-]+$/,
  );
  // UpGrade's /init rejects any field it doesn't know, so the body is exact.
  assert.deepEqual(calls[0]!.body, {
    group: { class: ["C-1111-2222-3333"] },
    workingGroup: { class: "C-1111-2222-3333" },
  });
});

test("an assignment carries the condition code and the ids a mark needs", async () => {
  const { calls, fetchImpl } = server([json(assigned), json({})]);
  const client = upgradeClient(config, fetchImpl);
  const assignment = await client.assignment("L-1", point);
  assert.deepEqual(assignment, {
    site: "practice",
    target: "example",
    experimentId: "exp-1",
    condition: "variant",
    conditionId: "condition-1",
  });
  assert.deepEqual(calls[0]!.body, { context: "amp", decisionPoint: point });

  await client.mark("L-1", assignment!, true, "visit-3");
  assert.deepEqual(calls[1]!.body, {
    context: "amp",
    data: {
      site: "practice",
      target: "example",
      assignedCondition: {
        conditionCode: "variant",
        id: "condition-1",
        experimentId: "exp-1",
      },
    },
    status: "condition applied",
    uniquifier: "visit-3",
  });
});

test("no running experiment means no assignment: the current design", async () => {
  for (const answer of [[], [{ ...assigned[0], assignedCondition: [] }]]) {
    const { fetchImpl } = server([json(answer)]);
    assert.equal(
      await upgradeClient(config, fetchImpl).assignment("L-1", point),
      null,
    );
  }
});

test("a failed read is retried once; a refusal is not", async () => {
  const flaky = server([new Error("socket hang up"), json(assigned)]);
  assert.equal(
    (await upgradeClient(config, flaky.fetchImpl).assignment("L-1", point))
      ?.condition,
    "variant",
  );
  assert.equal(flaky.calls.length, 2);

  const refused = server([json({ message: "User not found" }, 404)]);
  await assert.rejects(
    upgradeClient(config, refused.fetchImpl).assignment("L-1", point),
    (error) => error instanceof UpgradeError && error.status === 404,
  );
  assert.equal(refused.calls.length, 1);
});

test("mark and log are never sent twice", async () => {
  const assignment = {
    ...point,
    experimentId: "exp-1",
    condition: "variant",
    conditionId: "condition-1",
  };
  const marking = server([json({}, 503)]);
  await assert.rejects(
    upgradeClient(config, marking.fetchImpl).mark("L-1", assignment, true),
    UpgradeError,
  );
  assert.equal(marking.calls.length, 1);

  const logging = server([new Error("timeout")]);
  await assert.rejects(
    upgradeClient(config, logging.fetchImpl).log("L-1", { activeMinutes: 12 }),
    UpgradeError,
  );
  assert.equal(logging.calls.length, 1);
});

test("log sends the outcome numbers with their time", async () => {
  const { calls, fetchImpl } = server([json([])]);
  await upgradeClient(config, fetchImpl).log(
    "L-1",
    { activeMinutes: 12 },
    new Date("2027-01-15T15:00:00.000Z"),
  );
  assert.deepEqual(calls[0]!.body, {
    value: [
      {
        timestamp: "2027-01-15T15:00:00.000Z",
        metrics: { attributes: { activeMinutes: 12 } },
      },
    ],
  });
});
