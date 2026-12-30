import { useQuery } from "@tanstack/react-query";
import type { SignedInMe } from "../../../account/contracts";
import { useSessionOrNull } from "../../lib/session";
import { familyPlacesOptions } from "../family/api";
import { placeGroups, placesOptions } from "../spaces/places";

/** Every place this account can open, grouped by space, from one bounded
 * request (no request per school or class). A file of its own: the bar, in the
 * app's entry, asks; the switcher itself loads with the drawer. */
export function usePlaces(me: SignedInMe | null) {
  const session = useSessionOrNull();
  const staff =
    !!me &&
    me.account.kind !== "student" &&
    !!session &&
    !session.accountId.startsWith("school:") &&
    !!me.staffOf?.length;
  const places = useQuery({
    ...placesOptions(session ?? { accountId: "", token: "" }),
    enabled: staff,
    refetchOnMount: false,
  });
  const adult =
    !!me &&
    me.account.kind !== "student" &&
    !!session &&
    !session.accountId.startsWith("school:");
  const families = useQuery({
    ...familyPlacesOptions(session ?? { accountId: "", token: "" }),
    enabled: adult,
    refetchOnMount: false,
  });
  if (places.isError) console.warn("Your places did not load", places.error);
  if (families.isError)
    console.warn("Your families did not load", families.error);
  return {
    groups:
      me && me.account.kind !== "student"
        ? placeGroups(
            me,
            staff ? (places.data ?? null) : null,
            adult ? (families.data ?? null) : null,
          )
        : [],
    more: places.data?.more === true,
    loading: (staff && places.isLoading) || (adult && families.isLoading),
  };
}
