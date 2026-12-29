import test from "node:test";
import assert from "node:assert/strict";
import {
  learnerRewardSettings,
  marketGateOf,
  type ClassRewardVote,
  type RewardSettings,
} from "../src/rewards/settings.js";
import {
  badgeWords,
  entranceLabel,
  entranceOf,
  ringOf,
  type EntranceInput,
} from "../src/web/features/market/entrance.js";
import {
  shownAmount,
  shownGain,
  shownWords,
  type Display,
} from "../src/web/features/market/units.js";

/*
 * Practice's badge offers a way into the market only when the server would
 * open one: every combination of the class's switch, a student left off,
 * the class's opening rule, the bank against the entry minimum and the
 * day's limit. The state is built as the server builds it
 * (`RewardStore.state`: `learnerRewardSettings`, then `marketGateOf`), and
 * the badge reads only that.
 */

const ENTRY = 600;
const points: Display = { unit: "points", pointsPerSecond: 1 };
const today = { weekday: 3, answers: 12 };
const rule = (marketOpens: RewardSettings["marketOpens"]): RewardSettings => ({
  enabled: true,
  marketOpens,
  marketDays: marketOpens === "days" ? [1, 3] : [],
  practiceAnswers: 20,
  dials: {},
});

type Case = {
  classes: ClassRewardVote[];
  balance: number;
  answers?: number;
  weekday?: number;
  spentToday?: number;
  dailyLimit?: number | null;
};

function stateFor(c: Case): EntranceInput {
  const settings = learnerRewardSettings(c.classes);
  if (!settings) return { enabled: false };
  return {
    enabled: true,
    balance: c.balance,
    entrySeconds: ENTRY,
    market: marketGateOf({
      settings,
      today: {
        weekday: c.weekday ?? today.weekday,
        answers: c.answers ?? today.answers,
      },
      balance: c.balance,
      entrySeconds: ENTRY,
      spentToday: c.spentToday ?? 0,
      dailyLimit: c.dailyLimit ?? null,
    }),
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
    [on(rule("always")), { settings: null, available: true, leftOff: true }],
    [on(rule("always")), { settings: { ...rule("always"), enabled: false }, available: true, leftOff: false }],
    [],
  ];
  for (const classes of off)
    for (const balance of [0, ENTRY, 9999])
      assert.equal(kind({ classes, balance }), "off");
  assert.equal(entranceOf(undefined).kind, "off");
  assert.equal(entranceLabel({ kind: "off" }), "");
});

test("every opening rule: one second short of the entry minimum, and exactly at it", () => {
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
    for (const when of [open, shut])
      assert.equal(
        kind({ classes, balance: ENTRY - 1, ...when }),
        name === "always" || when === open ? "progress" : "closed",
        `${name}: one second short`,
      );
    for (const balance of [ENTRY, ENTRY + 5]) {
      assert.equal(kind({ classes, balance, ...open }), "open", `${name}: met, rule open`);
      if (name !== "always")
        assert.equal(kind({ classes, balance, ...shut }), "closed", `${name}: met, rule shut`);
    }
  }
});

test("two classes: every class's rule must allow the market", () => {
  const classes = [on(rule("always")), on(rule("after-practice"))];
  assert.equal(kind({ classes, balance: ENTRY, answers: 19 }), "closed");
  assert.equal(kind({ classes, balance: ENTRY, answers: 20 }), "open");
});

test("the day's limit used: closed for today, whatever the bank", () => {
  const classes = [on(rule("always"))];
  assert.equal(kind({ classes, balance: 5000, spentToday: 1200, dailyLimit: 1200 }), "closed");
  assert.equal(kind({ classes, balance: 5000, spentToday: 1199, dailyLimit: 1200 }), "open");
  const closed = entranceOf(stateFor({ classes, balance: 5000, spentToday: 1200, dailyLimit: 1200 }));
  assert.equal(entranceLabel(closed), "83 minutes to play. That’s today’s market time");
  assert.deepEqual(badgeWords(closed), { amount: "83 min", use: "saved" });
});

test("the ring fills with the bank toward the entry minimum, and is full at it", () => {
  const classes = [on(rule("days"))];
  const half = entranceOf(stateFor({ classes, balance: 300 }));
  assert.equal(half.kind, "progress");
  assert.equal(ringOf(half), 0.5);
  assert.equal(entranceLabel(half), "5 of 10 min for games. 5 minutes more open the market");
  assert.deepEqual(badgeWords(half), { amount: "5 of 10 min", use: "for games" });
  // Never less than is left, never more than is there.
  const near = entranceOf(stateFor({ classes, balance: 599 }));
  assert.equal(entranceLabel(near), "9 of 10 min for games. 1 minute more opens the market");
  const met = entranceOf(stateFor({ classes, balance: ENTRY + 3, weekday: 4 }));
  assert.equal(ringOf(met), 1);
  assert.equal(entranceLabel(met), "10 minutes to play. The market is closed right now");
  assert.equal(ringOf({ kind: "off" }), null);
});

test("what a screen reader hears says what the badge does", () => {
  assert.equal(
    entranceLabel({ kind: "open", balance: 840 }),
    "Open the market. 14 minutes to play",
  );
  assert.equal(
    entranceLabel({ kind: "open", balance: 60 }, true),
    "1 minute to play",
  );
});

test("the bank in its display unit, rounded down, never more than is there", () => {
  const minutes: Display = { unit: "minutes", pointsPerSecond: 1 };
  const coins: Display = { unit: "coins", pointsPerSecond: 0.1 };
  assert.equal(shownAmount(659, points), 659);
  assert.equal(shownWords(420, minutes), "7 minutes");
  assert.equal(shownWords(119, minutes), "1 minute");
  assert.equal(shownWords(609, coins), "60 coins");
  assert.equal(shownWords(10, coins), "1 coin");
  assert.equal(shownGain(60), "+1 min");
  assert.equal(shownGain(30), "+30 s");
  assert.equal(shownAmount(-5, points), 0);
});
