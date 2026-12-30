import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import type { OrgResource } from "../../../schools/contracts";
import { currentSession } from "./api";
import { schoolsOptions } from "./org/org-api";

/** Several schools under one roof: a district, or a network. */
export const overSchools = (
  org: Pick<OrgResource, "kind"> | null | undefined,
) => org?.kind === "district" || org?.kind === "network";

/** Each school's name by id, for a district's lists: two of its schools can
 * each have a "Grade 3 Math". Empty at a school, where every class is its. */
export function useSchoolNames(
  orgId: string,
  org: Pick<OrgResource, "kind"> | null | undefined,
): ReadonlyMap<string, string> {
  const schools = useQuery({
    ...schoolsOptions(currentSession(), orgId),
    enabled: overSchools(org),
  }).data?.schools;
  return useMemo(
    () => new Map((schools ?? []).map(({ id, name }) => [id, name])),
    [schools],
  );
}

/** A class by name, with its school where there are several. */
export const classAt = (
  klass: { name: string; orgId: string },
  schools: ReadonlyMap<string, string>,
) =>
  schools.has(klass.orgId)
    ? `${klass.name} at ${schools.get(klass.orgId)}`
    : klass.name;
