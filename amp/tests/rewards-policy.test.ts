import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import {
  assertRewardPolicy,
  COINS_POLICY,
  createRewardPolicy,
  DEFAULT_REWARD_POLICY,
  itemPrice,
  NONE_POLICY,
  rewardPolicies,
  rewardPolicy,
  TIME_BANK_POLICY,
  valuesActive,
} from "../src/rewards/policy.js";
import { catalog, catalogItem } from "../src/rewards/catalog.js";
import {
  gameAllowedFor,
  GAMES_ON_BY_DEFAULT,
  listMeteredGame,
  type GameChoice,
} from "../src/rewards/games.js";
import {
  applyRewardSettings,
  DEFAULT_REWARD_SETTINGS,
  learnerRewardSettings,
  marketGateOf,
  marketScheduleOpen,
  settingsFromRow,
  type RewardSettings,
} from "../src/rewards/settings.js";
import {
  DEFAULT_VALUES,
  dialIds,
  parseDials,
  policyIds,
  registryRows,
  resolveRewardValues,
  rewardVariables,
  termIds,
  variableIds,
} from "../src/rewards/variables.js";

/* The reward variables and policies (docs/rewards.md, "Every number"):
   one registry, policies that assign its values, adults' dials that a
   policy never overrides, and a class's own switch and schedule. */

test("the registry: every variable typed, bounded, described and frozen", () => {
  assert.ok(Object.isFrozen(rewardVariables));
  for (const id of variableIds) {
    const variable = rewardVariables[id];
    assert.ok(Object.isFrozen(variable), id);
    assert.ok(variable.description.length > 10, id);
    if (variable.setBy === "adult") assert.ok(variable.adult?.label, id);
    if (variable.type === "integer" || variable.type === "number")
      assert.ok(variable.min <= variable.max, id);
  }
  assert.ok(Object.isFrozen(DEFAULT_VALUES));
  assert.throws(() => {
    (DEFAULT_VALUES as Record<string, unknown>)["bank.entrySeconds"] = 1;
  }, TypeError);
  // At the defaults a right answer shows as +60 points, and 600 open the
  // market.
  assert.equal(DEFAULT_VALUES["earn.secondsPerRightAnswer"], 60);
  assert.equal(DEFAULT_VALUES["bank.entrySeconds"], 600);
  assert.equal(DEFAULT_VALUES["display.unit"], "points");
  assert.equal(DEFAULT_VALUES["display.pointsPerSecond"], 1);
  assert.equal(DEFAULT_VALUES["burn.studio"], 0.25);
  assert.equal(DEFAULT_VALUES["burn.mathGame"], 0.5);
  assert.equal(DEFAULT_VALUES["games.dailyAwardSeconds"], 600);
  // Not yet in effect, and saying why.
  for (const id of ["earn.difficultyWeight"] as const)
    assert.equal(rewardVariables[id].inEffect, false, id);
  // A game's problems (docs/rewards.md, "Games"): the adult's switch and
  // the visit's cap are checked by the server; a problem stops the meter
  // only so long.
  for (const id of [
    "games.problemsAllowed",
    "games.maxProblemsPerSession",
    "games.problemMaxSeconds",
    "games.dailyAwardSeconds",
  ] as const)
    assert.equal(rewardVariables[id].inEffect, true, id);
  // A right answer over a paused game pays as practice does, unless an
  // experiment sets its own rate (docs/rewards.md, "A problem inside a
  // game").
  assert.equal(rewardVariables["games.secondsPerRightAnswer"].inEffect, true);
  assert.equal(DEFAULT_VALUES["games.secondsPerRightAnswer"], null);
  // Every burn rate is any number from 0 to 4.
  for (const id of [
    "burn.hub",
    "burn.studio",
    "burn.funGame",
    "burn.mathGame",
  ] as const) {
    const rate = rewardVariables[id];
    assert.equal(rate.type, "number");
    assert.deepEqual(
      [rate.type === "number" && rate.min, rate.type === "number" && rate.max],
      [0, 4],
    );
  }
  assert.ok(registryRows().length === variableIds.length);
});

test("the way back to practice's words: an experiment's choice of three, never an adult's", () => {
  const words = rewardVariables["copy.backToPractice"];
  assert.equal(words.type, "choice");
  assert.equal(words.setBy, "experiment");
  assert.equal(words.inEffect, true);
  assert.deepEqual(words.type === "choice" && [...words.allowed], [
    "Earn more",
    "Back to earning",
    "Save time",
  ]);
  assert.equal(DEFAULT_VALUES["copy.backToPractice"], "Earn more");
  // Not a knob in an adult's controls: no dial takes it.
  assert.ok(!(dialIds as string[]).includes("copy.backToPractice"));
  assert.throws(
    () => parseDials({ "copy.backToPractice": "Save time" }),
    /not an adult's dial/,
  );
  // A policy may choose any of the three, and nothing else.
  const make = (value: unknown) =>
    createRewardPolicy({
      version: "words-v1",
      description: "A test.",
      values: { "copy.backToPractice": value },
    });
  for (const value of ["Earn more", "Back to earning", "Save time"])
    assert.equal(
      resolveRewardValues({ policy: make(value).values, dials: [] })[
        "copy.backToPractice"
      ],
      value,
    );
  assert.throws(() => make("Go back"), /Earn more/);
  assert.throws(() => make("earn more"), /Earn more/);
});

test("the published policies: time-bank-v1 is the defaults, coins and none differ as named", () => {
  assert.equal(DEFAULT_REWARD_POLICY, TIME_BANK_POLICY);
  assert.deepEqual([...rewardPolicies.keys()].sort(), [
    "coins-v1",
    "none-v1",
    "time-bank-v1",
  ]);
  for (const id of policyIds)
    assert.deepEqual(
      TIME_BANK_POLICY.values[id],
      DEFAULT_VALUES[id],
      `time-bank-v1 writes ${id} out at its default`,
    );
  const coins = resolveRewardValues({ policy: COINS_POLICY.values, dials: [] });
  assert.equal(coins["bank.entrySeconds"], 0);
  assert.equal(coins["burn.hub"], 0);
  assert.equal(coins["burn.studio"], 0);
  assert.equal(coins["display.unit"], "coins");
  const none = resolveRewardValues({ policy: NONE_POLICY.values, dials: [] });
  assert.equal(valuesActive(none), false);
  assert.equal(valuesActive(DEFAULT_VALUES), true);
  assert.equal(rewardPolicy("none-v1"), NONE_POLICY);
  assert.throws(() => rewardPolicy("rewards-made-up"), /Unknown/);
  for (const policy of rewardPolicies.values()) {
    assertRewardPolicy(policy);
    assert.ok(Object.isFrozen(policy) && Object.isFrozen(policy.values));
  }
});

test("a policy is validated: in range, known, never a fixed number", () => {
  const make = (values: Record<string, unknown>) =>
    createRewardPolicy({ version: "test-v1", description: "A test.", values });
  assert.throws(() => make({ "earn.secondsPerRightAnswer": 5 }), /10 to 1000/);
  assert.throws(() => make({ "burn.hub": 4.5 }), /0 to 4/);
  assert.throws(() => make({ "display.unit": "stars" }), /points/);
  assert.throws(() => make({ "session.lapseSeconds": 60 }), /cannot set/);
  assert.throws(() => make({ "schedule.opens": "always" }), /cannot set/);
  assert.throws(() => make({ "made.up": 1 }), /not a reward variable/);
  assert.throws(() =>
    createRewardPolicy({ version: "Bad Name", description: "x", values: {} }),
  );
  assert.equal(make({ "burn.funGame": 3.7 }).values["burn.funGame"], 3.7);
  assert.throws(() =>
    assertRewardPolicy({ version: "x", description: "x", values: {} }),
  );
});

test("an adult's dial beats the policy; of several adults the strictest holds", () => {
  const policy = createRewardPolicy({
    version: "test-generous-v1",
    description: "A test policy that is generous.",
    values: {
      "earn.secondsPerRightAnswer": 120,
      "bank.entrySeconds": 60,
      "limit.dailySeconds": 3600,
      "burn.studio": 1,
    },
  }).values;
  // No adult chose: the policy's values.
  const plain = resolveRewardValues({ policy, dials: [] });
  assert.equal(plain["earn.secondsPerRightAnswer"], 120);
  assert.equal(plain["limit.dailySeconds"], 3600);
  // An adult chose: theirs, never the policy's.
  const chosen = resolveRewardValues({
    policy,
    dials: [{ "earn.secondsPerRightAnswer": 30, "limit.dailySeconds": null }],
  });
  assert.equal(chosen["earn.secondsPerRightAnswer"], 30);
  assert.equal(
    chosen["limit.dailySeconds"],
    null,
    "an adult's 'no limit' holds",
  );
  assert.equal(
    chosen["bank.entrySeconds"],
    60,
    "a dial not chosen: the policy's",
  );
  assert.equal(chosen["burn.studio"], 1, "experiment values: the policy's");
  // Several adults: least earned, most needed, the tightest limit, right
  // answers over time.
  const several = resolveRewardValues({
    policy,
    dials: [
      {
        "earn.secondsPerRightAnswer": 90,
        "bank.entrySeconds": 300,
        "limit.dailySeconds": null,
        "earn.basis": "active-time",
      },
      {
        "earn.secondsPerRightAnswer": 45,
        "bank.entrySeconds": 900,
        "limit.dailySeconds": 1200,
        "earn.basis": "right-answers",
      },
      {},
    ],
  });
  assert.equal(several["earn.secondsPerRightAnswer"], 45);
  assert.equal(several["bank.entrySeconds"], 900);
  assert.equal(several["limit.dailySeconds"], 1200);
  assert.equal(several["earn.basis"], "right-answers");
  // Fixed numbers are the product's.
  assert.equal(several["session.checkInSeconds"], 15);
  assert.ok(Object.isFrozen(several));
});

test("an adult's dials: only the adults' variables, only allowed values", () => {
  assert.deepEqual(parseDials({ "bank.entrySeconds": 300 }), {
    "bank.entrySeconds": 300,
  });
  assert.throws(() => parseDials({ "burn.hub": 0 }), /not an adult's dial/);
  assert.throws(
    () => parseDials({ "schedule.opens": "always" }),
    /not an adult/,
  );
  assert.throws(() => parseDials({ "bank.entrySeconds": 3601 }), /0 to 3600/);
  assert.throws(() => parseDials({ "limit.dailySeconds": 30 }), /60 to 14400/);
  assert.throws(() => parseDials([]));
  assert.deepEqual([...dialIds].sort(), [
    "bank.entrySeconds",
    "earn.basis",
    "earn.secondsPerActiveMinute",
    "earn.secondsPerRightAnswer",
    "games.problemsAllowed",
    "limit.dailySeconds",
  ]);
  assert.ok(!termIds.includes("rewards.switch" as never));
});

test("prices are seconds: the catalog's, times the price multiplier", () => {
  const cap = catalogItem("headwear-star-cap")!;
  assert.equal(cap.basePrice, 25 * 60, "a 25-minute cap is 1,500 seconds");
  assert.equal(itemPrice(cap, DEFAULT_VALUES), cap.basePrice);
  const dearer = resolveRewardValues({
    policy: { "price.multiplier": 1.5 },
    dials: [],
  });
  assert.equal(itemPrice(cap, dearer), 2250);
  for (const item of catalog) {
    assert.equal(
      item.basePrice % 60,
      0,
      `${item.id}: whole minutes of seconds`,
    );
    assert.equal(
      itemPrice(item, dearer) === 0,
      item.basePrice === 0,
      `${item.id}: only a starter is free`,
    );
  }
});

const on = (change: Partial<RewardSettings> = {}): RewardSettings => ({
  ...DEFAULT_REWARD_SETTINGS,
  enabled: true,
  ...change,
});
/** A class as the learner's rewards read it: open to rewards (`AMP_REWARDS`)
 * unless said otherwise, with its stored controls or none. */
const open = (settings: RewardSettings | null, available = true) => ({
  settings,
  available,
  leftOff: false,
});
test("a learner's classes decide together", () => {
  assert.equal(learnerRewardSettings([]), null);
  assert.equal(learnerRewardSettings([open(DEFAULT_REWARD_SETTINGS)]), null);
  // A class whose adults never chose neither turns rewards on nor blocks them.
  assert.equal(learnerRewardSettings([open(null)]), null);
  assert.ok(learnerRewardSettings([open(on()), open(null)]));
  // One class off turns it off, whatever another says.
  assert.equal(
    learnerRewardSettings([open(on()), open({ ...on(), enabled: false })]),
    null,
  );
  // Left off in any class: off.
  assert.equal(
    learnerRewardSettings([open(on()), { ...open(on()), leftOff: true }]),
    null,
  );
  const both = learnerRewardSettings([
    open(on({ dials: { "limit.dailySeconds": 900 } })),
    open(
      on({
        marketOpens: "days",
        marketDays: [5],
        dials: { "limit.dailySeconds": 300 },
      }),
    ),
  ])!;
  assert.deepEqual(both.dials, [
    { "limit.dailySeconds": 900 },
    { "limit.dailySeconds": 300 },
  ]);
  assert.equal(marketScheduleOpen(both, { weekday: 5, answers: 0 }), true);
  assert.equal(marketScheduleOpen(both, { weekday: 4, answers: 0 }), false);
  const afterPractice = learnerRewardSettings([
    open(on({ marketOpens: "after-practice", practiceAnswers: 10 })),
  ])!;
  assert.equal(
    marketScheduleOpen(afterPractice, { weekday: 1, answers: 9 }),
    false,
  );
  assert.equal(
    marketScheduleOpen(afterPractice, { weekday: 1, answers: 10 }),
    true,
  );
});

test("a class rewards aren't open to (AMP_REWARDS) cannot turn them on", () => {
  assert.equal(learnerRewardSettings([open(on(), false)]), null);
  // Beside a class that is open and on, it neither grants nor sets rules.
  const mixed = learnerRewardSettings([
    open(on({ dials: { "limit.dailySeconds": 900 } })),
    open(
      on({
        marketOpens: "days",
        marketDays: [5],
        dials: { "limit.dailySeconds": 60 },
      }),
      false,
    ),
  ])!;
  assert.deepEqual(mixed.dials, [{ "limit.dailySeconds": 900 }]);
  assert.equal(marketScheduleOpen(mixed, { weekday: 4, answers: 0 }), true);
  // An adult's "off" stays off when availability is withdrawn.
  assert.equal(
    learnerRewardSettings([
      open(on()),
      open({ ...on(), enabled: false }, false),
    ]),
    null,
  );
  assert.equal(
    learnerRewardSettings([
      open(on()),
      { ...open(on(), false), leftOff: true },
    ]),
    null,
  );
});

test("the gate: the schedule, the day's limit, then the bank against the entry minimum", () => {
  const settings = {
    schedules: [
      { marketOpens: "always" as const, marketDays: [], practiceAnswers: 20 },
    ],
  };
  const today = { weekday: 1, answers: 0 };
  const gate = (
    balance: number,
    spentToday = 0,
    dailyLimit: number | null = null,
  ) =>
    marketGateOf({
      settings,
      today,
      balance,
      entrySeconds: 600,
      spentToday,
      dailyLimit,
    });
  assert.deepEqual(
    gate(599),
    { open: false, reason: "market-locked" },
    "one second short",
  );
  assert.deepEqual(gate(600), { open: true, reason: null }, "exactly at it");
  assert.deepEqual(gate(5000, 1200, 1200), {
    open: false,
    reason: "daily-limit",
  });
  assert.deepEqual(gate(5000, 1199, 1200), { open: true, reason: null });
  assert.deepEqual(
    marketGateOf({
      settings: {
        schedules: [
          { marketOpens: "days", marketDays: [5], practiceAnswers: 20 },
        ],
      },
      today,
      balance: 5000,
      entrySeconds: 0,
      spentToday: 0,
      dailyLimit: null,
    }),
    { open: false, reason: "market-closed" },
  );
});

test("a settings write changes what it names, merges dials and refuses what can't work", () => {
  const next = applyRewardSettings(DEFAULT_REWARD_SETTINGS, { enabled: true });
  assert.deepEqual(next, { ...DEFAULT_REWARD_SETTINGS, enabled: true });
  const dialled = applyRewardSettings(next, {
    dials: { "bank.entrySeconds": 300 },
  });
  const both = applyRewardSettings(dialled, {
    dials: { "limit.dailySeconds": null },
  });
  assert.deepEqual(both.dials, {
    "bank.entrySeconds": 300,
    "limit.dailySeconds": null,
  });
  assert.deepEqual(
    applyRewardSettings(next, { marketOpens: "days", marketDays: [5, 1, 5] })
      .marketDays,
    [1, 5],
  );
  assert.throws(
    () => applyRewardSettings(next, { marketOpens: "days" }),
    /market_days_required/,
  );
  assert.throws(() => applyRewardSettings(next, {}));
  assert.throws(() => applyRewardSettings(next, { balance: 100 }));
  assert.throws(() => applyRewardSettings(next, { dials: { "burn.hub": 0 } }));
  assert.throws(() =>
    applyRewardSettings(next, { dials: { "bank.entrySeconds": -1 } }),
  );
});

test("a bank cap under the entry minimum holds the minimum at the cap", () => {
  const values = resolveRewardValues({
    policy: { "bank.maxSeconds": 600 },
    dials: [{ "bank.entrySeconds": 1200 }],
  });
  assert.equal(values["bank.entrySeconds"], 600);
  assert.equal(
    resolveRewardValues({ policy: { "bank.maxSeconds": 3600 }, dials: [] })[
      "bank.entrySeconds"
    ],
    DEFAULT_VALUES["bank.entrySeconds"],
  );
});

test("a stored dial this release refuses is dropped and logged, and the settings still open", () => {
  const logged: unknown[] = [];
  const original = console.error;
  console.error = (...args: unknown[]) => logged.push(args);
  try {
    const settings = settingsFromRow({
      enabled: true,
      market_opens: "always",
      market_days: [],
      practice_answers: 20,
      dials: {
        "limit.dailySeconds": 0,
        "bank.entrySeconds": 300,
        "gone.variable": 1,
      },
    });
    assert.deepEqual(settings.dials, { "bank.entrySeconds": 300 });
  } finally {
    console.error = original;
  }
  assert.equal(logged.length, 2);
});

test("a session's stored terms read over today's defaults", async () => {
  const { storedValues } = await import("../src/rewards/store.js");
  const stored = { ...DEFAULT_VALUES } as Record<string, unknown>;
  delete stored["round.graceSeconds"];
  stored["burn.hub"] = 0.5;
  const values = storedValues(stored as never);
  assert.equal(
    values["round.graceSeconds"],
    DEFAULT_VALUES["round.graceSeconds"],
  );
  assert.equal(values["burn.hub"], 0.5);
});

/**
 * Every number in the reward economy is a named variable. The economy's
 * server code (below) may use no numeric literal but 0 and 1, in its
 * TypeScript or inside its strings (the SQL it sends); a number it needs
 * comes from the registry (variables.ts), whose own file and the catalog's
 * prices (data, in seconds) are the only places numbers are written. An
 * HTTP status passed to `ApiError` or `SchoolError` is not one.
 *
 * What it cannot see: a number built at run time (from a string, the
 * environment or the database); the migrations' SQL (0189's conversion of
 * 0188's rows); the school and family exports (schools/privacy.ts,
 * family/repository.ts), which only read; and the web client
 * (src/web/features/market, rewards, games, avatar), which shows the
 * server's numbers and converts units for display only. The arcade's shelf
 * and its files (rewards/shelf.ts, rewards/game-files.ts) hold no reward
 * number: a game's prices, awards and burn class come from its manifest,
 * which the kit's parser bounds, and are read by games.ts and store.ts.
 */
test("no number in the reward economy outside the registry", () => {
  const economy = [
    "src/rewards/store.ts",
    "src/rewards/meter.ts",
    "src/rewards/policy.ts",
    "src/rewards/settings.ts",
    "src/rewards/routes.ts",
    "src/rewards/games.ts",
    "src/rewards/class-routes.ts",
    "src/rewards/own.ts",
    "src/rewards/own-routes.ts",
    "src/rewards/availability.ts",
    "src/rewards/game-context.ts",
    "src/rewards/game-problems.ts",
  ];
  const strings = new Set([
    ts.SyntaxKind.StringLiteral,
    ts.SyntaxKind.NoSubstitutionTemplateLiteral,
    ts.SyntaxKind.TemplateHead,
    ts.SyntaxKind.TemplateMiddle,
    ts.SyntaxKind.TemplateTail,
  ]);
  // A number standing alone in a string: not a `$1` placeholder, nor part
  // of a word (`float8`), a name or a longer number.
  const inString = /(?<![$\w.])\d+(?:\.\d+)?(?![\w.])/g;
  const allowed = new Set(["0", "1"]);
  const found: string[] = [];
  for (const file of economy) {
    const text = readFileSync(join(import.meta.dirname, "..", file), "utf8");
    const scanner = ts.createScanner(
      ts.ScriptTarget.Latest,
      true,
      ts.LanguageVariant.Standard,
      text,
    );
    // Template substitutions and regular expressions are told apart from
    // braces and division the way a parser would: by what came before.
    const stack: ("template" | "brace")[] = [];
    const K = ts.SyntaxKind;
    const beforeRegex = new Set([
      K.Unknown,
      K.EqualsToken,
      K.OpenParenToken,
      K.CommaToken,
      K.ColonToken,
      K.OpenBracketToken,
      K.ExclamationToken,
      K.AmpersandAmpersandToken,
      K.BarBarToken,
      K.QuestionToken,
      K.OpenBraceToken,
      K.CloseBraceToken,
      K.SemicolonToken,
      K.ReturnKeyword,
      K.EqualsGreaterThanToken,
    ]);
    let previous: ts.SyntaxKind = K.Unknown;
    // An HTTP status (`new ApiError(409, …)`) is not an economy number.
    let call = "";
    let callee = "";
    let property = "";
    for (
      let kind = scanner.scan();
      kind !== K.EndOfFileToken;
      kind = scanner.scan()
    ) {
      if (kind === K.TemplateHead) stack.push("template");
      else if (kind === K.OpenBraceToken) stack.push("brace");
      else if (kind === K.CloseBraceToken) {
        if (stack.pop() === "template") {
          kind = scanner.reScanTemplateToken(false);
          if (kind === K.TemplateMiddle) stack.push("template");
        }
      } else if (
        (kind === K.SlashToken || kind === K.SlashEqualsToken) &&
        beforeRegex.has(previous)
      )
        kind = scanner.reScanSlashToken();
      if (strings.has(kind))
        for (const match of scanner.getTokenText().matchAll(inString))
          if (!allowed.has(String(Number(match[0])))) {
            const line = text
              .slice(0, scanner.getTokenStart() + match.index)
              .split("\n").length;
            found.push(`${file}:${line}: ${match[0]} (in a string)`);
          }
      if (kind === K.NumericLiteral) {
        const literal = scanner.getTokenText().replaceAll("_", "");
        // An HTTP status, or a route's request size limit (`bodyLimit:`),
        // is not an economy number.
        const status =
          ((call === "ApiError" || call === "SchoolError") &&
            previous === K.OpenParenToken) ||
          (property === "bodyLimit" && previous === K.ColonToken);
        if (!status && !allowed.has(String(Number(literal)))) {
          const line = text
            .slice(0, scanner.getTokenStart())
            .split("\n").length;
          found.push(`${file}:${line}: ${literal}`);
        }
      }
      if (kind === K.OpenParenToken) call = callee;
      if (kind === K.ColonToken) property = callee;
      callee = kind === K.Identifier ? scanner.getTokenText() : "";
      previous = kind;
    }
  }
  assert.deepEqual(found, [], "name the number in src/rewards/variables.ts");
});

test("a game is on by default; one class's off, or a child left off it, holds over every other choice", () => {
  listMeteredGame("choice-check", "fun");
  const choice = (
    classId: string,
    allowed: boolean,
    personId: string | null = null,
  ): GameChoice => ({
    classId,
    personId,
    gameId: "choice-check",
    allowed,
    since: 0,
  });
  const allowed = (classIds: string[], ...choices: GameChoice[]) =>
    gameAllowedFor({ classIds, choices }, "choice-check");
  assert.equal(allowed(["a"]), GAMES_ON_BY_DEFAULT);
  assert.equal(allowed(["a", "b"], choice("a", true)), GAMES_ON_BY_DEFAULT);
  assert.equal(allowed(["a", "b"], choice("a", true), choice("b", true)), true);
  assert.equal(
    allowed(["a", "b"], choice("a", true), choice("b", false)),
    false,
  );
  assert.equal(
    allowed(
      ["a", "b"],
      choice("a", true),
      choice("b", true),
      choice("a", false, "kid"),
    ),
    false,
  );
  // Another game's choice is no word on this one; a game not listed is
  // never allowed.
  assert.equal(
    allowed(["a"], { ...choice("a", false), gameId: "another" }),
    GAMES_ON_BY_DEFAULT,
  );
  assert.equal(
    gameAllowedFor({ classIds: ["a"], choices: [] }, "nowhere"),
    false,
  );
});
