import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { currentSession, staffOptions } from "./api";

/** Class id to the teachers invited to it who haven't accepted yet, by the
 * part of their address before the @ (they have no name until they do). */
export type InvitedTeachers = ReadonlyMap<string, readonly string[]>;

/** Who is on the way to each class: a class whose teacher has only been
 * invited says so, never "No teacher". */
export function useInvitedTeachers(
  orgId: string,
  can: readonly string[] | undefined,
): InvitedTeachers {
  const staff = useQuery({
    ...staffOptions(currentSession(), orgId),
    enabled: can?.includes("staff.read") === true,
  }).data;
  return useMemo(() => {
    const byClass = new Map<string, string[]>();
    for (const person of staff ?? []) {
      if (person.status !== "invited" || !person.roles.includes("teacher"))
        continue;
      const name = person.email?.split("@")[0] || person.name;
      for (const id of person.classIds)
        byClass.set(id, [...(byClass.get(id) ?? []), name]);
    }
    return byClass;
  }, [staff]);
}
