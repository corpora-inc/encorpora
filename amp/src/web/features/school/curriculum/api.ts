import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import type {
  CurriculumCourse,
  CurriculumManifest,
  CurriculumPreview,
  CurriculumView,
  CurriculumWrite,
} from "../../../../curriculum/alignment/contracts";
import { request } from "../../../lib/api";
import { AppError, refused } from "../../../lib/AppError";
import { qk } from "../../../lib/keys";
import { useStaffSession } from "../classes/api";

export type Scope = { kind: "org" | "class"; id: string };
const label = z.string();
const base = z.object({ id: label, label });
const summary = base.extend({
  gradeBands: z.array(label),
  group: label.optional(),
});
const edition = base.extend({
  courses: z.array(summary),
  revision: label,
  preview: z.boolean(),
  attribution: label,
});
const manifest: z.ZodType<CurriculumManifest> = z.object({
  editions: z.array(edition),
});
const node = base.extend({
  parentId: label.nullable(),
  kind: label,
  order: z.number(),
  instructional: z.boolean(),
});
const course: z.ZodType<CurriculumCourse> = summary.extend({
  editionCheck: label.optional(),
  lessonNumbering: z.literal("module").optional(),
  nodes: z.array(node.extend({ selectable: z.boolean() })),
});
const role = z.enum(["target", "prerequisite", "related", "extension"]);
const preview: z.ZodType<CurriculumPreview> = z.object({
  node,
  targetShares: z.record(z.string(), z.number().positive()).optional(),
  links: z.array(
    z.object({
      skillId: label,
      role,
      title: label,
      coverage: z.enum(["direct", "partial"]),
      facetId: label.optional(),
      note: label.optional(),
      templateIds: z.array(label).optional(),
      examples: z.array(z.object({ id: label, title: label })),
    }),
  ),
  standards: z.array(
    z.object({ id: label, framework: label, version: label, role }),
  ),
});
const view: z.ZodType<CurriculumView> = z.object({
  version: label,
  edition: label.nullable(),
  effectiveEdition: label.nullable(),
  inheritedEdition: label.nullable(),
  focus: z
    .object({ edition: label, course: label, node: label, paused: z.boolean() })
    .nullable(),
  canWrite: z.boolean(),
  updatedAt: label.nullable(),
});

function useCatalog<T>(path: string | null, schema: z.ZodType<T>) {
  const session = useStaffSession();
  return useQuery({
    queryKey: qk.account(session.accountId, "school", "curricula", path),
    enabled: !!path,
    queryFn: ({ signal }) =>
      request(path!, schema, { token: session.token, signal }),
    staleTime: 0,
  });
}
export const useManifest = () => useCatalog("/curricula", manifest);
function catalogPath(
  edition: string | null,
  part: "courses" | "nodes",
  id?: string,
) {
  return edition && id
    ? `/curricula/${encodeURIComponent(edition)}/${part}/${encodeURIComponent(id)}`
    : null;
}
export const useCourse = (edition: string | null, id?: string) =>
  useCatalog(catalogPath(edition, "courses", id), course);
export const usePreview = (edition: string | null, id?: string) =>
  useCatalog(catalogPath(edition, "nodes", id), preview);

export function useCurriculum({ kind, id }: Scope) {
  const session = useStaffSession();
  const client = useQueryClient();
  const path = `/school/${kind === "class" ? "classes" : "orgs"}/${id}/curriculum`;
  const queryKey = qk.account(
    session.accountId,
    "school",
    "curriculum",
    kind,
    id,
  );
  const read = useQuery({
    queryKey,
    queryFn: ({ signal }) =>
      request(path, view, { token: session.token, signal }),
  });
  const write = useMutation({
    mutationFn: (body: CurriculumWrite) =>
      request(path, view, {
        token: session.token,
        method: "PUT",
        body: { ...body, version: read.data?.version },
      }),
    onMutate: () => client.cancelQueries({ queryKey }),
    // Another staff member may have changed the default or our access.
    onError: (error) => {
      if (
        refused(error) ||
        (error instanceof AppError && error.status === 409)
      ) {
        void client.invalidateQueries({ queryKey });
        void client.invalidateQueries({
          queryKey: qk.account(session.accountId, "school", "curricula"),
        });
      }
    },
    onSuccess: (saved) => {
      client.setQueryData(queryKey, saved);
      if (kind === "org")
        void client.invalidateQueries({
          queryKey: qk.account(session.accountId, "school", "curriculum"),
          predicate: (query) =>
            query.queryKey[4] !== "org" || query.queryKey[5] !== id,
        });
    },
  });
  return { read, write };
}
