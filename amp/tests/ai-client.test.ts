import test from "node:test";
import assert from "node:assert/strict";
import { aiAudience } from "../src/ai/audience.js";
import { aiClient, type Send } from "../src/ai/client.js";
import { aiConfiguration } from "../src/ai/config.js";
import { explainReplySchema } from "../src/ai/explain/request.js";
import { costMicros } from "../src/ai/models.js";
import { soFar } from "../src/ai/so-far.js";

const usage = {
  input_tokens: 1000,
  output_tokens: 200,
  cache_read_input_tokens: null,
  cache_creation_input_tokens: null,
};
const replying = (over: object): Send =>
  (async () => ({
    content: [],
    stop_reason: "end_turn",
    usage,
    ...over,
  })) as never;
const ask = (send: Send) =>
  aiClient(send).ask({
    model: "claude-haiku-5-5",
    system: "system",
    messages: [{ role: "user", content: "hello" }],
    schema: explainReplySchema,
    maxTokens: 100,
    timeoutMs: 1000,
  });
const text = (value: string) => ({ type: "text", text: value });

test("a reply is read past its thinking, and its cost counted", async () => {
  let sent: { model?: string; output_config?: unknown } = {};
  const result = await ask(((body: object, options: object) => {
    sent = body;
    assert.deepEqual(options, { timeout: 1000, onText: undefined });
    return replying({
      content: [
        { type: "thinking", thinking: "", signature: "x" },
        text('{"text":"Add them.","next":[]}'),
      ],
    })(body as never, options as never);
  }) as Send);
  assert.ok(result.ok);
  assert.deepEqual(result.value, { text: "Add them.", next: [] });
  assert.equal(sent.model, "us.anthropic.claude-haiku-5-5");
  // 1,000 × $0.10 + 200 × $0.50 per million, plus the regional 10%.
  assert.equal(result.costMicros, 220);
});

test("every failure is a reason, never an exception", async () => {
  const cases: [Send, string][] = [
    [replying({ stop_reason: "refusal" }), "refused"],
    [replying({ stop_reason: "max_tokens", content: [text("{")] }), "cut-off"],
    [replying({ content: [text("not json")] }), "malformed"],
    [replying({ content: [text('{"text":"x"}')] }), "malformed"],
    [
      (() => Promise.reject(new TypeError("secret detail"))) as Send,
      "unavailable",
    ],
  ];
  for (const [send, reason] of cases) {
    const result = await ask(send);
    assert.ok(!result.ok);
    assert.equal(result.reason, reason);
    assert.ok(!JSON.stringify(result).includes("secret detail"));
    assert.equal(result.costMicros > 0, reason !== "unavailable");
  }
});

test("off without a key; half a configuration is an error", () => {
  const key = { AMP_AI_BEDROCK_API_KEY: "fixture" };
  const both = { ...key, AMP_AI_BEDROCK_REGION: "us-east-1" };
  assert.equal(aiConfiguration({}), null);
  assert.throws(() => aiConfiguration(key), /together/);
  assert.equal(aiConfiguration(both)?.audience, "internal");
  assert.equal(aiConfiguration(both)?.dailyBudgetMicros, 50_000_000);
  for (const bad of [
    { AMP_AI_AUDIENCE: "everyone" },
    { AMP_AI_DAILY_BUDGET_USD: "0" },
    { AMP_AI_BEDROCK_REGION: "virginia" },
  ])
    assert.throws(() => aiConfiguration({ ...both, ...bad }), /AMP_AI_/);
});

test("cost rounds up and counts the cache", () => {
  const none = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  assert.equal(costMicros("claude-sonnet-5-5", none), 0);
  assert.equal(costMicros("claude-haiku-5-5", { ...none, input: 1 }), 1);
  assert.equal(
    costMicros("claude-sonnet-5-5", {
      ...none,
      cacheRead: 10_000,
      cacheWrite: 1_000,
    }),
    3850,
  );
});

test("a reply shows as it is written: whole words, closed math, no half labels", () => {
  const whole = JSON.stringify({
    text: 'Student 12 said "half" of {f3} is $\\frac{1}{2}$, so **both parts** é fit.\n\n$$a + b$$ ends it.',
    next: ["Why?"],
  });
  const shown = new Set<string>();
  for (let end = 0; end <= whole.length; end++)
    shown.add(soFar(whole.slice(0, end), "text"));
  const final = JSON.parse(whole).text as string;
  assert.ok(shown.has(final));
  for (const text of shown) {
    assert.ok(final.startsWith(text), text);
    assert.doesNotMatch(text, /(Student( 1)?|\{[^}]*)$/);
    assert.equal(text.split("$").length % 2, 1, text);
    assert.equal(text.split("**").length % 2, 1, text);
  }
  assert.ok(shown.size > 12);
  assert.equal(soFar(whole, "suggestion"), "");
});

test("AI help is for signed-in accounts, or internal ones; never a visitor or a school student", async () => {
  const pool = {
    query: async (_: string, [account]: string[]) => ({
      rowCount: account === "amp|ours" ? 1 : 0,
    }),
  } as never;
  const all = aiAudience(pool, { audience: "all" });
  const internal = aiAudience(pool, { audience: "internal" });
  for (const [account, everyone, ours] of [
    ["amp|ours", true, true],
    ["amp|parent", true, false],
    ["trial:visit", false, false],
    ["school:student", false, false],
  ] as const) {
    assert.equal(await all.available(account), everyone, account);
    assert.equal(await internal.available(account), ours, account);
  }
});
