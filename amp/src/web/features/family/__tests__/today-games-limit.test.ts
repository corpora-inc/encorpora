import { describe, expect, it } from "vitest";
import type { RewardClassOpen } from "../../../../rewards/class-contracts";
import { dayLimitOf } from "../TodayGames";

/* The first time Today says games are on, it says the most play in a day
 * beside "Set limits": a parent who reads only that notice knows there is
 * no limit until they set one. */
const rewards = (
  chosen: Record<string, unknown>,
  defaults: Record<string, unknown>,
) =>
  ({
    settings: { dials: chosen },
    dialDefaults: defaults,
  }) as unknown as RewardClassOpen;

describe("the daily limit, as the first games notice says it", () => {
  it("says there is none where neither the family nor its policy set one", () => {
    expect(dayLimitOf(rewards({}, { "limit.dailySeconds": null }))).toBe(
      "No daily limit",
    );
    expect(dayLimitOf(rewards({}, {}))).toBe("No daily limit");
  });

  it("says the family's own limit before the policy's", () => {
    expect(
      dayLimitOf(
        rewards({ "limit.dailySeconds": 1800 }, { "limit.dailySeconds": null }),
      ),
    ).toBe("At most 30 min a day");
  });

  it("says the policy's limit where the family chose none", () => {
    expect(dayLimitOf(rewards({}, { "limit.dailySeconds": 1200 }))).toBe(
      "At most 20 min a day",
    );
  });

  it("reads a limit the family took away as none, over the policy's", () => {
    expect(
      dayLimitOf(
        rewards({ "limit.dailySeconds": null }, { "limit.dailySeconds": 1200 }),
      ),
    ).toBe("No daily limit");
    expect(
      dayLimitOf(
        rewards({ "limit.dailySeconds": 0 }, { "limit.dailySeconds": 1200 }),
      ),
    ).toBe("No daily limit");
  });
});
