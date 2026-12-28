import { createRootRoute } from "@tanstack/react-router";
import { afterEach, expect, test, vi } from "vitest";
import { queryClient } from "../../lib/query";
import { schoolRoutes } from "../school-routes";

afterEach(() => {
  queryClient.clear();
  vi.unstubAllGlobals();
});

const ORG = "11111111-1111-4111-8111-111111111111";
const klass = (n: number) => ({
  id: `33333333-3333-4333-8333-33333333333${n}`,
  orgId: ORG,
  sessionId: "44444444-4444-4444-8444-444444444444",
  name: `Grade ${n} Math`,
  courseBands: [`${n}`],
  gradingKind: "year",
  joinCode: "",
  studentCount: 20,
});

/* A school may have hundreds of classes. Settings needs only how many have
 * games on, which the school's own experience read says. */
test("a school's Settings opens without a request for each of its classes", async () => {
  const asked: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    asked.push(url);
    if (url.startsWith(`/api/v1/school/orgs/${ORG}/classes`))
      return new Response(
        JSON.stringify({ classes: [klass(3), klass(4), klass(5)] }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    return new Response("{}", { status: 404 });
  });
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const routes = schoolRoutes(createRootRoute()) as unknown as {
    options: { path: string; loader: (at: object) => Promise<void> };
  }[];
  const settings = routes.find(
    ({ options }) => options.path === "/school/$org/settings",
  )!;
  await settings.options.loader({
    context: { session: { accountId: "amp|admin", token: "synthetic" } },
    params: { org: ORG },
  });
  expect(asked.some((url) => url.includes(`/orgs/${ORG}/experience`))).toBe(
    true,
  );
  for (const n of [3, 4, 5])
    expect(asked.filter((url) => url.includes(klass(n).id))).toEqual([]);
});
