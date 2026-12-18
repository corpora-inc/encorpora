import test from "node:test";
import assert from "node:assert/strict";
import {
  assertRewardPolicy,
  createRewardPolicy,
  DEFAULT_REWARD_POLICY,
  itemPrice,
  NONE_REWARD_POLICY,
  policyActive,
  rewardPolicies,
  rewardPolicy,
} from "../src/rewards/policy.js";
import { catalog, catalogItem } from "../src/rewards/catalog.js";
import {
  applyRewardSettings,
  DEFAULT_REWARD_SETTINGS,
  learnerRewardSettings,
  marketScheduleOpen,
  type RewardSettings,
} from "../src/rewards/settings.js";

test("the default policy holds the starting dials and is frozen", () => {
  const policy = DEFAULT_REWARD_POLICY;
  assert.equal(policy.version, "rewards-default-v1");
  assert.equal(policy.earn.correct, 1);
  // Other rules exist and pay nothing.
  assert.equal(policy.earn.correctAfterMiss, 0);
  assert.equal(policy.earn.lessonThenCorrect, 0);
  assert.equal(policy.earn.sessionFinished.points, 0);
  assert.equal(policy.earn.activeDays.points, 0);
  assert.equal(policy.market.entryThreshold, 20);
  assert.equal(policy.market.visitMinutes, 10);
  assert.equal(policy.games.pointsPerMinute, 1);
  assert.ok(policy.games.dailyCapMinutes > 0);
  assert.ok(Object.isFrozen(policy));
  assert.ok(Object.isFrozen(policy.market.priceMultiplier.rarity));
  assert.throws(() => {
    (policy.earn as { correct: number }).correct = 5;
  }, TypeError);
  assertRewardPolicy(policy);
  assert.equal(policyActive(policy), true);
});

test("the none policy pays nothing and opens no market", () => {
  const none = NONE_REWARD_POLICY;
  assert.equal(none.version, "rewards-none-v1");
  assert.equal(none.market.enabled, false);
  assert.equal(policyActive(none), false);
  assert.equal(rewardPolicy("rewards-none-v1"), none);
  assert.deepEqual([...rewardPolicies.keys()].sort(), [
    "rewards-default-v1",
    "rewards-none-v1",
  ]);
  assert.throws(() => rewardPolicy("rewards-made-up"), /Unknown/);
});

test("policies are validated; an unvalidated object is refused", () => {
  const source = structuredClone(DEFAULT_REWARD_POLICY);
  assert.throws(() =>
    createRewardPolicy({ ...source, earn: { ...source.earn, correct: -1 } }),
  );
  assert.throws(() =>
    createRewardPolicy({
      ...source,
      integrity: {
        ...source.integrity,
        pace: { seconds: 2, multiplier: 1.5 },
      },
    }),
  );
  assert.throws(() => createRewardPolicy({ ...source, extra: true }));
  assert.throws(() =>
    assertRewardPolicy(structuredClone(DEFAULT_REWARD_POLICY)),
  );
  const changed = createRewardPolicy({
    ...source,
    version: "rewards-test-v2",
    market: { ...source.market, entryThreshold: 40 },
  });
  assert.equal(changed.market.entryThreshold, 40);
  // The source object is not frozen by compiling it.
  assert.equal(Object.isFrozen(source), false);
});

test("prices come from the catalog and the policy", () => {
  const cap = catalogItem("headwear-star-cap")!;
  assert.equal(itemPrice(cap, DEFAULT_REWARD_POLICY), cap.basePrice);
  const source = structuredClone(DEFAULT_REWARD_POLICY);
  const dearer = createRewardPolicy({
    ...source,
    version: "rewards-test-prices",
    market: {
      ...source.market,
      priceMultiplier: {
        all: 2,
        rarity: { ...source.market.priceMultiplier.rarity, rare: 1.5 },
      },
    },
  });
  assert.equal(itemPrice(cap, dearer), Math.round(cap.basePrice * 3));
  for (const item of catalog)
    assert.equal(
      itemPrice(item, dearer) === 0,
      item.basePrice === 0,
      `${item.id}: only a starter is free`,
    );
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
    open(on({ dailyPlayMinutes: 15 })),
    open(on({ marketOpens: "days", marketDays: [5], dailyPlayMinutes: 5 })),
  ])!;
  assert.equal(both.dailyPlayMinutes, 5);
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
  // Its switch counts as off: alone, the learner has rewards off.
  assert.equal(learnerRewardSettings([open(on(), false)]), null);
  // Beside a class that is open and on, it neither grants nor sets rules:
  // only the open class's market rule and cap count.
  const mixed = learnerRewardSettings([
    open(on({ dailyPlayMinutes: 15 })),
    open(
      on({ marketOpens: "days", marketDays: [5], dailyPlayMinutes: 1 }),
      false,
    ),
  ])!;
  assert.equal(mixed.dailyPlayMinutes, 15);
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

test("a settings write changes what it names and refuses what can't work", () => {
  const next = applyRewardSettings(DEFAULT_REWARD_SETTINGS, { enabled: true });
  assert.deepEqual(next, { ...DEFAULT_REWARD_SETTINGS, enabled: true });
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
  assert.throws(() => applyRewardSettings(next, { dailyPlayMinutes: -1 }));
});
