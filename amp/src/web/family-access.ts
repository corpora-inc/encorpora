import type { FamilyLearner } from "../family/contracts.js";
export type FamilyAccess = FamilyLearner["access"][number];
export function licenseSummary(
  access: FamilyAccess[],
  now = Date.now(),
): {
  kind: "active" | "scheduled" | "none";
  license?: FamilyAccess;
} {
  const eligible = access.filter(
    (entry) =>
      entry.status === "active" &&
      Number.isFinite(Date.parse(entry.startsAt)) &&
      Number.isFinite(Date.parse(entry.endsAt)) &&
      Date.parse(entry.startsAt) < Date.parse(entry.endsAt),
  );
  const active = eligible
    .filter(
      (entry) =>
        Date.parse(entry.startsAt) <= now && now < Date.parse(entry.endsAt),
    )
    .sort((a, b) => Date.parse(b.endsAt) - Date.parse(a.endsAt))[0];
  if (active) return { kind: "active", license: active };
  const scheduled = eligible
    .filter((entry) => Date.parse(entry.startsAt) > now)
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))[0];
  return scheduled
    ? { kind: "scheduled", license: scheduled }
    : { kind: "none" };
}
/** What the date beside a learner's plan means: the day a card plan renews,
 * the day a cancelled one ends, or, for anything else, how long it lasts. */
export function planTerm(
  learner: Pick<FamilyLearner, "cardRenews">,
  license: Pick<FamilyAccess, "channel">,
): "renews" | "ends" | "through" {
  return license.channel !== "stripe" || learner.cardRenews === undefined
    ? "through"
    : learner.cardRenews
      ? "renews"
      : "ends";
}
/** What a learner's access is called. Study access (docs/research-join.md)
 * has no term: it is shown by name, never with a date. */
export function licenseChannel(
  channel: string,
  entry?: Pick<FamilyAccess, "study">,
): string {
  if (entry?.study) return "Study access";
  return (
    (
      {
        stripe: "Card subscription",
        esa: "Education funds",
        pilot: "Preview access",
      } as Record<string, string>
    )[channel] ?? "Provider license"
  );
}
