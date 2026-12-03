import { useQuery } from "@tanstack/react-query";
import type { SignedInMe } from "../../../account/contracts";
import type { PlacesResource } from "../../../schools/contracts";
import { meOptions } from "../../lib/query";
import { useSessionOrNull } from "../../lib/session";
import { placesOptions } from "../spaces/places";
import type { StudyDraft } from "./draft";

/** What AMP already knows for a signed-in teacher or leader, offered in the
 * application's fields until they write their own: their name and address,
 * and the real school or district they work at (never a demo, never a
 * family). A district they lead comes before a school; an admin role reads as
 * a leader, a teaching one as a teacher. */
export function knownAnswers(
  me: SignedInMe | null | undefined,
  places: PlacesResource | null | undefined,
): StudyDraft {
  const known: StudyDraft = {};
  const account = me?.account;
  const name =
    [account?.givenName, account?.familyName].filter(Boolean).join(" ") ||
    account?.displayName ||
    "";
  if (name.trim()) known.name = name.trim();
  if (account?.email) known.email = account.email;
  const real = (places?.orgs ?? []).filter(
    (org) => !org.demo && (org.kind === "school" || org.kind === "district"),
  );
  const org =
    real.find((entry) => entry.kind === "district") ??
    real.find((entry) => entry.roles.includes("admin")) ??
    real[0];
  if (org) {
    known.institution = org.name;
    known.applyingFor = org.kind === "district" ? "district" : "school";
    known.role = org.roles.includes("admin")
      ? org.kind === "district"
        ? "district-leader"
        : "school-leader"
      : "teacher";
  }
  return known;
}

const nobody = { accountId: "", token: "" };
/** What AMP knows of the signed-in staff account on this page, as answers;
 * nothing when signed out or on a student's device. The session too, for a
 * request that should carry it. */
export function useKnownAnswers() {
  const session = useSessionOrNull();
  const staff = !!session && !session.accountId.startsWith("school:");
  const me = useQuery({ ...meOptions(session ?? nobody), enabled: staff }).data;
  const places = useQuery({
    ...placesOptions(session ?? nobody),
    enabled: staff,
  }).data;
  return {
    known: knownAnswers(me?.signedIn ? me : null, places),
    token: staff ? session?.token : undefined,
  };
}
