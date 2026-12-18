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
    loadRewardClass: vi.fn(async (_session: unknown, classId: string) => {
      rewards.loaded.push(classId);
    }),
  };
});

const { rewardsAhead } = await import("../settings-rewards");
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

test("a class rewards are open to: the section's code and the class's controls load with Settings", async () => {
  await rewardsAhead(session, "class-2", Promise.resolve({ rewards: true }));
  expect(rewards.imported).toBe(true);
  expect(rewards.loaded).toEqual(["class-2"]);
});
