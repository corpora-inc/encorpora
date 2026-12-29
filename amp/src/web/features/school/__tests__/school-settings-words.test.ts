import { expect, test } from "vitest";
import { schoolSettingsHeld } from "../school-settings-words";

test("the school's settings link names only what this person will find", () => {
  // A teacher (schools/authz.ts, ORG_STAFF).
  expect(
    schoolSettingsHeld(["org.read", "calendar.read", "settings.read"]),
  ).toBe("weekly target, what students see and calendar");
  expect(
    schoolSettingsHeld(["settings.read", "privacy.read", "license.read"]),
  ).toBe("weekly target, what students see, privacy and license");
});
