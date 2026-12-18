/**
 * Where the rewards feature can be turned on at all (`AMP_REWARDS`). While
 * the market and avatars are being built, a class's adults see no rewards
 * controls, and no write reaches its settings, unless the deployment lists
 * it here. Unset or `off`: nowhere. `all`: every class and family. Anything
 * else: a comma-separated list of ids, each a class or an org (a school, a
 * district or a family's org) whose classes it opens.
 */
export type RewardsAvailability = "all" | ReadonlySet<string>;

export function rewardsAvailability(
  env: Record<string, string | undefined>,
): RewardsAvailability | undefined {
  const raw = env.AMP_REWARDS?.trim();
  if (!raw || raw === "off") return undefined;
  if (raw === "all") return "all";
  const ids = raw
    .split(",")
    .map((id) => id.trim().toLowerCase())
    .filter(Boolean);
  const malformed = ids.find(
    (id) =>
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
        id,
      ),
  );
  if (malformed)
    throw new Error(
      `AMP_REWARDS is "all", "off" or a comma-separated list of class or org ids; "${malformed}" is none of these`,
    );
  return new Set(ids);
}

/** Whether a class's adults may see and change its rewards: the class, or an
 * org above it (`path`, the class's org chain), is listed. */
export function rewardsAvailableFor(
  availability: RewardsAvailability | undefined,
  target: { classId: string; orgId: string; path: readonly string[] },
): boolean {
  if (!availability) return false;
  if (availability === "all") return true;
  return [target.classId, target.orgId, ...target.path].some((id) =>
    availability.has(id.toLowerCase()),
  );
}

/** Whether rewards are open to a whole org: every class, or the org or one
 * above it listed (`path`, the org's chain, ends at the org). */
export function rewardsOpenToOrg(
  availability: RewardsAvailability | undefined,
  path: readonly string[],
): boolean {
  if (!availability) return false;
  if (availability === "all") return true;
  return path.some((id) => availability.has(id.toLowerCase()));
}
