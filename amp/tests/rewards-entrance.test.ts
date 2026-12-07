import test from "node:test";
import assert from "node:assert/strict";
import {
  learnerRewardSettings,
  marketGateOf,
  type ClassRewardVote,
  type RewardSettings,
} from "../src/rewards/settings.js";
import {
  entranceLabel,
  entranceOf,
  type EntranceInput,
} from "../src/web/features/market/entrance.js";

/*
 * Practice's points badge offers a way into the market only when the server
 * would open one: every combination of the class's switch, a student left
 * off, the class's opening rule, the points earned against the threshold
 * and a visit already open. The state is built as the server builds it
 * (`RewardStore.state`: `learnerRewardSettings`, then the open visit, then
 * `marketGateOf`), and the badge reads only that.
 */

const THRESHOLD = 20;
const today = { weekday: 3, answers: 12 };
const rule = (marketOpens: RewardSettings["marketOpens"]): RewardSettings => ({
  enabled: true,
  marketOpens,
  marketDays: marketOpens === "days" ? [1, 3] : [],
  practiceAnswers: 20,
  dailyPlayMinutes: null,
});

type Case = {
  classes: ClassRewardVote[];
  earned: number;
  visit: boolean;
  marketEnabled?: boolean;
  answers?: number;
  weekday?: number;
};

function stateFor(c: Case): EntranceInput {
  const settings = learnerRewardSettings(c.classes);
  if (!settings) return { enabled: false };
  const visit = c.visit ? { remainingSeconds: 300 } : null;
  const market = visit
    ? { open: true, reason: null }
    : marketGateOf({
        marketEnabled: c.marketEnabled ?? true,
        entryThreshold: THRESHOLD,
        settings,
        today: {
          weekday: c.weekday ?? today.weekday,
          answers: c.answers ?? today.answers,
        },
        earnedSinceVisit: c.earned,
      });
  return {
    enabled: true,
    balance: 37,
    earnedSinceVisit: c.earned,
    entryThreshold: THRESHOLD,
    market,
    visit,
  };
}
const kind = (c: Case) => entranceOf(stateFor(c)).kind;
const on = (settings: RewardSettings): ClassRewardVote => ({
  settings,
  available: true,
  leftOff: false,
});

test("off for the learner: the class's switch off, never set, not offered, or the student left off", () => {
  const off: ClassRewardVote[][] = [
    [{ settings: { ...rule("always"), enabled: false }, available: true, leftOff: false }],
    [{ settings: null, available: true, leftOff: false }],
    [{ settings: rule("always"), available: false, leftOff: false }],
    [{ settings: rule("always"), available: true, leftOff: true }],
    // On in one class, left off in another.
    [on(rule("always")), { settings: null, available: true, leftOff: true }],
    // On in one class, off in another.
    [on(rule("always")), { settings: { ...rule("always"), enabled: false }, available: true, leftOff: false }],
    [],
  ];
  for (const classes of off)
    for (const earned of [0, THRESHOLD, 99])
      for (const visit of [false, true])
        assert.equal(kind({ classes, earned, visit }), "off");
  assert.equal(entranceOf(undefined).kind, "off");
  assert.equal(entranceLabel({ kind: "off" }), "");
});

test("every opening rule, below and at the threshold, with and without an open visit", () => {
  const rules: {
    name: string;
    settings: RewardSettings;
    open: Partial<Case>;
    shut: Partial<Case>;
  }[] = [
    { name: "always", settings: rule("always"), open: {}, shut: {} },
    {
      name: "after practice",
      settings: rule("after-practice"),
      open: { answers: 20 },
      shut: { answers: 19 },
    },
    {
      name: "set days",
      settings: rule("days"),
      open: { weekday: 3 },
      shut: { weekday: 4 },
    },
  ];
  for (const { name, settings, open, shut } of rules) {
    const classes = [on(settings)];
    // Below the threshold: progress, whatever the rule says.
    for (const when of [open, shut])
      assert.equal(
        kind({ classes, earned: THRESHOLD - 1, visit: false, ...when }),
        "progress",
        `${name}: below the threshold`,
      );
    // At or past it: the way in only when the rule allows it now.
    for (const earned of [THRESHOLD, THRESHOLD + 5]) {
      assert.equal(
        kind({ classes, earned, visit: false, ...open }),
        "open",
        `${name}: met, rule open`,
      );
      if (name !== "always")
        assert.equal(
          kind({ classes, earned, visit: false, ...shut }),
          "progress",
          `${name}: met, rule shut`,
        );
    }
    // An open visit: the way back into it, never a second start, whatever
    // the threshold and the rule.
    for (const earned of [0, THRESHOLD])
      for (const when of [open, shut])
        assert.equal(
          kind({ classes, earned, visit: true, ...when }),
          "return",
          `${name}: visit open`,
        );
  }
});

test("two classes: every class's rule must allow the visit", () => {
  const classes = [on(rule("always")), on(rule("after-practice"))];
  assert.equal(kind({ classes, earned: THRESHOLD, visit: false, answers: 19 }), "progress");
  assert.equal(kind({ classes, earned: THRESHOLD, visit: false, answers: 20 }), "open");
});

test("a policy without a market: points only, no ring and no way in", () => {
  const classes = [on(rule("always"))];
  for (const earned of [0, THRESHOLD])
    assert.equal(
      kind({ classes, earned, visit: false, marketEnabled: false }),
      "points",
    );
});

test("the ring fills with the points earned since the last visit, and is full at the threshold", () => {
  const classes = [on(rule("days"))];
  const progress = (earned: number, weekday = 3) =>
    entranceOf(stateFor({ classes, earned, visit: false, weekday }));
  const half = progress(10);
  assert.equal(half.kind, "progress");
  assert.equal(half.kind === "progress" && half.fraction, 0.5);
  // Met, but the class's day isn't today: full, and still no way in.
  const met = progress(THRESHOLD + 3, 4);
  assert.equal(met.kind === "progress" && met.fraction, 1);
  assert.equal(entranceLabel(met), "37 points. The market is closed right now");
  assert.equal(entranceLabel(half), "37 points. 10 of 20 toward the market");
});

test("a visit whose clock has run out is no way back", () => {
  const state = stateFor({ classes: [on(rule("always"))], earned: 0, visit: true });
  assert.ok(state.enabled);
  assert.equal(
    entranceOf({ ...state, visit: { remainingSeconds: 0 }, market: { open: false, reason: "market-locked" } }).kind,
    "progress",
  );
});

test("what a screen reader hears says what the badge does", () => {
  assert.equal(entranceLabel({ kind: "open", balance: 21 }), "Open the market. 21 points");
  assert.equal(entranceLabel({ kind: "return", balance: 1 }), "Back to the market. 1 point");
  assert.equal(entranceLabel({ kind: "points", balance: 0 }), "0 points");
});
