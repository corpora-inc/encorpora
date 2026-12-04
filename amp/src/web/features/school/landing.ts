import type { OrgResource } from "../../../schools/contracts";
import { schoolOpening } from "../../../schools/opening";
import { openedAt } from "../spaces/tabs";
import { orgPath, setupPath } from "./paths";

/* Where a school's addresses that send someone on open for this person,
   decided from what the guard reads (app/school-guards.ts): the org as
   `GET /orgs/<org>` answers them, and the classes they read there this
   year. A control never offers one of these addresses where it would send
   them on (tests/school-landing.test.ts). */

/** `/school/<org>`: setup until it is finished, then where the school opens
 * for them (schools/opening.ts): its overview, its one class's Today (never
 * a list of one), or their classes. */
export function schoolLanding(
  org: Pick<OrgResource, "id" | "setupPending" | "solo" | "can">,
  classes: readonly { id: string }[],
): string {
  if (org.setupPending) return `/${setupPath(org.id)}`;
  const opens = schoolOpening({
    solo: org.solo === true,
    overview: !!org.can?.includes("overview.read"),
    classes: classes.length,
  });
  return `/${openedAt(org.id, opens, classes[0]?.id)}`;
}

/** `/school/<org>/calendar`: a school's year is its Calendar; a one-class
 * school's (`solo`) is its class's Settings, or the school's own Settings
 * while it has no class yet. */
export function schoolCalendar(
  org: Pick<OrgResource, "id" | "solo">,
  classes: readonly { id: string }[],
): string {
  if (org.solo !== true) return `/${orgPath(org.id, "calendar")}`;
  return classes[0]
    ? `/${orgPath(org.id, `classes/${classes[0].id}/settings`)}`
    : `/${orgPath(org.id, "settings")}`;
}
