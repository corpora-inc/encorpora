import test from "node:test";
import assert from "node:assert/strict";
import { listMeteredGame, meteredGameKind } from "../src/rewards/games.js";
import {
  charge,
  chargedSeconds,
  endOf,
  holdEndsAt,
  problemSeconds,
  rateOf,
  standingOf,
  type MeterSession,
} from "../src/rewards/meter.js";
import {
  DEFAULT_VALUES,
  resolveRewardValues,
} from "../src/rewards/variables.js";

/* The market's meter (docs/rewards.md, "The meter"): pure, on the server's
   clock. Times here are milliseconds from an arbitrary zero. */

listMeteredGame("meter-sums", "math");
listMeteredGame("meter-balloons", "fun");

const at = (seconds: number) => seconds * 1000;
const session = (change: Partial<MeterSession> = {}): MeterSession => ({
  activity: "hub",
  active: true,
  charged: 0,
  activeSeconds: 0,
  gameSeconds: 0,
  lastSeenAt: at(0),
  lastActiveAt: at(0),
  ranOutAt: null,
  ranOut: null,
  ...change,
});
const plenty = { values: DEFAULT_VALUES, ledger: 100_000, spentToday: 0 };

test("each place spends at its own rate; a game only when the server lists it", () => {
  assert.equal(rateOf("hub", DEFAULT_VALUES), 0.25);
  assert.equal(rateOf("studio", DEFAULT_VALUES), 0.25);
  assert.equal(rateOf("game:meter-sums", DEFAULT_VALUES), 0.5);
  assert.equal(rateOf("game:meter-balloons", DEFAULT_VALUES), 1);
  assert.equal(rateOf("game:not-listed", DEFAULT_VALUES), undefined);
  assert.equal(rateOf("film:intro", DEFAULT_VALUES), undefined);
  assert.equal(meteredGameKind("meter-sums"), "math");
  assert.throws(() => listMeteredGame("meter-sums", "fun"), /already listed/);
});

test("the studio at a quarter, a math game at half, rounded in the child's favor", () => {
  const studio = charge(session({ activity: "studio" }), at(60), plenty);
  assert.equal(studio.charged, 15);
  const math = charge(session({ activity: "game:meter-sums" }), at(15), plenty);
  assert.equal(math.charged, 7.5, "the fraction is kept");
  assert.equal(chargedSeconds(math), 7, "and shown rounded down");
  // Fractions add up over check-ins; nothing is lost and nothing rounded up.
  let hub = session();
  for (let i = 1; i <= 3; i++) hub = charge(hub, at(15 * i), plenty);
  assert.equal(hub.charged, 11.25);
  assert.equal(chargedSeconds(hub), 11);
  assert.equal(hub.activeSeconds, 45);
  assert.equal(math.gameSeconds, 15);
  // A burn rate an experiment set, any number from 0 to 4.
  const fast = resolveRewardValues({
    policy: { "burn.funGame": 3.7 },
    dials: [],
  });
  assert.ok(
    Math.abs(
      charge(session({ activity: "game:meter-balloons" }), at(10), {
        ...plenty,
        values: fast,
      }).charged - 37,
    ) < 1e-9,
  );
});

test("a hidden tab, a locked screen or a game still loading spends nothing", () => {
  const idle = charge(
    session({ active: false, activity: "game:meter-sums" }),
    at(15),
    plenty,
  );
  assert.equal(idle.charged, 0);
  assert.equal(idle.activeSeconds, 0);
  assert.equal(idle.lastSeenAt, at(15));
});

test("no check-in: paused past the lapse window, over past resuming, charged to the last check-in", () => {
  const values = DEFAULT_VALUES;
  const s = session({ charged: 10 });
  assert.equal(standingOf(s, at(45), values), "running");
  assert.equal(standingOf(s, at(46), values), "paused");
  assert.equal(standingOf(s, at(120), values), "paused");
  assert.equal(standingOf(s, at(121), values), "over");
  assert.equal(
    endOf(s, values),
    at(0),
    "it ended where the page was last seen",
  );
});

test("a tab left open and hidden keeps nothing alive past resuming", () => {
  const values = DEFAULT_VALUES;
  // The learner was there until 0; a hidden tab checks in every 15 s since.
  let hidden = charge(session(), at(0), plenty);
  hidden = { ...hidden, active: false };
  for (let t = 15; t <= 120; t += 15) {
    hidden = charge(hidden, at(t), plenty);
    assert.equal(standingOf(hidden, at(t), values), "running", `${t} s`);
  }
  hidden = charge(hidden, at(135), plenty);
  assert.equal(hidden.charged, 0, "nothing charged while away");
  assert.equal(standingOf(hidden, at(135), values), "over");
  assert.equal(endOf(hidden, values), at(0), "it ended when the learner left");
  // Away 60 s and back: still the same session, the gap free.
  const back = charge({ ...session(), active: false }, at(60), plenty);
  assert.equal(standingOf(back, at(60), values), "running");
  assert.equal(back.charged, 0);
});

test("never past the bank: out of time where it ran out", () => {
  const out = charge(session({ activity: "game:meter-balloons" }), at(15), {
    ...plenty,
    ledger: 10,
  });
  assert.equal(out.charged, 10);
  assert.equal(out.ranOut, "bank");
  assert.equal(out.ranOutAt, at(10));
  // A game's round has its grace, uncharged; then it is over.
  assert.equal(standingOf(out, at(29), DEFAULT_VALUES), "grace");
  assert.equal(standingOf(out, at(30), DEFAULT_VALUES), "over");
  assert.equal(endOf(out, DEFAULT_VALUES), at(30));
  const graced = charge(out, at(25), { ...plenty, ledger: 10 });
  assert.equal(graced.charged, 10, "grace seconds are not charged");
  // In the hub there is no round: over at once.
  const hub = charge(session(), at(60), { ...plenty, ledger: 5 });
  assert.equal(hub.charged, 5);
  assert.equal(hub.ranOutAt, at(20));
  assert.equal(standingOf(hub, at(20), DEFAULT_VALUES), "over");
  // A purchase during the session lowered the ledger: still never below it.
  const bought = charge(session({ charged: 8 }), at(60), {
    ...plenty,
    ledger: 10,
  });
  assert.equal(bought.charged, 10);
});

test("the day's limit caps what is spent across the day's sessions", () => {
  const values = resolveRewardValues({
    policy: {},
    dials: [{ "limit.dailySeconds": 600 }],
  });
  const out = charge(session({ activity: "game:meter-balloons" }), at(15), {
    values,
    ledger: 100_000,
    spentToday: 590,
  });
  assert.equal(out.charged, 10);
  assert.equal(out.ranOut, "daily-limit");
  // A free place spends nothing, so it never runs out.
  const coins = resolveRewardValues({ policy: { "burn.hub": 0 }, dials: [] });
  const free = charge(session(), at(600), {
    values: coins,
    ledger: 0,
    spentToday: 0,
  });
  assert.equal(free.charged, 0);
  assert.equal(free.ranOutAt, null);
});

test("a problem a game asked for stops the meter, for at most games.problemMaxSeconds", () => {
  const max = DEFAULT_VALUES["games.problemMaxSeconds"];
  const open = session({
    activity: "game:meter-balloons",
    problemOpenedAt: at(0),
  });
  // Within the window: nothing charged, and the time is the learner's.
  const working = charge(open, at(120), plenty);
  assert.equal(working.charged, 0);
  assert.equal(working.gameSeconds, 0);
  assert.equal(working.activeSeconds, 120);
  // Past it: only the seconds past it are charged.
  const past = charge(working, at(max + 30), plenty);
  assert.equal(past.charged, 30);
  assert.equal(past.gameSeconds, 30);
  assert.equal(
    problemSeconds(working, at(max + 30), DEFAULT_VALUES),
    max - 120,
  );
  // Not in a game: no problem holds the meter.
  assert.equal(
    problemSeconds(session({ problemOpenedAt: at(0) }), at(60), DEFAULT_VALUES),
    0,
  );
  assert.equal(
    charge(session({ problemOpenedAt: at(0) }), at(60), plenty).charged,
    15,
  );
  // Out of time after the window: it ran out when the room was spent,
  // counted from where the window closed.
  const short = charge(open, at(max + 100), {
    ...plenty,
    ledger: 40,
  });
  assert.equal(short.charged, 40);
  assert.equal(short.ranOutAt, at(max + 40));
});

test("away in a game is free up to the day's allowance, then charged at the game's rate", () => {
  const budget = DEFAULT_VALUES["games.awaySecondsPerDay"];
  const away = session({ activity: "game:meter-balloons", active: false });
  // Within the allowance: nothing charged, the allowance used.
  const free = charge(away, at(100), plenty);
  assert.equal(free.charged, 0);
  assert.equal(free.awaySeconds, 100);
  assert.equal(free.gameSeconds, 0);
  // Other visits of the day used all but 30 s of it: the rest is play.
  const past = charge(away, at(100), {
    ...plenty,
    awayToday: budget - 30,
  });
  assert.equal(past.charged, 70);
  assert.equal(past.gameSeconds, 70);
  // Charged away time never keeps the visit alive.
  assert.equal(past.lastActiveAt, at(0));
  // Out of time while away past the allowance: where the room ran out.
  const short = charge(away, at(100), {
    ...plenty,
    awayToday: budget - 30,
    ledger: 20,
  });
  assert.equal(short.ranOutAt, at(50));
  // Away in the hub or the studio is free, as before.
  assert.equal(
    charge(session({ active: false }), at(100), {
      ...plenty,
      awayToday: budget,
    }).charged,
    0,
  );
});

test("a problem holds the meter only within the day's held allowance", () => {
  const allowance = DEFAULT_VALUES["games.problemHoldSecondsPerDay"];
  const open = session({
    activity: "game:meter-balloons",
    active: false,
    problemOpenedAt: at(0),
  });
  // 60 s of the day's allowance left: held that long, then away time.
  const held = charge(open, at(100), {
    ...plenty,
    heldToday: allowance - 60,
  });
  assert.equal(held.heldSeconds, 60);
  assert.equal(held.awaySeconds, 40);
  assert.equal(held.charged, 0);
  assert.equal(
    problemSeconds(open, at(100), DEFAULT_VALUES, allowance - 60),
    60,
  );
  // And past the away allowance too: play.
  const spent = charge(open, at(100), {
    ...plenty,
    heldToday: allowance - 60,
    awayToday: DEFAULT_VALUES["games.awaySecondsPerDay"],
  });
  assert.equal(spent.charged, 40);
  assert.equal(holdEndsAt(open, DEFAULT_VALUES, allowance - 60), at(60));
  assert.equal(
    holdEndsAt(open, DEFAULT_VALUES, 0),
    at(DEFAULT_VALUES["games.problemMaxSeconds"]),
  );
});
