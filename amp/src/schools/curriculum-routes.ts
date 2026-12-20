import type { FastifyInstance } from "fastify";
import { curriculumCatalog } from "../curriculum/alignment/catalog.js";
import type { defineSchoolRoute } from "./routes.js";
import { SchoolError } from "./contracts.js";
import { readCurriculum, writeCurriculum } from "./curriculum.js";

export function defineCurriculumRoutes(define: typeof defineSchoolRoute) {
  const org = ({ params }: { params: Record<string, string> }) =>
    ({ kind: "org", orgId: params.org! }) as const;
  const classroom = ({ params }: { params: Record<string, string> }) =>
    ({ kind: "class", classId: params.class! }) as const;
  for (const [url, target] of [
    ["/api/v1/school/classes/:class/curriculum", classroom],
    ["/api/v1/school/orgs/:org/curriculum", org],
  ] as const) {
    define<
      { kind: "org"; orgId: string } | { kind: "class"; classId: string }
    >({
      method: "GET",
      url,
      target,
      action: "settings.read",
      handler: readCurriculum,
      snapshot: true,
    });
    define<
      { kind: "org"; orgId: string } | { kind: "class"; classId: string }
    >({
      method: "PUT",
      url,
      target,
      action: "settings.write",
      handler: writeCurriculum,
      bodyLimit: 2048,
    });
  }
}

/** Catalog data only. Individual classes and their settings always use
 * defineSchoolRoute with the school authorization matrix above. */
export function registerCurriculumCatalog(app: FastifyInstance) {
  app.get("/api/v1/curricula", async () => ({
    editions: [...(await curriculumCatalog()).values()].map((e) => e.summary),
  }));
  app.get<{ Params: { edition: string; course: string } }>(
    "/api/v1/curricula/:edition/courses/:course",
    async ({ params }) => {
      const course = (await curriculumCatalog())
        .get(params.edition)
        ?.courses.get(params.course);
      if (!course) throw new SchoolError(404, "not_found");
      return course;
    },
  );
  app.get<{ Params: { edition: string; node: string } }>(
    "/api/v1/curricula/:edition/nodes/:node",
    async ({ params }) => {
      const view = (await curriculumCatalog())
        .get(params.edition)
        ?.inspect(params.node);
      if (!view) throw new SchoolError(404, "not_found");
      return view;
    },
  );
}
