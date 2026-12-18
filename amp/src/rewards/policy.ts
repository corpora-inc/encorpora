import { catalog, type RewardItem } from "./catalog.js";
import {
  checkValue,
  DEFAULT_VALUES,
  policyIds,
  rewardVariables,
  type PolicyId,
  type RewardValues,
  type TermId,
} from "./variables.js";

/**
 * A policy is a named, versioned, frozen assignment of values to the reward
 * variables (variables.ts). A learner or a class is assigned one by version
 * (`amp_reward_policy_assignments`). A policy sets only `experiment` and
 * `adult` variables, and for an adult's variable it gives only the value
 * used until an adult chooses one: it never overrides an adult. A variable
 * a policy leaves out takes its default. A policy never changes once
 * published: a new value is a new version.
 */
export type RewardPolicy = {
  readonly version: string;
  /** One plain line: what this policy is for. */
  readonly description: string;
  readonly values: Readonly<Partial<Record<PolicyId, unknown>>>;
};

const VERSION = /^[a-z0-9][a-z0-9.-]{0,99}$/;
const compiled = new WeakSet<object>();

/** Validates and freezes a policy. Save its source with experiment results. */
export function createRewardPolicy(input: {
  version: string;
  description: string;
  values: Readonly<Partial<Record<string, unknown>>>;
}): RewardPolicy {
  if (!VERSION.test(input.version))
    throw new RangeError(`Invalid policy version: ${input.version}`);
  if (!input.description.trim())
    throw new RangeError(`${input.version}: a policy says what it is for`);
  const values: Record<string, unknown> = {};
  for (const [id, value] of Object.entries(input.values)) {
    if (!(policyIds as string[]).includes(id))
      throw new RangeError(
        rewardVariables[id as TermId]
          ? `${input.version}: a policy cannot set ${id}`
          : `${input.version}: ${id} is not a reward variable`,
      );
    const problem = checkValue(id as TermId, value);
    if (problem) throw new RangeError(`${input.version}: ${problem}`);
    values[id] = Array.isArray(value) ? Object.freeze([...value]) : value;
  }
  const policy = Object.freeze({
    version: input.version,
    description: input.description,
    values: Object.freeze(values),
  });
  compiled.add(policy);
  return policy;
}
export function assertRewardPolicy(policy: RewardPolicy): void {
  if (!compiled.has(policy))
    throw new Error("Use createRewardPolicy to validate a reward policy");
}

/** Every policy variable at its value today, written out so that a later
 * change of a default never changes what this policy was. */
const DEFAULTS_NOW = Object.fromEntries(
  policyIds.map((id) => [id, DEFAULT_VALUES[id]]),
);

/** The time bank: a right answer adds a minute, ten minutes open the
 * market, the hub and studio run at a quarter of the clock, a math game at
 * half and a game for fun at full speed. Shown as points, one a second. */
export const TIME_BANK_POLICY = createRewardPolicy({
  version: "time-bank-v1",
  description: "The time bank at its starting values.",
  values: DEFAULTS_NOW,
});

/** Coins to spend at once: no entry minimum, the hub and the studio free,
 * shown as coins. */
export const COINS_POLICY = createRewardPolicy({
  version: "coins-v1",
  description:
    "No entry minimum; the hub and the studio cost nothing; the bank shows as coins.",
  values: {
    ...DEFAULTS_NOW,
    "bank.entrySeconds": 0,
    "burn.hub": 0,
    "burn.studio": 0,
    "display.unit": "coins",
  },
});

/** No rewards: the comparison condition. */
export const NONE_POLICY = createRewardPolicy({
  version: "none-v1",
  description: "No rewards: practice as it is without them.",
  values: { ...DEFAULTS_NOW, "rewards.offered": false },
});

export const DEFAULT_REWARD_POLICY = TIME_BANK_POLICY;

/** Every published policy, by version. An assignment names one of these. */
export const rewardPolicies: ReadonlyMap<string, RewardPolicy> = new Map(
  [TIME_BANK_POLICY, COINS_POLICY, NONE_POLICY].map((policy) => [
    policy.version,
    policy,
  ]),
);
export function rewardPolicy(version: string): RewardPolicy {
  const policy = rewardPolicies.get(version);
  if (!policy) throw new Error(`Unknown reward policy: ${version}`);
  return policy;
}

/** Whether the values give a learner anything at all. */
export const valuesActive = (values: RewardValues) =>
  values["rewards.offered"];

/** An item's price in seconds: 0 for a starter, otherwise at least a
 * second. The catalog's prices are seconds. */
export function itemPrice(item: RewardItem, values: RewardValues): number {
  if (item.basePrice === 0) return 0;
  return Math.max(1, Math.round(item.basePrice * values["price.multiplier"]));
}

/** Every item with its price under these values. */
export const pricedCatalog = (values: RewardValues) =>
  catalog.map((item) => ({
    ...item,
    price: itemPrice(item, values),
    starter: item.basePrice === 0,
  }));
