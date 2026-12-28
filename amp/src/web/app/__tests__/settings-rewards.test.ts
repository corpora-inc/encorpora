import { beforeEach, expect, test, vi } from "vitest";
import type { AuthSession } from "../../auth";

/** Whether Settings → Rewards' module was loaded at all, and what it read. */
const rewards = vi.hoisted(() => ({
  imported: false,
  loaded: [] as string[],
}));
vi.mock("../../features/rewards/api", () => {
  rewards.imported = true;
  return {
    OWN_REWARDS: "me",
    loadRewardClass: vi.fn(async (_session: unknown, classId: string) => {
      rewards.loaded.push(classId);
    }),
  };
});

const { rewardsAhead } = await import("../settings-rewards");
const { ownRewardsAhead } = await import("../own-rewards-ahead");
const { queryClient } = await import("../../lib/query");
const { qk } = await import("../../lib/keys");
const session = { accountId: "account-1", token: "t" } as AuthSession;

beforeEach(() => {
  rewards.loaded = [];
});

test("a class rewards aren't open to: Settings loads no rewards code and asks for no rewards", async () => {
  await rewardsAhead(session, "class-1", Promise.resolve({}));
  // The class's experience didn't load: the same.
  await rewardsAhead(session, "class-1", Promise.resolve(undefined));
  expect(rewards.imported).toBe(false);
  expect(rewards.loaded).toEqual([]);
});

test("your own: asked for only when your account says they are open to your practice", async () => {
  const me = (adultPractice?: object) =>
    queryClient.setQueryData(qk.account(session.accountId, "me"), {
      signedIn: true,
      ...(adultPractice ? { adultPractice } : {}),
    });
  const learner = { id: "own-1", name: "Me", active: true };
  for (const practice of [
    undefined,
    { eligible: true, learner: null },
    { eligible: true, learner },
  ]) {
    me(practice);
    await ownRewardsAhead(session);
  }
  expect(rewards.imported).toBe(false);
  me({ eligible: true, learner, rewards: true });
  await ownRewardsAhead(session);
  expect(rewards.loaded).toEqual(["me"]);
});

test("a class rewards are open to: the section's code and the class's controls load with Settings", async () => {
  await rewardsAhead(session, "class-2", Promise.resolve({ rewards: true }));
  expect(rewards.imported).toBe(true);
  expect(rewards.loaded).toEqual(["class-2"]);
});
