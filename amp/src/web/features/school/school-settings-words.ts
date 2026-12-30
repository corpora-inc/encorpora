const HELD = [
  ["settings.read", "weekly target"],
  ["settings.read", "what students see"],
  ["calendar.read", "calendar"],
  ["privacy.read", "privacy"],
  ["license.read", "license"],
] as const;
const list = new Intl.ListFormat("en-US", { type: "unit" });

/** What a person finds in the school's Settings, by what they may read there
 * (features/spaces/tabs.ts has the same rule for its views): a link that
 * promises a license to someone shown none is a dead end. */
export const schoolSettingsHeld = (can: readonly string[]) =>
  list.format(
    HELD.filter(([permission]) => can.includes(permission)).map(
      ([, words]) => words,
    ),
  );
