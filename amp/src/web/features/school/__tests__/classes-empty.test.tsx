import { QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, test, vi } from "vitest";

/*
 * A teacher rostered at a school with no section yet (a Clever teacher before
 * their district shares a class) opens Classes to a plain empty state, never
 * a broken or blank screen. The school's chrome is stood in; the screen, its
 * queries and its router are the app's own.
 */
vi.mock("../OrgFrame", () => ({
  OrgFrame: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));

const { meOptions, queryClient, sessionOptions } =
  await import("../../../lib/query");
const { orgOptions, classesOptions } = await import("../core-api");
const { yearsOptions } = await import("../org/org-api");
const { ClassesScreen } = await import("../ClassesScreen");

const ORG = "33333333-3333-4333-8333-333333333333";
const SESSION = { accountId: "amp|clever-teacher", token: "t" };

afterEach(() => {
  cleanup();
  queryClient.clear();
  vi.unstubAllGlobals();
});

async function classes(can: string[]) {
  // Nothing reaches a server: every read is answered from the cache.
  vi.stubGlobal("fetch", () => new Promise<never>(() => {}));
  queryClient.setQueryData(sessionOptions.queryKey, SESSION);
  queryClient.setQueryData(orgOptions(SESSION, ORG).queryKey, {
    id: ORG,
    kind: "school",
    name: "Escuela Señora Núñez",
    can,
    personName: "Teo Vacío",
  } as never);
  queryClient.setQueryData(yearsOptions(SESSION, ORG).queryKey, [] as never);
  queryClient.setQueryData(classesOptions(SESSION, ORG).queryKey, [] as never);
  const root = createRootRoute({ component: Outlet });
  const route = createRoute({
    getParentRoute: () => root,
    path: "/school/$org/classes",
    component: ClassesScreen,
  });
  const router = createRouter({
    routeTree: root.addChildren([route]),
    history: createMemoryHistory({
      initialEntries: [`/school/${ORG}/classes`],
    }),
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

test("a teacher on no class is told who adds them", async () => {
  await classes(["classes.read"]);
  expect(
    await screen.findByRole("heading", { name: "You’re not on a class yet" }),
  ).toBeTruthy();
  expect(
    screen.getByText("Your school’s admin adds you to classes."),
  ).toBeTruthy();
});

test("a teacher who can make a class is offered one", async () => {
  await classes(["classes.read", "classes.create"]);
  expect(
    await screen.findByRole("heading", { name: "Bring in your classes" }),
  ).toBeTruthy();
  expect(screen.getByRole("button", { name: "Add one class" })).toBeTruthy();
});

/* The study's word on the teacher's place is on the class list too
   (docs/research-join.md, "Keeping a place"): held, with what keeps it;
   nothing for a teacher who was not told. */
test("a teacher told their study place is held reads it on the class list", async () => {
  queryClient.setQueryData(meOptions(SESSION).queryKey, {
    signedIn: true,
    research: {
      study: "rr3",
      sharing: true,
      since: "2026-12-13T15:00:00Z",
      stoppedAt: null,
      access: true,
      place: { held: "2027-01-28" },
    },
  } as never);
  await classes(["classes.read"]);
  expect(
    await screen.findByRole("heading", {
      name: "Your study place is held until January 28.",
    }),
  ).toBeTruthy();
  expect(screen.getByText("One answered problem keeps it.")).toBeTruthy();
});

test("a teacher who was not told sees no word about a place", async () => {
  queryClient.setQueryData(meOptions(SESSION).queryKey, {
    signedIn: true,
    research: {
      study: "rr3",
      sharing: true,
      since: "2026-12-13T15:00:00Z",
      stoppedAt: null,
      access: true,
    },
  } as never);
  await classes(["classes.read"]);
  await screen.findByRole("heading", { name: "You’re not on a class yet" });
  expect(document.querySelector("[data-study-place]")).toBeNull();
});
