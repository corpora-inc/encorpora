import { beforeEach, expect, test, vi } from "vitest";

/* A check-in's word (docs/rewards.md, "Check-ins"): made as it is said,
   with the latest takeover the page saw. A word the server did not count
   because another page took the session after this page last heard is said
   again at once, with the newer time, if the learner is here and the page
   has said nothing since. */

const sent: Record<string, unknown>[] = [];
let replies: unknown[] = [];
vi.mock("../../../lib/api", () => ({
  request: vi.fn(
    async (
      _path: string,
      schema: { parse(value: unknown): unknown },
      options: { body: Record<string, unknown> },
    ) => {
      sent.push(options.body);
      return schema.parse(replies.shift());
    },
  ),
}));
const { checkIn, checkInWord } = await import("../api");

const session = { accountId: "family:parent", token: "fixture-token" };
const view = (heldSince: number | null, activity = "game:flip") => ({
  id: "visit",
  activity,
  active: true,
  standing: "running",
  rate: 1,
  limitLeftSeconds: null,
  ranOut: null,
  graceSeconds: null,
  checkInSeconds: 15,
  problemHoldSeconds: null,
  heldSince,
});
const reply = (heldSince: number | null, counted?: boolean) => ({
  session: view(heldSince),
  ended: null,
  balance: 300,
  ...(counted === undefined ? {} : { counted }),
});

beforeEach(() => {
  sent.length = 0;
  replies = [];
});

test("a word made later is later in the tab's order, and carries the takeover it saw", () => {
  const first = checkInWord({ activity: "hub", active: false }, 1000);
  const second = checkInWord({ activity: "game:flip", active: true }, null);
  expect(second.tab).toBe(first.tab);
  expect(second.seq).toBe(first.seq + 1);
  expect(first.since).toBe(1000);
  expect("since" in second).toBe(false);
});

test("not counted because another page took the session since: said again at once with the newer time", async () => {
  replies = [reply(2000, false), reply(2500)];
  const word = checkInWord({ activity: "game:flip", active: true }, 1000);
  const answer = await checkIn(session, "learner", word);
  expect(sent).toHaveLength(2);
  expect(sent[1]).toMatchObject({
    activity: "game:flip",
    active: true,
    tab: word.tab,
    seq: word.seq + 1,
    since: 2000,
  });
  expect(answer.session?.heldSince).toBe(2500);
  expect("counted" in answer).toBe(false);
});

test("never said again: away, a newer word since, or no newer takeover to learn", async () => {
  replies = [reply(2000, false)];
  await checkIn(
    session,
    "learner",
    checkInWord({ activity: "game:flip", active: false }, 1000),
  );
  expect(sent).toHaveLength(1);

  const older = checkInWord({ activity: "hub", active: true }, 1000);
  checkInWord({ activity: "game:flip", active: false }, 1000);
  replies = [reply(2000, false)];
  await checkIn(session, "learner", older);
  expect(sent).toHaveLength(2);

  replies = [reply(1000, false)];
  await checkIn(
    session,
    "learner",
    checkInWord({ activity: "game:flip", active: true }, 1000),
  );
  expect(sent).toHaveLength(3);
});
